# CHERNOBYL_FP — visual asset direction and source screening

**Visual target:** grounded, weathered, overcast Eastern-European exclusion-zone realism, using the user's S.T.A.L.K.E.R.-style reference image as an art-direction cue. This is a material, lighting and environment target—not a request to reproduce another game's protected assets.

## Visual acceptance profile

- **Palette:** low-saturation olive, dirty concrete gray, oxidized brown, faded paint and cold overcast sky. Avoid clean saturated greens and bright toy-like materials.
- **Ground:** broken/dark asphalt, damp soil, muddy tracks, puddles and wet concrete. Wetness must come from the selected PBR maps/material response and scene lighting, not a flat blue tint.
- **Vegetation:** varied deciduous silhouettes, slender pale trunks where appropriate, irregular branch/canopy profiles, dead branches, scrub and sparse dry grass. Avoid repeated identical rounded crowns.
- **Architecture:** aged plaster, exposed concrete, stained masonry, oxidized steel, faded paint, dusty/broken glazing and weathered timber.
- **Atmosphere:** overcast diffuse light, restrained fog, distant atmospheric falloff, localized practical lights and readable near-field contrast.
- **Mobile preparation:** source GLB, exact file revision, byte size, original triangle count, material/texture count and source LOD availability must be recorded. Triangle count is not a source-selection rejection gate; acquire visually suitable models first, then generate LODs, simplify geometry, share decoded geometry/materials, consolidate textures and profile on Android before runtime acceptance.
- **Close-range quality:** preserve detailed near-player geometry and texture response across quality presets; reduce far detail through the existing LOD/visibility system, not by making all nearby objects crude.

## New ambientCG texture candidates

All four pages identify CC0 PBR materials. These are **research candidates only**: no archive has been downloaded in this pass, no exact byte size/SHA-256 has been measured locally, no KTX2 output exists, and none is enabled or counted in the runtime catalog.

