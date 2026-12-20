import assert from "node:assert/strict";
import { QUALITY_PRESETS, getRenderSize } from "../app/src/main/assets/game/engine/core/quality.js";
import { AudioMixer } from "../app/src/main/assets/game/engine/audio/audio-mixer.js";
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
console.log("Engine module graph and quality pixel budgets: PASS");
const decodedAudioIds = [];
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
  AssetRuntime: { async decodeAudio(id) { decodedAudioIds.push(id); return { id }; } }
};
const mixer = new AudioMixer();
mixer.ambienceActive = true;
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
mixer.dispose();
console.log("District ambience asset routing and crossfade lifecycle: PASS");
