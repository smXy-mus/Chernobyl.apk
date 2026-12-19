import * as THREE from "../lib/three.module.js";
window.THREE = THREE;

(function () {
  "use strict";
  const canvas = document.getElementById("game-canvas");
  const boot = document.getElementById("boot");
  const status = document.getElementById("boot-status");
  const errorPanel = document.getElementById("error");
  const errorMessage = document.getElementById("error-message");
  const joystick = document.getElementById("joystick");
  const stick = document.getElementById("stick");
  const mainMenu = document.getElementById("main-menu");
  const assetStatus = document.getElementById("asset-status");
  const assetDetail = document.getElementById("asset-detail");
  const assetEstimate = document.getElementById("asset-estimate");
  const assetBytesBar = document.getElementById("asset-bytes-bar");
  const assetFilesBar = document.getElementById("asset-files-bar");
  const assetFiles = document.getElementById("asset-files");
  const assetEta = document.getElementById("asset-eta");
  const retryAssets = document.getElementById("retry-assets");
  const startGame = document.getElementById("start-game");
  const simulateOffline = document.getElementById("simulate-offline");
  const clearAssetCache = document.getElementById("clear-asset-cache");

  // Fixed internal framebuffer, CSS-stretched to viewport.
  const QUALITY = Object.freeze({
    width: 640, height: 360, maxPixelRatio: 1,
    maxDynamicShadowLights: 1, maxStaticLights: 6,
    maxDrawCalls: 180, lodDistances: [12, 28, 55],
    antialias: false, shadowsEnabled: false
  });

  let renderer, scene, camera, cubeLod;
  let raf = 0, active = true, lastFrame = 0;
  let moveX = 0, moveY = 0, pointerId = null, yaw = 0;

  function fail(message) {
    boot.classList.add("hidden");
    errorMessage.textContent = message;
    errorPanel.classList.remove("hidden");
  }

  function webgl2Available() {
    try {
      const probe = document.createElement("canvas");
      const gl = probe.getContext("webgl2", { alpha: false, antialias: false });
      if (gl) {
        const ext = gl.getExtension("WEBGL_lose_context");
        if (ext) ext.loseContext();
      }
      return !!gl;
    } catch (_) { return false; }
  }

  function buildWorld() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x171b18);
    scene.fog = new THREE.FogExp2(0x171b18, 0.035);
    camera = new THREE.PerspectiveCamera(70, QUALITY.width / QUALITY.height, 0.1, 70);
    camera.position.set(0, 2, 7);

    // One static ambient source. Low profile uses no shadow maps.
    scene.add(new THREE.HemisphereLight(0x8a9085, 0x292d26, 1.15));
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(100, 100),
      new THREE.MeshLambertMaterial({ color: 0x353b32 }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // Real distance-based LOD from the first scene object. Only one level is
    // rendered at a time; production assets should use progressively cheaper meshes.
    cubeLod = new THREE.LOD();
    const lodMaterial = new THREE.MeshLambertMaterial({ color: 0x62685d });
    const high = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2, 2, 2, 2), lodMaterial);
    const medium = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), lodMaterial);
    const low = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), lodMaterial);
    const impostor = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), lodMaterial);
    cubeLod.addLevel(high, 0);
    cubeLod.addLevel(medium, QUALITY.lodDistances[0]);
    cubeLod.addLevel(low, QUALITY.lodDistances[1]);
    cubeLod.addLevel(impostor, QUALITY.lodDistances[2]);
    cubeLod.position.set(0, 1, -5);
    scene.add(cubeLod);

    renderer = new THREE.WebGLRenderer({
      canvas, antialias: QUALITY.antialias, alpha: false, depth: true,
      stencil: false, powerPreference: "low-power", preserveDrawingBuffer: false
    });
    renderer.setPixelRatio(QUALITY.maxPixelRatio);
    renderer.setSize(QUALITY.width, QUALITY.height, false);
    renderer.shadowMap.enabled = QUALITY.shadowsEnabled;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.info.autoReset = true;
  }

  function updateJoystick(event) {
    const rect = joystick.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const max = rect.width * 0.34;
    const length = Math.max(1, Math.hypot(dx, dy));
    const scale = Math.min(1, max / length);
    const x = dx * scale, y = dy * scale;
    stick.style.transform = "translate(" + x + "px," + y + "px)";
    moveX = x / max; moveY = y / max;
  }
  function resetJoystick() {
    pointerId = null; moveX = 0; moveY = 0;
    stick.style.transform = "translate(0,0)";
  }
  joystick.addEventListener("pointerdown", function (e) {
    pointerId = e.pointerId; joystick.setPointerCapture(pointerId); updateJoystick(e);
  });
  joystick.addEventListener("pointermove", function (e) {
    if (e.pointerId === pointerId) updateJoystick(e);
  });
  joystick.addEventListener("pointerup", resetJoystick);
  joystick.addEventListener("pointercancel", resetJoystick);
  joystick.addEventListener("lostpointercapture", resetJoystick);

  function frame(time) {
    if (!active || !renderer) return;
    raf = requestAnimationFrame(frame);
    if (time - lastFrame < 33) return;
    const dt = lastFrame ? Math.min((time - lastFrame) / 1000, 0.05) : 0;
    lastFrame = time;
    yaw -= moveX * dt * 1.5;
    camera.rotation.y = yaw;
    camera.position.x += Math.sin(yaw) * (-moveY) * dt * 2;
    camera.position.z += Math.cos(yaw) * (-moveY) * dt * 2;
    cubeLod.rotation.y += dt * 0.18;
    renderer.render(scene, camera);
    if (renderer.info.render.calls > QUALITY.maxDrawCalls)
      console.warn("Draw-call budget exceeded:", renderer.info.render.calls);
  }


  function formatBytes(value) {
    if (!value) return "0 Б";
    if (value < 1024) return value + " Б";
    if (value < 1024 * 1024) return (value / 1024).toFixed(1) + " КБ";
    return (value / (1024 * 1024)).toFixed(1) + " МБ";
  }
  function showAssetProgress(p) {
    assetBytesBar.style.width = p.bytesPercent.toFixed(1) + "%";
    assetFilesBar.style.width = p.filesPercent.toFixed(1) + "%";
    assetFiles.textContent = "Файлы: " + p.completedFiles + " / " + p.totalFiles;
    assetEta.textContent = p.etaSeconds == null ? "ETA: —" : "ETA: " + p.etaSeconds + " с";
    assetDetail.textContent = p.warning || (formatBytes(p.loadedBytes) + " / " + formatBytes(p.totalBytes) + " · " + (p.active ? "загрузка…" : "проверка кэша"));
  }
  function setupAssetLoading() {
    if (!window.AssetManager) {
      assetStatus.textContent = "Модуль ресурсов не найден.";
      assetDetail.textContent = "Проверьте game/asset-manager.js.";
      retryAssets.classList.remove("hidden");
      return;
    }
    simulateOffline.addEventListener("change", function () {
      AssetManager.setSimulateOffline(simulateOffline.checked);
      assetDetail.textContent = simulateOffline.checked ? "Офлайн-режим включён для проверки. Новые загрузки из сети запрещены." : "Симуляция офлайна выключена. Сеть снова разрешена.";
    });
    startGame.addEventListener("click", function () { mainMenu.classList.add("hidden"); });
    retryAssets.addEventListener("click", function () { retryAssets.classList.add("hidden"); runAssetInit(); });
    clearAssetCache.addEventListener("click", function () {
      clearAssetCache.disabled = true;
      AssetManager.clearCache().then(function () {
        assetStatus.textContent = "КЭШ ОЧИЩЕН";
        assetDetail.textContent = "Постоянные и оперативные копии удалены.";
        return runAssetInit();
      }).catch(function (e) {
        assetDetail.textContent = e.message || "Не удалось очистить кэш.";
      }).then(function () { clearAssetCache.disabled = false; });
    });
    runAssetInit();
  }
  function runAssetInit() {
    assetStatus.textContent = "ПОДГОТОВКА РЕСУРСОВ…";
    const plannedBytes = AssetManager.estimateBytes();
    assetEstimate.textContent = "Оценка ресурсов для кэширования: " + formatBytes(plannedBytes)
      + (plannedBytes > 250 * 1024 * 1024 ? " · ВНИМАНИЕ: больше 250 МБ" : "");
    assetEstimate.classList.toggle("warning", plannedBytes > 250 * 1024 * 1024);
    startGame.disabled = true;
    retryAssets.classList.add("hidden");
    AssetManager.init({ onProgress: showAssetProgress }).then(function () {
      const p = AssetManager.getProgress();
      showAssetProgress(p);
      if (p.errors.length) {
        const firstError = p.errors[0];
        assetStatus.textContent = (firstError.code === "OFFLINE_MISS" || firstError.code === "NETWORK" || !navigator.onLine)
          ? "Нужен интернет для первой загрузки" : "Ошибка подготовки ресурсов";
        assetDetail.textContent = firstError.message + " Уже загруженные файлы сохранены.";
        retryAssets.classList.remove("hidden");
        return;
      }
      const persistentCache = AssetManager.getStorageMode() !== "memory";
      assetStatus.textContent = p.totalFiles === 0
        ? "ЯДРО ГОТОВО · 0 ОБЯЗАТЕЛЬНЫХ ЗАГРУЗОК"
        : (persistentCache ? "РЕСУРСЫ ГОТОВЫ · ОФЛАЙН ДОСТУПЕН" : "РЕСУРСЫ ГОТОВЫ · ДО ЗАКРЫТИЯ ПРИЛОЖЕНИЯ");
      if (p.totalFiles === 0)
        assetDetail.textContent = "Исходные ZIP из Части 2 не являются игровыми файлами. Проверенные KTX2/GLB/OGG добавляются через runtime-assets.json.";
      if (!persistentCache) assetDetail.textContent = p.warning || "Постоянное хранилище недоступно: после закрытия приложения ресурсы придётся загрузить снова.";
      else if (p.warning) assetDetail.textContent = p.warning;
      startGame.disabled = false;
    }).catch(function (e) {
      assetStatus.textContent = (e.code === "OFFLINE_MISS" || e.code === "NETWORK" || !navigator.onLine)
        ? "Нужен интернет для первой загрузки" : "Ошибка подготовки ресурсов";
      assetDetail.textContent = e.message || "Не удалось подготовить ресурсы.";
      retryAssets.classList.remove("hidden");
    });
  }

  function start() {
    if (!window.THREE) {
      fail("Не найдена локальная Three.js. Проверьте assets/lib/three.module.js и запустите scripts/download-three-addons.sh.");
      return;
    }
    if (!webgl2Available()) {
      fail("WebGL 2 не поддерживается или отключён в Android System WebView. "
        + "Обновите Android System WebView и проверьте поддержку GPU.");
      return;
    }
    try {
      buildWorld();
      status.textContent = "СЦЕНА ЗАГРУЖЕНА";
      boot.classList.add("hidden");
      raf = requestAnimationFrame(frame);
      setupAssetLoading();
    } catch (e) {
      fail("Ошибка запуска 3D: " + (e && e.message ? e.message : String(e)));
    }
  }

  function pause() {
    active = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }
  function resume() {
    if (active) return;
    active = true; lastFrame = 0;
    raf = requestAnimationFrame(frame);
  }

  let activeAssetZone = null;
  window.GameApp = {
    onNativeReady: function () {},
    onNativePause: pause,
    onNativeResume: resume,
    onAndroidBack: function () { return false; },
    pause, resume, quality: QUALITY,
    preloadZone: function (id) {
      if (activeAssetZone && activeAssetZone !== id) {
        AssetRuntime.releaseZone(activeAssetZone);
        AssetManager.releaseZone(activeAssetZone);
      }
      activeAssetZone = id;
      return AssetManager.preloadZone(id).catch(function (e) {
        AssetRuntime.releaseZone(id);
        AssetManager.releaseZone(id);
        activeAssetZone = null;
        throw e;
      });
    },
    releaseZone: function (id) {
      AssetRuntime.releaseZone(id);
      const result = AssetManager.releaseZone(id);
      if (activeAssetZone === id) activeAssetZone = null;
      return result;
    },
    getAssetProgress: function () { return AssetManager.getProgress(); },
    getAssetMemoryStats: function () { return AssetRuntime.getStats(); }
  };
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) pause(); else resume();
  });
  start();
}());
