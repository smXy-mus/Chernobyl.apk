# CHERNOBYL_FP — Asset manifest (Part 2)

Status: **first verified runtime asset drop**. Five original low-poly GLTF props and one original synthesized ambient wind loop are bundled. Nine ambientCG CC0 color maps have been downloaded, converted to KTX2, checksum-verified and packaged for `zone-start`. Source ZIPs are staging-only and are not included in the APK. Exact converted sizes and SHA-256 values are recorded in `assets/manifest/runtime-assets.json`; 28 additional ambientCG packs and the planned Poly Haven/audio additions remain candidates, not claimed runtime assets.

## Current packaged runtime content

| File | Format | Exact size | SHA-256 | Zone | License / author |
|---|---|---:|---|---|---|
| `models/props/field-radio.gltf` | glTF 2.0 with embedded geometry | 2,020 bytes | `4212543cbffb209e5fc2cec9b0c270fbb410592168cbdd044a38ed0736ea39ba` | `zone-start` | Original CHERNOBYL_FP project asset; CC0 dedication |
| `models/props/bus-stop-prop-kit.gltf` | glTF 2.0 with embedded geometry and collider extras | 3,078 bytes | `1109050c3f3b6980ee04768906c69da95d66934d95412a77ada79a0e450e8132` | `zone-start` | Original CHERNOBYL_FP project asset; CC0 dedication |
| `models/props/pripyat-bench.gltf` | glTF 2.0, embedded low-poly bench geometry | 2,663 bytes | `bbf1ab0152b8cce55fce457cff7cceef2a592a7611846a97d7598d466a1d2eea` | `zone-start` | Original CHERNOBYL_FP project asset; CC0 dedication |
| `models/props/pripyat-street-lamp.gltf` | glTF 2.0, embedded low-poly street lamp geometry | 2,662 bytes | `df5e3da14804c7f494b56a4db71ed9452f4df4c1623ec276ad5607f9d7503ecc` | `zone-start` | Original CHERNOBYL_FP project asset; CC0 dedication |
| `models/props/pripyat-electrical-cabinet.gltf` | glTF 2.0, embedded low-poly electrical cabinet geometry and collider extras | 2,538 bytes | `243a348167071acb0aeb6ad2b8c2595c89c370f224f446e58925a372d204d01b` | `zone-start` | Original CHERNOBYL_FP project asset; CC0 dedication |
| `audio/ambience/pripyat-wind.ogg` | OGG Vorbis, mono, 16 kHz, 2-second loop | 4,559 bytes | `e7ffc44da99009fa7e7012b2ad1e183983e0114a8831e95b24f8bd938c7a5f4b` | `zone-start` | Original synthesized CHERNOBYL_FP project audio; CC0 dedication |

The five models are deliberately low-poly static props: a field radio, a bus-stop prop kit containing crates, a service cabinet, rubble and a faded panel, a park bench, a street lamp and an outdoor electrical cabinet. Collider metadata is included for the solid kit props. They are not a substitute for the full environmental model set; remaining world architecture is procedural blockout geometry.

## Runtime rules (Helio G88 / Mali-G52 MP2)

- Runtime texture input must be KTX2/Basis; source archives are staging only. Do not load PNG/JPG into the game.
- Default texture tier: 1K for repeated surfaces, 2K only for hero surfaces. No 4K in Low.
- One shared material atlas where possible; use tiling/reuse, baked AO, no real-time shadow maps in Low.
- No HDRI is enabled in the current scene. Keep code-generated dark overcast sky/fog until a measured need for IBL exists.
- Models must be authored/decimated to the budgets below before shipping. Source model polygon counts are not runtime budgets.
- Audio is mono OGG for positional effects; long ambience is streamed/looped. Keep music optional and compressed.

## Packaged textures — nine verified ambientCG KTX2 maps

The Android build downloaded and validated nine selected 1K-JPG source archives, extracted their color maps, converted them with Basis Universal to KTX2, verified the resulting files and committed them into the APK asset tree. All nine are CC0 assets attributed to ambientCG. Runtime sizes and SHA-256 checksums below are the exact packaged KTX2 values, not estimates. The original source ZIPs are CI staging inputs and are removed after conversion; they are not shipped in the APK.

