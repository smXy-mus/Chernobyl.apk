# CHERNOBYL_FP — project state

**Latest Asset Validation revision:** `42d7c934f2422281e9a97a894055167c249f788c` (2026-12-22). Asset Validation run `51104952605` completed successfully, including the high-poly source policy, Tree Small 02 package/alpha verification, generated LOD review, manifest/import audits, browser tests and artifact uploads. The matching Android APK Build run `51104952594` is pending. This is a CI result, not a physical-device acceptance test.
**Branch:** `main`
**Audit date:** 2026-12-22
**Repository:** `smXy-mus/Chernobyl.apk`

## Specification archive

All required original specifications are now stored in the repository as separate, unmodified files:

- `docs/specifications/prompt-1.md`
- `docs/specifications/prompt-2.md`
- `docs/specifications/prompt-2-addendum.md`
- `docs/specifications/prompt-3.md`
- `docs/specifications/prompt-4.md`

The addendum is additive; it does not replace Part 2.

## Current implementation map

The main engine modules already exist; the work is an audit and conformance pass, not a blank-slate implementation:

- Core: `app/src/main/assets/game/engine/core/{renderer,quality,loop,performance,webgl-lifecycle}.js`
- World: `app/src/main/assets/game/engine/world/world.js`
- Player: `app/src/main/assets/game/engine/player/player.js`
- Input: `app/src/main/assets/game/engine/input/input.js`
- Saves: `app/src/main/assets/game/engine/save/save.js`
- Tests: `app/src/main/assets/game/engine/test/auto-test.js`
- Integration: `app/src/main/assets/game/engine/index.js`, `app/src/main/assets/index.html`
- Asset delivery: `app/src/main/assets/game/asset-manager.js`, `asset-runtime.js`, `app/src/main/assets/manifest.js`

The repository contains 296 tracked files at the audited tree snapshot. The game already has a large world module and multiple runtime systems, but that is not equivalent to acceptance-complete implementation.

## Asset audit pipeline

