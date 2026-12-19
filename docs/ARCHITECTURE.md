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

The Java Activity owns lifecycle and WebView. It locks landscape orientation, enables hardware acceleration, loads only bundled local HTML, and pauses/resumes WebView timers with the Activity. No JavaScript bridge is exposed in the foundation. The game has no network permission, so downloaded assets must be added to the project before building the APK.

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

These are planned module boundaries; the initial implementation deliberately keeps only the boot and renderer proof-of-life in one small script until the first scene is established.

## 4. Rendering budget for Helio G88 / Mali-G52 MP2

The target is 20–30 FPS in ordinary scenes and 15–25 FPS in demanding scenes, not a guaranteed frame rate.

- Start at 640×360 internal resolution; allow 480×270 for low mode.
- Medium 720×405 and High 960×540 are optional and should be enabled only after on-device profiling.
- No MSAA; no expensive screen-space effects in the baseline.
- Avoid full-screen transparent layers and stacked particle effects.
- Use fog to hide distant geometry and reduce visible scene complexity.
- Merge static geometry by material/area; keep draw calls low.
- Use baked lighting or vertex colors for static environments. Avoid real-time shadow maps on the baseline device.
- Prefer small material count, texture atlases, compressed textures where supported, and low-poly collision meshes.
- Limit dynamic lights to a small number; use ambient light plus baked/emissive cues.
- Cap rendering to roughly 30 FPS initially; lower quality if sustained frame time exceeds budget.

Fragment shading and draw calls are treated as the primary performance risks. Asset disk size is not the first optimization target. Runtime memory goal is 350–450 MB maximum, including WebView overhead; it must be measured on the device.

## 5. Asset pipeline

Source assets may come from ambientCG, Poly Haven, Kenney and Freesound, subject to each asset's license. Assets are downloaded into the repository, converted/resized offline where needed, and referenced by relative local paths. The APK must not depend on remote URLs. The Three.js runtime library is stored locally under `app/src/main/assets/game/vendor/`.

For offline reliability the initial implementation uses APK-bundled assets and WebView's local resource loading. A separate runtime cache is unnecessary for bundled assets; if downloadable optional content is added later, it needs an explicit download manager, integrity checks, storage quota handling and offline fallback.

## 6. Story and content

Story content is data-driven: scene definitions, subtitle lines, objective flags and interaction descriptions are separate from renderer code. Dialogue is subtitle-only. No voice-over system is planned.

## 7. Build and verification

- JDK 17.
- Android SDK platform 35 and build-tools 35.0.0.
- Android Gradle Plugin 8.7.3; compatible Gradle 8.9.
- Build with `gradle :app:assembleDebug`.
- Test on the physical Helio G88 device for WebGL2 availability, thermal throttling, memory, frame time, touch latency, pause/resume and screen rotation behavior.

## 8. Known risks

- WebGL2 support and stability depend on Android System WebView version and GPU driver.
- WebView memory is part of app memory and can exceed the game's own JavaScript heap.
- Android Gradle Plugin may require a newer SDK/JDK combination than an old Termux environment provides.
- This foundation does not yet include player movement, collision, story content, save/load, soundscape, asset packs or final level art.
