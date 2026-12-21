import assert from "node:assert/strict";
import * as THREE from "../app/src/main/assets/lib/three.module.js";

globalThis.ProgressEvent = class ProgressEvent extends Event {
  constructor(type, init = {}) {
    super(type);
    this.lengthComputable = init.lengthComputable === true;
    this.loaded = Number(init.loaded) || 0;
    this.total = Number(init.total) || 0;
  }
};

// POSITION and NORMAL share one interleaved GPU buffer (24-byte stride).
// The runtime must count the backing InterleavedBuffer array once, not zero
// bytes for InterleavedBufferAttribute.array (which is intentionally undefined).
const interleaved = new Float32Array([
  0, 0, 0, 0, 0, 1,
  1, 0, 0, 0, 0, 1,
  0, 1, 0, 0, 0, 1
]);
const indices = new Uint16Array([0, 1, 2]);
const morphPositions = new Float32Array([0, 0, 0, 0, 0, 0.25, 0, 0, 0]);
const morphOffset = interleaved.byteLength + indices.byteLength + 2; // preserve glTF's 4-byte accessor alignment
const binary = new Uint8Array(morphOffset + morphPositions.byteLength);
binary.set(new Uint8Array(interleaved.buffer), 0);
binary.set(new Uint8Array(indices.buffer), interleaved.byteLength);
binary.set(new Uint8Array(morphPositions.buffer), morphOffset);
const document = {
  asset: { version: "2.0", generator: "CHERNOBYL asset-runtime ownership smoke test" },
  buffers: [{
    byteLength: binary.byteLength,
    uri: "data:application/octet-stream;base64," + Buffer.from(binary).toString("base64")
  }],
  bufferViews: [
    { buffer: 0, byteOffset: 0, byteLength: interleaved.byteLength, byteStride: 24, target: 34962 },
    { buffer: 0, byteOffset: interleaved.byteLength, byteLength: indices.byteLength, target: 34963 },
    { buffer: 0, byteOffset: morphOffset, byteLength: morphPositions.byteLength, target: 34962 }
  ],
  accessors: [
    { bufferView: 0, byteOffset: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [1, 1, 0] },
    { bufferView: 0, byteOffset: 12, componentType: 5126, count: 3, type: "VEC3" },
    { bufferView: 1, componentType: 5123, count: 3, type: "SCALAR" },
    { bufferView: 2, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [0, 0.25, 0] }
  ],
  meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, targets: [{ POSITION: 3 }] }] }],
  nodes: [{ mesh: 0, name: "ownership-test-triangle" }],
  scenes: [{ nodes: [0] }],
  scene: 0
};
const modelBytes = new TextEncoder().encode(JSON.stringify(document)).buffer;

let concurrentStarted;
let releaseConcurrent;
const concurrentGate = new Promise(resolve => { releaseConcurrent = resolve; });
const concurrentRequestStarted = new Promise(resolve => { concurrentStarted = resolve; });
let concurrentRequests = 0;
let abandonedStarted;
let releaseAbandoned;
const abandonedGate = new Promise(resolve => { releaseAbandoned = resolve; });
const abandonedRequestStarted = new Promise(resolve => { abandonedStarted = resolve; });

globalThis.THREE = THREE;
globalThis.window = {
  THREE,
  AssetManager: {
    get(id) {
      if (id === "concurrent-model") {
        concurrentRequests++;
        concurrentStarted();
        return concurrentGate;
      }
      if (id === "abandoned-model") {
        abandonedStarted();
        return abandonedGate;
      }
      return Promise.resolve(modelBytes);
    }
  }
};
await import("../app/src/main/assets/game/asset-runtime.js");
const runtime = window.AssetRuntime;
assert.ok(runtime, "AssetRuntime did not register on window");

function meshGeometry(gltf) {
  let geometry = null;
  gltf.scene.traverse(node => { if (node.isMesh) geometry = node.geometry; });
  assert.ok(geometry, "synthetic GLTF did not produce a mesh geometry");
  return geometry;
}
function meshMaterial(gltf) {
  let material = null;
  gltf.scene.traverse(node => { if (node.isMesh) material = node.material; });
  assert.ok(material, "synthetic GLTF did not produce a mesh material");
  return material;
}

// Cached model reuse must return a separate scene clone while keeping shared GPU
// resources alive until the final zone releases its ownership.
const zoneA = await runtime.loadGLB("shared-model", { zone: "zone-a" });
const zoneB = await runtime.loadGLB("shared-model", { zone: "zone-b" });
assert.notEqual(zoneA.scene, zoneB.scene, "each zone must receive its own scene graph");
const sharedGeometry = meshGeometry(zoneA);
assert.equal(meshGeometry(zoneB), sharedGeometry, "scene clones should share decoded geometry");
const sharedMaterial = meshMaterial(zoneA);
assert.equal(meshMaterial(zoneB), sharedMaterial, "scene clones should share decoded material");
let sharedGeometryDisposals = 0, sharedMaterialDisposals = 0;
sharedGeometry.addEventListener("dispose", () => { sharedGeometryDisposals++; });
sharedMaterial.addEventListener("dispose", () => { sharedMaterialDisposals++; });
assert.equal(runtime.getStats().modelCount, 1, "decoded model should be cached once");
assert.equal(runtime.getStats().decodedBytes, interleaved.byteLength + indices.byteLength + morphPositions.byteLength, "interleaved vertex, index and morph-target buffers must all be counted exactly once");
runtime.releaseZone("zone-a");
assert.equal(sharedGeometryDisposals, 0, "releasing one zone disposed geometry still used by another zone");
assert.equal(sharedMaterialDisposals, 0, "releasing one zone disposed material still used by another zone");
assert.equal(runtime.getStats().modelCount, 1, "model cache was evicted before its final zone released it");
runtime.releaseZone("zone-b");
assert.equal(sharedGeometryDisposals, 1, "final zone release must dispose shared geometry exactly once");
assert.equal(sharedMaterialDisposals, 1, "final zone release must dispose shared material exactly once");
assert.equal(runtime.getStats().modelCount, 0, "final zone release must evict the decoded model");
assert.equal(runtime.getStats().decodedBytes, 0, "final zone release must return the full interleaved and morph model byte estimate");

