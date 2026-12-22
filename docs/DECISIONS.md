# CHERNOBYL_FP — technical decisions and unresolved conflicts

## DEC-01 — Remote first-run download vs Android manifest without INTERNET

**Sources**
- Part 1: Android manifest must not request INTERNET or unnecessary permissions.
- Part 3 and Part 2 addendum: first launch downloads assets, stores them persistently, retries failed transfers and then runs offline.

**Conflict**
A WebView running inside an APK cannot fetch remote HTTP(S) assets if the Android application has no INTERNET permission. The current native shell also blocks WebView network loads. IndexedDB/Cache API can persist data but cannot create network access.

**Current implementation**
Runtime assets are packaged locally in the APK. The generic asset manager contains retry/download behavior for browser staging and test scenarios; production Android is configured offline-only.

**Proposed default**
Preserve the explicit Part 1 no-INTERNET rule and make the APK carry the required first-run asset set. Treat “first download” as acquisition/build-time packaging, not an Android runtime network transfer. If remote optional-content downloads are later desired, that requires an explicit change to Part 1 (permission, network security and privacy review), not a silent code change.

**Status:** IN PROGRESS — decision needs explicit user confirmation before changing Android permissions or promising runtime downloads.

## DEC-02 — Exact 2.0-million-pixel High cap vs 1920×1080

**Sources**
- Earlier persistent graphics requirement: High = 1920×1080; Medium/Low = 1280×720.
- Part 4: Low cap 1.2 million; Medium and High cap 2.0 million.
- Existing quality test asserts exact 1920×1080 for High.

**Conflict**
1920×1080 is 2,073,600 pixels, which exceeds a strict 2,000,000-pixel cap by 73,600 pixels.

**Options to decide**
- Preserve exact 1080p High and interpret 2.0 M as a rounded budget (actual cap 2,073,600); or
- Enforce strict 2,000,000 and scale High slightly below 1080p.

**Proposed default**
Keep the explicitly requested 1920×1080 High target and record the cap as 2,073,600 (the exact pixel count), unless the user prefers strict 2,000,000. Low/Medium remain 1280×720 as previously specified.

**Status:** IN PROGRESS — do not alter quality constants until resolved.

## DEC-03 — Asset sourcing vs procedural world blockout

**Sources**
- Part 2 and its addendum: do not procedurally generate primary models/textures; use real open packs.
- Part 4: allows procedural minor details and a code-generated gradient sky.
- Existing world implementation still creates much of the playable district from procedural primitives and a procedural surface-noise texture.

**Resolution**
Primary building shells, street furniture, vegetation, props and PBR surface maps must be sourced from verified packs or reviewed original hand-authored assets with explicit provenance. Procedural geometry is restricted to small details, collision helpers, simple sky and effects. The existing procedural district is a temporary blockout, not final compliant content.

**Status:** IN PROGRESS — replace blockout content progressively; do not call the asset phase complete while primary environment content remains procedural.

## DEC-04 — Shadow policy across quality presets

**Sources**
- Part 4: one directional light, PCFSoft, 1024 shadow map, with presets permitted to change shadow-map size.
- Existing code: Low disabled/512, Medium 1024, High 2048; renderer uses PCFShadowMap.

**Resolution**
One directional shadow-casting light remains the invariant. Renderer now uses PCFSoft. Low keeps shadows disabled (512 configured but unused); Medium and High both use a 1024 map. `World.updateShadowCamera` follows the player, and the engine systems smoke test covers this behavior.

**Status:** VERIFIED — asset-validation workflow run #1908 passed on revision `803e333`.

## DEC-05 — Audio provenance

**Sources**
- Part 2 addendum requires pack-sourced main effects and no synthesized speech/core effects.
- Current audio implementation includes original synthesized ambience/footstep/static/creak cues.

**Resolution**
Keep procedural audio only for the narrow permitted cases (ambient music bed and rare phantom accents). Replace primary environmental/interaction/footstep/combat effects with verified OGA/Freesound files under CC0 or CC-BY. Store per-file attribution and normalize/convert to OGG mono where positional.

**Status:** IN PROGRESS — current soundscape is a placeholder, not a completed licensed audio set. Four CC0 Freesound page-level candidates are recorded in `docs/ASSET_AUDIO_CANDIDATES.md`; none is accepted until its actual binary, checksum, conversion and runtime use are verified.

## DEC-06 — Mobile vegetation asset admission gate

**Sources**
- Part 2: tree and shrub models must come from real open packs, with format, polygon budget and LOD availability recorded.
- Part 4: vegetation must support instancing and three LOD tiers; small distant foliage may use billboards beyond 25 m.
- Current target: weak Android devices and a bounded offline APK payload.

