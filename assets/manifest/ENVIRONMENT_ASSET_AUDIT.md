# CHERNOBYL_FP — environment asset coverage audit

Snapshot branch: `assets/expand-verified-environment-audio`
Snapshot date: 2026-12-21
Source of current counts: generated `assets/manifest/ASSET_CATALOG.md` on this branch.

## Verified bundled inventory

| Category | Bundled files | Current coverage |
|---|---:|---|
| Environment glTF models | 102 | Pripyat buildings, school/hospital/stadium/cinema/railway/industrial/village props, river-port and woodland details |
| Poly Haven GLB models | 15 | Furniture/props, dead branches and trunks, one shrub, stumps and miscellaneous clutter |
| Project GLTF props | 5 | Bus-stop, radio prop, bench, electrical cabinet, street lamp |
| PBR KTX2 surface maps | 66 | 22 material sets × color/normal/roughness |
| OGG audio | 9 | Room tone, leaves, metal creak, wind, distant railway/transformer hum, water drips, woodland birds |

The inventory is a generated catalog of files bundled for offline use. It does not count source ZIPs, disabled manifest records, or procedural fallbacks as bundled assets.

## Visual coverage gaps identified from the actual filename inventory

1. **Living tree canopy variety:** the current Poly Haven GLB set includes dead tree/branch/stump pieces and a shrub, but no clearly named living broadleaf or conifer canopy model.
2. **Vegetation ground cover:** current material sets include grass and moss, but the listed model inventory does not show a dedicated fern/weed/grass clump set. Runtime instancing may generate repeated vegetation, but that is not a replacement for varied source meshes.
3. **PBR material diversity:** 22 sets are available. The existing set covers asphalt, brick, concrete, grass, ground, metal, moss, painted metal, plaster, roofing tiles, rust, tiles and wood. No distinct cloth/canvas, glass-specific, wet-ground, or leaf/foliage PBR set is evident from the catalog filenames.
4. **Weathering variants:** several concrete/plaster/metal sets exist, but catalog names alone do not prove that every zone has sufficient distinct damage, dampness, staining and paint-peel variation. This needs in-engine placement review before adding redundant materials.

## Public-domain tree model candidates — review only

Poly Haven states that its asset library models are CC0; the individual model pages also show CC0. The full downloadable source packages below are large and must **not** be imported wholesale into this Android project.

| Candidate | Source | License | Published source package | Published geometry | Proposed use | Decision |
|---|---|---|---:|---:|---|---|
| Tree Small 02 | https://polyhaven.com/a/tree_small_02 | CC0 | 263.02 MB | 5M tris | Broadleaf canopy reference / possible simplified LOD source | Candidate only; full package too large for direct import |
| Fir Tree 01 | https://polyhaven.com/a/fir_tree_01 | CC0 | 956.57 MB | 8M tris | Conifer silhouette / possible distant LOD source | Reject full package; investigate whether a reduced LOD export can be extracted |
| Pine Tree 01 | https://polyhaven.com/a/pine_tree_01 | CC0 | 1.31 GB | 17M tris | Pine silhouette reference | Reject full package; source package alone exceeds the entire 1 GiB project asset ceiling |

Poly Haven's general licensing statement: https://polyhaven.com/about-contact

## Acceptance gate for any vegetation import

- Prefer an already supplied low-detail LOD or create a simplified mesh from a licensed source; never ship a multi-million-triangle source mesh as-is.
- Target a compact, reusable low-poly mesh suitable for instancing; preserve silhouette first, then reduce hidden branch and leaf detail.
- Keep only the texture maps needed by the runtime material. Convert foliage alpha carefully and test over the game's dark fog background.
- Export GLB/glTF with embedded resources, no external dependencies, and measured file size.
- Record the source page, author, CC0 license, exact downloaded source archive checksum, optimized output checksum, polygon count and final bytes.
- Test instancing and LOD transitions in the actual zone. Do not increase the 200 draw-call ceiling.
- Add to the enabled runtime manifest only after the optimized binary exists in the repository and asset validation passes.

## Next asset pass

1. Inspect existing woodland and street zones for actual tree/ground-cover variety before sourcing duplicates.
2. Prioritize one broadleaf canopy, one conifer canopy, one small shrub/fern clump and one wet-ground/leaf-litter surface variation.
3. Avoid full-resolution Poly Haven source packages; seek a low-detail source or prepare a controlled reduced export.
4. Re-run the generated catalog and total payload report after every real import.

## Integrity note

This file is an audit and acquisition plan, not a claim that the candidate tree models have been downloaded, optimized, or added. The runtime manifest and bundled payload remain unchanged by this documentation commit.


## Additional CC0 surface candidates for the missing material families

Compared with the 22 bundled surface sets, the following ambientCG materials are not present by ID in the current catalog. Each page states CC0 licensing and publishes a 1K JPG source archive size.

