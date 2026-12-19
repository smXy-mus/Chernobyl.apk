(function () {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const bootScreen = document.getElementById("boot-screen");
  const bootStatus = document.getElementById("boot-status");
  const errorScreen = document.getElementById("error-screen");
  const errorMessage = document.getElementById("error-message");
  const hud = document.getElementById("hud");

  let renderer = null;
  let scene = null;
  let camera = null;
  let animationFrame = 0;
  let running = true;
  let lastFrameTime = 0;

  const QUALITY = {
    width: 640,
    height: 360,
    maxPixelRatio: 1
  };

  function showError(message) {
    bootScreen.classList.add("hidden");
    errorMessage.textContent = message;
    errorScreen.classList.remove("hidden");
  }

  function createScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x171b18);
    scene.fog = new THREE.FogExp2(0x171b18, 0.035);

    camera = new THREE.PerspectiveCamera(72, QUALITY.width / QUALITY.height, 0.1, 90);
    camera.position.set(0, 1.65, 5);

    const ambient = new THREE.HemisphereLight(0x777d76, 0x242821, 1.05);
    scene.add(ambient);

    const groundGeometry = new THREE.PlaneGeometry(120, 120, 1, 1);
    const groundMaterial = new THREE.MeshLambertMaterial({ color: 0x343a31 });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0;
    scene.add(ground);

    const buildingGeometry = new THREE.BoxGeometry(3.2, 4.5, 3.2);
    const buildingMaterial = new THREE.MeshLambertMaterial({ color: 0x454941 });
    const building = new THREE.Mesh(buildingGeometry, buildingMaterial);
    building.position.set(0, 2.25, -9);
    scene.add(building);

    const sideBuilding = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 3.2, 2.4),
      new THREE.MeshLambertMaterial({ color: 0x343a34 })
    );
    sideBuilding.position.set(-5, 1.6, -13);
    scene.add(sideBuilding);
  }

  function resizeRenderer() {
    if (!renderer) return;
    const width = Math.max(1, Math.floor(QUALITY.width));
    const height = Math.max(1, Math.floor(QUALITY.height));
    renderer.setPixelRatio(QUALITY.maxPixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function frame(time) {
    if (!running || !renderer) return;
    animationFrame = requestAnimationFrame(frame);

    if (time - lastFrameTime < 30) return;
    lastFrameTime = time;

    renderer.render(scene, camera);
  }

  function start() {
    if (!window.THREE) {
      showError("Локальная библиотека Three.js не загружена.");
      return;
    }

    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: false,
        alpha: false,
        depth: true,
        stencil: false,
        powerPreference: "low-power",
        preserveDrawingBuffer: false
      });

      renderer.setPixelRatio(1);
      renderer.setSize(QUALITY.width, QUALITY.height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping;

      createScene();
      resizeRenderer();

      bootStatus.textContent = "ГРАФИЧЕСКИЙ ДВИЖОК ГОТОВ";
      window.setTimeout(function () {
        bootScreen.classList.add("hidden");
        hud.classList.remove("hidden");
      }, 700);

      animationFrame = requestAnimationFrame(frame);
    } catch (error) {
      showError("Не удалось создать WebGL-сцену: " + error.message);
    }
  }

  function pause() {
    running = false;
    cancelAnimationFrame(animationFrame);
  }

  function resume() {
    if (running) return;
    running = true;
    lastFrameTime = 0;
    animationFrame = requestAnimationFrame(frame);
  }

  window.ChernobylGame = {
    pause: pause,
    resume: resume
  };

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) pause();
    else resume();
  });

  start();
}());
