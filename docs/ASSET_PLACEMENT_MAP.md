# CHERNOBYL_FP — sourced model placement map

**Source of truth:** `assets/manifest/runtime-assets.json` plus the six CI-only model specifications in `scripts/download-polyhaven-models.py`.
Coordinates are world-space `[x, y, z]` in metres. For assets with an `instances` array, those transforms replace the single base transform at runtime.

## Opening block revision (2026-12-28)

The facade window pass raises first-storey glazing centres to 1.65 m and enlarges the openings to approximately 1.2–1.45 m high/wide, so the first visible windows sit around a standing player's torso/eye line rather than close to the pavement. The same correction applies to apartment end walls and low civic buildings. CI now asserts these human-scale window dimensions and heights.

The first residential pair is now a nine-storey blockout (34 × 10 m footprints, approximately 24.5 m roof height) centred at x=-30 m and x=+30 m. This leaves 4.8 m between each outer sidewalk edge (x=±8.2 m) and the nearest residential facade, with a 26 m gap between the opposing facades. The previous five-storey blocks at x=-22 m and x=+23 m crowded the road and sidewalks.

Hotel Polissya and the city-administration frontage move to x=63 m so the eastern residential slab has a clear footprint margin. Their GLTF facade pieces, hotel sign, canopy, entrance, and discovery marker use the same revised anchor.

The apartment doorway, mailbox bank, and radiator are now mounted to the +Z frontage of the west residential slab (front wall z=-7 m), rather than sitting in open space or inside the solid building shell. The radiator gains two rear wall-mount brackets and remains approximately 1.74 m wide × 0.85 m high × 0.29 m deep, with its back face mounted flush to the wall. Their horizontal clearances are verified so the facade reads as an entrance assembly rather than a pile of props.

These checks validate metre-based transforms and blockout dimensions. They do not claim collision-free meshes or substitute for a rendered in-game screenshot review on the target phone.

## Committed runtime manifest

The committed manifest currently contains **15 Poly Haven source models and 52 runtime model roots**.

| District | Source model | Roots | Exact placements |
|---|---|---:|---|
| Woodland | `shrub_02.glb` | 12 | [-306,0,-278]; [-292,0,-220]; [-258,0,-305]; [-222,0,-286]; [-194,0,-250]; [-224,0,-205]; [-304,0,-300]; [-286,0,-184]; [-184,0,-292]; [-184,0,-202]; [-208,0,-306]; [-300,0,-190] |
| Woodland | `tree_stump_01.glb` | 4 | [-310,0.28,-294]; [-234,0.28,-294]; [-310,0.28,-212]; [-234,0.28,-212] |
| Woodland | `tree_stump_02.glb` | 4 | [-272,0.28,-294]; [-196,0.28,-294]; [-272,0.28,-212]; [-196,0.28,-212] |
| Woodland | `dead_tree_trunk.glb` | 5 | [-296,0,-260]; [-206,0,-230]; [-300,0,-198]; [-190,0,-282]; [-258,0,-248] |
| Woodland | `dry_branches_medium_01.glb` | 5 | [-240,0,-257]; [-302,0,-238]; [-210,0,-304]; [-286,0,-190]; [-190,0,-238] |
| Woodland | `dead_quiver_branch_01.glb` | 4 | [-270,0,-246]; [-202,0,-270]; [-292,0,-188]; [-188,0,-300] |
| Industrial | `old_tyre.glb` | 4 | [278,0,-244]; [298,0,-244]; [315,0,-258]; [306,0,-300] |
| Village | `plastic_monobloc_chair_01.glb` | 4 | [-263,0,253]; [-227,0,253]; [-299,0,205]; [-191,0,301] |
| Village | `plastic_crate_01.glb` | 4 | [-273,0,246]; [-237,0,246]; [-309,0,198]; [-201,0,294] |
| Central district | `modular_street_seating.glb` | 1 | [15,0,-95] |
| Central district | `metal_trash_can.glb` | 1 | [16.5,0,-95] |
| Estate / school | `SchoolChair_01.glb` | 1 | [-0.85,0,-371.2] |
| Estate / school | `SchoolDesk_01.glb` | 1 | [0,0,-370] |
| Estate / school | `WoodenChair_01.glb` | 1 | [0.85,0,-371.2] |
| Estate / school | `mounted_fluorescent_lights.glb` | 1 | [0,2.8,-372] |

