import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { FixedLoop } from "../app/src/main/assets/game/engine/core/loop.js";
import { PerformanceMonitor } from "../app/src/main/assets/game/engine/core/performance.js";
const assetRuntimeSource=await readFile(new URL("../app/src/main/assets/game/asset-runtime.js",import.meta.url),"utf8");
const ktxLoadSource=assetRuntimeSource.slice(assetRuntimeSource.indexOf("function loadKTX2("),assetRuntimeSource.indexOf("function requiresKTX2("));
assert.ok((ktxLoadSource.match(/epoch\(zone\) !== startedAt/g)||[]).length>=2,"every in-flight KTX2 requester must reject after its owning zone is released");
const autotestSource=await readFile(new URL("../app/src/main/assets/game/engine/test/auto-test.js",import.meta.url),"utf8");
assert.match(autotestSource,/renderer-pixel-budget/,"in-game autotest must validate the active render target against its preset");
assert.match(autotestSource,/draw-call-budget/,"in-game autotest must report the 200 draw-call budget when a valid sample exists");
import { QUALITY_PRESETS, getRenderSize } from "../app/src/main/assets/game/engine/core/quality.js";
import { AudioMixer } from "../app/src/main/assets/game/engine/audio/audio-mixer.js";
import { Input } from "../app/src/main/assets/game/engine/input/input.js";
import * as THREE from "../app/src/main/assets/lib/three.module.js";
globalThis.window = { AssetManager: {} };
await import("../app/src/main/assets/game/asset-runtime.js");
const runtimeWindow=globalThis.window;
const requiresKTX2 = globalThis.window.AssetRuntime.requiresKTX2;
assert.equal(requiresKTX2(new TextEncoder().encode(JSON.stringify({asset:{version:"2.0"}})).buffer),false,
  "ordinary glTF JSON must not require the KTX2 transcoder");
assert.equal(requiresKTX2(new TextEncoder().encode(JSON.stringify({extensionsUsed:["KHR_texture_basisu"]})).buffer),true,
  "glTF with KHR_texture_basisu must request the KTX2 transcoder");
const glbJson = new TextEncoder().encode(JSON.stringify({extensionsRequired:["KHR_texture_basisu"]}));
const glbLength = Math.ceil(glbJson.length / 4) * 4;
const glb = new ArrayBuffer(20 + glbLength);
const glbView = new DataView(glb);
glbView.setUint32(0,0x46546c67,true); glbView.setUint32(4,2,true);
glbView.setUint32(8,glb.byteLength,true); glbView.setUint32(12,glbLength,true);
glbView.setUint32(16,0x4e4f534a,true);
new Uint8Array(glb,20,glbJson.length).set(glbJson);
assert.equal(requiresKTX2(glb),true,"GLB JSON chunk extension detection failed");