| Pack | Runtime KTX2 file | Exact size | SHA-256 | Scene target |
|---|---|---:|---|---|
| Asphalt001 | `textures/surfaces/surface-asphalt001-color.ktx2` | 962,722 B | `fc05fa9aaf52f9931f10276663b29fbbd0e8b7fa4a725a47faab1d23c74feb97` | `lenin-avenue` |
| Bricks100 | `textures/surfaces/surface-bricks100-color.ktx2` | 659,351 B | `16fdf083c982542c1dfdf1b40867762aa2569da9c65b5d6bdb6207453ea871c1` | `hotel-roof-penthouse` |
| Concrete043B | `textures/surfaces/surface-concrete043b-color.ktx2` | 968,516 B | `ff59af18bb151dbbf51d0d4a4214eaef4e5c62fc94800705c4398416cf80aaf7` | `pripyat-ground` |
| Ground111 | `textures/surfaces/surface-ground111-color.ktx2` | 1,391,994 B | `7fccbada7dac961108ce47da984763a055913db856c4811f198144e591d16620` | `fairground-path` |
| Metal001 | `textures/surfaces/surface-metal001-color.ktx2` | 1,077,002 B | `7c83c5c7f59ddbbc4e8ebae2da3cb890a5cf8c226eed979a2e01f0ffd9715a41` | `lamp-post` |
| Metal010 | `textures/surfaces/surface-metal010-color.ktx2` | 752,936 B | `7ff9a86ba5641ee34fec712652f619c2de7019b2d1308e8b6a98741bcb0b2294` | `energetik-main-sign-panel` |
| Plaster001 | `textures/surfaces/surface-plaster001-color.ktx2` | 896,265 B | `43acb034fd067e00f8a55c91c06824b4f114b1bfad70fe3f92066ec4b39ef502` | `hotel-central-facade` |
| Rust001 | `textures/surfaces/surface-rust001-color.ktx2` | 210,451 B | `47a9d2ee36c366331c59ef1f995f87ae52dd713cb08baa2a3b825497ce732c9d` | `cabinet-body` |
| Wood001 | `textures/surfaces/surface-wood001-color.ktx2` | 941,808 B | `c615f8fc8e137c70eaab1e78d42f97d20750be374471182abdb37d1d01e31032` | `bench-seat` |

## Remaining ambientCG source candidates

The wider source manifest contains 37 planned 1K-JPG archive candidates. The nine packs above are now verified runtime textures; the other 28 remain candidates and have not been claimed as packaged assets. Their listed archive sizes are estimates until separately downloaded and hashed. The source metadata uses ambientCG as the creator/attribution label; per-material creator details should be confirmed from each asset page before expanding the shipped set. Attribution is not required under CC0, but credit is retained in project metadata.