| Proposed runtime set | Source page | License | 1K source archive | Coverage gap | Decision |
|---|---|---|---:|---|---|
| `Ground106` | https://ambientcg.com/view?id=Ground106 | CC0 | 9 MB | Damp muddy forest/riverbank soil with scattered leaves | High-priority candidate for woodland and drainage banks |
| `Ground037` | https://ambientcg.com/view?id=Ground037 | CC0 | 10 MB | Damp, overgrown forest ground with grass and moss | High-priority candidate for woodland ground variation |
| `Ground028` | https://ambientcg.com/view?id=Ground028 | CC0 | 10 MB | Autumn leaves over forest ground | Candidate for leaf litter and park verges |
| `ScatteredLeaves008` | https://ambientcg.com/view?id=ScatteredLeaves008 | CC0 | 9 MB | Distinct fallen-leaf layer | Candidate for park paths and tree bases |
| `Wood065` | https://ambientcg.com/view?id=Wood065 | CC0 | 10 MB | Wet, mossy, rough wood | Candidate for weathered benches, planks and damp structures |
| `Concrete005` | https://ambientcg.com/view?id=Concrete005 | CC0 | 9 MB | Moss-covered concrete | Candidate for shaded exterior walls and drainage structures |

### Material selection notes

- These are source candidates, not downloaded or bundled assets. The 1K archive size is not the final KTX2 payload size.
- Avoid adding all similar ground sets. First compare the current Ground012/Ground111, Grass001 and Moss002 materials in the actual woodland scene; select only visibly distinct candidates.
- For the Android runtime, begin with 1K source maps, retain color/normal/roughness only when needed, convert to KTX2/Basis, and record exact final bytes and SHA-256.
- A wet appearance should come from physically plausible roughness and restrained material response; do not add expensive screen-space effects to simulate wet ground.
- Candidate selection must not introduce extra draw calls through per-prop material duplication. Reuse cached materials and instance repeated vegetation/props.

## Material audit result

The present 22-set library is broad enough for core architecture and hard surfaces, but the file-name inventory confirms a gap in dedicated leaf-litter and damp forest-ground variations. The candidates above are intended to close that visual gap with a small number of measured additions, not to inflate the manifest.

## Woodland model placement pass — 2026-12-22

The runtime placement metadata now expands the existing five Poly Haven woodland source models into **34 shared-geometry instances** without adding new binary files:

| Source model | Instances | Placement intent |
|---|---:|---|
| `shrub_02.glb` | 12 | Irregular understory clusters along the woodland clearing perimeter |
| `tree_stump_01.glb` | 4 | Cut stumps distributed around the outer clearing |
| `tree_stump_02.glb` | 4 | Second stump silhouette interleaved with the first set |
| `dead_tree_trunk.glb` | 5 | Fallen deadwood logs at varied positions around the tree belt |
| `dry_branches_medium_01.glb` | 5 | Dry branch piles in the understory |
| `dead_quiver_branch_01.glb` | 4 | Additional irregular dead branch clusters |

The new `scripts/check-woodland-model-placements.py` audit verifies exact instance counts, zone assignment, finite transforms, clearing footprint, streaming radius, service-track clearance, utility-hut/pump-house clearance, power-line corridor clearance and duplicate coordinates. It is wired into Asset Validation before runtime manifest generation.

**Important limitation:** these are placement/manifest changes only. They reuse the existing five downloaded Poly Haven GLBs; no new model has been acquired, no new mesh variety is claimed, and the procedural living birch/poplar canopy remains a separate outstanding replacement task. CI must pass before these placements are considered verified.
## Industrial yard prop placement pass — 2026-12-22

The existing Poly Haven `old_tyre.glb` now expands into four shared-geometry placements in the east-side industrial staging area. The placement audit checks the zone radius, yard staging bounds, clearance from the north/south service road, all four workshop footprints, three storage tanks and the perimeter fence buffers.

The check is implemented in `scripts/check-industrial-model-placements.py` and runs in Asset Validation alongside the woodland placement audit. This is a transform-only change: no new model binary or geometry is claimed. CI and an in-engine visual review remain outstanding.
## Village garden prop placement pass — 2026-12-22

The existing Poly Haven CC0 monobloc chair and plastic crate models now provide eight placements across four detached-house garden plots. The new `scripts/check-village-model-placements.py` audit verifies zone membership, each assigned garden footprint, fence clearance, house separation, the north/south main lane, the cross-lane and chair/crate spacing.

The check is wired into both Asset Validation and Android APK Build. It changes transforms only and reuses the two existing GLBs; no additional model binary is claimed. CI and rendered in-engine review remain outstanding.
## Central district street-furniture correction — 2026-12-22

The existing Poly Haven modular seating was previously placed at `(18, -24)`, inside the Palace of Culture Energetik's opaque shell footprint. The metal trash can at `(14, -18)` was also immediately beside the same facade. Both source and runtime transforms are now relocated to an open green area at `(15, -95)` and `(20, -95)`.

The new `scripts/check-central-furniture-placements.py` audit validates clearance from the known civic building footprints, stadium, playground, parked van, lamp posts and existing courtyard benches, plus spacing between the two props. It runs in Asset Validation and Android APK Build. CI and rendered review remain outstanding.
