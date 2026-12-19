(function (global) {
  "use strict";

  function missing(name) {
    var e = new Error(name + " не подключён локально. Добавьте совместимый Three.js loader и его decoder в APK.");
    e.code = "LOADER_MISSING";
    return e;
  }

  function loadKTX2(id, loader) {
    if (!loader || typeof loader.parse !== "function") return Promise.reject(missing("KTX2Loader/Basis"));
    return global.AssetManager.get(id).then(function (bytes) {
      return new Promise(function (resolve, reject) {
        try { loader.parse(bytes, resolve, reject); } catch (e) { reject(e); }
      });
    });
  }

  function loadGLB(id, loader) {
    if (!loader || typeof loader.parse !== "function") return Promise.reject(missing("GLTFLoader"));
    return global.AssetManager.get(id).then(function (bytes) {
      return new Promise(function (resolve, reject) {
        try { loader.parse(bytes, "", resolve, reject); } catch (e) { reject(e); }
      });
    });
  }

  function decodeAudio(id, audioContext) {
    if (!audioContext || typeof audioContext.decodeAudioData !== "function")
      return Promise.reject(new Error("AudioContext недоступен."));
    return global.AssetManager.get(id).then(function (bytes) {
      return audioContext.decodeAudioData(bytes.slice(0));
    });
  }

  function disposeObject3D(root) {
    if (!root || typeof root.traverse !== "function") return;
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

  global.AssetRuntime = {
    loadKTX2: loadKTX2,
    loadGLB: loadGLB,
    decodeAudio: decodeAudio,
    disposeObject3D: disposeObject3D
  };
}(window));