// Cached resources must still reject a result if their requesting zone is
// released synchronously before the Promise continuation receives the clone.
await runtime.loadGLB("cached-stale-model", { zone: "cached-seed-zone" });
const cachedStaleRequest = runtime.loadGLB("cached-stale-model", { zone: "cached-stale-zone" });
runtime.releaseZone("cached-stale-zone");
await assert.rejects(cachedStaleRequest, /Зона выгружена во время декодирования модели/);
assert.equal(runtime.getStats().modelCount, 1, "rejecting a stale cached request must preserve the still-owned model");
runtime.releaseZone("cached-seed-zone");
assert.equal(runtime.getStats().modelCount, 0, "cached model should be evicted after its final owner releases it");

// Concurrent requests from two zones must share one decode, but return separate
// scene graphs and retain the decoded resources for the surviving zone.
const pendingA = runtime.loadGLB("concurrent-model", { zone: "concurrent-a" });
await concurrentRequestStarted;
const pendingB = runtime.loadGLB("concurrent-model", { zone: "concurrent-b" });
runtime.releaseZone("concurrent-a");
releaseConcurrent(modelBytes);
const [resultA, resultB] = await Promise.allSettled([pendingA, pendingB]);
assert.equal(concurrentRequests, 1, "concurrent zone requests decoded the same GLB more than once");
assert.equal(resultA.status, "rejected", "a zone released during decode must not receive a stale model");
assert.equal(resultB.status, "fulfilled", "the still-active zone must receive the decoded model");
const concurrentGeometry = meshGeometry(resultB.value);
const concurrentMaterial = meshMaterial(resultB.value);
let concurrentGeometryDisposals = 0, concurrentMaterialDisposals = 0;
concurrentGeometry.addEventListener("dispose", () => { concurrentGeometryDisposals++; });
concurrentMaterial.addEventListener("dispose", () => { concurrentMaterialDisposals++; });
runtime.releaseZone("concurrent-b");
assert.equal(concurrentGeometryDisposals, 1, "surviving concurrent zone did not release its model geometry");
assert.equal(concurrentMaterialDisposals, 1, "surviving concurrent zone did not release its model material");
assert.equal(runtime.getStats().modelCount, 0, "concurrent model cache leaked after all owners released it");

// If every requesting zone leaves while decoding is in flight, the decoded model
// must be discarded instead of entering the cache without an owner.
const beforeAbandoned = runtime.getStats().decodedBytes;
const abandoned = runtime.loadGLB("abandoned-model", { zone: "abandoned-zone" });
await abandonedRequestStarted;
runtime.releaseZone("abandoned-zone");
releaseAbandoned(modelBytes);
await assert.rejects(abandoned, /Все зоны покинули ресурс во время декодирования модели/);
assert.equal(runtime.getStats().modelCount, 0, "ownerless in-flight model was retained in the cache");
assert.equal(runtime.getStats().decodedBytes, beforeAbandoned, "ownerless in-flight model leaked decoded memory");

// A single scene may intentionally reuse one geometry, material and texture
// across many meshes. Disposal must release each GPU resource exactly once.
const disposalParent = new THREE.Group();
const disposalRoot = new THREE.Group();
const disposalGeometry = new THREE.BufferGeometry();
disposalGeometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
const disposalTexture = new THREE.Texture();
const disposalMaterial = new THREE.MeshBasicMaterial({ map: disposalTexture });
const disposalMaterialB = new THREE.MeshBasicMaterial({ map: disposalTexture });
disposalRoot.add(new THREE.Mesh(disposalGeometry, disposalMaterial));
disposalRoot.add(new THREE.Mesh(disposalGeometry, [disposalMaterial, disposalMaterialB]));
disposalParent.add(disposalRoot);
let geometryDisposeCount = 0, materialDisposeCount = 0, materialBDisposeCount = 0, textureDisposeCount = 0;
disposalGeometry.addEventListener("dispose", () => { geometryDisposeCount++; });
disposalMaterial.addEventListener("dispose", () => { materialDisposeCount++; });
disposalMaterialB.addEventListener("dispose", () => { materialBDisposeCount++; });
disposalTexture.addEventListener("dispose", () => { textureDisposeCount++; });
runtime.disposeObject3D(disposalRoot);
assert.equal(disposalRoot.parent, null, "disposing a scene root must detach it from its parent");
assert.equal(geometryDisposeCount, 1, "shared geometry must be disposed once per scene");
assert.equal(materialDisposeCount, 1, "first material must be disposed once per scene");
assert.equal(materialBDisposeCount, 1, "second material must be disposed once per scene");
assert.equal(textureDisposeCount, 1, "texture shared by distinct materials must be disposed once per scene");

console.log("AssetRuntime shared GLTF ownership, cached and in-flight stale-request cancellation, interleaved/morph memory accounting, final-owner disposal and deduplicated scene disposal: PASS");
