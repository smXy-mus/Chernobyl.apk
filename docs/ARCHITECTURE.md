# CHERNOBYL_FP — architecture 0.1

## 1. Runtime layers

```text
Android Activity (Java)
  └── Android WebView
        └── Local game shell (HTML/CSS)
              ├── UI / HUD / subtitles
              ├── Game state and save system
              ├── Input layer (touch + optional controller)
              ├── Gameplay systems
              │     ├── Player / camera
              │     ├── Interaction and inventory
              │     ├── Story / quest state machine
              │     └── Audio / ambience
              ├── World streaming and asset registry
              └── Three.js renderer (WebGL2)
                    ├── Scene / geometry
                    ├── Materials / textures
                    ├── Fog / post-processing
                    └── Quality controller
```

## 2. Android shell

The Java Activity owns the Android lifecycle and a hardware-accelerated WebView. It locks landscape orientation, loads `file:///android_asset/index.html`, enables JavaScript and DOM storage, and blocks network loads both in WebSettings and in the request interceptor. The manifest intentionally has no INTERNET or ACCESS_NETWORK_STATE permission. File-to-file access is enabled only so trusted, APK-bundled modules and GLTF resources can load; universal file access, mixed content, pop-up windows and geolocation are disabled.

A small JavaScript bridge exposes only platform identity, API level, debug-build state and an explicit exit request. It is retained for WebView compatibility and protected by R8 keep rules. The Activity forwards pause/resume and Android Back events to the game, restores WebView navigation state when Android recreates the Activity, reapplies immersive fullscreen when window focus returns, and shows a native recovery screen if the main document fails or the WebView renderer process exits. Remote WebView inspection and JavaScript console logging are enabled only in debug builds. These mechanisms do not replace the game's own local save system or on-device testing.

## 3. Game modules (implemented boundaries)

- **Boot** — feature detection, local library loading, error screen.
- **Renderer** — WebGL2 context, preset-capped render target, ACES tone mapping, generated sky environment and optional High-only vignette/grain pass.
- **World** — streamed zone chunks, single-flight asset loading, collision grid, LOD groups with hysteresis, instanced vegetation and cached shadow-camera updates.
- **Player** — first-person camera, fixed-step movement, axis-separated collision, gravity/landing, sprint stamina, crouch clearance, aim movement, flashlight and camera interpolation.
- **Input** — multitouch joystick/look zones, ten action buttons, keyboard/mouse and focus-loss reset; input remains independent from gameplay.
- **Interaction** — cached short-range targets, line-of-sight checks against the collision broadphase and environmental state interactions.
- **Story** — deterministic quest stages, discovery flags, subtitle/objective UI and local persistence.
- **Inventory** — small item set and inspectable documents.
- **Audio** — local OGG ambience/effects, positional playback and independent master/music/effects gain controls; no spoken dialogue. Decoded `AudioBuffer` requests are deduplicated per `AudioContext`, failed decodes are retryable, the retained decode cache is capped at 24 MiB, and mixer disposal clears it. Buffers already attached to active playback nodes may remain alive until those nodes stop.
- **Save** — three manual slots plus autosave, 30-second autosave cadence, quick-save and validated versioned local state.
- **Quality** — Low/Medium 1280×720 output target and High 1920×1080 output target, with preset-specific shadows, LOD distance, texture cap and post effects.

These boundaries are implemented across the game modules under `app/src/main/assets/game/engine/`; the Android Activity remains a thin host and does not contain game logic.

## 4. Rendering budget for Helio G88 / Mali-G52 MP2

The target is 20–30 FPS in ordinary scenes and 15–25 FPS in demanding scenes; these are targets, not measured guarantees. Runtime memory remains 350–450 MiB maximum, including WebView overhead.

Approved render output dimensions:
- Low: 1280×720 (720p).
- Medium: 1280×720 (720p).
- High: 1920×1080 (1080p).

The renderer preserves the viewport aspect ratio and caps the framebuffer to the selected preset's maximum dimensions and pixel budget. On displays whose aspect ratio differs from 16:9, the resulting framebuffer may be proportionally smaller in one dimension; the image is stretched to the device viewport by the canvas. Device pixel ratio is bounded and never allowed to multiply the full target beyond its pixel budget.

- Low disables dynamic shadows and post-processing; uses the shortest far-LOD distance and reduced particle/texture budgets.
- Medium enables a single dynamic shadow map but keeps full-screen post effects disabled.
- High enables the 2048 shadow map and one combined vignette/grade/grain pass. MSAA remains disabled in the mobile baseline to avoid multiplying fill-rate and memory costs.
- Static geometry is merged by material/area; vegetation and repeated props use instancing; distant objects use LOD and fog.
- Only nearby zones are decoded and retained. The complete bundled asset payload may be up to 1 GiB, but decoded runtime resources must remain bounded.
- If sustained performance is below target, profile and reduce scene complexity or internal render scale only through a separately tested adaptive policy; do not silently change the approved 720p/1080p preset contract.

Fragment shading, draw calls, shadow rendering and WebView memory are the primary performance risks. Physical-device measurements are mandatory before declaring the target device validated.

## 5. Asset pipeline and package ceiling

The complete enabled, bundled game-asset payload may use up to 1 GiB (1,073,741,824 bytes). This is a hard upper limit, not a target to fill. It is separate from the 350–450 MB runtime RAM budget: do not decode or retain the whole asset library at once.

Source assets may come from ambientCG, Poly Haven, Kenney and Freesound, subject to each asset's license. CC0 is preferred; CC-BY requires exact attribution; CC-BY-NC is excluded. Assets are downloaded into the repository, converted/resized offline where needed, and referenced by relative local paths. The APK must not depend on remote URLs. The Three.js runtime library and addons are stored locally under `app/src/main/assets/lib/` and are copied into the APK at build preparation time.

`scripts/build-asset-manifest.py` verifies each packaged file's exact size and SHA-256, generates the runtime manifest and fails if the sum of enabled bundled assets exceeds 1 GiB. Source-only archives are tracked separately and are not automatically counted as runtime payload. The manifest and the generated APK manifest must remain synchronized.

For offline reliability, the game uses APK-bundled assets and local resource loading. Zone streaming limits decoded resources to nearby content; shared geometry/materials remain alive only while referenced by active zones. Any future downloadable optional content must use an explicit download manager, integrity checks, storage quota handling and offline fallback.

## 6. Story and content

Story content is data-driven: scene definitions, subtitle lines, objective flags and interaction descriptions are separate from renderer code. Dialogue is subtitle-only. No voice-over system is planned.

## 7. Build and verification

- JDK 17.
- Android SDK platform 34 and build-tools 34.0.0.
- Android Gradle Plugin 8.7.3; compatible Gradle 8.9.
- Build with `gradle :app:assembleDebug`.
- GitHub Actions validates source contracts, browser integration, game modules and debug/release APK compilation. This is not a physical-device test.
- Test on the physical Helio G88 device for WebGL2 availability, thermal throttling, memory, frame time, touch latency, pause/resume, renderer recovery and fullscreen behavior.

## 8. Known risks

- WebGL2 support and stability depend on Android System WebView version and GPU driver.
- WebView memory is part of app memory and can exceed the game's own JavaScript heap.
- Android Gradle Plugin may require a newer SDK/JDK combination than an old Termux environment provides.
- WebView renderer recovery is implemented, but real renderer-process loss and low-memory behavior still require physical-device validation.
- APK compilation and browser smoke tests do not prove stable WebGL2 operation on every Android System WebView/GPU combination.
