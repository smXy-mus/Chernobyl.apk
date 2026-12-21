# Pripyat world blockout — visual and layout references

This document records the real-world references used for the first playable map blockout. Reference photographs are for visual study only; they are not copied into the game or redistributed as textures.

## Geographic scope

The first level is the central district of Pripyat, not the entire 30 km exclusion zone. The world builder places the civic centre, surrounding residential slabs, the fairground, Avangard stadium and Hospital No. 126 in a connected walkable blockout. The first blockout pass had incorrect east/west ordering for several landmarks. This pass re-anchors the central landmarks using published OpenStreetMap/Mapcarta coordinates and nearby-distance relationships; the local game coordinates remain scaled gameplay approximations, not a survey-grade GIS import.

## Layout references

1. [Chernobyl exclusion-zone map and location index](https://www.chernobyl.one/chernobyl-map/) — confirms the catalog of named places, including Hotel Polissya, Jupiter Factory, Hospital No. 126, City Park, Palace of Culture Energetik, and Avangard Stadium.
2. [IAEA/EMRAS urban Pripyat report — schematic town map and building distribution](https://www-ns.iaea.org/downloads/rw/projects/emras/2nd-combined-meeting/scenario-urban-wg-ukr.pdf) — useful for the overall urban footprint, road/building density, and mix of 5-, 9- and 16-storey residential buildings.
3. [Chernobyl X — Pripyat photographic guide (PDF)](https://chernobylx.com/wp-content/uploads/2021/02/CHX-itinerariy-2-day-tour.pdf) — visual references for the fairground/Ferris wheel, Hotel Polissya, Prometheus cinema, Hospital No. 126, Energetik Palace of Culture, and residential/industrial architecture.
4. [Aerial view of central Pripyat, Pedro Moura Pinheiro](https://www.flickr.com/photos/pedromourapinheiro/2274369997/) — a central-city panorama used as a broad skyline and vegetation reference.
5. [Satellite imagery notes and landmark identification](https://chernobylx.com/chernobyl-satellite-imaginery/) — identifies the fairground, Palace of Culture, stadium and nearby lake as visible landmarks in the central area.
6. [Prometheus Cinema coordinates and nearby-place relationships](https://mapcarta.com/W84141486) — places the cinema at 51.40794° N, 30.06145° E, east of Energetik; City Park is about 230 m west of the cinema, and Hotel Polissya about 240 m southwest.
7. [Energetik coordinates](https://en.wikipedia.org/wiki/Palace_of_Culture_Energetik) — 51.406750° N, 30.056667° E.
8. [Pripyat landmark map and Ferris Wheel coordinates](https://maps.me/maps/country-ukrayina/city-prip-yat-127835001/) — Ferris wheel at approximately 51.408394° N, 30.055918° E; Hotel Polissya at approximately 51.406563° N, 30.058289° E.

## Chernobyl Nuclear Power Plant skyline reference

The Chernobyl Nuclear Power Plant is south-east of Pripyat. It is a distant skyline landmark, not a structure placed inside the city streets. Photographs taken from Pripyat rooftops show Unit 4 and its shelter on the horizon; the view is partly screened by residential blocks and tree cover at street level. The game therefore places a restrained, low-detail Unit 4 / New Safe Confinement silhouette beyond the south-eastern playable footprint. It is visible from open streets and elevated viewpoints when looking south-east, rather than being unnaturally prominent in every direction.

Engineering dimensions and shape references:
- [VINCI Construction Grands Projets — New Safe Confinement](https://www.vinci-construction-projets.com/en/realisations/chernobyl-new-safe-confinement/) documents the completed arch at 257 m span, 108 m height and 162 m length.
- [Technical drawing and description of the New Safe Confinement](https://www.sortirdunucleaire.org/IMG/pdf/maltinif-2016-07-08-chernobyl_decommissioning.pdf#page=35) describes the semicircular arch, 13 transverse arches and 12 structural bays.
- The distant game silhouette uses a deliberate 1:2 visual scale (about 128.5 m span, 54 m height and 81 m length), a pale cladding shell, visible transverse ribs and longitudinal rails. It is a low-poly skyline approximation, not an engineering model.

Reference photographs:
- [View of Chernobyl taken from Pripyat — Wikimedia Commons](https://commons.wikimedia.org/wiki/File:View_of_Chernobyl_taken_from_Pripyat.JPG).
- [Pripyat panorama 2009 — Unit 4 visible on the far-right horizon](https://commons.wikimedia.org/wiki/File:Pripyat_panorama_2009-001.jpg).
- [Pripyat city centre with Unit 4 in the background — Wikimedia Commons](https://commons.wikimedia.org/wiki/File:%D0%A6%D0%B5%D0%BD%D1%82%D1%80_%D0%B3%D0%BE%D1%80%D0%BE%D0%B4%D0%B0_%D0%9F%D1%80%D0%B8%D0%BF%D1%8F%D1%82%D1%8C_%D0%BD%D0%B0_%D1%84%D0%BE%D0%BD%D0%B5_4_%D1%8D%D0%BD%D0%B5%D1%80%D0%B3%D0%BE%D0%B1%D0%BB%D0%BE%D0%BA%D0%B0%D0%B0_%D0%A7%D0%90%D0%AD%D0%A1.jpg).
- [IAEA photograph of the damaged Unit 4 and shelter from a Pripyat rooftop](https://commons.wikimedia.org/wiki/File:The_damaged_unit_4_reactor_and_shelter_at_Chernobyl,_as_seen_from_a_rooftop_in_Pripyat_(02710147).jpg).

These images are visual references only; do not copy them into the game as unlicensed textures. Preserve the relative placement and subdued distant scale. Do not add oversized cooling towers that are not supported by the chosen viewpoint references.

## Implemented blockout landmarks

| Landmark | Purpose in blockout | Visual cues to preserve in final art |
|---|---|---|
| Hotel Polissya | Civic-square landmark | Mid-rise Soviet hotel mass, repeated window grid, central facade/entrance |
| Palace of Culture Energetik | Main civic building | Broad low-rise cultural centre, long facade, tall vertical glazing bays |
| Cinema Prometheus | East of Energetik along Kurchatova Street | Two-level public-building mass, circular mosaic, former Prometheus monument and nearby music school |
| Fairground | Strong navigation landmark | Ferris wheel silhouette, gondolas, low ticket building, tree-filled park |
| Avangard stadium | Distant district landmark | Oval field, running track and concrete grandstand |
| Hospital No. 126 | Eastern district landmark | Larger institutional block and courtyard scale |
| Residential microdistricts | Urban enclosure and skyline | Long Soviet slab blocks, 5/9/16-storey height variation, balconies, flat roofs |

## Weathered civic and industrial surfaces

- [ambientCG Bricks097](https://ambientcg.com/view?id=Bricks097) is applied to the Jupiter factory block's shell mesh for its aged, damaged red-brick surface. Keep it subdued at distance rather than using a saturated clean brick color.
- [ambientCG Plaster007](https://ambientcg.com/view?id=Plaster007) is applied to the Hospital No. 126 main body mesh for a broken, old white-painted wall finish. It should read as weathered institutional plaster, not fresh modern paint.
- Both materials are CC0 1.0; the selected 1K-JPG source archives are converted to local KTX2 color, normal and roughness maps for offline use.

## Fairground Ferris wheel landmark model

The fairground wheel is now a standalone offline GLTF landmark asset rather than a second hand-built wheel inside the scene script. The generated model has a 16-section steel rim, 16 radial spokes, an inner hub brace, paired front/rear A-frame supports, concrete footings and twelve enclosed passenger gondolas with dark glazing. Geometry is merged by material during GLTF generation, so the detailed model remains a small number of draw calls instead of one draw call per beam or cabin part. It is a static environmental landmark; no ride animation or interaction is implied. Preserve the subdued weathered metal and faded cabin colours when refining it against the Chernobyl X fairground photographs.

## Woodland groundcover asset references

The woodland zone should use irregular, sparse ground-level deadwood and fallen branches rather than a uniform decorative tree grid. The following Poly Haven CC0 models were selected because their source meshes remain within the project's 120,000-triangle mobile scenery cap:
- [Dead Tree Trunk](https://polyhaven.com/a/dead_tree_trunk) — 102,000 triangles; weathered fallen log for forest-floor variation.
- [Dry Branches Medium 01](https://polyhaven.com/a/dry_branches_medium_01) — 17,000 triangles; small branch cluster for scattered ground cover.
- [Dead Quiver Branch 01](https://polyhaven.com/a/dead_quiver_branch_01) — 15,000 triangles; a compact branch silhouette for occasional debris, used sparingly so the woodland does not look like a desert scene.

These are supplementary groundcover models, not substitutes for standing birch and pine vegetation. Place them asymmetrically near existing stumps and shrubs, keep paths readable, and avoid repeated identical rotations.

## Visual rules derived from photographs

- Pripyat is not a handful of isolated cottages: the central city is dominated by repeated multi-storey Soviet residential slabs, public buildings and broad streets.
- Vegetation is dense and irregular, especially around sidewalks, courtyards, park paths and building edges. Trees should partially obscure facades rather than form evenly spaced decorative rows.
- Exterior surfaces should read as weathered concrete, faded plaster, brick panels, dark empty windows, rusted metal and neglected asphalt. Avoid a uniformly collapsed or bombed-out look.
- The fairground Ferris wheel is a distant silhouette and navigation cue; keep its recognizable circular outline.
- Public buildings have different silhouettes from residential blocks. Do not reuse the same apartment-box shape for the Palace of Culture, cinema, hospital and hotel.
- The game uses a restrained, overcast visual treatment, but the geometry and urban plan should remain recognizable in daylight reference images.

## Civic signage and residential entrances

- Cinema Prometheus now has a restrained Cyrillic `ПРОМЕТЕЙ` facade sign above its circular mosaic, keeping the mosaic visible as the primary facade feature.
- The outer-estate school receives a compact `ШКОЛА 1` sign above its entrance so the low civic building reads as a school rather than another apartment block.
- The five-storey west residential slab receives a separate concrete entrance portal, shallow canopy, recessed green door and entry steps. Keep these details small and weathered; do not turn the entrance into a modern storefront.
- Sign lettering is generated from a small authored pixel font. Unsupported characters now fail the asset generator instead of silently disappearing.

## Vegetation silhouette and Yaniv railway station pass

The central city and outer districts now use instanced, faceted canopy clusters instead of single cone crowns or flat tree billboards. Birch and poplar belts use distinct taller, narrower foliage volumes; the drainage reserve uses low, drooping willow crowns; park and village belts use broader deciduous crowns. Each group retains three distance-based LOD tiers. Trunks and three canopy layers are separate instanced batches, keeping the added silhouette complexity to a small fixed number of draw calls per tree group. This is a procedural mobile-friendly interim asset treatment, not a claim that the current trees are photogrammetric or species-accurate. Continue comparing crown density, spacing and deciduous silhouettes against the aerial and street-level Pripyat references above.

The railway corridor now identifies its main brick building as Yaniv railway station and gives the platform-facing side a recessed entrance, ticket-hall glazing, sign band, shallow canopy with piers, and a perimeter roof cornice. These additions are still a gameplay-scale architectural blockout; the next accuracy pass should compare the station footprint, platform relationship and facade proportions with documented Yaniv station photographs before treating it as final.

The Unit 4 / New Safe Confinement silhouette remains at the south-eastern skyline anchor. The main perspective camera's far plane must exceed the approximately 998 m city-to-landmark distance, and every reactor/NSC material must explicitly bypass scene fog; otherwise the model may exist in the scene but disappear in normal play. A CI regression check now guards the camera range, distant placement, fog overrides, tree-canopy builder and station landmark details. This is a structural visibility check; a real screenshot/visual QA pass from open Pripyat streets and elevated viewpoints is still required.

## Accuracy and next work

The current scene is a navigable greybox made from low-cost primitives and instanced repeated details. The central landmark layout is a gameplay-scale approximation: Energetik anchors the square, Hotel Polissya is southeast of it, Prometheus is farther east/northeast, and the Ferris wheel is northwest of Energetik. The latest layout pass also separates overlapping civic buildings and moves the generic east residential slab away from the civic frontage. City Administration, the shopping centre, and the music school are included as supporting civic masses. The scene uses low-cost primitives and instanced repeated details: apartment facade bands, balcony rails, rainwater pipes and roof vents; civic-building entrance details; courtyard paving, benches, sandbox and playground; fenced fairground/playground areas; parked Soviet-era vehicle silhouettes; and repeated street lamps. Repeated props are batched into InstancedMeshes to keep draw calls under control. It is intentionally not presented as a photogrammetric reconstruction. Next passes should replace the blockout with licensed, optimized assets while preserving the landmark layout and collision envelopes. A later world expansion should add separate locations such as the power-plant industrial complex, Red Forest, Duga radar and rural villages; they should not be squeezed into the first Pripyat district scene.

## Cafe Pripyat, passenger landing and Yanivsky Zaton cargo quay

The waterfront assets are split into two distinct places rather than treating every pier and crane as one generic river-port building.

### Cafe Pripyat and passenger landing

- [The Chernobyl Gallery — Cafe Pripyat](https://www.chernobylgallery.com/galleries/cafe-pripyat/) documents the circular stone-clad terrace, broad stairway to the boat dock, rooftop observation platform, stained-glass windows and V-shaped supports along the covered walkway.
- [Soviet Mosaics in Ukraine — stained glass in Prypiat cafe](https://sovietmosaicsinukraine.org/en/mosaic/820) identifies the distinctive glass-panel technique and artist Viktor Oleksandrovych Blinov. The model uses a muted multi-colour approximation; it does not reproduce the protected artwork panel-for-panel.
- [The Pixel Club — Cafe Pripyat](https://www.thepixelclub.com/2019/08/05/107-cafe-pripyat/) independently confirms the large leaning glass wall, circular terrace, wide stairs and covered walkway.
- [Mapcarta — Pripyat Ferry Terminal](https://mapcarta.com/W279280538) gives the terminal coordinates as 51.40817 N, 30.06454 E and places it near Prometheus Cinema, Cafe Pripyat and Hospital No. 126. Cafe Pripyat is recorded near 51.40802 N, 30.06514 E.

The cafe asset must therefore read as a low, distinctive leisure building, not a standard rectangular civic block: coloured glass bays, V-shaped supports, a rounded terrace edge, a wide stair descending toward the landing, and a raised roof viewing deck. The passenger pier is a separate connected asset with deck, ramp, mooring posts, fenders and rails. A static hydrofoil silhouette is environmental scenery only.

### Yanivsky Zaton cargo quay

- [Interesting Chernobyl TOP100 — Yanivsky Zaton](https://www.schraegstrichpunkt.de/wp-content/uploads/2022/03/chernobyl-top100-book.pdf#page=101) describes the former cargo quay, its four cargo cranes and the historic passenger/cargo water-transport role; its Yanivsky Zaton location is recorded near 51.40799 N, 30.07859 E, roughly one kilometre east of the passenger waterfront.
- [Find-way — Pripyat River Port and Cafe](https://find-way.com.ua/en/regions/chernobyl-exclusion-zone/pripyat/river-port-cafe-pripyat) records the waterfront location and the historic Raketa hydrofoil route.
- The cargo quay is east of the passenger waterfront and is represented as a separate streaming zone, zone-cargo-port, with four individual pedestal-crane silhouettes. Do not place the cargo cranes directly beside the cafe terrace or merge them into the passenger pier.

The local game coordinates remain gameplay-scale approximations, not a direct GIS import. Preserve the real-world relationship: Cafe Pripyat and the passenger landing form one waterfront cluster; the cargo quay and its four cranes are a separate, farther-east landmark. The next world-layout pass must validate the complete path and distances against the mapped coordinates before these approximate scene anchors are treated as final.

Reference photographs are for visual study only and must not be copied into the game as unlicensed textures.



## Yanivsky Zaton cargo quay — expanded district pass

The separate cargo-port zone now has a connected ground layout rather than a lone crane landmark on empty terrain:
- a broad hard-surfaced loading apron and two flanking freight sheds with loading doors, docks and roof vents;
- a service road linking the railway corridor through a marked level crossing;
- a short freight rail spur with sleepers and paired rails;
- eight weathered intermodal containers in three faded paint families, two upper containers, corrugated sides and corner castings;
- a fenced perimeter with separate railway and quay gates;
- quay retaining wall, water basin, bollards and low industrial light poles.

The four-crane silhouette remains a separate landmark in the cargo-port zone and is not merged into the passenger riverport/cafe cluster. The yard's south gate remains walkable; the retaining wall and basin boundary colliders prevent the player from walking into the water. All dimensions are game-scale approximations and should be checked against the mapped Yanivsky Zaton reference before final art lock.


## Batched facade coverage and district prop placement — December 2026

The central residential slabs now use repeated placements of the authored facade kits rather than leaving a single narrow detail strip on each long wall:
- The five-storey balcony stack kit is placed 16 times across the two central five-storey blocks and the west/east residential slabs.
- The nine-storey balcony grid is placed 16 times across all four central nine-storey residential facades.
- The nine-storey corner balcony pack is placed at four exposed block corners.
- The 16-storey tower facade grid remains a full-height facade kit; its model bounds are approximately 43.9 m high against the 43.52 m blockout shell.

Repeated static GLTF placements are described by `placements` and `batchInstances` in `assets/manifest/runtime-assets.json`. The manifest builder preserves these fields in the generated app manifest. At runtime, each source mesh becomes one `InstancedMesh` containing every placement; per-instance AABB/sphere colliders are transformed separately and receive unique IDs. This keeps the placement count independent of the number of source mesh draw calls. The zone owns the generated instance meshes and collider records, so normal zone release removes both.

The central district also has repeated street lamps, benches, bins, bus shelters, signs and bollards. The woodland, industrial yard, village fringe, railway corridor and drainage reserve now have additional placements of their existing authored environment models. These are placement expansions of already-bundled files, not new downloads or new binary payload.

The outer-estate interior assets were previously positioned around z=-360 to -382, outside the school shell at z=-410 and the apartment slab at z=-322. School desks, chairs, lockers, blackboards, doors, radiators and coat hooks are now placed inside the school footprint. Apartment stairwell fixtures are now placed inside the central outer-estate slab; balcony railings are aligned with its front facade. The engine smoke test checks these coordinates to prevent the interior props drifting back onto the boulevard.

Current placement inventory: 52 model assets with multi-placement metadata, 310 total model instances across seven streamed zones. This is a manifest placement count, not a claim that all 310 models are resident in RAM simultaneously; zone streaming still controls which zone is loaded.

The two 30 m five-storey slabs use a uniform 0.98 scale for the four balcony-stack modules on each facade. Their combined width is 29.792 m, keeping the outer edges inside the 30 m building shells without stretching individual axes.

Drainage maintenance grates, ladders and steps were moved onto the concrete bank strips at z=316 and z=354; the water channel occupies z=318..352, so these props no longer sit submerged in the middle of the channel. The placement contract now enforces those bank coordinates.

The distant Unit 4 / New Safe Confinement silhouette now has a dedicated 300×280 m ground patch at the remote site. It overlaps the edge of the 900×900 m Pripyat ground plane so the landmark is not placed over an ungrounded void. World disposal explicitly releases the detached landmark group's geometries and materials, including the ground patch.

The completed repeated-placement migration is recorded in runtime manifest version 58 so existing IndexedDB/Cache API entries are invalidated and refreshed with the corrected transforms.

The residential facade GLTF materials now receive existing PBR surface maps by stable source-material aliases: plaster on `dirty-concrete` and `faded-cream`, rust on `oxidized-steel`, and concrete on the tower's `concrete` material. The world loader resolves those aliases on both InstancedMesh batches and cloned GLTF meshes, so the detail kits retain their intended aged surfaces instead of falling back to flat embedded colors.

PBR texture targets are now zone-scoped. Shared textures may be cached across districts, but each material override is applied only to the zone that owns its target. The central ground plane's concrete PBR maps are assigned to the always-loaded global zone, while district surfaces use their respective streamed-zone mappings. This avoids cross-zone material restoration conflicts when leaving one district while another remains loaded.

Runtime manifest v58 normalizes each texture's flat target list and zone membership to its explicit targetsByZone map. Textures are only loaded by streamed zones that actually use their targets; the always-on global zone owns the central ground PBR maps.