## Additional CI-generated Poly Haven models

The Android asset-generation pipeline imports six additional models from the pinned 21-model source set. They are not present in the committed static `localAssets` object, but the downloader creates their metadata from the exact specifications below during CI.

| District | Source model | Roots | Base placement |
|---|---|---:|---|
| Industrial | `industrial_storage_cart.glb` | 1 | [256,0,-252] |
| Industrial | `portable_generator.glb` | 1 | [264,0,-258] |
| Industrial | `tool_cart.glb` | 1 | [271,0,-247] |
| Industrial | `metal_office_desk.glb` | 1 | [259,0,-260] |
| Village | `plastic_crate_02.glb` | 1 | [-248,0,245] |
| Estate / school | `wooden_ladder.glb` | 1 | [7,0,-372] |

The generated CI manifest therefore contains **21 source models and 58 runtime roots** at the current placement revision. The four industrial workshop props now receive a dedicated transform/apron/road-clearance/spacing audit; the additional crate and ladder placements still receive generic finite-transform and streaming-zone validation.

## Automated placement audits

| Script | Scope | Verified checks |
|---|---|---|
| `scripts/check-polyhaven-imports.py` | All 21 imported models | Provenance, pinned revision, GLB header, finite transforms, positive scale, instance transforms and streaming-zone radius |
| `scripts/check-woodland-model-placements.py` | 34 woodland roots | Clearing bounds, streaming radius, service track, utility hut, pump house, power-line corridor and duplicate coordinates |
| `scripts/check-industrial-model-placements.py` | 4 tire roots | Yard bounds, service road, workshop footprints, storage tanks and fence buffers |
| `scripts/check-industrial-workshop-placements.py` | 4 CI-generated workshop props | Exact reviewed apron transforms, zone radius, service-road buffer and mutual spacing |
| `scripts/check-village-model-placements.py` | 8 garden props | Garden plot, house, fence, main lane, cross-lane and chair/crate spacing |
| `scripts/check-central-furniture-placements.py` | 2 central-district props | Civic building footprints, microdistrict facades, stadium, playground, van, lamps, benches, roads and mutual spacing |
| `scripts/check-school-model-placements.py` | 5 school props | Compact shared-desk seating distances, classroom/corridor footprint, zone radius, grounded floor props and ceiling-height lighting |
| `scripts/check-model-transform-metadata.py` | All 21 sourced models | API source dimensions in cm, scaled world bounds in metres, intended maximum dimension, uniform base/instance scale and finite transforms |
| `scripts/check-start-area-layout.py` | Opening central block | Nine-storey residential scale, road/sidewalk clearance, hotel frontage anchors, and wall-mounted entrance fixtures with measured model bounds |

All eight checks run in Asset Validation and Android APK Build before packaging. Asset Validation run `50972519056` and Android APK Build run `50972519148` passed with the industrial workshop and school placement audits. A rendered scene review is still required.

## Visual-review limitations

- These are audited transforms, not a substitute for rendered scene review on the target device.
- The living birch/poplar canopy is still procedural; these 34 woodland roots add understory, stumps and deadwood but do not close the main tree-canopy gap.
- No new model binaries were added in these placement passes; repeated roots share the decoded GLB geometry/materials.


## Physical scale and classroom layout revision (2026-12-28)

- The Poly Haven importer now requires three finite, positive source dimensions from the model API. It records `sourceDimensionsCm`, `scaledDimensionsMeters` and `intendedMaxDimensionMeters` alongside provenance; missing or malformed dimensions abort that model import instead of silently assigning a fallback scale.
- The generated app manifest now carries those physical-bound fields. CI runs `scripts/check-model-transform-metadata.py` after all 21 source models have been imported; it verifies the source-to-world calculation and each base/instance transform.
- Corrected the school furniture layout: the two chairs now sit 1.47 m from the shared desk rather than 4 m and 3 m away. The school audit explicitly rejects chair-to-desk distances outside 1.0–1.8 m and chair separation below 1.5 m.
- This improves measurable physical scale and one obvious placement defect. It does not claim collision-free geometry or replace rendered scene inspection; oriented mesh bounds and contact with floors/furniture remain a separate visual/runtime review.

- The central trash can now sits 1.5 m from the modular street seating. Its audit checks useful adjacency (1.2–2.5 m), replacing the previous incorrect minimum 4 m separation.
