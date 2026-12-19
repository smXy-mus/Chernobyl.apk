import assert from "node:assert/strict";
import { QUALITY_PRESETS, getRenderSize } from "../app/src/main/assets/game/engine/core/quality.js";
const engine = await import("../app/src/main/assets/game/engine/index.js");
assert.ok(engine.GameEngine, "GameEngine export missing");
for (const id of ["low", "medium", "high"]) {
  const size = getRenderSize(1920, 1080, id, 2);
  assert.ok(size.width > 0 && size.height > 0, id + " produced an empty framebuffer");
  assert.ok(size.width * size.height <= QUALITY_PRESETS[id].maxPixels, id + " exceeded pixel budget");
}
assert.equal(QUALITY_PRESETS.low.maxPixels, 1200000);
assert.equal(QUALITY_PRESETS.medium.maxPixels, 2000000);
assert.equal(QUALITY_PRESETS.high.maxPixels, 2000000);
console.log("Engine module graph and quality pixel budgets: PASS");
