(function (global) {
  "use strict";

  var DB_NAME = "chernobyl_asset_cache";
  var DB_VERSION = 1;
  var CACHE_PREFIX = "chernobyl-assets-v";
  var CACHE_NAME = CACHE_PREFIX + "1";
  var MAX_RAM_BYTES = 24 * 1024 * 1024;
  var PARALLEL = 2;
  var TIMEOUT_MS = 20000;
  var MAX_ATTEMPTS = 3;
  var manifest, db = null, cacheApi = null, storageMode = "none";
  var memory = new Map(), memoryBytes = 0, activeZones = new Set(), queue = [], running = 0;
  var inFlight = new Map(), trackedAssets = new Set(), completedAssets = new Set();
  var records = new Map(), progress = {
    totalBytes: 0, loadedBytes: 0, totalFiles: 0, completedFiles: 0,
    startedAt: 0, bytesPerSecond: 0, etaSeconds: null, active: 0,
    errors: [], warning: ""
  };
  var options = { simulateOffline: false, onProgress: null };
  var initialized = false, initializing = false, initializedVersion = null;

  function error(code, message) {
    var e = new Error(message);
    e.code = code;
    return e;
  }
  function notify() {
    var elapsed = Math.max(0.25, (Date.now() - progress.startedAt) / 1000);
    progress.bytesPerSecond = progress.loadedBytes / elapsed;
    var remain = Math.max(0, progress.totalBytes - progress.loadedBytes);
    progress.etaSeconds = progress.bytesPerSecond > 0 ? Math.ceil(remain / progress.bytesPerSecond) : null;
    if (typeof options.onProgress === "function") {
      try { options.onProgress(getProgress()); } catch (_) {}
    }
    var event;
    try {
      event = new CustomEvent("assetprogress", { detail: getProgress() });
      global.dispatchEvent(event);
    } catch (_) {}
  }
  function getProgress() {
    return {
      totalBytes: progress.totalBytes, loadedBytes: progress.loadedBytes,
      totalFiles: progress.totalFiles, completedFiles: progress.completedFiles,
      bytesPercent: progress.totalBytes ? Math.min(100, progress.loadedBytes / progress.totalBytes * 100) : 100,
      filesPercent: progress.totalFiles ? Math.min(100, progress.completedFiles / progress.totalFiles * 100) : 100,
      bytesPerSecond: progress.bytesPerSecond, etaSeconds: progress.etaSeconds,
      active: progress.active, errors: progress.errors.slice(), warning: progress.warning
    };
  }
  function sha256(buffer) {
    if (!global.crypto || !global.crypto.subtle)
      return Promise.reject(error("NO_CRYPTO", "На устройстве недоступна проверка SHA-256."));
    return global.crypto.subtle.digest("SHA-256", buffer).then(function (digest) {
      return Array.prototype.map.call(new Uint8Array(digest), function (b) {
        return b.toString(16).padStart(2, "0");
      }).join("");
    });
  }
  function openDatabase() {
    return new Promise(function (resolve) {
      if (!global.indexedDB) { resolve(null); return; }
      var request;
      try { request = global.indexedDB.open(DB_NAME, DB_VERSION); }
      catch (_) { resolve(null); return; }
      request.onupgradeneeded = function () {
        var database = request.result;
        if (!database.objectStoreNames.contains("files"))
          database.createObjectStore("files", { keyPath: "id" });
        if (!database.objectStoreNames.contains("meta"))
          database.createObjectStore("meta", { keyPath: "key" });
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { resolve(null); };
      request.onblocked = function () { resolve(null); };
    });
  }
  function idbGet(id) {
    return new Promise(function (resolve) {
      if (!db) { resolve(null); return; }
      try {
        var tx = db.transaction("files", "readonly");
        var req = tx.objectStore("files").get(id);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
      } catch (_) { resolve(null); }
    });
  }
  function idbPut(record) {
    return new Promise(function (resolve, reject) {
      if (!db) { reject(error("NO_IDB", "IndexedDB недоступна.")); return; }
      try {
        var tx = db.transaction("files", "readwrite");
        tx.objectStore("files").put(record);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = tx.onabort = function () { reject(tx.error || error("QUOTA", "Не удалось записать кэш.")); };
      } catch (e) { reject(e); }
    });
  }
  function idbClear() {
    return new Promise(function (resolve) {
      if (!db) { resolve(); return; }
      try {
        var tx = db.transaction(["files", "meta"], "readwrite");
        tx.objectStore("files").clear();
        tx.objectStore("meta").clear();
        tx.oncomplete = tx.onerror = tx.onabort = function () { resolve(); };
      } catch (_) { resolve(); }
    });
  }
  function cacheMatch(url) {
    if (!cacheApi) return Promise.resolve(null);
    return cacheApi.match(url).then(function (response) {
      return response ? response.blob() : null;
    }).catch(function () { return null; });
  }
  function deleteCached(asset) {
    var tasks = [];
    if (db) tasks.push(new Promise(function (resolve) {
      try {
        var tx = db.transaction("files", "readwrite");
        tx.objectStore("files").delete(asset.id);
        tx.oncomplete = tx.onerror = tx.onabort = function () { resolve(); };
      } catch (_) { resolve(); }
    }));
    if (cacheApi && typeof cacheApi.delete === "function")
      tasks.push(cacheApi.delete(asset.url).catch(function () {}));
    return Promise.all(tasks);
  }
  function persist(record) {
    if (db) return idbPut(record).then(function () { storageMode = "indexedDB"; })
      .catch(function (e) {
        progress.warning = "Кэш IndexedDB заполнен или недоступен. Пробуем Cache API.";
        if (!cacheApi) throw error("QUOTA", "Не хватает места для кэша. Освободите память устройства.");
        return cacheApi.put(record.url, new Response(record.blob, {
          headers: { "X-Asset-SHA256": record.checksum, "X-Asset-Version": String(manifest.version) }
        })).then(function () { storageMode = "cache"; }).catch(function () {
          storageMode = "memory";
          throw error("QUOTA", "Не удалось сохранить файл: нехватка места или запрет кэша.");
        });
      });
    if (cacheApi) return cacheApi.put(record.url, new Response(record.blob, {
      headers: { "X-Asset-SHA256": record.checksum, "X-Asset-Version": String(manifest.version) }
    })).then(function () { storageMode = "cache"; }).catch(function (e) {
      storageMode = "memory";
      throw error("QUOTA", "Cache API не смог сохранить файл: " + (e.message || "нехватка квоты"));
    });
    return Promise.reject(error("NO_STORAGE", "Нет IndexedDB и Cache API. Файл можно использовать только до закрытия приложения."));
  }
  function cached(asset) {
    return idbGet(asset.id).then(function (record) {
      if (record && record.version === manifest.version && record.checksum === asset.checksum && record.blob)
        return verify(record.blob, asset).then(function () { return record.blob; })
          .catch(function () { return deleteCached(asset).then(function () { return null; }); });
      if (record && db) {
        try { db.transaction("files", "readwrite").objectStore("files").delete(asset.id); } catch (_) {}
      }
      return cacheMatch(asset.url).then(function (blob) {
        if (!blob) return null;
        return blob.arrayBuffer().then(function (buf) {
          return sha256(buf).then(function (hash) {
            if (hash !== String(asset.checksum).toLowerCase())
              return deleteCached(asset).then(function () { return null; });
            return blob;
          });
        }).catch(function () { return null; });
      });
    });
  }
  function remember(asset, blob) {
    var old = memory.get(asset.id);
    if (old) { memory.delete(asset.id); memoryBytes -= old.size; }
    if (blob.size <= MAX_RAM_BYTES) {
      var declaredZones = Array.isArray(asset.zones) ? asset.zones.slice() : [];
      var primaryZone = asset.zone || asset.zoneId;
      if (primaryZone && declaredZones.indexOf(primaryZone) < 0) declaredZones.push(primaryZone);
      var zoneIds = declaredZones.filter(function (zone) { return zone === "global" || activeZones.has(zone); });
      if (!declaredZones.length) zoneIds.push("global");
      if (!zoneIds.length) return;
      memory.set(asset.id, { blob: blob, size: blob.size, zones: new Set(zoneIds) });
      memoryBytes += blob.size;
      while (memoryBytes > MAX_RAM_BYTES && memory.size) {
        var firstKey = memory.keys().next().value;
        var first = memory.get(firstKey);
        memory.delete(firstKey);
        memoryBytes -= first.size;
      }
    }
  }
  function verify(blob, asset) {
    return blob.arrayBuffer().then(function (buffer) {
      return sha256(buffer).then(function (hash) {
        if (hash.toLowerCase() !== String(asset.checksum).toLowerCase())
          throw error("CHECKSUM", "Файл " + asset.id + " повреждён: SHA-256 не совпадает.");
        return blob;
      });
    });
  }
  function readResponse(response, asset) {
    asset._progressBytes = 0;
    if (response.body && typeof response.body.getReader === "function") {
      var reader = response.body.getReader();
      var chunks = [];
      function readNext() {
        return reader.read().then(function (part) {
          if (part.done) return new Blob(chunks, { type: response.headers.get("content-type") || "application/octet-stream" });
          chunks.push(part.value);
          asset._progressBytes += part.value.byteLength;
          progress.loadedBytes += part.value.byteLength;
          notify();
          if (asset.size && asset._progressBytes > asset.size) {
            try { reader.cancel(); } catch (_) {}
            throw error("SIZE", "Сервер передал слишком большой файл " + asset.id + ".");
          }
          return readNext();
        });
      }
      return readNext();
    }
    return response.arrayBuffer().then(function (buffer) {
      asset._progressBytes = buffer.byteLength;
      progress.loadedBytes += buffer.byteLength;
      notify();
      return new Blob([buffer], { type: response.headers.get("content-type") || "application/octet-stream" });
    });
  }
  function download(asset) {
    if (!asset.checksum || !/^[a-f0-9]{64}$/i.test(asset.checksum))
      return Promise.reject(error("NO_CHECKSUM", "Для " + asset.id + " ещё не задан SHA-256; загрузка заблокирована ради целостности."));
    if (global.CHERNOBYL_OFFLINE_ONLY || options.simulateOffline || global.navigator && global.navigator.onLine === false)
      return Promise.reject(error("OFFLINE_MISS", "Ресурс не включён в APK или кэш: " + asset.id + ". Подготовьте runtime-assets перед сборкой."));
    var attempt = 0;
    function run() {
      attempt++;
      var controller = global.AbortController ? new AbortController() : null;
      var timer;
      var request = global.fetch(asset.url, controller ? { signal: controller.signal, cache: "no-store" } : { cache: "no-store" })
        .then(function (response) {
          if (!response.ok) throw error("HTTP", "Сервер вернул HTTP " + response.status + " для " + asset.id);
          return readResponse(response, asset);
        });
      var timeout = new Promise(function (_, reject) {
        timer = global.setTimeout(function () {
          if (controller) controller.abort();
          reject(error("TIMEOUT", "Тайм-аут загрузки " + asset.id + " (20 секунд)."));
        }, TIMEOUT_MS);
      });
      return Promise.race([request, timeout]).then(function (blob) {
        global.clearTimeout(timer);
        if (asset.size && blob.size !== asset.size)
          throw error("SIZE", "Размер " + asset.id + " не совпал с манифестом.");
        return verify(blob, asset).then(function () { return blob; });
      }).catch(function (e) {
        global.clearTimeout(timer);
        if (controller) controller.abort();
        var settled = controller ? request.catch(function () {}) : Promise.resolve();
        return settled.then(function () {
          progress.loadedBytes = Math.max(0, progress.loadedBytes - (asset._progressBytes || 0));
          asset._progressBytes = 0;
          notify();
          if (attempt >= MAX_ATTEMPTS) {
            if (e && e.name === "TypeError")
              throw error("NETWORK", "Не удалось связаться с сервером при загрузке " + asset.id + ". Проверьте подключение и повторите.");
            throw e;
          }
          return new Promise(function (resolve) { global.setTimeout(resolve, 500 * Math.pow(2, attempt - 1)); }).then(run);
        });
      });
    }
    return run();
  }
  function readBundled(asset) {
    return new Promise(function (resolve, reject) {
      var request = new XMLHttpRequest();
      request.open("GET", asset.url, true);
      request.responseType = "arraybuffer";
      request.onload = function () {
        if ((request.status >= 200 && request.status < 300) || (request.status === 0 && request.response))
          resolve(new Blob([request.response], { type: "application/octet-stream" }));
        else reject(error("BUNDLED_MISSING", "Не найден локальный файл " + asset.url + " (HTTP " + request.status + ")."));
      };
      request.onerror = function () { reject(error("BUNDLED_MISSING", "Не удалось прочитать локальный файл APK: " + asset.url)); };
      request.onabort = function () { reject(error("BUNDLED_MISSING", "Чтение локального файла отменено: " + asset.url)); };
      try { request.send(); } catch (e) { reject(error("BUNDLED_MISSING", "Ошибка чтения локального файла " + asset.url + ": " + e.message)); }
    });
  }
  function loadAsset(asset) {
    asset._progressBytes = 0;
    var inRam = memory.get(asset.id);
    if (inRam) return Promise.resolve(inRam.blob.arrayBuffer());
    if (asset.bundled) {
      return readBundled(asset).then(function (blob) {
        if (asset.size && blob.size !== asset.size) throw error("SIZE", "Размер локального файла " + asset.id + " не совпал с манифестом.");
        return verify(blob, asset).then(function () { remember(asset, blob); return blob.arrayBuffer(); });
      });
    }
    return cached(asset).then(function (blob) {
      if (blob) {
        remember(asset, blob);
        return blob.arrayBuffer();
      }
      return download(asset).then(function (fresh) {
        var record = { id: asset.id, url: asset.url, blob: fresh, checksum: asset.checksum,
          version: manifest.version, zone: asset.zone || "global", size: fresh.size };
        return persist(record).catch(function (e) {
          progress.warning = e.message;
          if (e.code === "QUOTA" || e.code === "NO_STORAGE") progress.warning = e.message + " Файл доступен до закрытия приложения.";
        }).then(function () {
          remember(asset, fresh);
          return fresh.arrayBuffer();
        });
      });
    });
  }
  function trackAsset(asset) {
    if (trackedAssets.has(asset.id)) return;
    trackedAssets.add(asset.id);
    progress.totalFiles++;
    progress.totalBytes += asset.size || 0;
  }
  function enqueue(asset) {
    if (inFlight.has(asset.id)) return inFlight.get(asset.id);
    var task = new Promise(function (resolve, reject) {
      queue.push({ asset: asset, resolve: resolve, reject: reject });
      pump();
    });
    inFlight.set(asset.id, task);
    task.then(function () { inFlight.delete(asset.id); }, function () { inFlight.delete(asset.id); });
    return task;
  }
  function settleAll(tasks) {
    return Promise.all(tasks.map(function (task) {
      return task.then(function (value) { return { value: value }; },
        function (reason) { return { error: reason }; });
    })).then(function (results) {
      var failed = results.find(function (item) { return item.error; });
      if (failed) throw failed.error;
      return results.map(function (item) { return item.value; });
    });
  }
  function pump() {
    while (running < PARALLEL && queue.length) {
      (function (job) {
        running++; progress.active = running; notify();
        loadAsset(job.asset).then(function (data) {
          if (!completedAssets.has(job.asset.id)) {
            completedAssets.add(job.asset.id);
            progress.completedFiles++;
            var expectedBytes = job.asset.size || data.byteLength;
            var missingBytes = Math.max(0, expectedBytes - (job.asset._progressBytes || 0));
            progress.loadedBytes += missingBytes;
          }
          job.resolve(data);
        }).catch(function (e) {
          progress.errors.push({ id: job.asset.id, code: e.code || "ERROR", message: e.message });
          job.reject(e);
        }).then(function () {
          running--; progress.active = running; notify(); pump();
        });
      }(queue.shift()));
    }
  }
  function estimate() {
    var current = manifest || global.ASSET_MANIFEST || { assets: [] };
    return current.assets.reduce(function (sum, a) {
      return sum + (a.enabled !== false && !a.bundled && a.checksum ? (a.size || 0) : 0);
    }, 0);
  }
  function packagedBytes() {
    var current = manifest || global.ASSET_MANIFEST || { assets: [] };
    return current.assets.reduce(function (sum, a) {
      return sum + (a.enabled !== false && a.bundled ? (a.size || 0) : 0);
    }, 0);
  }
  function totalAssetBytes() { return packagedBytes() + estimate(); }
  function init(opts) {
    if (initializing || running || queue.length)
      return Promise.reject(error("BUSY", "Дождитесь завершения текущей инициализации или загрузки ресурсов."));
    initializing = true;
    initialized = false;
    options = Object.assign(options, opts || {});
    manifest = global.ASSET_MANIFEST || { version: 1, assets: [], zones: [] };
    if (!Array.isArray(manifest.assets)) manifest.assets = [];
    if (db && typeof db.close === "function") { try { db.close(); } catch (_) {} }
    // A fresh init starts at zone-start. Preserve only global/start-zone RAM
    // entries for same-version retry; discard references owned by departed zones.
    if (initializedVersion !== null && initializedVersion !== manifest.version) {
      memory.clear(); memoryBytes = 0;
    }
    activeZones.clear();
    activeZones.add("zone-start");
    memory.forEach(function (item, key) {
      if (!item.zones) return;
      item.zones.forEach(function (zone) {
        if (zone !== "global" && zone !== "zone-start") item.zones.delete(zone);
      });
      if (!item.zones.size) {
        memory.delete(key);
        memoryBytes -= item.size;
      }
    });
    cacheApi = null; db = null;
    records.clear();
    manifest.assets.forEach(function (a) { records.set(a.id, a); });
    var requiredAssets = manifest.assets.filter(function (a) {
      return a.required && a.enabled !== false && (a.bundled || !!a.checksum) && (a.zone === "global" || a.zone === "zone-start" || Array.isArray(a.zones) && a.zones.includes("zone-start"));
    });
    trackedAssets.clear(); completedAssets.clear(); inFlight.clear();
    progress = { totalBytes: 0, loadedBytes: 0, totalFiles: 0, completedFiles: 0, startedAt: Date.now(), bytesPerSecond: 0, etaSeconds: null,
    active: 0, errors: [], warning: "" };
    requiredAssets.forEach(trackAsset);
    var plannedBytes = totalAssetBytes();
    if (plannedBytes > 1024 * 1024 * 1024)
      progress.warning = "Общий объём игровых ресурсов превышает лимит 1 ГиБ. Сократите или оптимизируйте пакет.";
    return openDatabase().then(function (database) {
      db = database;
      CACHE_NAME = CACHE_PREFIX + String(manifest.version);
      if (global.caches && typeof global.caches.open === "function") {
        return global.caches.open(CACHE_NAME).then(function (c) { cacheApi = c; })
          .catch(function () { cacheApi = null; });
      }
    }).then(function () {
      if (global.caches && typeof global.caches.keys === "function") {
        global.caches.keys().then(function (keys) {
          keys.forEach(function (key) {
            if (key.indexOf(CACHE_PREFIX) === 0 && key !== CACHE_NAME) global.caches.delete(key);
          });
        }).catch(function () {});
      }
      var versionCheck = Promise.resolve();
      if (db) {
        storageMode = "indexedDB";
        versionCheck = new Promise(function (resolve) {
          try {
            var tx = db.transaction("meta", "readonly");
            var req = tx.objectStore("meta").get("manifestVersion");
            req.onsuccess = function () {
              var old = req.result && req.result.value;
              if (old !== manifest.version) idbClear().then(resolve); else resolve();
            };
            req.onerror = function () { resolve(); };
          } catch (_) { resolve(); }
        });
      } else if (cacheApi) {
        storageMode = "cache";
      } else {
        storageMode = "memory";
        if (estimate() > 0)
          progress.warning = "Постоянный кэш браузерных загрузок недоступен. Встроенные ресурсы APK остаются доступны офлайн.";
      }
      return versionCheck.then(function () {
        var storageEstimate = global.navigator && global.navigator.storage && global.navigator.storage.estimate;
        if (typeof storageEstimate !== "function") return;
        return storageEstimate.call(global.navigator.storage).then(function (info) {
          var free = Math.max(0, (info.quota || 0) - (info.usage || 0));
          if (estimate() > free && estimate() > 0)
            progress.warning = "Может не хватить места в хранилище браузера. Очистите кэш или освободите память.";
        }).catch(function () {});
      });
    }).then(function () {
      if (db) {
        try {
          var tx = db.transaction("meta", "readwrite");
          tx.objectStore("meta").put({ key: "manifestVersion", value: manifest.version });
        } catch (_) {}
      }
      initialized = true;
      initializedVersion = manifest.version;
      notify();
      activeZones.add("zone-start");
      var required = manifest.assets.filter(function (a) {
        return a.required && a.enabled !== false && (a.bundled || !!a.checksum) && (a.zone === "global" || a.zone === "zone-start" || Array.isArray(a.zones) && a.zones.includes("zone-start"));
      });
      return settleAll(required.map(enqueue)).catch(function () {});
    }).then(function () { initializing = false; return AssetManager; }, function (cause) {
      initializing = false;
      throw cause;
    });
  }
  function get(urlOrId, zoneId) {
    if (!initialized) return Promise.reject(error("NOT_INIT", "AssetManager.init() ещё не вызван."));
    var asset = records.get(urlOrId);
    if (!asset) {
      manifest.assets.some(function (a) { if (a.url === urlOrId) { asset = a; return true; } return false; });
    }
    if (!asset) return Promise.reject(error("NOT_FOUND", "Ассет не найден в манифесте: " + urlOrId));
    if (asset.enabled === false) return Promise.reject(error("DISABLED", "Этот элемент — исходный архив, а не runtime-ассет: " + asset.id));
    trackAsset(asset);
    if (zoneId) activeZones.add(zoneId);
    var cachedInRam = memory.get(asset.id);
    if (zoneId && cachedInRam && cachedInRam.zones) cachedInRam.zones.add(zoneId);
    notify();
    var task = enqueue(asset);
    if (!zoneId) return task;
    return task.then(function (data) {
      var loadedInRam = memory.get(asset.id);
      if (loadedInRam && loadedInRam.zones) {
        if (activeZones.has(zoneId)) loadedInRam.zones.add(zoneId);
        else {
          loadedInRam.zones.delete(zoneId);
          if (!loadedInRam.zones.size) { memory.delete(asset.id); memoryBytes -= loadedInRam.size; }
        }
      }
      return data;
    });
  }
  function retainZoneAsset(id, zoneId) {
    if (!zoneId) return false;
    activeZones.add(zoneId);
    var item = memory.get(id);
    if (item && item.zones) item.zones.add(zoneId);
    return !!item;
  }
  function preloadZone(id) {
    if (!initialized) return Promise.reject(error("NOT_INIT", "AssetManager.init() ещё не вызван."));
    activeZones.add(id);
    var list = manifest.assets.filter(function (a) {
      return (a.zone === id || a.zoneId === id || Array.isArray(a.zones) && a.zones.includes(id)) &&
        a.enabled !== false && a.required === true && !!a.checksum;
    });
    list.forEach(function (asset) {
      trackAsset(asset);
      var cachedInRam = memory.get(asset.id);
      if (cachedInRam && cachedInRam.zones) cachedInRam.zones.add(id);
    });
    notify();
    return settleAll(list.map(function (asset) {
      return enqueue(asset).catch(function (cause) {
        throw error(cause && cause.code || "ZONE_ASSET",
          "Не удалось загрузить обязательный ресурс " + asset.id + " (" + asset.url + "): " +
          (cause && cause.message || String(cause)));
      });
    })).then(function (results) {
      list.forEach(function (asset) {
        var item = memory.get(asset.id);
        if (!item || !item.zones) return;
        if (activeZones.has(id)) item.zones.add(id);
        else {
          item.zones.delete(id);
          if (!item.zones.size) { memory.delete(asset.id); memoryBytes -= item.size; }
        }
      });
      return results;
    });
  }
  function releaseZone(id) {
    activeZones.delete(id);
    memory.forEach(function (item, key) {
      if (item.zones) {
        item.zones.delete(id);
        if (!item.zones.size) { memory.delete(key); memoryBytes -= item.size; }
      } else if (item.zone === id) {
        memory.delete(key); memoryBytes -= item.size;
      }
    });
  }
  function clearCache() {
    if (initializing || running || queue.length)
      return Promise.reject(error("BUSY", "Дождитесь завершения инициализации или загрузки ресурсов, затем очищайте кэш."));
    memory.clear(); memoryBytes = 0;
    var tasks = [idbClear()];
    if (global.caches && typeof global.caches.delete === "function")
      tasks.push(global.caches.delete(CACHE_NAME).then(function () { cacheApi = null; }).catch(function () {}));
    return Promise.all(tasks);
  }
  var AssetManager = {
    init: init, get: get, preloadZone: preloadZone, retainZoneAsset: retainZoneAsset, getProgress: getProgress,
    clearCache: clearCache, releaseZone: releaseZone,
    setSimulateOffline: function (value) { options.simulateOffline = !!value; },
    estimateBytes: estimate,
    getPackagedBytes: packagedBytes,
    getTotalAssetBytes: totalAssetBytes,
    getStorageMode: function () { return storageMode; },
    getMemoryBytes: function () { return memoryBytes; },
    getVersion: function () { return manifest ? manifest.version : null; }
  };
  global.AssetManager = AssetManager;
}(window));
