(function (global) {
  "use strict";
  var ktxLoaderPromise = null, gltfLoaderPromise = null;
  var decodedTextures = new Map(), decodedModels = new Map();
  var textureLoads = new Map(), textureLoadZones = new Map(), modelLoads = new Map(), modelLoadZones = new Map(), zoneEpochs = new Map();
  function epoch(zone) { return zoneEpochs.get(zone || "global") || 0; }
  var MAX_DECODED_BYTES = 160 * 1024 * 1024, decodedBytes = 0;
  var decodedAudioByContext = new WeakMap();
  var MAX_DECODED_AUDIO_BYTES = 24 * 1024 * 1024, audioCacheClock = 0;

  function getKTX2Loader(renderer) {
    if (!renderer) return Promise.reject(new Error("WebGLRenderer нужен для определения поддерживаемого сжатия."));
    if (!ktxLoaderPromise) {
      ktxLoaderPromise = import("../lib/three/addons/loaders/KTX2Loader.js").then(function (module) {
        var astc = renderer.extensions.has("WEBGL_compressed_texture_astc");
        var etc2 = renderer.capabilities.isWebGL2 || renderer.extensions.has("WEBGL_compressed_texture_etc");
        if (!astc && !etc2)
          throw new Error("GPU не поддерживает ASTC/ETC2. Отказ от распаковки KTX2 в несжатый RGBA ради экономии RAM.");
        var loader = new module.KTX2Loader();
        loader.setTranscoderPath("lib/three/addons/libs/basis/");
        loader.setWorkerLimit(1);
        loader.detectSupport(renderer);
        return loader;
      }).catch(function (e) { ktxLoaderPromise = null; throw e; });
    }
    return ktxLoaderPromise;
  }

  function estimateTextureBytes(texture) {
    var levels = texture && texture.mipmaps;
    if (Array.isArray(levels) && levels.length) {
      var total = levels.reduce(function (sum, level) {
        return sum + (level && level.data && level.data.byteLength ? level.data.byteLength : 0);
      }, 0);
      if (total) return total;
    }
    var image = texture && (texture.image || texture.source && texture.source.data);
    var width = image && (image.width || image.videoWidth) || 0;
    var height = image && (image.height || image.videoHeight) || 0;
    return width * height * 4;
  }
  function estimateModelBytes(gltf) {
    var seen = new Set(), total = 0;
    if (!gltf || !gltf.scene) return 0;
    gltf.scene.traverse(function (node) {
      var geometry = node.geometry;
      if (geometry && !seen.has(geometry)) {
        seen.add(geometry);
        Object.keys(geometry.attributes || {}).forEach(function (key) {
          var attribute = geometry.attributes[key];
          if (attribute && attribute.array && !seen.has(attribute.array)) {
            seen.add(attribute.array); total += attribute.array.byteLength || 0;
          }
        });
        if (geometry.index && geometry.index.array && !seen.has(geometry.index.array)) {
          seen.add(geometry.index.array); total += geometry.index.array.byteLength || 0;
        }
      }
      var materials = node.material ? (Array.isArray(node.material) ? node.material : [node.material]) : [];
      materials.forEach(function (material) {
        if (!material) return;
        Object.keys(material).forEach(function (key) {
          var value = material[key];
          if (value && value.isTexture && !seen.has(value)) {
            seen.add(value); total += estimateTextureBytes(value);
          }
        });
      });
    });
    return total;
  }
  function reserveDecoded(bytes, kind) {
    if (decodedBytes + bytes > MAX_DECODED_BYTES)
      throw new Error("Превышен лимит памяти ресурсов (160 МБ): выгрузите текущую зону перед загрузкой " + kind + ".");
    decodedBytes += bytes;
  }

  function decodeFailure(kind, cause) {
    var message = cause && cause.message ? cause.message : String(cause);
    if (/memory|allocation|out of memory|context lost/i.test(message))
      return new Error("Не хватает RAM или видеопамяти для " + kind + ". Выгрузите прошлую зону через disposeObject3D/releaseZone и повторите загрузку.");
    return cause instanceof Error ? cause : new Error(message);
  }

  function capTextureMipLevel(texture, maxDimension) {
    var limit = Math.max(256, Number(maxDimension) || 2048);
    var image = texture && (texture.image || texture.source && texture.source.data);
    var width = image && Number(image.width) || 0;
    var height = image && Number(image.height) || 0;
    var levels = texture && texture.mipmaps;
    if (!width || !height || !Array.isArray(levels) || levels.length < 2) return texture;
    var first = 0, nextWidth = width, nextHeight = height;
    while (Math.max(nextWidth, nextHeight) > limit && first < levels.length - 1) {
      first++;
      var level = levels[first];
      nextWidth = level && level.width || Math.max(1, Math.floor(width / Math.pow(2, first)));
      nextHeight = level && level.height || Math.max(1, Math.floor(height / Math.pow(2, first)));
    }
    if (first > 0) {
      texture.mipmaps = levels.slice(first);
      var base = texture.mipmaps[0];
      texture.image = { width: base.width || nextWidth, height: base.height || nextHeight };
      texture.needsUpdate = true;
    }
    return texture;
  }

  function loadKTX2(id, renderer, zoneId, maxDimension) {
    var zone = zoneId || "global", startedAt = epoch(zone);
    if (decodedTextures.has(id)) {
      decodedTextures.get(id).zones.add(zone);
      return Promise.resolve(decodedTextures.get(id).texture);
    }
    if (textureLoads.has(id)) {
      textureLoadZones.get(id).add(zone);
      return textureLoads.get(id).then(function (texture) {
        if (epoch(zone) !== startedAt) throw new Error("Зона выгружена во время декодирования текстуры: " + zone);
        return texture;
      });
    }
    textureLoadZones.set(id, new Set([zone]));
    var task = Promise.all([getKTX2Loader(renderer), global.AssetManager.get(id)]).then(function (parts) {
      var objectUrl = URL.createObjectURL(new Blob([parts[1]], { type: "image/ktx2" }));
      return parts[0].loadAsync(objectUrl).then(function (texture) {
        URL.revokeObjectURL(objectUrl);
        capTextureMipLevel(texture, maxDimension);
        var bytes = estimateTextureBytes(texture);
        try { reserveDecoded(bytes, "текстуры"); }
        catch (limitError) { disposeTexture(texture); throw limitError; }
        var users = textureLoadZones.get(id) || new Set();
        if (!users.size) {
          disposeTexture(texture);
          decodedBytes = Math.max(0, decodedBytes - bytes);
          throw new Error("Все зоны покинули ресурс во время декодирования: " + id);
        }
        decodedTextures.set(id, { texture: texture, zones: new Set(users), bytes: bytes });
        return texture;
      }, function (e) {
        URL.revokeObjectURL(objectUrl);
        throw decodeFailure("KTX2-текстуры", e);
      });
    }).catch(function (e) { throw decodeFailure("KTX2-текстуры", e); });
    textureLoads.set(id, task);
    task.then(function () { textureLoads.delete(id); textureLoadZones.delete(id); },
      function () { textureLoads.delete(id); textureLoadZones.delete(id); });
    return task.then(function (texture) {
      if (epoch(zone) !== startedAt) throw new Error("Зона выгружена во время декодирования текстуры: " + zone);
      return texture;
    });
  }

  function requiresKTX2(data) {
    try {
      if (!(data instanceof ArrayBuffer)) return false;
      var view = new DataView(data);
      var jsonText = "";
      if (view.byteLength >= 20 && view.getUint32(0, true) === 0x46546c67) {
        var offset = 12;
        while (offset + 8 <= view.byteLength) {
          var length = view.getUint32(offset, true);
          var type = view.getUint32(offset + 4, true);
          offset += 8;
          if (length > view.byteLength - offset) return false;
          if (type === 0x4e4f534a) {
            jsonText = new TextDecoder().decode(new Uint8Array(data, offset, length)).replace(/\u0000+$/g, "").trim();
            break;
          }
          offset += length;
        }
      } else {
        jsonText = new TextDecoder().decode(data).trim();
      }
      if (!jsonText) return false;
      var json = JSON.parse(jsonText);
      var used = Array.isArray(json.extensionsUsed) ? json.extensionsUsed : [];
      var required = Array.isArray(json.extensionsRequired) ? json.extensionsRequired : [];
      return used.includes("KHR_texture_basisu") || required.includes("KHR_texture_basisu");
    } catch (_) {
      return false;
    }
  }

  function cloneModel(gltf) {
    var clone = Object.assign({}, gltf);
    clone.scene = gltf.scene.clone(true);
    if (Array.isArray(gltf.animations)) clone.animations = gltf.animations.slice();
    return clone;
  }

  function loadGLB(id, options) {
    options = options || {};
    var zone = options.zone || "global", startedAt = epoch(zone);
    if (decodedModels.has(id)) {
      decodedModels.get(id).zones.add(zone);
      return Promise.resolve(cloneModel(decodedModels.get(id).gltf));
    }
    if (modelLoads.has(id)) {
      modelLoadZones.get(id).add(zone);
      return modelLoads.get(id).then(function (gltf) {
        if (epoch(zone) !== startedAt) throw new Error("Зона выгружена во время декодирования модели: " + zone);
        return cloneModel(gltf);
      });
    }
    if (!gltfLoaderPromise) {
      gltfLoaderPromise = Promise.all([
        import("../lib/three/addons/loaders/GLTFLoader.js"),
        import("../lib/three/addons/loaders/DRACOLoader.js"),
        import("../lib/three/addons/libs/meshopt_decoder.module.js")
      ]).then(function (modules) {
        var manager = new global.THREE.LoadingManager();
        manager.setURLModifier(function (url) {
          if (/^(data:|blob:)/i.test(url)) return url;
          throw new Error("GLB должен содержать все ресурсы внутри файла; внешние URL запрещены для офлайна: " + url);
        });
        var loader = new modules[0].GLTFLoader(manager);
        var draco = new modules[1].DRACOLoader();
        draco.setDecoderPath("lib/three/addons/libs/draco/gltf/");
        draco.setWorkerLimit(1);
        loader.setDRACOLoader(draco);
        loader.setMeshoptDecoder(modules[2].MeshoptDecoder);
        return { loader: loader, draco: draco };
      }).catch(function (e) { gltfLoaderPromise = null; throw e; });
    }
    modelLoadZones.set(id, new Set([zone]));
    var task = Promise.all([gltfLoaderPromise, global.AssetManager.get(id)]).then(function (parts) {
      var gltfBytes = parts[1];
      var ktxPromise = requiresKTX2(gltfBytes) && options.renderer
        ? getKTX2Loader(options.renderer) : Promise.resolve(null);
      return ktxPromise.then(function (ktxLoader) {
        if (ktxLoader) parts[0].loader.setKTX2Loader(ktxLoader);
        return new Promise(function (resolve, reject) {
          try { parts[0].loader.parse(gltfBytes, options.resourcePath || "", resolve, reject); }
          catch (e) { reject(e); }
        });
      });
    }).then(function (gltf) {
      var users = modelLoadZones.get(id) || new Set();
      if (!users.size) {
        disposeObject3D(gltf.scene);
        throw new Error("Все зоны покинули ресурс во время декодирования модели: " + id);
      }
      var bytes = estimateModelBytes(gltf);
      try { reserveDecoded(bytes, "модели"); }
      catch (limitError) { disposeObject3D(gltf.scene); throw limitError; }
      decodedModels.set(id, { gltf: gltf, zones: new Set(users), bytes: bytes });
      return gltf;
    }).catch(function (e) { throw decodeFailure("3D-модели", e); });
    modelLoads.set(id, task);
    task.then(function () { modelLoads.delete(id); modelLoadZones.delete(id); },
      function () { modelLoads.delete(id); modelLoadZones.delete(id); });
    return task.then(function (gltf) {
      if (epoch(zone) !== startedAt) throw new Error("Зона выгружена во время декодирования модели: " + zone);
      return cloneModel(gltf);
    });
  }

  function decodeAudio(id, audioContext) {
    if (!audioContext || typeof audioContext.decodeAudioData !== "function")
      return Promise.reject(new Error("AudioContext недоступен."));
    if (!id) return Promise.reject(new Error("Не указан ID аудиоресурса."));
    var cache = decodedAudioByContext.get(audioContext);
    if (!cache) { cache = { entries: new Map(), bytes: 0 }; decodedAudioByContext.set(audioContext, cache); }
    var cached = cache.entries.get(id);
    if (cached) { cached.used = ++audioCacheClock; return cached.promise; }
    var entry = { promise: null, bytes: 0, used: ++audioCacheClock };
    entry.promise = global.AssetManager.get(id).then(function (bytes) {
      return audioContext.decodeAudioData(bytes.slice(0));
    }).then(function (buffer) {
      if (cache.entries.get(id) === entry) {
        entry.bytes = Math.max(0, Number(buffer && buffer.length) || 0) *
          Math.max(1, Number(buffer && buffer.numberOfChannels) || 1) * 4;
        cache.bytes += entry.bytes;
        while (cache.bytes > MAX_DECODED_AUDIO_BYTES) {
          var oldestId = null, oldest = null;
          cache.entries.forEach(function (candidate, candidateId) {
            if (candidate.bytes > 0 && (!oldest || candidate.used < oldest.used)) {
              oldest = candidate; oldestId = candidateId;
            }
          });
          if (oldestId === null) break;
          cache.entries.delete(oldestId);
          cache.bytes = Math.max(0, cache.bytes - oldest.bytes);
        }
      }
      return buffer;
    }).catch(function (error) {
      if (cache.entries.get(id) === entry) cache.entries.delete(id);
      throw decodeFailure("аудио", error);
    });
    cache.entries.set(id, entry);
    return entry.promise;
  }

  function clearDecodedAudio(audioContext) {
    if (!audioContext || !decodedAudioByContext.has(audioContext)) return false;
    decodedAudioByContext.delete(audioContext);
    return true;
  }

  function getAudioCacheStats(audioContext) {
    var cache = audioContext && decodedAudioByContext.get(audioContext);
    return { bufferCount: cache ? cache.entries.size : 0, decodedBytes: cache ? cache.bytes : 0,
      decodedLimitBytes: MAX_DECODED_AUDIO_BYTES };
  }

  function disposeTexture(texture) {
    if (texture && typeof texture.dispose === "function") texture.dispose();
  }

  function disposeObject3D(root) {
    if (!root || typeof root.traverse !== "function") return;
    if (root.parent) root.parent.remove(root);
    root.traverse(function (node) {
      if (node.geometry && typeof node.geometry.dispose === "function") node.geometry.dispose();
      var materials = node.material ? (Array.isArray(node.material) ? node.material : [node.material]) : [];
      materials.forEach(function (material) {
        if (!material) return;
        Object.keys(material).forEach(function (key) {
          var value = material[key];
          if (value && value.isTexture && typeof value.dispose === "function") value.dispose();
        });
        if (typeof material.dispose === "function") material.dispose();
      });
    });
  }

  function releaseZone(zoneId) {
    var zone = zoneId || "global";
    zoneEpochs.set(zone, epoch(zone) + 1);
    modelLoadZones.forEach(function (users) { users.delete(zone); });
    decodedModels.forEach(function (entry, id) {
      if (entry.zones.delete(zone) && !entry.zones.size) {
        disposeObject3D(entry.gltf.scene);
        decodedBytes = Math.max(0, decodedBytes - (entry.bytes || 0));
        decodedModels.delete(id);
      }
    });
    textureLoadZones.forEach(function (users) { users.delete(zone); });
    decodedTextures.forEach(function (entry, id) {
      entry.zones.delete(zone);
      if (!entry.zones.size) {
        disposeTexture(entry.texture);
        decodedBytes = Math.max(0, decodedBytes - (entry.bytes || 0));
        decodedTextures.delete(id);
      }
    });
  }

  function getStats() {
    return { decodedBytes: decodedBytes, decodedLimitBytes: MAX_DECODED_BYTES,
      textureCount: decodedTextures.size, modelCount: decodedModels.size };
  }

  global.AssetRuntime = { loadKTX2: loadKTX2, loadGLB: loadGLB, requiresKTX2: requiresKTX2, decodeAudio: decodeAudio, clearDecodedAudio: clearDecodedAudio, getAudioCacheStats: getAudioCacheStats,
    disposeTexture: disposeTexture, disposeObject3D: disposeObject3D, releaseZone: releaseZone, getStats: getStats, capTextureMipLevel: capTextureMipLevel };
}(window));
