# Pripyat world blockout — visual and layout references

This document records the real-world references used for the first playable map blockout. Reference photographs are for visual study only; they are not copied into the game or redistributed as textures.

## Geographic scope

The first level is the central district of Pripyat, not the entire 30 km exclusion zone. The world builder places the civic centre, surrounding residential slabs, the fairground, Avangard stadium and Hospital No. 126 in a connected walkable blockout. The first blockout pass had incorrect east/west ordering for several landmarks. This pass re-anchors the central landmarks using published OpenStreetMap/Mapcarta coordinates and nearby-distance relationships; the local game coordinates remain scaled gameplay approximations, not a survey-grade GIS import.

## Layout references

1. [Chernobyl exclusion-zone map and location index](https://www.chernobyl.one/chernobyl-map/) — confirms the catalog of named places, including Hotel Polissya, Jupiter Factory, Hospital No. 126, City Park, Palace of Culture Energetik, and Avangard Stadium.
2. [IAEA/EMRAS urban Pripyat report — schematic town map and building distribution](https://www-ns.iaea.org/downloads/rw/projects/emras/2nd-combined-meeting/scenario-urban-wg-ukr.pdf) — useful for the overall urban footprint, road/building density, and mix of 5-, 9- and 16-storey residential buildings.
3. [Chernobyl X — Pripyat photographic guide (PDF)](https://chernobylx.com/wp-content/uploads/2021/02/CHX-itinerariy-2-day-tour.pdf) — visual references for the fairground/Ferris wheel, Hotel Polissya, Prometheus cinema, Hospital No. 126, Energetik Palace of Culture, and residential/industrial architecture.
4. [Aerial view of central Pripyat, Pedro Moura Pinheiro](https://www.flickr.com/photos/pedromourapinheiro/2274369997/) — a central-city panorama used as a broad skyline and vegetation reference.
5. [Satellite imagery notes and landmark identification](https://chernobylx.com/chernobyl-satellite-imaginery/) — identifies the fairground, Palace of Culture, stadium and nearby lake as visible landmarks in the central area.\n6. [Prometheus Cinema coordinates and nearby-place relationships](https://mapcarta.com/W84141486) — places the cinema at 51.40794° N, 30.06145° E, east of Energetik; City Park is about 230 m west of the cinema, and Hotel Polissya about 240 m southwest.\n7. [Energetik coordinates](https://en.wikipedia.org/wiki/Palace_of_Culture_Energetik) — 51.406750° N, 30.056667° E.\n8. [Pripyat landmark map and Ferris Wheel coordinates](https://maps.me/maps/country-ukrayina/city-prip-yat-127835001/) — Ferris wheel at approximately 51.408394° N, 30.055918° E; Hotel Polissya at approximately 51.406563° N, 30.058289° E.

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

## Visual rules derived from photographs

- Pripyat is not a handful of isolated cottages: the central city is dominated by repeated multi-storey Soviet residential slabs, public buildings and broad streets.
- Vegetation is dense and irregular, especially around sidewalks, courtyards, park paths and building edges. Trees should partially obscure facades rather than form evenly spaced decorative rows.
- Exterior surfaces should read as weathered concrete, faded plaster, brick panels, dark empty windows, rusted metal and neglected asphalt. Avoid a uniformly collapsed or bombed-out look.
- The fairground Ferris wheel is a distant silhouette and navigation cue; keep its recognizable circular outline.
- Public buildings have different silhouettes from residential blocks. Do not reuse the same apartment-box shape for the Palace of Culture, cinema, hospital and hotel.
- The game uses a restrained, overcast visual treatment, but the geometry and urban plan should remain recognizable in daylight reference images.

## Accuracy and next work

The current scene is a navigable greybox made from low-cost primitives and instanced repeated details. The central landmark layout is a gameplay-scale approximation: Energetik anchors the square, Hotel Polissya is southeast of it, Prometheus is farther east/northeast, and the Ferris wheel is northwest of Energetik. The latest layout pass also separates overlapping civic buildings and moves the generic east residential slab away from the civic frontage. City Administration, the shopping centre, and the music school are included as supporting civic masses. The scene uses low-cost primitives and instanced repeated details: apartment facade bands, balcony rails, rainwater pipes and roof vents; civic-building entrance details; courtyard paving, benches, sandbox and playground; fenced fairground/playground areas; parked Soviet-era vehicle silhouettes; and repeated street lamps. Repeated props are batched into InstancedMeshes to keep draw calls under control. It is intentionally not presented as a photogrammetric reconstruction. Next passes should replace the blockout with licensed, optimized assets while preserving the landmark layout and collision envelopes. A later world expansion should add separate locations such as the power-plant industrial complex, Red Forest, Duga radar and rural villages; they should not be squeezed into the first Pripyat district scene.
