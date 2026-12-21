# Engine architecture and verification status

The engine is a browser/WebView Three.js r160 module graph. The Android shell loads the local game entry point; no runtime CDN dependency is intended.

## Module map

- `game/engine/core/renderer.js`: WebGL2 renderer, capped framebuffer, ACES, generated environment map, single fullscreen post pass.
- `game/engine/core/quality.js`: three quality presets, 720p/1080p texture caps and framebuffer pixel budget.
- `game/engine/core/loop.js`: fixed 60 Hz simulation with interpolated rendering and a bounded catch-up count.
- `game/engine/core/performance.js`: opt-in FPS/frame-time, draw-call, triangle, geometry/texture count, framebuffer size and JS-heap diagnostics.
- `game/engine/world/world.js`: reference-based Pripyat central district plus six outer districts (woodland edge, industrial yard, village fringe, railway corridor, drainage reserve and outer estate); road connectors with worn markings, industrial loading bays, fenced gardens, utility lines, railway platform, canal bridges with ramps, estate shelter/playground, instanced vegetation and street furniture; LOD vegetation, dust, broadphase collision grid, AABB top-surface landing queries and seven-zone player-distance streaming; shared KTX2 materials are cloned per target, reference-counted across zones and restored/disposed when the last zone releases them.
- `game/engine/player/player.js`: first-person camera, movement, jump, crouch, gravity, axis-separated horizontal collision, vertical landing on AABB surfaces, grounded-state transitions, camera sway and interaction look.
- `game/engine/input/input.js`: pointer-captured touch joystick/buttons, touch look, WASD, pointer lock, keyboard actions and listener cleanup.
- `game/engine/save/save.js`: three manual slots, auto slot, localStorage snapshots, autosave timer, quick save and confirmed deletion.
- `game/engine/quest/quest-manager.js`: quest-state manager, ordered interaction/reach gates, completion tracking and migration from older save states; final story content remains separate from the current engine work.
- `game/engine/audio/audio-mixer.js`: Web Audio master/effects/music gain graph, wind/drone ambience, footstep loops, radio static, distant structural creaks, interaction and chapter-completion cues.
- `game/engine/test/auto-test.js`: in-app self-test overlay, long-press hotspot, zone/asset/player/save/audio checks.
- `game/engine/environmental-interactions.js`: persistent non-combat world interactions for window glass, a toppled road sign, service door, electrical cabinet and a toggleable alley light circuit; the local point light fades rather than popping, and its state is included in save snapshots.
- `game/engine/index.js`: lifecycle and integration, including a persistent in-game journal for discovered notes, recordings and documents.
- `game/game.js` + `index.html`: journal overlay, touch-friendly open/close controls and Android Back handling; inventory contents are rendered as text nodes to avoid interpreting saved item strings as HTML.
- `game/game.js`: app bootstrap and HTML integration.

## Verification

The current GitHub Actions workflow:
1. Downloads pinned Three.js r160 modules and local KTX2/GLTF/Draco/Meshopt decoders before any engine tests.
2. Runs Node-side quest, engine-module and engine-system tests against those downloaded modules.
3. Runs the asset-manager scenario matrix and Chromium WebGL2/SwiftShader integration smoke test, including both bundled GLTF props and collider metadata.
4. Reuses the committed KTX2 set when all 39 color/normal/roughness maps exist; otherwise downloads the thirteen selected CC0 source packs and converts them. It then regenerates seven zone manifests, verifies every packaged file's exact size and SHA-256, and enforces the 1 GiB ceiling.
5. Runs Android/game source contract checks.
6. Builds debug and unsigned release APKs and uploads both artifacts.

Browser and Node harnesses under `tests/` are executed by GitHub Actions: asset-manager fallback/offline scenarios, quest-manager tests, engine-module and engine-system tests, and a Chromium WebGL2/SwiftShader integration page that loads both bundled GLTF props and checks collider metadata. These tests are regression checks, not a substitute for testing on the target Android WebView/GPU.

A successful Android Gradle build is not an Android device benchmark. SwiftShader is a software renderer and does not represent Mali-G52 performance.

## Current content limitations — do not mistake the engine for a finished game

- The first playable area is a procedural Pripyat central-district blockout. It uses real landmark relationships and photo references, but it is not a surveyed 1:1 reconstruction. Nine ambientCG CC0 KTX2 color maps, five original low-poly GLTF props (field radio, bus-stop prop kit, park bench, street lamp and electrical cabinet; collider extras on solid props), and one original OGG wind loop are bundled; most architecture and props remain procedural primitives.
- `assets/manifest/runtime-assets.json` assigns nine checksum-verified KTX2 surfaces, five low-poly models and one OGG ambience loop to `zone-start`; a larger authored GLB/KTX2 environment set is still pending.
- Texture resolution variants are selected by manifest `variants.low/medium/high`; no automatic resampling of a single KTX2 file occurs at runtime.
- Original procedural wind/drone ambience, footsteps, radio static, distant metal creaks and UI/quest cues are integrated. Licensed field recordings and composed music are not yet integrated.
- The weapon and hand are temporary geometric first-person placeholders, not final authored models or a combat system.
- FPS, RAM, thermal behavior, GPU compatibility, touch latency and offline behavior still require physical Android testing on the target device.

## Performance guardrails

- Low framebuffer: at most 1,200,000 pixels.
- Medium/high framebuffer: at most 2,000,000 pixels.
- Low preset shadows are disabled; Medium and High use one 1024 PCFSoft shadow map.
- Fixed simulation: 60 Hz; at most six catch-up updates per rendered frame.
- One shadow-casting directional light; static/local lights are not configured to cast shadows.
- Dust and billboard instance buffers are allocated once and updated in place.
- Player collision uses axis-separated horizontal movement, a coarse spatial grid and vertical AABB top-surface landing resolution; this is not a rigid-body physics engine.

## Completion gate

Do not mark the engine complete until the latest CI run is green, the WebGL browser smoke test passes, the runtime manifest contains real assets, and an Android APK has been exercised on the target GPU with recorded FPS/RAM and touch-control results.
