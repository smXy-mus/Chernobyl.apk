import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as THREE from "../app/src/main/assets/lib/three.module.js";

function makeMinimalGLB() {
  const json = {
    asset: { version: "2.0", generator: "CHERNOBYL_FP lifecycle regression" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: "shared-zone-model" }]
  };
  const encoded = new TextEncoder().encode(JSON.stringify(json));
  const jsonLength = Math.ceil(encoded.length / 4) * 4;
  const totalLength = 12 + 8 + jsonLength;
  const bytes = new Uint8Array(totalLength);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLength, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, 0x4e4f534a, true);
  bytes.fill(0x20, 20);
  bytes.set(encoded, 20);
  return bytes.buffer;
}

const glb = makeMinimalGLB();
const assetGets = [];
const retainedAssetZones = [];
globalThis.window = {
  THREE,
  AssetManager: {
    get: async (id, zone) => { assetGets.push({ id, zone }); return glb.slice(0); },
    retainZoneAsset: (id, zone) => { retainedAssetZones.push({ id, zone }); }
  }
};
await import("../app/src/main/assets/game/asset-runtime.js");
const runtime = window.AssetRuntime;

// A cached decode must acquire a reference for each zone that uses its shared scene.
const sequentialA = await runtime.loadGLB("sequential-shared.glb", { zone: "zone-a" });
const sequentialB = await runtime.loadGLB("sequential-shared.glb", { zone: "zone-b" });
assert.strictEqual(sequentialA, sequentialB, "the same GLB should be decoded only once");
assert.deepEqual(assetGets[0], { id: "sequential-shared.glb", zone: "zone-a" },
  "the initial GLB fetch must register its requesting zone with the binary cache");
assert.ok(retainedAssetZones.some(item => item.id === "sequential-shared.glb" && item.zone === "zone-b"),
  "a decoded-model cache hit must retain the binary cache for the second zone");
runtime.releaseZone("zone-a");
assert.equal(runtime.getStats().modelCount, 1,
  "releasing the first zone must retain a model still referenced by the second zone");
runtime.releaseZone("zone-b");
assert.equal(runtime.getStats().modelCount, 0,
  "the decoded model must be disposed after its final zone releases it");

// Two zones joining one in-flight decode must both be registered. If the first zone
// exits before parsing completes, the second zone must still receive a live model.
const pendingA = runtime.loadGLB("concurrent-shared.glb", { zone: "zone-c" });
const pendingB = runtime.loadGLB("concurrent-shared.glb", { zone: "zone-d" });
runtime.releaseZone("zone-c");
const [concurrentA, concurrentB] = await Promise.all([pendingA, pendingB]);
assert.strictEqual(concurrentA, concurrentB, "concurrent zones should share one GLB decode");
assert.ok(assetGets.some(item => item.id === "concurrent-shared.glb" && item.zone === "zone-c"),
  "the initial in-flight GLB fetch must register its zone with the binary cache");
assert.ok(retainedAssetZones.some(item => item.id === "concurrent-shared.glb" && item.zone === "zone-d"),
  "a zone joining an in-flight GLB decode must retain the binary cache");
assert.equal(runtime.getStats().modelCount, 1,
  "an in-flight decode must survive when at least one requesting zone remains active");
runtime.releaseZone("zone-d");
assert.equal(runtime.getStats().modelCount, 0,
  "in-flight shared model must be released after the last requesting zone exits");

console.log("Asset runtime shared-model zone lifecycle: PASS");
