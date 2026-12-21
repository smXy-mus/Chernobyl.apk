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

## 3. Game modules (planned boundaries)

- **Boot** — feature detection, local library loading, error screen.
- **Renderer** — WebGL2 context, fixed internal resolution, scene rendering.
- **World** — low-poly level chunks, visibility ranges, collision proxies.
- **Player** — first-person camera, movement, collision and interaction ray.
- **Input** — touch joystick/look zones; input is independent from gameplay.
- **Interaction** — inspect/use objects through a short-range raycast.
- **Story** — deterministic quest flags, triggers, dialogue and subtitle queue.
- **Inventory** — small item set and inspectable documents.
- **Audio** — positional ambience and short effects; no spoken dialogue.
- **Save** — versioned local save data with migration.
- **Quality** — internal render resolution, fog distance, shadow policy and effect toggles.

These boundaries are implemented across the game modules under `app/src/main/assets/game/engine/`; the Android Activity remains a thin host and does not contain game logic.

## 4. Rendering budget for Helio G88 / Mali-G52 MP2

The target is 20–30 FPS in ordinary scenes and 15–25 FPS in demanding scenes, not a guaranteed frame rate.

- Low and Medium target 1280×720 internal resolution; High targets 1920×1080. The saved pixel-ratio scale and devicePixelRatio are clamped by preset dimensions and pixel budget. Exact 1080p is 2,073,600 pixels; the strict 2.0 M cap conflict is tracked in docs/DECISIONS.md.
- Low disables dynamic shadows and antialiasing. Medium uses one 1024 PCFSoft directional shadow map; High uses the same 1024 map plus one grade/vignette/grain fullscreen pass and antialiasing.
- No bloom or SSAO; avoid stacked full-screen transparent layers and particle effects.
- Use fog to hide distant geometry and reduce visible scene complexity.
- Merge static geometry by material/area; keep draw calls low.
- Use sourced PBR materials, baked/contact AO where appropriate, and emissive cues; do not replace primary pack assets with procedural stand-ins.
- Prefer small material count, texture atlases, compressed textures where supported, and low-poly collision meshes.
- Limit dynamic lights to one shadow-casting directional light and a small number of non-shadow local lights.
- Cap rendering to roughly 30 FPS initially; lower quality if sustained frame time exceeds budget.

Fragment shading and draw calls are treated as the primary performance risks. Asset disk size is not the first optimization target. Runtime memory goal is 350–450 MB maximum, including WebView overhead; it must be measured on the device.

## 5. Asset pipeline

Source assets may come from ambientCG, Poly Haven, Kenney and Freesound, subject to each asset's license. Assets are downloaded into the repository, converted/resized offline where needed, and referenced by relative local paths. The APK must not depend on remote URLs. The Three.js runtime library and addons are stored locally under `app/src/main/assets/lib/` and are copied into the APK at build preparation time.

For offline reliability the initial implementation uses APK-bundled assets and WebView's local resource loading. A separate runtime cache is unnecessary for bundled assets; if downloadable optional content is added later, it needs an explicit download manager, integrity checks, storage quota handling and offline fallback.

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
