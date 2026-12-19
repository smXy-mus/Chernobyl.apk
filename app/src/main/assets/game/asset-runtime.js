(function (global) {
  "use strict";
  var ktxLoaderPromise = null, gltfLoaderPromise = null;

  function getKTX2Loader(renderer) {
    if (!renderer) return Promise.reject(new Error("WebGLRenderer нужен для определения поддерживаемого сжатия."));
    if (!ktxLoaderPromise) {
      ktxLoaderPromise = import("../lib/three/addons/loaders/KTX2Loader.js").then(function (module) {
        var astc = renderer.extensions.has("WEBGL_compressed_texture_astc");
        var etc2 = renderer.extensions.has("WEBGL_compressed_texture_etc");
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

  function decodeFailure(kind, cause) {
    var message = cause && cause.message ? cause.message : String(cause);
    if (/memory|allocation|out of memory|context lost/i.test(message))
      return new Error("Не хватает RAM или видеопамяти для " + kind + ". Выгрузите прошлую зону через disposeObject3D/releaseZone и повторите загрузку.");
    return cause instanceof Error ? cause : new Error(message);
  }

  function loadKTX2(id, renderer) {
    return Promise.all([getKTX2Loader(renderer), global.AssetManager.get(id)]).then(function (parts) {
      var objectUrl = URL.createObjectURL(new Blob([parts[1]], { type: "image/ktx2" }));
      return parts[0].loadAsync(objectUrl).then(function (texture) {
        URL.revokeObjectURL(objectUrl);
        return texture;
      }, function (e) {
        URL.revokeObjectURL(objectUrl);
        throw decodeFailure("KTX2-текстуры", e);
      });
    }).catch(function (e) { throw decodeFailure("KTX2-текстуры", e); });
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
    var ktxPromise = options.renderer ? getKTX2Loader(options.renderer) : Promise.resolve(null);
    return Promise.all([gltfLoaderPromise, ktxPromise, global.AssetManager.get(id)]).then(function (parts) {
      if (parts[1]) parts[0].loader.setKTX2Loader(parts[1]);
      return new Promise(function (resolve, reject) {
        try { parts[0].loader.parse(parts[2], options.resourcePath || "", resolve, reject); }
        catch (e) { reject(e); }
      });
    }).catch(function (e) { throw decodeFailure("3D-модели", e); });
  }

  function decodeAudio(id, audioContext) {
    if (!audioContext || typeof audioContext.decodeAudioData !== "function")
      return Promise.reject(new Error("AudioContext недоступен."));
    return global.AssetManager.get(id).then(function (bytes) {
      return audioContext.decodeAudioData(bytes.slice(0));
    });
  }

  function disposeTexture(texture) {
    if (texture && typeof texture.dispose === "function") texture.dispose();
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

  global.AssetRuntime = { loadKTX2: loadKTX2, loadGLB: loadGLB, decodeAudio: decodeAudio,
    disposeTexture: disposeTexture, disposeObject3D: disposeObject3D };
}(window));