// A cached GLB can be shared by multiple streaming zones. Releasing the first
// requester must not dispose the model while another zone still owns it.
globalThis.window.THREE=THREE;
if(typeof globalThis.ProgressEvent==="undefined"){
  globalThis.ProgressEvent=class ProgressEvent extends Event {
    constructor(type,init={}){super(type);this.lengthComputable=!!init.lengthComputable;this.loaded=init.loaded||0;this.total=init.total||0;}
  };
}
const triangleBuffer=new Float32Array([0,0,0,1,0,0,0,1,0]);
const triangleBase64=Buffer.from(triangleBuffer.buffer).toString("base64");
const sharedModelJson=new TextEncoder().encode(JSON.stringify({asset:{version:"2.0"},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],accessors:[{bufferView:0,componentType:5126,count:3,type:"VEC3",min:[0,0,0],max:[1,1,0]}],bufferViews:[{buffer:0,byteLength:36}],buffers:[{byteLength:36,uri:"data:application/octet-stream;base64,"+triangleBase64}]}));
const sharedModelJsonLength=Math.ceil(sharedModelJson.length/4)*4;
const sharedModelBytes=new ArrayBuffer(20+sharedModelJsonLength);
const sharedModelView=new DataView(sharedModelBytes);
sharedModelView.setUint32(0,0x46546c67,true);sharedModelView.setUint32(4,2,true);
sharedModelView.setUint32(8,sharedModelBytes.byteLength,true);
sharedModelView.setUint32(12,sharedModelJsonLength,true);sharedModelView.setUint32(16,0x4e4f534a,true);
new Uint8Array(sharedModelBytes,20,sharedModelJsonLength).fill(0x20);
new Uint8Array(sharedModelBytes,20,sharedModelJson.length).set(sharedModelJson);
globalThis.window.AssetManager={get:async()=>sharedModelBytes.slice(0)};
const [sharedModelA,sharedModelB]=await Promise.all([
  globalThis.window.AssetRuntime.loadGLB("shared-zone-model",{zone:"shared-zone-a"}),
  globalThis.window.AssetRuntime.loadGLB("shared-zone-model",{zone:"shared-zone-b"})
]);
assert.notEqual(sharedModelA.scene,sharedModelB.scene,"concurrent zones must receive separate scene instances");
const sharedMeshA=sharedModelA.scene.getObjectByProperty("isMesh",true);
const sharedMeshB=sharedModelB.scene.getObjectByProperty("isMesh",true);
assert.ok(sharedMeshA&&sharedMeshB,"shared GLB test model did not decode its triangle mesh");
assert.equal(sharedMeshA.geometry,sharedMeshB.geometry,"zone scene clones should share immutable decoded geometry");
let sharedGeometryDisposeCount=0;
sharedMeshA.geometry.addEventListener("dispose",()=>sharedGeometryDisposeCount++);
assert.equal(globalThis.window.AssetRuntime.getStats().modelCount,1,"shared GLB was not retained after decode");
globalThis.window.AssetRuntime.releaseZone("shared-zone-a");
assert.equal(globalThis.window.AssetRuntime.getStats().modelCount,1,"releasing the first zone disposed a GLB still owned by a second zone");
assert.equal(sharedGeometryDisposeCount,0,"shared geometry was disposed while the second zone still used it");
globalThis.window.AssetRuntime.releaseZone("shared-zone-b");
assert.equal(globalThis.window.AssetRuntime.getStats().modelCount,0,"shared GLB remained cached after its final zone released it");
assert.equal(sharedGeometryDisposeCount,1,"shared geometry was not disposed exactly once after its final owner left");
const cachedModelA=await globalThis.window.AssetRuntime.loadGLB("cached-shared-model",{zone:"cached-zone-a"});
const cachedModelB=await globalThis.window.AssetRuntime.loadGLB("cached-shared-model",{zone:"cached-zone-b"});
assert.notEqual(cachedModelA.scene,cachedModelB.scene,"cached GLB lookup must clone the scene for each zone");
globalThis.window.AssetRuntime.releaseZone("cached-zone-a");
assert.equal(globalThis.window.AssetRuntime.getStats().modelCount,1,"cached model was disposed while another zone still owned it");
globalThis.window.AssetRuntime.releaseZone("cached-zone-b");
assert.equal(globalThis.window.AssetRuntime.getStats().modelCount,0,"cached model was not released after its final owner left");
let resolvePendingModel;
globalThis.window.AssetManager={get:()=>new Promise(resolve=>{resolvePendingModel=resolve;})};
const pendingModelA=globalThis.window.AssetRuntime.loadGLB("pending-shared-model",{zone:"pending-zone-a"});
globalThis.window.AssetRuntime.releaseZone("pending-zone-a");
const pendingModelB=globalThis.window.AssetRuntime.loadGLB("pending-shared-model",{zone:"pending-zone-b"});
resolvePendingModel(sharedModelBytes.slice(0));
await assert.rejects(pendingModelA,/Зона выгружена во время декодирования модели/,"released requester should not receive a stale in-flight scene");
const pendingBResult=await pendingModelB;
assert.ok(pendingBResult&&pendingBResult.scene,"remaining zone did not receive the shared in-flight GLB");
assert.equal(globalThis.window.AssetRuntime.getStats().modelCount,1,"in-flight GLB was discarded despite a second active zone");
globalThis.window.AssetRuntime.releaseZone("pending-zone-b");
assert.equal(globalThis.window.AssetRuntime.getStats().modelCount,0,"in-flight shared GLB was not released with its final zone");
let resolveAbandonedModel;
globalThis.window.AssetManager={get:()=>new Promise(resolve=>{resolveAbandonedModel=resolve;})};
const abandonedModel=globalThis.window.AssetRuntime.loadGLB("abandoned-model",{zone:"abandoned-zone"});
globalThis.window.AssetRuntime.releaseZone("abandoned-zone");
resolveAbandonedModel(sharedModelBytes.slice(0));
await assert.rejects(abandonedModel,/Все зоны покинули ресурс во время декодирования модели/,"model with no remaining zone owners should be discarded");
assert.equal(globalThis.window.AssetRuntime.getStats().modelCount,0,"orphaned in-flight GLB was retained without an owner");
globalThis.window.AssetManager={};
console.log("Shared GLB ownership across streaming zones: PASS");
const engine = await import("../app/src/main/assets/game/engine/index.js");
assert.ok(engine.GameEngine, "GameEngine export missing");
for (const id of ["low", "medium", "high"]) {
  const size = getRenderSize(1920, 1080, id, 2);
  assert.ok(size.width > 0 && size.height > 0, id + " produced an empty framebuffer");
  assert.ok(size.width * size.height <= QUALITY_PRESETS[id].maxPixels, id + " exceeded pixel budget");
}
assert.equal(QUALITY_PRESETS.low.maxPixels, 921600);
assert.equal(QUALITY_PRESETS.low.maxWidth, 1280);
assert.equal(QUALITY_PRESETS.low.maxHeight, 720);
assert.equal(QUALITY_PRESETS.medium.maxPixels, 921600);
assert.equal(QUALITY_PRESETS.medium.maxWidth, 1280);
assert.equal(QUALITY_PRESETS.medium.maxHeight, 720);
assert.equal(QUALITY_PRESETS.high.maxPixels, 2073600);
assert.equal(QUALITY_PRESETS.high.maxWidth, 1920);
assert.equal(QUALITY_PRESETS.high.maxHeight, 1080);
const expected = { low:[1280,720], medium:[1280,720], high:[1920,1080] };
for (const [id, dimensions] of Object.entries(expected)) {
  const size = getRenderSize(1920,1080,id,2);
  assert.deepEqual([size.width,size.height],dimensions,id+" render target does not match the approved resolution");
}
const worldSource = await readFile(new URL("../app/src/main/assets/game/engine/world/world.js", import.meta.url), "utf8");
assert.match(worldSource, /lodUpdateInterval\s*=\s*\.15/, "world LOD should be throttled to a bounded update cadence");
assert.match(worldSource, /shadowUpdateInterval\s*=\s*\.05/, "shadow camera tracking should remain responsive at 20 Hz");
assert.match(worldSource, /lodUpdateTimer\s*>=\s*this\.lodUpdateInterval/, "LOD timer must gate per-frame scene traversal");
assert.match(worldSource, /shadowUpdateTimer\s*>=\s*this\.shadowUpdateInterval/, "shadow timer must gate shadow-camera updates");
assert.match(worldSource, /distanceToSquared\(cameraPosition\)/, "LOD distance checks should avoid square-root calculations");
assert.match(worldSource, /distance<nearestMissingDistance/, "streaming should select the closest missing district first");
assert.match(worldSource, /Load the closest missing district first/, "streaming must document its single-flight memory policy");
console.log("Engine module graph, KTX2 extension detection and quality pixel budgets: PASS");
globalThis.requestAnimationFrame = () => 1;
globalThis.cancelAnimationFrame = () => {};
let updateCount = 0, renderCount = 0;
const pacedLoop = new FixedLoop({
  hz: 60,
  renderHz: 30,
  update: () => updateCount++,
  render: () => renderCount++
});
pacedLoop.start();
for (const timestamp of [1, 17, 34, 50, 67, 84, 101]) pacedLoop.frame(timestamp);
pacedLoop.stop();
assert.equal(renderCount, 3, "30 Hz render pacing should render three times across the 100 ms sample");
assert.equal(updateCount, 6, "render pacing must preserve the fixed 60 Hz simulation updates");
let zeroTimestampRenderCount=0;
const zeroTimestampLoop=new FixedLoop({hz:60,renderHz:30,update:()=>{},render:()=>zeroTimestampRenderCount++});
zeroTimestampLoop.start();
zeroTimestampLoop.frame(0);
zeroTimestampLoop.frame(17);
assert.equal(zeroTimestampRenderCount,1,"zero-based RAF timestamps must not bypass the 30 Hz render interval");
zeroTimestampLoop.frame(34);
assert.equal(zeroTimestampRenderCount,2,"zero-based RAF timestamps must resume rendering at the configured interval");
zeroTimestampLoop.stop();
let cancelledRafId=null;
globalThis.requestAnimationFrame=()=>0;
globalThis.cancelAnimationFrame=id=>{cancelledRafId=id;};
const zeroRafIdLoop=new FixedLoop({update:()=>{},render:()=>{}});
zeroRafIdLoop.start();zeroRafIdLoop.stop();
assert.equal(cancelledRafId,0,"RAF handle zero must still be cancelled; null is the only empty-handle sentinel");
globalThis.requestAnimationFrame=()=>1;
globalThis.cancelAnimationFrame=()=>{};
const perfElement={hidden:false,textContent:""};
const performanceProbe=new PerformanceMonitor({
  renderer:{info:{render:{calls:12,triangles:2400},memory:{geometries:7,textures:3}}},
  renderContext:{getSize:()=>({width:1280,height:720})},element:perfElement,enabled:true
});
performanceProbe.frame(0);
for(let i=1;i<=30;i++)performanceProbe.frame(i*(500/30));
assert.ok(Math.abs(performanceProbe.getStats().fps-60)<0.01,"performance monitor must handle a zero-based RAF timestamp without dropping its first sample interval");
assert.ok(Math.abs(performanceProbe.getStats().frameMs-(1000/60))<0.01,"performance monitor frame time is incorrect after a zero-based start");
assert.equal(performanceProbe.getStats().drawCalls,12,"performance monitor did not capture renderer draw calls");
assert.match(perfElement.textContent,/1280×720/,"performance monitor did not display the active render dimensions");
performanceProbe.frame(10500);
assert.ok(Math.abs(performanceProbe.getStats().fps-60)<0.01,"background suspension must not poison the next FPS sample with a near-zero result");
for(let i=1;i<=30;i++)performanceProbe.frame(10500+i*(500/30));
assert.ok(Math.abs(performanceProbe.getStats().fps-60)<0.01,"performance monitor must recover to a correct FPS sample after background suspension");
const activeHtml = await readFile(new URL("../app/src/main/assets/index.html", import.meta.url), "utf8");
const actionButtons = [...activeHtml.matchAll(/<button[^>]*data-action="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)];
assert.equal(actionButtons.length, 10, "all ten touch actions must remain available");
for (const [, action, markup] of actionButtons) {
  assert.ok(markup.includes("<svg"), action + " touch action is missing its icon");
  assert.ok(markup.includes("control-label"), action + " touch action is missing its readable label");
}
console.log("Mobile render pacing and touch-action icon coverage: PASS");

class FakeTarget {
  constructor(){this.listeners=new Map();this.style={transform:""};}
  addEventListener(type,handler){if(!this.listeners.has(type))this.listeners.set(type,[]);this.listeners.get(type).push(handler);}
  removeEventListener(type,handler){const list=this.listeners.get(type)||[];this.listeners.set(type,list.filter(item=>item!==handler));}
  dispatch(type,event={}){event.preventDefault ||= ()=>{};event.target ||= this;for(const handler of this.listeners.get(type)||[])handler(event);}
  setPointerCapture(){}
  getBoundingClientRect(){return {left:0,top:0,width:100,height:100};}
}
const fakeWindow=new FakeTarget();fakeWindow.innerWidth=1000;
const fakeDocument=new FakeTarget();fakeDocument.pointerLockElement=null;
fakeDocument.exitPointerLock=()=>{fakeDocument.pointerLockElement=null;};
globalThis.window=fakeWindow;globalThis.document=fakeDocument;
const canvasTarget=new FakeTarget(),joystickTarget=new FakeTarget(),stickTarget={style:{transform:""}};
const jumpTarget=new FakeTarget(),aimTarget=new FakeTarget(),sprintTarget=new FakeTarget();
const touchInput=new Input({canvas:canvasTarget,joystick:joystickTarget,stick:stickTarget,buttons:{jump:jumpTarget,aim:aimTarget,sprint:sprintTarget}});
fakeWindow.dispatch("keydown",{code:"Space"});
fakeWindow.dispatch("blur");
assert.equal(touchInput.sample().jumpPressed,false,"window blur must discard queued one-shot keyboard actions");
jumpTarget.dispatch("pointerdown",{pointerId:1});
fakeWindow.dispatch("blur");
assert.equal(touchInput.sample().jumpPressed,false,"window blur must discard queued one-shot touch actions");
aimTarget.dispatch("pointerdown",{pointerId:2});
assert.equal(touchInput.sample().aim,true,"aim should remain active while its pointer is held");
aimTarget.dispatch("pointerup",{pointerId:2});
assert.equal(touchInput.sample().aim,false,"aim should release when its pointer is lifted");
joystickTarget.dispatch("pointerdown",{pointerId:3,clientX:100,clientY:50});
assert.ok(touchInput.sample().moveX>.99,"joystick should normalize movement to its maximum radius");
joystickTarget.dispatch("pointercancel",{pointerId:3});
assert.equal(touchInput.sample().moveX,0,"cancelled joystick pointer must stop movement");
sprintTarget.dispatch("pointerdown",{pointerId:4});
assert.equal(touchInput.sample().sprint,true,"sprint should remain active while its pointer is held");
fakeWindow.dispatch("blur");
assert.equal(touchInput.sample().sprint,false,"window blur must release held touch actions");
joystickTarget.dispatch("pointerdown",{pointerId:5,clientX:100,clientY:50});
sprintTarget.dispatch("pointerdown",{pointerId:6});
fakeDocument.visibilityState="hidden";
fakeDocument.dispatch("visibilitychange");
assert.equal(touchInput.sample().moveX,0,"document becoming hidden must release joystick movement");
assert.equal(touchInput.sample().sprint,false,"document becoming hidden must release held sprint");
fakeDocument.visibilityState="visible";
joystickTarget.dispatch("pointerdown",{pointerId:7,clientX:100,clientY:50});
fakeWindow.dispatch("pagehide");
assert.equal(touchInput.sample().moveX,0,"pagehide must release joystick movement before page suspension");
sprintTarget.dispatch("pointerdown",{pointerId:8});
touchInput.dispose();
assert.equal(touchInput.sample().sprint,false,"disposing input must release held controls before listeners are removed");
console.log("Touch input pointer lifecycle and focus-loss reset: PASS");

const audioRuntime=runtimeWindow.AssetRuntime;
let audioDecodeCalls=0,audioAssetReads=0,failFirstDecode=true;
runtimeWindow.AssetManager={async get(){audioAssetReads++;return new Uint8Array([1,2,3,4]).buffer;}};
const audioCacheContext={
  async decodeAudioData(bytes){
    audioDecodeCalls++;
    assert.equal(bytes.byteLength,4,"audio decoder must receive its own buffer copy");
    if(failFirstDecode){failFirstDecode=false;throw new Error("synthetic decode failure");}
    return {decoded:audioDecodeCalls};
  }
};
await assert.rejects(audioRuntime.decodeAudio("audio-cache-retry",audioCacheContext),/synthetic decode failure/,
  "failed audio decode should surface its original cause");
const [cachedAudioA,cachedAudioB]=await Promise.all([
  audioRuntime.decodeAudio("audio-cache-retry",audioCacheContext),
  audioRuntime.decodeAudio("audio-cache-retry",audioCacheContext)
]);
assert.equal(cachedAudioA,cachedAudioB,"concurrent audio requests must share one decoded AudioBuffer");
assert.equal(audioDecodeCalls,2,"failed decode should be retried once and concurrent requests should decode only once");
assert.equal(audioAssetReads,2,"concurrent requests should share the asset read as well as the decode");
assert.equal(audioRuntime.getAudioCacheStats(audioCacheContext).bufferCount,1,"decoded audio cache stats are incorrect");
assert.equal(audioRuntime.clearDecodedAudio(audioCacheContext),true,"audio cache should clear for a disposed AudioContext");
assert.equal(audioRuntime.getAudioCacheStats(audioCacheContext).bufferCount,0,"cleared AudioContext retained decoded audio");
const redecodedAudio=await audioRuntime.decodeAudio("audio-cache-retry",audioCacheContext);
assert.notEqual(redecodedAudio,cachedAudioA,"cleared audio cache should decode a fresh buffer");
assert.equal(audioDecodeCalls,3,"cleared audio cache should not reuse the previous AudioBuffer");
audioRuntime.clearDecodedAudio(audioCacheContext);
let oversizedDecodeCalls=0;
const oversizedAudioContext={async decodeAudioData(){oversizedDecodeCalls++;return {length:4*1024*1024,numberOfChannels:2};}};
await audioRuntime.decodeAudio("oversized-audio",oversizedAudioContext);
assert.equal(audioRuntime.getAudioCacheStats(oversizedAudioContext).bufferCount,0,"oversized decoded audio must not remain cached");
assert.equal(audioRuntime.getAudioCacheStats(oversizedAudioContext).decodedBytes,0,"oversized decoded audio must not consume the cache budget");
await audioRuntime.decodeAudio("oversized-audio",oversizedAudioContext);
assert.equal(oversizedDecodeCalls,2,"oversized audio should be decoded again instead of bypassing the cache budget");
audioRuntime.clearDecodedAudio(oversizedAudioContext);
console.log("AudioBuffer decode deduplication, failure retry, 24 MiB cache budget and context cleanup: PASS");

const decodedAudioIds = [];
const clearedAudioContexts = [];
const createdSources = [];
class FakeAudioContext {
  constructor() { this.currentTime = 0; this.sampleRate = 22050; this.state = "running"; this.destination = {}; }
  createGain() {
    return { gain: { setTargetAtTime() {}, setValueAtTime() {}, linearRampToValueAtTime() {} },
      connect() {}, disconnect() {}, numberOfOutputs: 1 };
  }
  createBufferSource() {
    const source = { buffer: null, loop: false, connect() {}, start() {}, stop() {}, disconnect() {} };
    createdSources.push(source);
    return source;
  }
  close() { return Promise.resolve(); }
}
globalThis.window = {
  AudioContext: FakeAudioContext,
  setTimeout(callback) { callback(); return 1; },
  AssetRuntime: { async decodeAudio(id) { decodedAudioIds.push(id); return { id }; }, clearDecodedAudio(context) { clearedAudioContexts.push(context); return true; } }
};
const mixer = new AudioMixer();
mixer.ambienceActive = true;
const fireCrackleCalls=[];
mixer._noiseBurst=(duration,cutoff,volume,type)=>{fireCrackleCalls.push({duration,cutoff,volume,type});return true;};
assert.equal(mixer.playFireCrackle(),true,"fire crackle effect should schedule");
assert.equal(fireCrackleCalls.length,2,"fire crackle should layer low and high transient noise");
for (const zone of ["zone-woodland", "zone-industrial", "zone-village", "zone-railway", "zone-drainage", "zone-estate", "zone-start"]) {
  assert.equal(await mixer.setAmbienceZone(zone), true, zone + " ambience transition failed");
  assert.equal(mixer.ambienceZone, zone, zone + " was not selected");
}
assert.deepEqual([...new Set(decodedAudioIds)].sort(), [
  "audio_ambience_abandoned-room-tone-loop_ogg",
  "audio_ambience_dry-leaves-loop_ogg",
  "audio_ambience_metal-creak-loop_ogg",
  "audio_ambience_railway-distant-hum-loop_ogg",
  "audio_ambience_transformer-hum-loop_ogg",
  "audio_ambience_water-drips-loop_ogg",
  "audio_ambience_wind-gust-loop_ogg",
  "audio_ambience_woodland-birds-loop_ogg"
].sort(), "every district ambience asset must be addressable");
assert.equal(mixer.zoneAmbienceNodes.length, 0, "zone-start should fade out district-only ambience");
assert.ok(createdSources.length >= 10, "zone changes did not create the expected ambient audio layers");
const disposedAudioContext=mixer.context;
mixer.dispose();
assert.deepEqual(clearedAudioContexts,[disposedAudioContext],"disposing the mixer must release its AudioContext decoded-buffer cache");
console.log("District ambience asset routing and crossfade lifecycle: PASS");
