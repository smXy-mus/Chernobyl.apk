(function (global) {
  "use strict";
  var ktxLoaderPromise = null, gltfLoaderPromise = null;

  function loadKTX2(id, renderer) {
    if (!renderer) return Promise.reject(new Error("WebGLRenderer нужен для определения поддерживаемого сжатия."));
    if (!ktxLoaderPromise) {
      ktxLoaderPromise = import("../lib/three/addons/loaders/KTX2Loader.js").then(function (module) {
        var loader = new module.KTX2Loader();
        loader.setTranscoderPath("lib/three/addons/libs/basis/");
        loader.setWorkerLimit(1);
        loader.detectSupport(renderer);
        return loader;
      }).catch(function (e) { ktxLoaderPromise = null; throw e; });
    }
    return Promise.all([ktxLoaderPromise, global.AssetManager.get(id)]).then(function (parts) {
      return new Promise(function (resolve, reject) {
        try { parts[0].parse(parts[1], resolve, reject); } catch (e) { reject(e); }
      });
    });
  }

  function loadGLB(id, options) {
    options = options || {};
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
    return Promise.all([gltfLoaderPromise, global.AssetManager.get(id)]).then(function (parts) {
      return new Promise(function (resolve, reject) {
        try { parts[0].loader.parse(parts[1], options.resourcePath || "", resolve, reject); }
        catch (e) { reject(e); }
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

  global.AssetRuntime = { loadKTX2: loadKTX2, loadGLB: loadGLB, decodeAudio: decodeAudio, disposeObject3D: disposeObject3D };
}(window));
