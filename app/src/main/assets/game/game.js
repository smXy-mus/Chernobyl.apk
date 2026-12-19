(function () {
  "use strict";
  const canvas = document.getElementById("game-canvas");
  const boot = document.getElementById("boot");
  const status = document.getElementById("boot-status");
  const errorPanel = document.getElementById("error");
  const errorMessage = document.getElementById("error-message");
  const joystick = document.getElementById("joystick");
  const stick = document.getElementById("stick");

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

  function start() {
    if (!window.THREE) {
      fail("Не найдена локальная Three.js. Проверьте assets/lib/three.min.js.");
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

  window.GameApp = {
    onNativeReady: function () {},
    onNativePause: pause,
    onNativeResume: resume,
    onAndroidBack: function () { return false; },
    pause, resume, quality: QUALITY
  };
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) pause(); else resume();
  });
  start();
}());
