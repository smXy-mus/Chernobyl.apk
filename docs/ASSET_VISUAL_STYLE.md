# CHERNOBYL_FP — visual asset direction and source screening

**Visual target:** grounded, weathered, overcast Eastern-European exclusion-zone realism, using the user's S.T.A.L.K.E.R.-style reference image as an art-direction cue. This is a material, lighting and environment target—not a request to reproduce another game's protected assets.

## Visual acceptance profile

- **Palette:** low-saturation olive, dirty concrete gray, oxidized brown, faded paint and cold overcast sky. Avoid clean saturated greens and bright toy-like materials.
- **Ground:** broken/dark asphalt, damp soil, muddy tracks, puddles and wet concrete. Wetness must come from the selected PBR maps/material response and scene lighting, not a flat blue tint.
- **Vegetation:** varied deciduous silhouettes, slender pale trunks where appropriate, irregular branch/canopy profiles, dead branches, scrub and sparse dry grass. Avoid repeated identical rounded crowns.
- **Architecture:** aged plaster, exposed concrete, stained masonry, oxidized steel, faded paint, dusty/broken glazing and weathered timber.
- **Atmosphere:** overcast diffuse light, restrained fog, distant atmospheric falloff, localized practical lights and readable near-field contrast.
- **Mobile budget:** source GLB, exact file revision, byte size, triangle count, material/texture count and LOD availability must be recorded before admission. Reuse decoded geometry/materials for instances. Do not accept a high-poly source unchanged merely because it looks realistic.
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


### Additional Poly Haven vegetation candidate

| Role | Source page | Published download | Geometry / features | State |
|---|---|---:|---|---|
| Mid/near-range broadleaf shrub | [Shrub 03](https://polyhaven.com/a/shrub_03) | 1K glTF package: 1,628,793 bytes (7,296-byte JSON + 1,621,497 bytes of dependencies) | 16,955 triangles; API dimensions [1.366932, 0.151203, 0.402784] m; CC0; author Rico Cilliers; LODs listed | Metadata-only candidate; revision `54def63266ae691c3656edadb07e137996c6dde7`, source MD5 `2c1ef10ff17e23f81d29c851d1409c9a`, exact 1K URL recorded by CI; binary/material/alpha inspection and visual fit still required |
| Compact broadleaf scrub | [Shrub 04](https://polyhaven.com/a/shrub_04) | 17.23 MB published full-resolution download | 48K triangles; 0.7 m wide; CC0; LODs listed | New metadata-probe candidate; exact 1K variant/package and materials not yet measured |
| Fern / low understory clump | [Fern 02](https://polyhaven.com/a/fern_02) | 17.07 MB published full-resolution download | 6K triangles; 2.0 m wide; CC0; LODs listed | New metadata-probe candidate; exact 1K variant/package and materials not yet measured |

This is a more plausible mobile screening lead than the previously rejected multi-million-triangle tree scenes, but 17K triangles per source instance is not automatically cheap when repeated. The importer must confirm the actual selected GLB variant and its byte size, and the world should instance shared geometry rather than duplicate decoded meshes. The candidate is not yet part of the 21-model pinned inventory.

## Rejected / not admitted model leads

- Current Poly Haven leafy tree scenes screened in DEC-06 are not admitted unchanged because their published triangle counts and archive sizes exceed the intended mobile budget.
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


## Poly Haven Shrub 03 — metadata probe result (2026-12-22)

The live, read-only API probe ran in Asset Validation run `50975683034` on revision `5301a1fa8af5c6b68537327332b4ead3f567b10a`. It selected the lowest-resolution glTF variant and reported:

- Source page: https://polyhaven.com/a/shrub_03
- Exact source URL: https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/shrub_03/shrub_03_1k.gltf
- Immutable Poly Haven `files_hash`: `54def63266ae691c3656edadb07e137996c6dde7`
- Source-file MD5: `2c1ef10ff17e23f81d29c851d1409c9a`
- 16,955 triangles; API dimensions normalized from millimetres to metres: [1.366932, 0.151203, 0.402784]
- 7,296-byte glTF JSON plus 1,621,497 bytes of dependencies; total package 1,628,793 bytes.
- License CC0-1.0; author Rico Cilliers; LODs are listed on the source page.

The result is explicitly `CANDIDATE_ONLY_NOT_IMPORTED`. The probe did not download the binary, inspect the GLTF scene/material/alpha setup, render it, or add it to the 21-model importer allowlist. The website's 15.67 MB figure is the published full-resolution download, not the measured 1K package. Do not describe this as a shipped or visually accepted asset.

The first live probe exposed report-quality problems: the nested API key was being mistaken for a complete source path, dimensions were printed without unit normalization, and the API omits a dependency URL when it can be resolved relative to the selected glTF. The follow-up probe now derives the path from the exact HTTPS source URL, retains raw millimetres, reports metres for world-space use, resolves relative dependency URLs safely, rejects traversal/insecure paths and validates sizes/optional MD5s. The CI shortlist has also expanded to Shrub 04 and Fern 02. Offline tests cover these contracts; the follow-up code and newly added live candidates are pending the latest CI run.