| Role | Source page | Proposed 1K archive URL | Published 1K JPG archive size | Why it fits | State |
|---|---|---|---:|---|---|
| Dark rain-wet asphalt | [Asphalt 025 C](https://ambientcg.com/view?id=Asphalt025C) | https://ambientcg.com/get?file=Asphalt025C_1K-JPG.zip | about 8 MB | Explicitly tagged Asphalt / Dark / Rain / Wet; useful for road and parking-lot surfaces | Candidate; inspect map channels and visual scale |
| Damp muddy ground | [Ground 025](https://ambientcg.com/view?id=Ground025) | https://ambientcg.com/get?file=Ground025_1K-JPG.zip | about 9 MB | Explicitly tagged Brown / Clay / Dirt / Mud / Wet; suitable for forest tracks and disturbed soil | Candidate; inspect tiling and wetness |
| Detailed tree bark | [Bark 014](https://ambientcg.com/view?id=Bark014) | https://ambientcg.com/get?file=Bark014_1K-JPG.zip | about 8 MB | Photogrammetry bark surface with tree/forest tags; candidate for close trunk materials | Candidate; inspect scale and channel completeness |
| Mossy bark / organic surface | [Bark 016](https://ambientcg.com/view?id=Bark016) | https://ambientcg.com/get?file=Bark016_1K-JPG.zip | about 9 MB | Newer mossy surface useful for damp, aged woodland details | Candidate; confirm the actual map set and whether it is bark-appropriate |

Source pages list rounded archive sizes; these are not measured file sizes. The source pages state ambientCG materials are CC0. Keep the source page, archive URL, creator/license metadata, measured bytes and SHA-256 in the final source registry after download.


### Broadleaf canopy tree candidate

| Role | Source page | Published geometry | License / author | State |
|---|---|---|---|---|
| Main broadleaf canopy candidate | [Tree Small 02](https://polyhaven.com/a/tree_small_02) | Poly Haven API: 4,652,585 tris; selected 1K glTF: 2,062,487 tris; dimensions [2.921435, 4.292874, 4.649934] m; verified package 100,974,143 bytes | CC0-1.0; Rico Cilliers | Source revision `037f0625ac1eb363f3b1e2ff75813f248496c67b`; source glTF MD5 `63f42b19687332f7b3a5c8b531734d8e`; official 1K alpha map verified. Two generated LOD candidates are in the review artifact; not imported into runtime. | 

This is deliberately a high-detail source candidate. Triangle count is not a rejection reason. The actual GLTF export contains 2,062,487 triangles, while the Poly Haven API reports 4,652,585 for the source asset record; both values are retained rather than conflated. The review pipeline allows up to 128 MiB for a candidate source package; this is a preparation limit, not a proposed in-game download size.

### Additional Poly Haven vegetation candidate

| Role | Source page | Published download | Geometry / features | State |
|---|---|---:|---|---|
| Mid/near-range broadleaf shrub | [Shrub 03](https://polyhaven.com/a/shrub_03) | 1K glTF package: 1,628,793 bytes (7,296-byte JSON + 1,621,497 bytes of dependencies) | 16,955 triangles; API dimensions [1.366932, 0.151203, 0.402784] m; CC0; author Rico Cilliers; LODs listed | Metadata-only candidate; revision `54def63266ae691c3656edadb07e137996c6dde7`, source MD5 `2c1ef10ff17e23f81d29c851d1409c9a`, exact 1K URL recorded by CI; binary/material/alpha inspection and visual fit still required |
| Compact broadleaf scrub | [Shrub 04](https://polyhaven.com/a/shrub_04) | 17.23 MB published full-resolution download | 48K triangles; 0.7 m wide; CC0; LODs listed | New metadata-probe candidate; exact 1K variant/package and materials not yet measured |
| Fern / low understory clump | [Fern 02](https://polyhaven.com/a/fern_02) | 17.07 MB published full-resolution download | 6K triangles; 2.0 m wide; CC0; LODs listed | New metadata-probe candidate; exact 1K variant/package and materials not yet measured |

This is a more compact screening lead than the multi-million-triangle tree scenes, but triangle count is recorded as optimization metadata rather than a hard source-selection gate. The importer must confirm the actual selected GLB variant and its byte size, and the world should instance shared geometry rather than duplicate decoded meshes. The candidate is not yet part of the 21-model pinned inventory.

## Rejected / not admitted model leads

- Current Poly Haven leafy tree scenes are not runtime-ready unchanged because of their geometry and package sizes, but remain valid source candidates. Do not reject them on triangle count alone: acquire and visually review first, then optimize geometry, LODs, textures and packaging before runtime promotion.
- Lightweight low-poly tree listings found outside the source allowlist in Part 2/addendum are not admitted, even where a listing claims CC0. Do not bypass the project's approved source policy to fill the tree count.
- A source-page claim or search snippet is not a substitute for downloading, inspecting the actual GLB, checking the license, measuring triangles/materials/textures and viewing the silhouette in the game.

## Admission checklist

1. Source is one of the approved Part 2/addendum sources and the license is verified on the source page.
2. Exact downloadable file and immutable revision/version are known.
3. Downloaded bytes, SHA-256, archive contents and final runtime output are measured.
4. For models: GLB validity, triangle count, dimensions, material/texture count, alpha usage, LODs and Android memory impact are checked.
5. For textures: matching color/normal/roughness/AO channels are checked; 1K/2K resolution is selected for the actual camera distance; output is converted to KTX2 and size/hash are recorded.
6. Asset is placed on a named world mesh/zone, visually reviewed against the target profile, then added to the generated manifest/catalog.
7. CI source/provenance/catalog checks pass. Only then can the asset be called admitted or shipped.

## Scope note

This document does not authorize weapon or weapon-model work. The asset effort remains focused on vegetation, ground, buildings, weathering, props, materials, lighting and ambient environment.

## Existing model placement pass

The woodland placement pass now uses the existing six Poly Haven source models as 34 instances: 12 shrubs, 8 stumps, 5 deadfall logs, 5 dry-branch piles and 4 dead-branch clusters. The transforms are stored in `assets/manifest/runtime-assets.json`; decoded source geometry/materials are shared by the runtime's instance-clone path.

Placement constraints are checked by `scripts/check-woodland-model-placements.py`: woodland zone/clearing bounds, streaming radius, the central service-track corridor, utility-hut and pump-house clearances, power-line corridor and duplicate coordinates. The test is included in Asset Validation.

This is a placement-density and composition improvement, not new geometry acquisition. The six source GLBs remain the same; living canopy diversity and in-engine visual inspection are still outstanding. Do not count this as a verified visual-quality improvement until CI and a rendered scene review pass.
## Multi-district sourced-prop placement pass

The current runtime manifest uses existing CC0 GLBs as shared-geometry streamed clusters in three distinct environments:

- **Woodland edge:** 34 placements across six GLBs — shrub understory, cut stumps, fallen deadwood and dry branches.
- **Industrial yard:** 4 placements of the existing tire model, in the east staging area rather than across the service road or inside workshop/tank footprints.
- **Village fringe:** 8 placements — four monobloc chairs and four plastic crates distributed across four fenced garden plots.

The three placement audits are:
- `scripts/check-woodland-model-placements.py`
- `scripts/check-industrial-model-placements.py`
- `scripts/check-village-model-placements.py`

All three are wired into Asset Validation and Android APK Build. The latest transforms have passed basic local coordinate/count/clearance predicate checks, but the corresponding CI runs are still pending. A rendered scene inspection is also required before these are called visually verified. No new GLB binaries were added in this pass.


## Poly Haven vegetation candidates — verified source and alpha review (2026-12-22)

Asset Validation run [`51006079342`](https://github.com/smXy-mus/Chernobyl.apk/actions/runs/51006079342) passed the live shortlist probe, downloaded and MD5-verified each selected glTF package and its dependencies, checked glTF URI/material references, found the official 1K alpha maps, combined each alpha map with the diffuse texture as an RGBA PNG, updated a review-only glTF, and uploaded the `vegetation-alpha-review` artifact (6,145,321 bytes; SHA-256 `4a9c9f875a071d86a6786d2a89c8b7f0a6098023af06ad33cef8413bf2193e3d`). The artifact is available from the workflow run page and expires 2026-12-29.

| Candidate | 1K glTF package | Geometry | Source revision / glTF MD5 | Separate 1K alpha map | Prepared RGBA diffuse |
|---|---:|---|---|---|---|
| [Shrub 03](https://polyhaven.com/a/shrub_03) | 1,628,793 bytes | 16,955 tris; [1.366932, 0.151203, 0.402784] m; Rico Cilliers | `54def63266ae691c3656edadb07e137996c6dde7` / `2c1ef10ff17e23f81d29c851d1409c9a` | 79,069 bytes; [source PNG](https://dl.polyhaven.org/file/ph-assets/Models/png/1k/shrub_03/shrub_03_alpha_1k.png); MD5 `57a2d0fd7ea02ebeb8de321652f9f58a` | 1,207,728 bytes; `textures/shrub_03_diff_alpha_1k.png`; MD5 `9a92c379fe4b9a6996c02f6f807facfe` |
| [Shrub 04](https://polyhaven.com/a/shrub_04) | 1,907,514 bytes | 47,813 tris; [0.746786, 0.186920, 0.280670] m; Rico Cilliers | `e2ec49df49d4a6ee25e245f493249e07a42a9b7d` / `eba22f7e018dd3d9ed951150c2092f17` | 42,906 bytes; [source PNG](https://dl.polyhaven.org/file/ph-assets/Models/png/1k/shrub_04/shrub_04_alpha_1k.png); MD5 `c899653f9884941bdb2ada187809f4c8` | 956,047 bytes; `textures/shrub_04_diff_alpha_1k.png`; MD5 `2db0c20562ff1461ae293fcb34e705e9` |
| [Fern 02](https://polyhaven.com/a/fern_02) | 1,146,361 bytes | 6,232 tris; [1.972530, 1.724028, 0.427695] m; Rico Cilliers and Rob Tuytel | `36e2a53d7f23f422640ad368c1f27745de2fef82` / `cf276874d37bfb73c299504a6b355b77` | 114,589 bytes; [source PNG](https://dl.polyhaven.org/file/ph-assets/Models/png/1k/fern_02/fern_02_alpha_1k.png); MD5 `1421e5e36946c23a7ddcc907de89025c` | 847,517 bytes; `textures/fern_02_diff_alpha_1k.png`; MD5 `19b48eb7287c3968217f9d7e07142a45` |

All three are CC0. Their official 1K alpha maps and diffuse textures were both 1024×1024; alpha values varied from 0 to 255. CI verified the source glTF MD5, all dependency MD5s, buffer/image URI resolution, and that no packaged dependency was unreferenced. The derived review packages update the base-color image to PNG RGBA and retain `alphaMode: MASK`.

**Important remaining limitations:**
- The original glTF exports have `alphaMode: MASK` but their diffuse images are JPEGs, with no alpha channel or `COLOR_0` vertex alpha. The separate official alpha maps were not linked in the original exports. The review preparation fixes this for inspection; it does not yet establish final visual quality.
- The selected glTF exports contain no LOD nodes and do not use `MSFT_lod`, even though the source pages list LODs. The review packages explicitly record `lodIncluded: false`.
- No candidate has been added to the 21-model pinned importer allowlist, runtime manifest, generated catalog or APK. They remain `REVIEW_PACKAGE_ONLY_NOT_IMPORTED`.
- Next acceptance gates are LOD generation/selection, visual inspection in the actual woodland scene, Android memory/performance review, and a separate placement audit. Do not count these review packages as shipped assets.

The conversion and checks live in:
- `scripts/probe-polyhaven-candidate.py`
- `scripts/inspect-polyhaven-candidate-package.py`
- `scripts/prepare-polyhaven-vegetation.py`
- `tests/polyhaven-candidate-probe-smoke.py`
- `tests/polyhaven-candidate-package-smoke.py`
- `tests/polyhaven-vegetation-alpha-smoke.py`

The work is limited to sourcing and preparing environmental vegetation. The existing tree-canopy diversity gap remains open.

## Full tree-catalog screening gate (2026-12-22)

The Poly Haven tree category contains 13 source records. The candidate probe now screens the complete category metadata before any large archive is downloaded: immutable source revision, model type, triangle count, and physical dimensions are required. The former 120,000-triangle value is now an optimization warning only. Models above it remain candidates for download and visual review; their metadata is marked `optimizationRequired: true`. No model is rejected solely for polygon count.

The screened source IDs are: `tree_small_02`, `jacaranda_tree`, `fir_tree_01`, `island_tree_02`, `island_tree_01`, `fir_sapling_medium`, `pine_tree_01`, `quiver_tree_02`, `pine_sapling_medium`, `island_tree_03`, `pine_sapling_small`, `fir_sapling`, and `quiver_tree_01`.

**Policy update (2026-12-22): triangle count is metadata, not an asset rejection criterion.** High-poly models remain eligible for acquisition and visual review; the probe records `optimizationRequired: true` above the former 120,000-triangle planning threshold. The threshold is only a signal to schedule LOD generation, geometry reduction, texture/material consolidation, instancing and Android profiling later. Source quality and scene fit take priority. Package download integrity and provenance checks remain in force.


## Review-only vegetation LOD generation (2026-12-22)

A reproducible LOD review stage consumes the alpha-corrected, checksum-verified source packages for Shrub 03, Shrub 04 and Fern 02. It uses the pinned `@gltf-transform/cli@4.5.1` simplifier to produce two derived GLB candidates per source (target vertex ratios 0.65 and 0.35, 2% error tolerance). Asset Validation run `51048533458` passed and generated these measured source-to-LOD triangle counts from the selected GLTF geometry: Shrub 03 `8,287 → 5,385 → 2,894`; Shrub 04 `27,327 → 17,759 → 9,522`; Fern 02 `6,232 → 4,047 → 2,178`. All six derived outputs retained one masked foliage material with its alpha cutoff and achieved a strictly decreasing triangle count. SHA-256 hashes, byte sizes and per-level ratios are recorded in the CI logs and the `vegetation-lod-review` artifact.

This is strictly a review artifact, not a runtime import. Simplification can damage thin leaf cards, alpha edges, branch silhouettes or UV/material appearance; those must be inspected visually. The separate GLBs currently repeat embedded textures, so their combined package size is not yet suitable for runtime use without a shared-texture packaging pass. A level that does not reduce triangle count is explicitly rejected. No runtime manifest, importer allowlist or APK asset inventory is changed by this stage.


## Source selection policy clarification (2026-12-22)

The user explicitly clarified that triangle count must not disqualify an otherwise suitable source model. The Poly Haven importer now records `triangleCount` and `optimizationRequired` in generated provenance metadata and the import audit checks both fields. High-poly assets remain eligible for acquisition; they must be optimized later through LODs, simplification, geometry/material reuse, texture consolidation/compression and Android profiling before final runtime acceptance. The independent package-size/download-integrity limit remains in place and is not a polygon-count filter.


## Tree Small 02 — source and LOD review (2026-12-22)

Asset Validation run [`51104952605`](https://github.com/smXy-mus/Chernobyl.apk/actions/runs/51104952605) passed the live source probe, complete 1K package download, source/dependency MD5 checks, glTF URI/material/accessor validation, alpha-map verification, alpha preparation and review LOD generation.

- Exact source revision: `037f0625ac1eb363f3b1e2ff75813f248496c67b`.
- Selected 1K glTF package: 100,974,143 bytes; source JSON 9,075 bytes; dependencies 100,965,068 bytes, including a 95,102,324-byte geometry buffer.
- Actual selected glTF geometry: 2,062,487 triangles, one mesh, three primitives and three materials (branches, leaves, trunk). Poly Haven API metadata reports 4,652,585 triangles for the broader source record.
- Official 1K leaves alpha map: 264,711 bytes, MD5 `63199ba87a9e8928424bd8c3b8017bd0`; 1024×1024, alpha range 0–255.
- Derived leaves RGBA diffuse: 783,563 bytes, MD5 `54e7aa0b131387db278963ee524498e9`. Only `tree_small_02_leaves` receives the alpha map; branches and trunk remain opaque.

| Variant | Triangles | Reduction from previous |
|---|---:|---:|
| Source GLTF | 2,062,487 | — |
| LOD 1 (target vertex ratio 0.20) | 411,278 | 80.06% |
| LOD 2 (target vertex ratio 0.05) | 102,527 | 75.07% |

Both LOD outputs retained the masked foliage material and passed structural checks. Their status is `REDUCED_REVIEW_CANDIDATE`, not visual acceptance. Thin leaf silhouettes, alpha edges, branch appearance and Android memory/FPS still need review.

Artifacts from run `51104952605`:
- `vegetation-alpha-review`: 57,260,293 bytes; artifact ID `17568035408`.
- `vegetation-lod-review`: 40,778,050 bytes; artifact ID `17566796712`.
- Both expire 2026-12-29. No tree or LOD binary is in the runtime manifest or APK.