- Android CI generates the 13-column exact asset catalog from the packaged manifest, validates that every bundled URL appears exactly once with exact byte size and SHA-256, and uploads the catalog plus runtime/source manifests and generated app manifest as the `chernobyl-asset-audit` artifact.
- The catalog checker is `scripts/check-asset-catalog.py`; it validates all 13 columns against the generated manifest, including exact sizes, SHA-256, upstream revision/MD5/variant and direct source-file URLs. `scripts/build-asset-manifest.py` maps converted ambientCG textures back to their exact source archive URLs; Poly Haven source URLs come from the pinned importer. The full 13-column comparison passed in Asset Validation and Android Build run `50891007221` / `50891007431` on `dfa44c2`. A follow-up check `scripts/check-third-party-source-urls.py` independently cross-checks all 22 ambientCG source IDs against `asset-sources.json` and requires direct HTTPS URLs plus pinned revision/MD5 for all 21 Poly Haven models. The strict check passed Asset Validation run `50901702849`; Android workflow integration then passed in Android APK Build run `50902222573` (#1886).

## Visual asset direction

- `docs/ASSET_VISUAL_STYLE.md` records the muted, overcast environmental target, four ambientCG CC0 page-level candidates, and three Poly Haven vegetation candidates. Asset Validation run `51006079342` verified their 1K glTF packages, separate alpha-map checksums and RGBA review conversions. The generated `vegetation-alpha-review` artifact is 6,145,321 bytes. These are review-only packages: none is in the importer allowlist, runtime manifest or APK; the glTF exports still lack LOD nodes and require visual review. The living tree-canopy gap remains open.
- The woodland placement pass expands six existing Poly Haven models into 34 instances; Asset Validation run `50906886235` passed after the downloader was fixed to preserve reviewed instance metadata. The industrial-yard pass adds four `old_tyre.glb` instances; the village pass adds four chairs and four crates across four fenced gardens; the central-district pass moves two existing furniture props clear of the Palace of Culture footprint. The five import/placement audits all passed Asset Validation run `50909731930` and Android APK Build run `50909732002`.


## Vegetation alpha review packages

- Asset Validation run [`51006079342`](https://github.com/smXy-mus/Chernobyl.apk/actions/runs/51006079342) passed the official 1K alpha-map discovery, source/dependency MD5 checks, glTF package inspection, RGBA composition tests, dimension mismatch guard, browser tests and review artifact upload.
- Three review packages were generated: Shrub 03, Shrub 04 and Fern 02. Each separate 1K alpha map matched the 1024×1024 diffuse texture and had a verified MD5. The derived RGBA diffuse textures and source provenance are documented in `docs/ASSET_VISUAL_STYLE.md`.
- Artifact: `vegetation-alpha-review`, 6,145,321 bytes, SHA-256 `4a9c9f875a071d86a6786d2a89c8b7f0a6098023af06ad33cef8413bf2193e3d`, artifact ID `17525470170`, available from the linked workflow run until 2026-12-29.
- These remain review-only. No runtime import, placement or visual acceptance has occurred. The source glTF exports have no LOD nodes; LOD work and rendered scene review remain open.
- The progress scorecard remains `57.4%`; no requirement status was promoted based solely on metadata or review-package generation.


## Sourced model placement map

- `docs/ASSET_PLACEMENT_MAP.md` records exact world transforms for the 52 roots in the committed 15-model manifest and the six additional CI-generated models (58 roots across all 21 pinned Poly Haven models). It records seven automated placement/import audits, including the new school furniture, corridor lighting and CI-generated ladder gate. The school audit passed in Asset Validation run `51004461508` and Android APK Build run `51004461415`; rendered scene review and the tree-canopy gap remain open.

## Audio asset research

- `docs/ASSET_AUDIO_CANDIDATES.md` records four CC0 Freesound page-level candidates for wind, gravel footsteps, metallic creak and industrial ambience. They are research candidates only: no binary has been downloaded, hashed, converted or admitted to the runtime catalog. AST-05 remains open until exact files and licenses are verified and the recordings are integrated.

## Confirmed strengths

- Android manifest has no INTERNET permission; the native shell is designed around local APK resources.
- Three.js r160 module graph, WebGL2 renderer, ACES/sRGB, generated gradient environment and a single optional fullscreen post pass exist. Saved pixel-ratio scaling is wired into the renderer; active shadows use PCFSoft at 1024 for Medium/High.
- Fixed 60 Hz simulation with render interpolation exists.
- World has three LOD tiers, hysteresis thresholds, instanced meshes, billboards (25 m activation), object pools, collision grid and AABB/sphere collider support. Zone streaming reuses its Set and interaction-prompt updates reuse scratch vectors.
- Player has first-person camera, FOV/height settings, gravity, jump, crouch, movement sway and smooth interaction look.
- Input has touch pointer capture, action buttons, keyboard controls and pointer lock.
- Save manager has three manual slots, auto slot, 30-second autosave, quick save and confirmed deletion.
- An in-app autotest overlay and browser/Node smoke-test suites exist.
- The committed packaged asset catalog lists 197 files: 107 embedded glTF models, 15 Poly Haven GLB models, 66 ambientCG KTX2 maps (22 PBR sets) and 9 mono OGG ambience files. The CI-generated package catalog on run `50901053968` contained 208 files: 112 embedded glTF models, 21 Poly Haven GLBs, 66 KTX2 maps and 9 OGG files; CI generated five additional embedded models and downloaded six additional Poly Haven models. This does not complete the recorded Freesound SFX or licensed music requirements.

## Recent runtime lifecycle correction

- RAM-cached binary assets with multi-zone manifest ownership are retained until the final referencing zone unloads and reacquire references when a zone is re-entered; decoded GLB/KTX2 cache hits and in-flight joins now register their zone with the binary cache too; concurrent `AssetManager.init()` calls are rejected while initialization/download work is active, preventing stale manifest/cache races. Browser scenarios cover both behaviors. GLB resources are now reference-counted by zone, including zones joining an in-flight decode. Releasing one zone no longer disposes shared geometry/materials still used by another zone; the resource is released after its final zone exits.
- Every zone now receives its own cloned Object3D roots from the decoded GLB template; geometry/materials remain shared. Late model/texture/HDRI completions are ignored after zone unload, preventing orphaned scene roots and stale-load cleanup of a newer zone.
- `tests/asset-runtime-lifecycle-smoke.mjs` exercises sequential cache reuse, concurrent zone requests, early zone cancellation, and final release. `tests/engine-systems-smoke.mjs` covers cross-zone root isolation, shared geometry/materials, and unload-during-decode cancellation.

## Known conformance gaps

1. Shadow filtering and map size now match Part 4: PCFSoft, 1024 on Medium/High, Low shadows disabled; CI smoke tests verify shadow-camera tracking.
2. Current framebuffer caps in `quality.js` are 921,600 / 921,600 / 2,073,600, not the Part 4 requested 1.2 M / 2.0 M / 2.0 M. The previously approved dimensions remain Low 1280×720, Medium 1280×720, High 1920×1080; the High resolution itself is 2,073,600 pixels and conflicts with a strict 2.0 M cap.
3. No explicit user-controlled pixel-ratio setting is wired into settings.
4. Most of the first playable district is still procedurally assembled geometry; Part 2 now explicitly requires real open-pack models/textures for primary content.
5. The world still creates a procedural 64×64 surface-noise texture. That may remain only if treated as a minor detail layer, not a replacement for sourced PBR surfaces.
6. Audio docs describe synthesized ambience, footsteps and radio/static/creak cues; the requested verified Freesound CC0/CC-BY main effects library is not complete. Licensed music is not yet integrated.
7. Save integration has a 30-second auto timer, quick save and location-change autosave through `setLocation`; add a dedicated regression test for the location-change trigger.
8. The engine's smoke tests do not yet prove every requested movement case (stairs/slopes/ladders), all scene transitions, or all audio/asset failure cases.
9. Physical Android testing remains necessary for actual FPS, RAM, thermals, WebView behavior, multitouch and offline persistence.

See `docs/SPEC_TRACEABILITY.md` for requirement-by-requirement status and `docs/DECISIONS.md` for unresolved cross-prompt conflicts.

## Current unverified placement work (2026-12-22)\n\n- Added `scripts/check-industrial-workshop-placements.py` and `scripts/check-school-model-placements.py` to both Linux workflows. The industrial workshop audit pins four CI-generated prop transforms; the school audit pins three classroom furniture models, ceiling lighting and the CI-generated maintenance ladder. Both require valid transforms/scales and zone/footprint containment. The latest completed workflow attempts were cancelled during rapid sequential commits; no pass is claimed for these two new gates. The newest runs must be checked before either decision is marked VERIFIED.\n\n## CI at audit time

- Asset validation: run `50891007221` completed successfully on `dfa44c2febbeaa82def610aee60a6ab9f089b7d5`; 13-column catalog/source URL validation, all manifest/source checks, JavaScript checks and browser integration scenarios passed.
- Android APK build: run `50891007431` completed Debug and Release APK builds on `dfa44c2febbeaa82def610aee60a6ab9f089b7d5` and uploaded `chernobyl-android-apks` (244,485,084 bytes) plus `chernobyl-asset-audit` (62,423 bytes).
- The committed static catalog reports 197 files (107 embedded glTF, 15 committed Poly Haven GLB, 66 KTX2 maps and 9 OGG ambience files). The validated CI-generated catalog reports 208 files (112 embedded glTF, 21 Poly Haven GLB, 66 KTX2 and 9 OGG); CI generation adds five embedded models and downloads six additional Poly Haven models. All 21 selected Poly Haven models are mandatory and now have immutable `files_hash` source-revision pins; the import audit also checks GLB headers, CC0 provenance, source-file MD5/URL/variant and reviewed placement.
- Physical Android performance/compatibility acceptance has not been run.
- No physical Android benchmark is claimed.

## Asset downloader hardening

- `scripts/download-polyhaven-models.py` now writes downloads to a staging file, verifies the staged output, copies it beside the destination and uses `os.replace` for atomic publication.
- A failed or interrupted upstream download no longer deletes an already verified model from the working tree.
- `tests/polyhaven-downloader-smoke.py` covers failed publication preserving the previous file, successful atomic replacement, mandatory 21-model inventory and ZIP path-traversal rejection.
- `scripts/check-polyhaven-imports.py` audits all 21 GLBs and their provenance/placement metadata; both Linux workflows run it before manifest generation. The downloader now locks all 21 models to exact immutable Poly Haven `files_hash` revisions, captured from a successful CI import and promoted into `PINNED_FILES_HASH`; the smoke test requires a complete 21/21 lock.
- The runtime manifest builder and generated catalog preserve upstream source-file MD5, exact selected variant path and source URL for every imported Poly Haven model.
- The streamed model loader now accepts a list of per-asset instance transforms. It decodes each GLB once, clones only the Object3D hierarchy, shares geometry/material resources, and removes all placements when the zone unloads.
- Woodland primitive stump cylinders were removed. The woodland pass expands five sourced Poly Haven GLBs into 34 shared-geometry instances: 12 shrubs, 8 stumps, 5 deadfall logs, 5 dry-branch piles and 4 additional dead-branch clusters. Asset Validation run `50906886235` passed its placement audit. The industrial pass adds four `old_tyre.glb` placements, with clearance checks for the service road, workshops, tanks and fences. The village pass adds four chairs and four crates across four fenced gardens, checked against house footprints and both lanes. A central-district correction moves the existing street seating and trash can clear of the Palace of Culture footprint, with a dedicated building/landmark/prop clearance audit. All five model/placement audits passed both Asset Validation run `50909731930` and Android APK Build run `50909732002`. These passes change transforms only, not the number of bundled model files. Procedural living birch/poplar canopy remains a major gap.

## Next engineering order

1. Resolve the two specification conflicts in `DECISIONS.md` without silently changing Part 1 or Part 4.
2. Complete the asset source/provenance/audio gate from Part 2 and its addendum; keep primary environment content pack-sourced.
3. Fix renderer conformance (pixel ratio/caps, shadow filter/map policy) and add boundary tests.
4. Close world/player/input/save/autotest gaps in the traceability matrix.
5. Run CI after each coherent patch, then test the built APK on the target Android device and record measured results.

Do not develop Part 5/6 story or integration scope unless separately authorized.


## Poly Haven Shrub 03 discovery gate (2026-12-22)

- Live metadata probe and offline tests passed in Asset Validation run `50975683034` on `5301a1fa8af5c6b68537327332b4ead3f567b10a`.
- The selected 1K glTF package is 1,628,793 bytes, 16,955 triangles, with dimensions normalized to metres. Exact source revision and MD5 are recorded in `docs/ASSET_VISUAL_STYLE.md`.
- The candidate remains excluded from `PINNED_FILES_HASH`, `ASSETS`, the runtime manifest and the packaged catalog. It is not yet a downloaded, validated or visually reviewed runtime asset.
- The follow-up hardening of the probe's source-path, unit-normalization and dependency-integrity reporting was committed after that successful run. It is pending its own CI verification; do not mark it verified before the new run passes.
- The corresponding Android build run `50975683047` passed Debug/Release packaging, but that build does not include Shrub 03.


## Vegetation LOD review pipeline (2026-12-22)

- Added a CI-only LOD review generator for the three checksum-verified Poly Haven alpha-fixed vegetation packages. It creates two simplification candidates per source and records source/output hashes, triangle counts, actual reduction ratios, byte sizes, and masked-material preservation.
- The LOD generator is review-only. It does not modify the runtime manifest, the 21-model Poly Haven importer allowlist, or APK contents. Alpha-edge/silhouette visual inspection and Android memory/performance checks remain mandatory before any promotion.
- Asset Validation run `51048533458` completed successfully. Measured source-to-LOD triangle counts: Shrub 03 `8,287 → 5,385 → 2,894`; Shrub 04 `27,327 → 17,759 → 9,522`; Fern 02 `6,232 → 4,047 → 2,178`. All six outputs retained masked materials and reduced triangles at each step. The outputs are review candidates only: visual alpha-edge/silhouette inspection and Android performance checks remain open. A separate artifact upload now preserves the LOD packages for review.


## Asset-selection policy update (2026-12-22)

- User clarified that triangle count must not disqualify visually suitable source assets. The former 120,000-triangle threshold is now a non-blocking optimization warning only.
- Poly Haven candidate probing accepts any positive triangle count and records `optimizationRequired` above the former threshold. Tree catalog screening no longer rejects high-poly models.
- Acquisition still requires verified source revision, provenance, valid downloadable package/dependencies and license. Runtime promotion still requires visual review and Android profiling; optimization is a later engineering stage, not a discovery gate.


## High-poly asset selection policy (2026-12-22)

- User clarified that triangle count is not a source-selection rejection criterion. High-poly vegetation and environmental models remain eligible when their visual quality, license, source revision, package integrity and placement fit are suitable.
- The Poly Haven downloader no longer skips selected models above 120,000 triangles. It records source `triangleCount` and `optimizationRequired` metadata; the import audit validates those fields. The 120,000 value is an optimization warning only.
- This is a pipeline policy/code change, not new shipped content. High-poly tree candidates have not yet been added to the 21-model runtime inventory. LOD generation, texture consolidation, packaging and Android profiling remain required before runtime promotion.
- Commits: `ed73d0c` (importer), `36200c6` (import audit), `ac137a0` (regression test), `ffb86d8` (tree review candidate), `ee5f812` (foliage-only alpha targeting), `f489188` (tree-specific LOD generation), and `42d7c93` (LOD regression test), followed by the documentation updates in `8c4cbf0`, `2353b23`, and `f934377`.


## Tree Small 02 source and LOD review (2026-12-22)

- Asset Validation run [`51104952605`](https://github.com/smXy-mus/Chernobyl.apk/actions/runs/51104952605) passed.
- Tree Small 02 (Poly Haven CC0, Rico Cilliers) is review-only. Exact selected 1K package: 100,974,143 bytes; immutable source revision `037f0625ac1eb363f3b1e2ff75813f248496c67b`; source glTF MD5 `63f42b19687332f7b3a5c8b531734d8e`.
- Poly Haven API reports 4,652,585 triangles; the selected glTF export contains 2,062,487 triangles. The discrepancy is recorded explicitly.
- The official 1K leaves alpha map was checksum-verified and applied only to the `tree_small_02_leaves` material. Branch and trunk materials were left opaque.
- Generated review LODs: 411,278 triangles (LOD1, target vertex ratio 0.20) and 102,527 triangles (LOD2, target vertex ratio 0.05). Both retained the masked foliage material and passed structural validation.
- Artifacts: `vegetation-alpha-review` 57,260,293 bytes (ID `17568035408`); `vegetation-lod-review` 40,778,050 bytes (ID `17566796712`); both expire 2026-12-29.
- No tree binary or LOD variant has been added to the runtime manifest or APK. Visual silhouette/alpha-edge inspection, texture consolidation, runtime LOD switching and Android performance testing remain open.