| Name / exact pack | Direct archive | Page | Source size | Format | License / author | Use |
|---|---|---|---:|---|---|---|
| Concrete043B | [ZIP](https://ambientcg.com/get?file=Concrete043B_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Concrete043B) | ~7 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | damaged concrete, rubble |
| Concrete041B | [ZIP](https://ambientcg.com/get?file=Concrete041B_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Concrete041B) | ~7 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | worn concrete walls |
| Concrete034 | [ZIP](https://ambientcg.com/get?file=Concrete034_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Concrete034) | ~3 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | pale plaster/concrete interior |
| Concrete036 | [ZIP](https://ambientcg.com/get?file=Concrete036_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Concrete036) | ~6 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | dark old plaster |
| Concrete035 | [ZIP](https://ambientcg.com/get?file=Concrete035_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Concrete035) | ~4 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | rough plaster |
| Plaster001 | [ZIP](https://ambientcg.com/get?file=Plaster001_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Plaster001) | ~7 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | cracked/aged wall base |
| Plaster002 | [ZIP](https://ambientcg.com/get?file=Plaster002_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Plaster002) | ~7 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | interior wall variation |
| Rust001 | [ZIP](https://ambientcg.com/get?file=Rust001_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Rust001) | ~3 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | rust decals / corroded metal |
| Rust004 | [ZIP](https://ambientcg.com/get?file=Rust004_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Rust004) | ~8 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | industrial rust |
| PaintedMetal001 | [ZIP](https://ambientcg.com/get?file=PaintedMetal001_1K-JPG.zip) | [page](https://ambientcg.com/view?id=PaintedMetal001) | ~9 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | chipped painted panels |
| Asphalt001 | [ZIP](https://ambientcg.com/get?file=Asphalt001_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Asphalt001) | ~5 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | road surface |
| Asphalt019 | [ZIP](https://ambientcg.com/get?file=Asphalt019_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Asphalt019) | ~8 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | damaged road |
| Grass001 | [ZIP](https://ambientcg.com/get?file=Grass001_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Grass001) | ~10 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | ground cover / grass patch |
| Wood001 | [ZIP](https://ambientcg.com/get?file=Wood001_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Wood001) | ~7 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | boards, furniture |
| Wood078 | [ZIP](https://ambientcg.com/get?file=Wood078_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Wood078) | ~8 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | weathered timber |
| Fabric001 | [ZIP](https://ambientcg.com/get?file=Fabric001_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Fabric001) | ~6 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | dusty cloth / curtains |
| Fabric086 | [ZIP](https://ambientcg.com/get?file=Fabric086_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Fabric086) | ~7 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | canvas-like cloth variation |
| Ground111 | [ZIP](https://ambientcg.com/get?file=Ground111_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Ground111) | ~9 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | rubble and dirt |
| Bricks100 | [ZIP](https://ambientcg.com/get?file=Bricks100_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Bricks100) | ~5 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | old brick walls |
| Metal001 | [ZIP](https://ambientcg.com/get?file=Metal001_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Metal001) | ~4 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | bare steel props |
| Metal010 | [ZIP](https://ambientcg.com/get?file=Metal010_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Metal010) | ~5 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | scratched metal |
| Metal012 | [ZIP](https://ambientcg.com/get?file=Metal012_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Metal012) | ~4 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | brushed metal |
| Metal021 | [ZIP](https://ambientcg.com/get?file=Metal021_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Metal021) | ~7 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | old stained/leaking metal |
| Metal028 | [ZIP](https://ambientcg.com/get?file=Metal028_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Metal028) | ~7 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | dark painted steel |
| MetalPlates001 | [ZIP](https://ambientcg.com/get?file=MetalPlates001_1K-JPG.zip) | [page](https://ambientcg.com/view?id=MetalPlates001) | ~5 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | plate panels / doors |
| Ground002 | [ZIP](https://ambientcg.com/get?file=Ground002_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Ground002) | ~8 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | gravel and pebbles |
| Ground010 | [ZIP](https://ambientcg.com/get?file=Ground010_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Ground010) | ~8 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | dry dirt |
| Ground012 | [ZIP](https://ambientcg.com/get?file=Ground012_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Ground012) | ~9 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | wet/muddy forest floor |
| Tiles001 | [ZIP](https://ambientcg.com/get?file=Tiles001_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Tiles001) | ~7 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | worn institutional floor tile |
| Tiles101 | [ZIP](https://ambientcg.com/get?file=Tiles101_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Tiles101) | ~6 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | faded patterned tile |
| Tiles141 | [ZIP](https://ambientcg.com/get?file=Tiles141_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Tiles141) | ~5 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | stained urban floor tile |
| Tiles139 | [ZIP](https://ambientcg.com/get?file=Tiles139_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Tiles139) | ~5 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | worn stone floor |
| Tiles110 | [ZIP](https://ambientcg.com/get?file=Tiles110_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Tiles110) | ~5 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | terrazzo floor |
| Tiles106 | [ZIP](https://ambientcg.com/get?file=Tiles106_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Tiles106) | ~3 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | dark interior tiles |
| Tiles010 | [ZIP](https://ambientcg.com/get?file=Tiles010_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Tiles010) | ~4 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | old subway-style wall tiles |
| RoofingTiles001 | [ZIP](https://ambientcg.com/get?file=RoofingTiles001_1K-JPG.zip) | [page](https://ambientcg.com/view?id=RoofingTiles001) | ~7 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | abandoned roof |
| Moss002 | [ZIP](https://ambientcg.com/get?file=Moss002_1K-JPG.zip) | [page](https://ambientcg.com/view?id=Moss002) | ~10 MB est. | JPG PBR maps in ZIP | proposed CC0 / ambientCG | moss decals / damp surfaces |

The 37 source archives total approximately **250 MB** (rounded from page-listed archive sizes; downloading the complete shortlist reaches the project's hard source-staging ceiling) before extraction. Download only selected variants; do not keep both 1K and 2K tiers in the APK. The pack pages identify PBR maps; map filenames inside each ZIP must be read from the archive rather than guessed.

## 3D source candidates — Poly Haven CC0

Poly Haven's asset library is CC0 (see [license](https://polyhaven.com/license)). These are source pages, not approved runtime meshes. Download glTF where offered, then inspect and decimate in Blender; preserve source attribution in this manifest.

| Asset / Poly Haven ID | Source page | Exact downloadable source filename | Format | Published source size / geometry | License / author / credit | Runtime treatment |
|---|---|---|---|---|---|---|
| Tree Stump 02 / `tree_stump_02` | [Poly Haven](https://polyhaven.com/a/tree_stump_02) | [Official file manifest](https://api.polyhaven.com/files/tree_stump_02) returns exact filename, direct URL, byte size and MD5 for each resolution/format | glTF, Blend, USD, FBX | 66.89 MB full asset download; 62k tris | CC0 1.0 / Rob Tuytel / courtesy credit: "Tree Stump 02 — Rob Tuytel, Poly Haven (CC0)" | decimate to <=8k tris; make 3 LODs |
| Pine Roots / `pine_roots` | [Poly Haven](https://polyhaven.com/a/pine_roots) | [Official file manifest](https://api.polyhaven.com/files/pine_roots) returns exact filename, direct URL, byte size and MD5 for each resolution/format | glTF, Blend, USD, FBX | 354.6 MB full asset download; 163k tris | CC0 1.0 / Rob Tuytel / courtesy credit: "Pine Roots — Rob Tuytel, Poly Haven (CC0)" | do not ship source; bake to 1K texture/low-poly proxy |
| Root Cluster 01 / `root_cluster_01` | [Poly Haven](https://polyhaven.com/a/root_cluster_01) | [Official file manifest](https://api.polyhaven.com/files/root_cluster_01) returns exact filename, direct URL, byte size and MD5 for each resolution/format | glTF, Blend, USD, FBX | 70.51 MB full asset download; 225k tris | CC0 1.0 / Jenelle van Heerden (photography), Rico Cilliers (photography/processing) / courtesy credit both creators | do not ship source; create <=5k-tri proxy |
| Island Tree 02 / `island_tree_02` | [Poly Haven](https://polyhaven.com/a/island_tree_02) | [Official file manifest](https://api.polyhaven.com/files/island_tree_02) returns exact filename, direct URL, byte size and MD5 for each resolution/format | glTF, Blend, USD, FBX | 314.8 MB full asset download; 2M tris | CC0 1.0 / Rico Cilliers (cleanup/processing), Rob Tuytel (scanning/processing) / courtesy credit both creators | source reference only; create billboard/impostor and <=6k-tri near LOD |
| Fir Tree 01 / `fir_tree_01` | [Poly Haven](https://polyhaven.com/a/fir_tree_01) | [Official file manifest](https://api.polyhaven.com/files/fir_tree_01) returns exact filename, direct URL, byte size and MD5 for each resolution/format | glTF, Blend, USD, FBX | 956.57 MB full asset download; 8M tris | CC0 1.0 / Rico Cilliers (modeling), Rob Tuytel (photography) / courtesy credit both creators | reject direct shipping; make procedural low-poly tree |

All five pages offer static nature assets and identify CC0 licensing. Poly Haven documents the `/files/{id}` endpoint as the source of exact per-resolution filenames, direct download URLs, byte sizes and hashes. Use those returned values rather than inventing filenames or sizes, then record the actual selected file, byte size and SHA-256. Requests to the live API must use a project-specific User-Agent and the shipped credits should identify Poly Haven. LOD availability varies by source asset; do not assume it exists in the exported glTF. No vehicle or character model is approved by this manifest yet. Build simple environment props (pipes, rails, doors, windows, boxes, furniture) from modular low-poly geometry in the project rather than importing oversized scans.

## Audio source candidates — verified individual CC0 pages

These are source recordings, not files currently shipped in the APK. Their source-page size and format are listed exactly; the proposed OGG names are project output names. Output sizes are estimates until the files are actually encoded and measured. CC0 does not require attribution, but the project will retain courtesy credits.

| Runtime slot / planned file | Exact source title / page | Source format, duration, size | License / author | Planned conversion |
|---|---|---|---|---|
| `wind_loop` → `audio/ambience/wind-winter.ogg` | [Winter Wind.wav](https://freesound.org/people/a23spyro/sounds/329002/) | WAV, 17:34.630, 177.4 MB, 44.1 kHz, 16-bit, stereo | CC0 1.0 / a23spyro | Select a clean 30–45 s section, mono OGG Vorbis 64 kbps; target about 240–360 KB |
| `forest_bed` → `audio/ambience/forest-bed.ogg` | [Forest Ambience 1](https://freesound.org/people/deadrobotmusic/sounds/687053/) | WAV, 0:50.149, 16.9 MB, 44.1 kHz, 32-bit, stereo | CC0 1.0 / deadrobotmusic | Mono OGG Vorbis 80 kbps; target about 500 KB |
| `metal_creak` → `audio/effects/metal-door-creak.ogg` | [Metal Door Squeaking 8 (Medium)](https://freesound.org/people/MathewHenry/sounds/700705/) | WAV, 0:01.875, 243.9 KB, 44.1 kHz, 24-bit, mono | CC0 1.0 / MathewHenry | Mono OGG Vorbis 64 kbps; target about 15 KB |
| `water_drips` → `audio/effects/water-drips.ogg` | [Medium-light Dripping water](https://freesound.org/people/Sadiquecat/sounds/850743/) | WAV, 0:22.697, 3.1 MB, 48 kHz, 24-bit, mono | CC0 1.0 / Sadiquecat | Mono OGG Vorbis 64 kbps; target about 182 KB |
| `fire_crackle` → `audio/ambience/fireplace-low.ogg` | [Fireplace](https://freesound.org/people/aunrea/sounds/495660/) | WAV, 0:32.289, 4.4 MB, 48 kHz, 24-bit, mono | CC0 1.0 / aunrea | Mono OGG Vorbis 64 kbps; target about 258 KB; optional ambience only |

The Freesound pages identify each work's CC0 status and creator. Do not copy the full WAV sources into the APK: trim/loop only what is needed, encode to OGG, listen-check the loop seam, then calculate the actual output size and SHA-256 before adding it to `runtime-assets.json`. The current runtime uses synthesized wind/drone, footsteps, static and creaks; none of the recordings in this table is yet bundled.

## HDRI / sky source candidates

| Asset / target file | Source page | Source format and published download size | License / author | Runtime plan |
|---|---|---|---|---|
| `cloudy_vondelpark_1k.hdr` | [Cloudy Vondelpark](https://polyhaven.com/a/cloudy_vondelpark) · [official file manifest](https://api.polyhaven.com/files/cloudy_vondelpark) | HDR/EXR; Poly Haven lists a 28.79 MB full asset download and 1K–16K variants; select the exact 1K HDR URL and byte size from the API response | CC0 1.0 / Greg Zaal | Preferred muted overcast sky; use 1K HDR only if measured GPU/RAM cost is acceptable |
| `overcast_soil_puresky_1k.hdr` | [Overcast Soil (Pure Sky)](https://polyhaven.com/a/overcast_soil_puresky) · [official file manifest](https://api.polyhaven.com/files/overcast_soil_puresky) | HDR/EXR; Poly Haven lists a 69.07 MB full asset download and 1K–16K variants; select the exact 1K HDR URL and byte size from the API response | CC0 1.0 / original Sergej Majboroda, sky edit Jarod Guest | Alternate sky-only overcast environment; prefer 1K and retain generated sky fallback |

Both Poly Haven pages identify CC0 licensing. The project currently uses a generated gradient sky and fog; no HDRI is bundled. Do not add a 4K/8K/16K source file to the APK merely because it is available. The final chosen 1K file must have its exact filename, byte size and SHA-256 recorded after download.

## Music

No third-party music is selected or bundled. The initial game build uses procedural environmental ambience and has no music tracks. Reserve soundtrack slots for original compositions created specifically for CHERNOBYL_FP; do not copy commercial songs or use a general search result as proof of a music license. A track becomes a runtime asset only after its author, rights, exact filename, encoded format, byte size and checksum are recorded.

## Count and budget

- 37 CC0 ambientCG texture source packs (source ZIPs; not runtime KTX2 files).
- 5 Poly Haven model source candidates; oversized scans are reference-only and must be converted to optimized derivatives.
- 5 individually verified CC0 audio source candidates; not yet converted or bundled.
- 2 Poly Haven CC0 HDRI/sky candidates; exact 1K file size and checksum still need to be recorded before bundling.
- 0 music files selected or shipped; the runtime uses procedural ambience only.

There are 49 catalogued source candidates across textures, models, audio and sky. This is a source manifest, not a claim that the files are all downloaded or integrated. The runtime APK currently contains five original low-poly GLTF props.

### Final shipped asset budget: 1 GiB (1024 MiB) maximum

| Category | Maximum allocation |
|---|---:|
| KTX2/Basis textures | 450 MiB |
| GLB/glTF models, LODs, vegetation | 350 MiB |
| OGG sound effects and ambience | 150 MiB |
| Music | 30 MiB |
| Reserve | 44 MiB |
| **Total** | **1024 MiB (1 GiB)** |

This is a hard ceiling for optimized, shipped game assets, not a target to fill. The source ZIP shortlist is approximately 250 MB before extraction; do not include those ZIPs in the APK. The expanded budget allows a richer set of environments, vegetation, props, ambience and music while keeping all shipped files optimized. Keep source ZIPs, editable Blender files, WAV masters, and temporary conversion outputs out of the APK. The current 37 texture source archives are staging downloads and do not count as final runtime payload. Prefer a much smaller first-level payload where possible.
