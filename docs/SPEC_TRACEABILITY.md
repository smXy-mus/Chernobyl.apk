# CHERNOBYL_FP — specification traceability

**Source of truth:** the four verbatim prompts in `docs/specifications/prompt-1.md` … `prompt-4.md`, plus `prompt-2-addendum.md`. These files must not be rewritten to match implementation.

**Latest full validation baseline:** `6b46a1bdf9faf4061ad227670373b3ce61eb365b` (2026-12-21). Asset Validation run `50902222656` (#2072) and Android APK Build run `50902222573` (#1886) both passed. Android CI verified the 13-column catalog, strict direct-source URL/revision audit (22 ambientCG source IDs and 21 Poly Haven models), generated assets, browser/engine tests, Windows setup and Debug/Release APK builds. Artifacts were uploaded by Android CI. No physical Android device test is implied.
**Status meanings:** `NOT STARTED` = no implementation found; `IN PROGRESS` = partial or blocked; `IMPLEMENTED` = code/config exists but acceptance is not fully proven; `VERIFIED` = the stated check passed on the stated revision/environment; `FAILED` = known mismatch against the source requirement.

> A source-code match is not a runtime verification. No Android-device performance or compatibility claim is implied by CI.

## Part 1 — Android shell and build

| ID | Requirement | Current evidence / location | Status | Gap / acceptance check |
|---|---|---|---|---|
| AND-01 | Native Android shell with one WebView Activity loading bundled HTML | `MainActivity.java`, `app/src/main/assets/index.html`, `docs/ARCHITECTURE.md` | IMPLEMENTED | Confirm current Android build and install on device. |
| AND-02 | Landscape-only immersive app; lifecycle/back handling | Manifest and MainActivity; WebView lifecycle module | IMPLEMENTED | Physical pause/resume, rotation/recreation and Back acceptance still required. |
| AND-03 | WebGL2 detection and readable fallback | Boot/error screen and renderer context creation | IMPLEMENTED | Verify on actual Android System WebView/GPU. |
| AND-04 | compile/target 34, min 24, Java 17, arm64 + armeabi-v7a; no NDK | Gradle files and README toolchain | VERIFIED | Debug and Release APKs built and uploaded by Android workflow #1722 on code baseline `803e333`. |
| AND-05 | Manifest has no INTERNET or unnecessary permissions | `AndroidManifest.xml` has no INTERNET permission | VERIFIED | This intentionally constrains remote first-launch downloading; see DEC-01. |
| AND-06 | Termux and PC build instructions are reproducible | README and build docs | IMPLEMENTED | Re-run from clean Termux and Windows environments. |

## Part 2 — sourced assets and presentation

| ID | Requirement | Current evidence / location | Status | Gap / acceptance check |
|---|---|---|---|---|
| AST-01 | Use real open asset packs for primary models/textures, not procedural substitutes | The committed 197-file catalog has 22 ambientCG CC0 PBR sets (66 KTX2 maps) and 15 Poly Haven CC0 GLBs; CI-generated inventory expands to 208 files with 21 Poly Haven GLBs. `world.js` still constructs much of the district procedurally | FAILED | Replace primary environment geometry/material stand-ins with reviewed pack assets; procedural use limited to small details/sky. |
| AST-02 | Exact source, file, version pin, license, author and attribution per asset | `assets/manifest/asset-sources.json`, `runtime-assets.json`, `ASSET_MANIFEST.md`, `CREDITS.md`; Poly Haven importer enforces immutable `files_hash` pins for all 21/21 selected models; Asset Validation run `50884935809` passed the complete import audit; 13-column catalog-vs-manifest audit passed on `dfa44c2`; independent source URL audit passed Asset Validation run `50901053968` (22 ambientCG IDs, 21 Poly Haven models) | IN PROGRESS | All 21 Poly Haven model pins and 22 ambientCG source IDs are independently checked. The strict audit passed Asset Validation run `50901702849` and Android APK Build run `50902222573` (#1886). `docs/ASSET_VISUAL_STYLE.md` adds page-level ambientCG candidates for wet asphalt, muddy ground and bark plus a Poly Haven Shrub 03 candidate, but none is yet imported or counted. Continue provenance review for project-authored files and do not generalize third-party checks to every item in the 208-file CI catalog. |
| AST-03 | PBR channels from packs; KTX2/Basis runtime textures | 22 ambientCG packs / 66 KTX2 maps in `ASSET_CATALOG.md`; color, normal and roughness channels are packaged | IMPLEMENTED | AO/displacement where supplied and useful are not yet shown as packaged runtime channels; verify all target texture sets. |
| AST-04 | glTF/GLB pack models, LODs and mobile budgets | The committed 197-file catalog has 107 embedded project-authored glTF files and 15 Poly Haven GLBs; CI-generated catalog has 112 embedded glTF files and 21 Poly Haven GLBs (208 total with 66 KTX2 and 9 OGG). All 21 Poly Haven GLBs have immutable source-revision pins and are audited for upstream MD5, direct URL, selected variant, license and placement. Six streamed source models now expand to 34 woodland placements (12 shrubs, 8 stumps, 5 deadfall logs, 5 dry-branch piles and 4 dead-branch clusters) using shared decoded GLB geometry/materials; the old primitive stump batch was removed; a new placement audit checks zone bounds and clearances; the existing industrial tire GLB now has four yard placements with a separate clearance audit | IN PROGRESS | Several project-authored/generated GLTF props are not open-pack source assets; six Poly Haven models are downloaded in CI. Six existing woodland GLBs use shared-geometry instances in the woodland zone (34 placements); the existing industrial tire GLB adds four yard placements. Both placement audits are wired into Asset Validation and pending CI. Shrub 03 is only a page-level candidate, not yet pinned/imported. Remaining birch canopy/tree geometry is still procedural and requires a source-model replacement plan. |
| AST-05 | Licensed recorded SFX from Freesound CC0/CC-BY; no synthesized core effects | `docs/ASSET_AUDIO_CANDIDATES.md` records four reviewed CC0 Freesound page candidates (wind, gravel footsteps, metallic creak, factory ambience); no candidate is downloaded or accepted yet | FAILED | Download and inspect actual files, verify current licenses, record exact hashes/attribution, convert to OGG and integrate; do not mark complete from page-level research alone. |
| AST-06 | Music from OpenGameArt/FMA under CC0/CC-BY | No shipped licensed music set is documented | NOT STARTED | Select, verify, compress and credit music or explicitly keep music disabled until sourced. |
| AST-07 | OGG Vorbis, mono positional effects, trim/normalize, stream long ambience | OGG ambience files and conversion pipeline exist | IN PROGRESS | Confirm every positional effect is mono and normalized; current source content is not yet a full licensed SFX library. |
| AST-08 | Real asset inventory at required breadth; credits and exact download commands | Generated catalog lists 197 bundled files (107 glTF, 15 GLB, 66 KTX2, 9 OGG); source candidates remain separately tracked | IN PROGRESS | Reconcile source candidates vs enabled/shipped files; complete per-file manifest and final pack audit. |
| AST-09 | PBR lighting/readability: IBL, shadows/contact AO, fog/dust, light accents | Generated gradient environment, fog, dust, contact shadow and light accents exist in renderer/world | IMPLEMENTED | Visual quality needs scene review on target hardware; avoid claiming final art quality from code presence. |

## Part 3 — asset loader, integrity and offline

| ID | Requirement | Current evidence / location | Status | Gap / acceptance check |
|---|---|---|---|---|
| OFF-01 | Manifest records id/URL/type/format/size/hash/required and zones | `manifest.js`, `runtime-assets.json` | IMPLEMENTED | CI validates manifest structure and packaged file hashes. |
| OFF-02 | Queue concurrency, timeout, retries and progress/ETA | `asset-manager.js` implements two workers, 20 s timeout, three attempts and progress | IMPLEMENTED | Browser scenario suite is the acceptance gate. |
| OFF-03 | IndexedDB primary binary cache, Cache API fallback | `asset-manager.js` | IMPLEMENTED | Test storage denial/quota and Android WebView persistence. |
| OFF-04 | Hash validation and selective repair | SHA-256 checks and per-file cache handling in asset manager | IMPLEMENTED | Verify corrupted/missing file recovery in browser scenarios and physical WebView. |
| OFF-05 | Zone-based lazy loading and release | `preloadZone`, `releaseZone`, world zone streaming; RAM binary cache entries and decoded GLB/KTX2 resources are reference-counted across all zones, including decoded-cache hits and in-flight joins, and reacquire ownership on zone re-entry; concurrent initialization and cache clearing are guarded against in-progress initialization/downloads, and every new initialization resets RAM ownership to global/start-zone references and evicts entries held only by departed zones, each zone gets independent Object3D roots, and stale async loads are cancelled; `tests/asset-runtime-lifecycle-smoke.mjs`, `tests/asset-manager-scenarios.html?mode=zone-release-inflight`, `tests/engine-systems-smoke.mjs` | IMPLEMENTED | CI regression covers sequential/concurrent sharing and early zone release; profile peak memory and transition hitches on target device. |
| OFF-06 | Empty-cache/no-network readable recovery screen | Retry/error UI exists; production Android is local-bundle/offline-only | IN PROGRESS | Explicitly reconcile remote-first-download requirement with no-INTERNET manifest; see DEC-01. |
| OFF-07 | Subsequent launch has zero network requests | Android WebView blocks network and runtime assets are intended to be APK-bundled | IMPLEMENTED | Physical-device request trace still required; browser downloader tests are not proof for Android. |
| OFF-08 | Debug offline simulation and cache/manifest diagnostics | Debug settings expose simulated offline and cache clearing | IMPLEMENTED | Verify toggle covers every fetch path and is represented in automated test results. |
| OFF-09 | Warn on oversized cache and keep low-RAM budgets | Asset estimate/progress UI and size policy docs exist | IN PROGRESS | Verify actual total enabled bytes per zone and peak RAM; do not treat 1 GiB ceiling as a target. |

## Part 4 — renderer, world, player, input, saves and tests

| ID | Requirement | Current evidence / location | Status | Gap / acceptance check |
|---|---|---|---|---|
| ENG-01 | Three.js WebGL2, ACES, sRGB and generated gradient IBL | `core/renderer.js` | IMPLEMENTED | Browser WebGL2 smoke and Android GPU check. |
| ENG-02 | Pixel-ratio setting and hard caps: 1.2 M Low / 2.0 M Medium+High | `core/quality.js` caps are currently 921,600 / 921,600 / 2,073,600; no user pixel-ratio setting is read | FAILED | Implement explicit setting and requested caps while preserving approved 1280×720 Low/Medium and 1920×1080 High output constraints; resolve 1080p (2,073,600 pixels) vs 2.0 M exact cap in DEC-02. |
| ENG-03 | Presets alter only listed quality dimensions; near geometry stays detailed | Preset object controls render scale, shadows, LOD, particles, texture scale and post | IN PROGRESS | Audit every preset-dependent branch; verify close LOD geometry does not degrade. |
| ENG-04 | ACES, sRGB, fog, gradient IBL; optional pack HDRI | ACES/sRGB/gradient PMREM and fog exist; no enabled HDRI is documented | IN PROGRESS | Optional HDRI path is not yet demonstrated; retain generated sky fallback. |
| ENG-05 | One fullscreen pass with vignette/grade/grain; no bloom/SSAO | One fullscreen pass exists on High; no bloom/SSAO found in renderer | IMPLEMENTED | Confirm no hidden second post pass in runtime graph. |
| ENG-06 | One directional light, PCFSoft, 1024 map, shadow camera follows player | One directional light; `PCFSoftShadowMap`; Medium/High 1024 maps; Low shadows disabled; player-following shadow camera | VERIFIED | Engine systems smoke test asserts shadow-camera tracking; asset-validation run #1908 passed on `803e333`. |
| ENG-07 | Three LOD tiers with distance hysteresis and frustum culling | LOD groups and enter/exit thresholds exist; Three.js object frustum culling is default | IMPLEMENTED | Test thresholds at boundaries and verify no LOD popping. |
| ENG-08 | Instancing for vegetation/props and billboards beyond 25 m | Instanced meshes; `World.update` hides billboard instances inside 25 m and enables them beyond that threshold | VERIFIED | Engine systems smoke test checks one inside-25m and one beyond-25m instance; run #1908 passed. |
| ENG-09 | Object pooling, geometry/texture cache, no update-loop allocations | Pools/caches exist; zone-streaming Set and interaction-prompt scratch vectors are reused instead of allocated in the hot update path | IN PROGRESS | Continue auditing other update subsystems and profile allocations; no-allocation guarantee is not yet measured. |
| ENG-10 | AABB/sphere collision with spatial-grid broadphase | AABB/sphere colliders and spatial grid candidate buffer exist | IMPLEMENTED | Test overlapping collider edge cases, slopes, stairs and vertical landing. |
| ENG-11 | Window/projector/fire/anomaly lights, dust/fog and contrast | World/environment systems include local lights, fog/dust and emissive accents | IN PROGRESS | Scene-level review and performance profile needed. |
| ENG-12 | First-person camera only, FOV 75–85°, height 1.65–1.75 m | Player camera and settings implement these ranges | IMPLEMENTED | Verify touch/desktop camera and interaction framing. |
| ENG-13 | Hands/weapon model, sway, aim, crouch and optional motion effects | Temporary geometric weapon/hand, viewmodel bridge, sway, aim, crouch and reduce-motion settings exist | IN PROGRESS | Weapon/hands are placeholders, not final authored rigged assets. |
| ENG-14 | Fixed 30–60 Hz physics, render interpolation, gravity/jump/crouch | Fixed 60 Hz loop and player interpolation/physics exist | IMPLEMENTED | Validate movement determinism and pause/resume timing. |
| ENG-15 | Ladders and slopes | AABB landing and ramps exist; dedicated ladder traversal and slope handling are not confirmed | IN PROGRESS | Add deterministic ramp/stair/ladder tests and behavior where absent. |
| ENG-16 | Touch joystick + right-side actions; true multitouch | Pointer-captured joystick and action buttons exist | IMPLEMENTED | Verify simultaneous joystick/look/action input on physical Android touch panel. |
| ENG-17 | Desktop WASD + mouse pointer lock, sensitivity and inversion | Input module implements keyboard, pointer lock, sensitivity and inversion | IMPLEMENTED | Browser smoke plus desktop manual acceptance. |
| ENG-18 | Save player, position, health, radiation, inventory, quests, story and time | Save snapshots and game-state integration exist | IMPLEMENTED | Verify migration and round-trip for every field. |
| ENG-19 | Three manual slots plus overwriteable auto; metadata and confirmed delete | Save manager implements three manual slots, auto, date/location/time/completion display and confirmation | IMPLEMENTED | Test all slots, empty slots, corruption and deletion. |
| ENG-20 | Autosave every 30 s, on location change, and quick save | `SaveManager.startAutosave` uses 30,000 ms; `GameEngine.setLocation` immediately saves to auto; pause also quick-saves | VERIFIED | Engine systems smoke test covers location-change auto-save and duplicate suppression; asset-validation run #1912 passed. Timer/lifecycle soak testing remains device work. |
| ENG-21 | In-build autotest: scenes/assets/spawn/save/audio report, PASS/FAIL on screen and console | In-app test overlay checks scene, zone, asset, spawn, save, viewmodel and audio volume; long-press hotspot exists | IN PROGRESS | Full scene progression and all volume channels need acceptance coverage; current checks are a smoke suite, not a complete gameplay test. |
| ENG-22 | Integrate modules through the main asset HTML entry | `assets/index.html` loads game shell; `game.js` imports engine entry | VERIFIED | Browser WebGL2 integration smoke passed in run #1912; APK compiled in run #1722. Physical device startup/pause-resume remains unverified. |

## Verification record

| Check | Revision / run | Result | Scope |
|---|---|---|---|
| Asset validation workflow | `51f0585`, run #1912 | VERIFIED / success | Manifest/source validation, engine module/system smoke tests (including location autosave), project contracts, syntax and browser asset tests as defined in `.github/workflows/asset-validation.yml`. |
| Android APK build workflow | `803e333`, run #1722 | VERIFIED / success | Debug and unsigned Release APK artifacts built and uploaded. This is a build result, not a physical-device acceptance test. |
| Physical Android acceptance | Redmi 12 / Android WebView / Mali-G52 | NOT RUN in this audit | FPS, RAM, thermal stability, touch latency, storage persistence and actual APK offline behavior remain unverified. |

## Working rule

Before changing a requirement-bearing file, read the corresponding original prompt and this matrix. Update the row and verification record only after the relevant test passes. Never promote `IMPLEMENTED` to `VERIFIED` based solely on code inspection.