**Screening results**
- Poly Haven [Tree Small 02](https://polyhaven.com/a/tree_small_02) is CC0 and has LODs, but the published model is about 5 million triangles and its full download is about 263 MB.
- Poly Haven [Island Tree 03](https://polyhaven.com/a/island_tree_03) is CC0, but is also about 5 million triangles and about 348 MB.
- Poly Haven [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) is CC0, but the published scene is about 8 million triangles and about 957 MB.
- The reviewed Kenney Nature Kit trees are lightweight, but their flat/simple geometry is not suitable as the main close-range leafy canopy for this project's visual target.
- Poly Haven [Shrub 03](https://polyhaven.com/a/shrub_03) is a plausible shrub candidate: the source page lists 17K triangles, a 15.67 MB download, CC0 and LODs. It is not admitted yet because the exact glTF variant/revision, downloaded bytes, materials/alpha behavior and in-game fit have not been checked.

**Resolution**
Do not import these high-poly tree scenes unchanged, and do not use the very low-detail pack trees as the main near-player canopy merely to increase the asset count. Keep them as rejected candidates until a verified lower-cost LOD/decimation pipeline and a visual review demonstrate that the exported GLB meets mobile memory, download and silhouette budgets. The existing procedural birch/poplar canopy remains a known temporary non-compliant blockout and must be replaced with sourced, reviewed vegetation assets.

**Status:** IN PROGRESS — no new tree model is admitted by this screening. Continue searching approved sources for a suitable low-cost leafy tree and shrub set; record exact source revision, license, author, GLB size, triangle count and LODs before import.

## DEC-07 — S.T.A.L.K.E.R.-style grounded environmental art direction

**Sources**
- User-provided visual reference: overcast exclusion-zone woodland, damp ground, weathered concrete, muted vegetation and atmospheric depth.
- Part 2 and its addendum: use real approved open-pack PBR textures/models; preserve source/license/provenance; keep mobile budgets and close-range detail.
- Part 4: retain near-player geometry detail across quality presets; use LOD, instancing, fog and lighting for performance/readability.

**Resolution**
Use a restrained, low-saturation, photorealistic environmental profile: dark rain-wet asphalt, damp mud, aged bark, moss, dry scrub, weathered concrete and oxidized metal; cloudy diffuse lighting and controlled atmospheric depth. The visual checklist and current source-page screening are documented in `docs/ASSET_VISUAL_STYLE.md`.

**Screening result**
Four ambientCG CC0 texture pages have been identified for wet asphalt, muddy ground, tree bark and mossy bark. They remain page-level candidates only. Their archive sizes are rounded page figures; no exact bytes, SHA-256, downloaded source archive, converted KTX2 or runtime integration is claimed. External model listings outside the approved source allowlist are explicitly not admitted.

**Status:** IN PROGRESS — visual direction is documented, but the new texture candidates must pass download, exact-file/hash, channel, KTX2, target-mesh and CI checks before admission. No new model or texture is counted as shipped by this decision.

## DEC-08 — Woodland model placement density and clearance

**Sources**
- Part 2: sourced vegetation, deadwood and environmental props must be recorded with exact placement and mobile budgets.
- Part 4: instance repeated vegetation/props and keep LOD/culling performance constraints.
- Current world layout: woodland clearing centered at `(-250, -245)`, a north/south service track, utility hut, pump house and west-side power-line corridor.

**Resolution**
Reuse the existing six Poly Haven woodland GLBs as 34 streamed instances: 12 shrubs, 8 stumps, 5 fallen trunks, 5 dry-branch piles and 4 dead-branch clusters. Keep the decoded geometry/materials shared through the existing model-instance path. Validate every transform against the woodland footprint, zone radius and clearances in `scripts/check-woodland-model-placements.py`.

The first CI pass exposed that the Poly Haven downloader replaced the entire per-model metadata record and erased reviewed `instances`. The downloader now merges verified source fields into existing metadata, preserving reviewed transforms and unrelated review fields; `tests/polyhaven-downloader-smoke.py` covers this regression.

**Status:** VERIFIED in Asset Validation run `50906886235` on revision `0e28a24b`; the same revision's Android APK Build run `50906886301` also succeeded. The Android workflow is now being extended to run the placement audits before packaging. No new geometry binaries were added, and the living birch/poplar canopy replacement remains outstanding.

## DEC-09 — Industrial yard debris placement

**Sources**
- Part 2: industrial/environment props should use sourced glTF/GLB models with documented provenance and deliberate placements.
- Part 4: repeated props should reuse shared decoded geometry and remain within streamed-zone and mobile constraints.
- Current industrial layout: service road at x=250, four workshop footprints at z=-220, three storage tanks at z=-286, and perimeter fencing.

**Resolution**
Expand the existing Poly Haven CC0 `old_tyre.glb` into four debris placements in the east-side yard staging area. Keep the placements away from the north/south service road, workshop footprints, storage tanks and perimeter fences. Validate the exact transforms in `scripts/check-industrial-model-placements.py` as part of Asset Validation.

**Status:** VERIFIED — Asset Validation run `50909731930` and Android APK Build run `50909732002` passed the industrial placement audit. A rendered scene review is still required; no new model binary was added.

## DEC-10 — Village garden prop placement

**Sources**
- Part 2: residential-fringe furnishing/storage props must be sourced, attributed and deliberately placed.
- Part 4: repeated props use shared decoded geometry and stay clear of player routes and collision geometry.
- Current village layout: twelve detached houses, 18 x 17 m fenced garden plots, a north/south lane at z=235 and a cross-lane at z=170.

**Resolution**
Use the existing Poly Haven CC0 monobloc chair and plastic crate GLBs in four separate garden plots. Keep each pair inside its assigned fence, away from the house footprints and both lanes. Validate all eight transforms in `scripts/check-village-model-placements.py`.

**Status:** VERIFIED — Asset Validation run `50909731930` and Android APK Build run `50909732002` passed the village placement audit. A rendered scene review remains outstanding.

## DEC-11 — Central district street-furniture clearance

**Sources**
- Part 2: central Pripyat requires sourced public-realm furniture props.
- Part 4: streamed GLB placement must respect the walkable environment and scene geometry.
- Current central layout: the Palace of Culture Energetik, fairground, stadium, parked vehicles, repeated lamps and existing courtyard benches.

**Finding**
The original modular seating transform at `(18, -24)` fell inside the Palace of Culture Energetik's opaque shell footprint. The trash-can transform at `(14, -18)` sat immediately beside that same facade.

**Resolution**
Relocate the existing modular seating and metal trash can to the open central-district green at `(15, -95)` and `(20, -95)`. The new `scripts/check-central-furniture-placements.py` audit checks the known building footprints, stadium, playground, parked van, lamp posts, existing benches and spacing between the two props.

**Status:** VERIFIED — Asset Validation run `50909731930` and Android APK Build run `50909732002` passed the central-furniture placement audit, including the microdistrict facade and street-clearance checks. A rendered scene review remains outstanding.

## DEC-12 — CI-only industrial workshop prop placement gate

**Context:** Four of the 21 pinned Poly Haven models are generated only during CI and placed together on the industrial workshop apron: `industrial_storage_cart`, `portable_generator`, `tool_cart` and `metal_office_desk`. Their transforms were previously covered only by generic import/zone validation, unlike the tire cluster.

**Decision:** Add `scripts/check-industrial-workshop-placements.py` to both Asset Validation and Android APK Build. It pins the reviewed coordinates, requires finite positions and positive scales, treats an omitted rotation as the manifest's zero-rotation default while rejecting malformed explicit rotations, checks the industrial streaming radius and east-side apron, keeps the service-road buffer clear, and enforces at least 5 m separation between props. A dedicated regression test covers omitted, valid and malformed rotation values.

**Status:** VERIFIED — Asset Validation run `50972519056` and Android APK Build run `50972519148` both passed after the rotation-default correction. The separate regression test and final workflow wiring were added in later commits and require their own non-cancelled run.
\n## DEC-13 — School furniture, corridor lighting and maintenance ladder placement gate\n\n**Context:** The school environment contains three sourced classroom furniture models, a sourced ceiling-light fixture and a maintenance ladder generated by the CI Poly Haven importer. Their transforms previously had only generic import and zone validation.\n\n**Decision:** Add `scripts/check-school-model-placements.py` to both Asset Validation and Android APK Build. Pin the five reviewed positions, require finite transforms and positive scales, keep all floor props grounded, verify the ceiling fixture height, and keep the group inside the reviewed school interior footprint and `zone-estate`.\n\n**Status:** VERIFIED — Asset Validation run `50972519056` and Android APK Build run `50972519148` both passed with the school-placement audit included. Rendered in-game visual review remains outstanding.\n

## DEC-14 — High-poly source assets are eligible; optimize after selection

**Sources**
- Part 2 requires real source models and asks that their polygon budgets and LOD availability be recorded.
- Part 4 requires LOD, instancing, pooling and mobile performance work.
- The Part 2 addendum says the visual result should be driven by sourced materials, lighting and silhouette quality, with optimization for weak Android performed during preparation/runtime integration.
- User clarification (2026-12-22): triangle count is not a reason to reject a visually suitable source; optimize it later.

**Decision**
Select source assets by visual fit, provenance, license, model integrity and useful detail first. Record the original triangle count and set `optimizationRequired` when the source exceeds the former 120,000-triangle planning marker. Never skip or reject a model solely because of triangle count. Geometry reduction, LOD generation, shared geometry/materials, texture consolidation/compression and Android profiling happen after source selection and before final runtime acceptance. Existing download/package-integrity limits remain separate from polygon count.

**Status:** VERIFIED for importer policy and review pipeline — Asset Validation run `51104952605` passed high-poly source probing, import metadata checks, alpha preparation and Tree Small 02 LOD generation. This does not constitute visual acceptance or Android performance acceptance.
