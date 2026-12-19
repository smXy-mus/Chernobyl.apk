# Asset optimization pipeline

## Texture conversion

The downloaded ambientCG ZIPs are **source material only**. Extract them into a temporary directory, inspect exact filenames, then convert the base color map to sRGB KTX2 and normal/roughness/AO maps to linear KTX2. Do not copy JPG or PNG maps into the runtime tree.

Preferred target:
- Mali-G52: test ETC2 first; test ASTC 6x6/8x8 on the actual device; keep ETC1 only as a fallback for opaque RGB maps (not alpha).
- Color: ETC2 sRGB; normal/roughness/AO: ETC2 linear.
- 1K maps for most surfaces; 2K only for a focal surface. Avoid 4K in Low.
- Pack roughness/metalness/AO into RGB channels where the material pipeline supports it.

Example with Basis Universal CLI (exact CLI options depend on the installed basisu build; inspect `basisu -help`):
```sh
basisu -ktx2 -uastc -mipmap -file albedo.png -output_file albedo.ktx2
basisu -ktx2 -mipmap -file normal.png -output_file normal.ktx2
```

Alternative with KTX-Software. For an ETC2 target use the matching encoder supported by the installed toktx build; check `toktx --help` because option availability varies by version:
```sh
toktx --t2 --encode basis-lz --genmipmap albedo.ktx2 albedo.png
```

These are conversion examples, not proof that the selected encoder emits native ETC2. Validate the resulting KTX2 with `ktxinfo` and test decode on the target Mali-G52 device. Three.js WebGL2 KTX2Loader requires a locally bundled Basis transcoder and a renderer capability check; do not assume KTX2 works merely because the file exists.

## glTF model processing

- Keep glTF/GLB. Use Meshopt or Draco only if the matching decoder is bundled and enabled in the Three.js loader. The current game shell does not yet include GLTFLoader/DRACOLoader/MeshoptDecoder.
- Blender: decimate environment props to 20k–40k triangles for a major close object; small props <=2k–8k; vegetation <=1k–6k per near tree.
- Create explicit LOD0/LOD1/LOD2/impostor meshes and switch around 12/28/55 world units. The current placeholder LOD meshes are not production asset LODs.
- Apply transforms, remove hidden geometry, merge static meshes by material, bake AO, use atlases, and keep draw calls below 180.
- No rig needed for static props. Any animated character/door mechanism requires a separately reviewed rig/animation budget.

## Audio

Convert verified source recordings to OGG Vorbis, trim silence, normalize conservatively, and keep positional effects mono:
```sh
ffmpeg -i input.wav -af loudnorm=I=-18:TP=-1.5:LRA=7 -ac 1 -ar 44100 -c:a libvorbis -q:a 3 output.ogg
```
For long ambience, use a seamless loop and stream it instead of decoding every long track into memory. Short one-shots can be preloaded. Keep peaks controlled; avoid clipping and abrupt loud scares.

## Size budget

Target final asset payload: **<=150 MB preferred, 250 MB hard ceiling** (excluding engine/runtime code). The 18 selected 1K texture ZIPs are about 121 MB before extraction; do not ship ZIPs or duplicate source maps. After KTX2 conversion, keep only the maps actually referenced by materials. Poly Haven source scans listed in the manifest are too large for direct inclusion and must be replaced with decimated derivatives. Audio target: <=20–30 MB total. If the total exceeds 250 MB, first remove unused texture variants, then replace scanned vegetation with impostors/procedural meshes, then shorten/reduce optional ambience/music. Never raise texture resolution to solve a lighting problem.
