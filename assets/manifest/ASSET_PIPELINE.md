# Asset optimization pipeline

## Texture conversion

### Reproducible ambientCG staging

The thirteen selected source ZIPs are downloaded outside the APK tree. The conversion pipeline produces color, tangent-space normal and roughness KTX2 maps for each pack (39 runtime maps total), including four district-only material sets. Android CI runs the pipeline with a pinned Basis Universal CLI, verifies every KTX2 output, updates exact source/runtime checksums and commits only optimized KTX2 files plus manifests (never source ZIPs). From the repository root:

```sh
bash scripts/download-selected-textures.sh
# Install Basis Universal separately; basisu must be available on PATH.
python3 scripts/convert-ambientcg-textures.py
python3 scripts/build-asset-manifest.py
python3 scripts/check-runtime-manifest.py
```

The converter validates each KTX2 output, records its exact size and SHA-256, assigns one or more scene targets and a material slot (`map`, `normalMap` or `roughnessMap`), and writes runtime entries. Normal maps use Basis Universal's normal-map mode; color maps are sRGB and normal/roughness maps remain linear. The source archives stay in `assets/source-textures/`; they are not packaged. Basis Universal is Apache-2.0 licensed; see [the official project and CLI documentation](https://github.com/BinomialLLC/basis_universal).

The downloaded ambientCG ZIPs are **source material only**. The converter selects the exact Color, NormalGL and Roughness JPG entries from each ZIP and fails if a required channel is missing. Do not copy JPG or PNG maps into the runtime tree.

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

- Keep glTF/GLB. Use Meshopt or Draco only if the matching decoder is bundled and enabled in the Three.js loader. The Android build preparation downloads GLTFLoader/DRACOLoader/MeshoptDecoder locally.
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

The hard ceiling for the **final shipped asset payload is 1 GiB (1024 MiB)**:

- KTX2/Basis textures: <=450 MiB.
- GLB/glTF models and LODs: <=350 MiB.
- OGG sound effects and ambience: <=150 MiB.
- Music: <=30 MiB.
- Reserve: 44 MiB.

This is a ceiling, not a goal. Keep source ZIPs, original JPG/PNG maps, WAV masters, Blender source files, and temporary conversion output outside the APK. The 37 ambientCG archives are source staging downloads, not runtime assets. If the final payload approaches 1024 MiB, first remove unused texture variants and duplicate materials, then reduce model texture/geometry payload, then shorten optional ambience/music. Never sacrifice LOD or compression just to keep every source asset.

## Runtime asset cache and offline delivery (Part 3)

The runtime manager is `app/src/main/assets/game/asset-manager.js`; its independent API is:

- `init()` — opens storage, handles manifest-version migration, and verifies required assets already bundled in the APK. Android runtime networking is disabled.
- `get(idOrUrl)` — returns an `ArrayBuffer` after local APK lookup/cache access and SHA-256 verification.
- `preloadZone(id)` — queues only the selected zone's verified assets.
- `getProgress()` — byte/file progress, transfer rate, ETA, active workers and errors.
- `clearCache()` — clears persistent and RAM copies.
- `releaseZone(id)` — drops that zone's in-memory Blob copies; keep the persistent copy on disk.

### Why IndexedDB, not localStorage

IndexedDB stores binary `Blob` objects and structured metadata asynchronously. localStorage stores strings synchronously, has a small quota, and would require base64 expansion plus blocking main-thread writes. Cache API is the fallback when IndexedDB is missing or fails. If both are unavailable, the manager warns only when browser-staging downloads need persistent storage; bundled APK files remain readable through the local XHR path and stay available offline.

### Integrity and retry rules

Every enabled runtime entry must point to a local APK asset and include a real 64-character SHA-256 and exact byte size. The manifest builder rejects HTTPS runtime URLs and checks the actual packaged file. The generic downloader is retained for browser-only tests and staging tools: it uses two workers, a 20-second abort timeout, three attempts with 0.5/1-second exponential pauses between attempts, streaming byte progress, and per-file completion progress. The production Android page sets `CHERNOBYL_OFFLINE_ONLY`, the manifest has no INTERNET permission, and WebView blocks network loads. A corrupted local/cache record is rejected. Manifest version changes clear old IndexedDB records and old versioned Cache API buckets.

The 37 ambientCG source candidates in `asset-sources.json` are source archives, not runtime game files; the conversion subset currently uses thirteen of them. Their hashes are generated after download by `download-assets.sh`; they remain disabled in the runtime manifest. The manifest builder calculates hashes for actual packaged KTX2/GLB/OGG files. No runtime network downloads are allowed in the APK.

### RAM and compressed formats

The manager keeps only a small bounded compressed-Blob LRU in RAM. The world streamer keeps the nearby zone set resident, loads at most one new zone at a time, and releases zones after the player leaves their radius plus a 35 m hysteresis margin. Assign local packaged files to zones through the `localAssets` map in `runtime-assets.json`; all playable runtime content must be bundled locally; remote files are not valid production APK entries. Zone content is fetched by `preloadZone(zoneId)`. `GameApp.releaseZone(zoneId)` drops compressed RAM copies and calls `AssetRuntime.releaseZone(zoneId)` to dispose cached decoded GLB geometry, materials and KTX2 GPU textures. The world streamer must call it after leaving a zone; persistent disk copies remain available.

KTX2 is passed to Three.js `KTX2Loader.loadAsync()` through a temporary in-memory Blob URL and the local Basis transcoder after `detectSupport(renderer)`; do not decode a whole texture set to RGBA in JavaScript. Keep the Basis transcoder local in the APK. GLB parsing is on-demand; use Meshopt/Draco only when the matching local decoder is present. GLB files must embed their buffers and images; the runtime rejects external resource URLs so the loader cannot silently make network requests. Decode the current/adjacent zone only, and dispose maps/geometry outside the active neighborhood. Do not preload normal, roughness and AO maps for every zone at once.

### First-load UI and tests

The game menu remains visible while the local asset manager verifies the packaged manifest. Android builds are offline-first and must contain every asset required for the selected playable content; an empty persistent cache is not an error because the original files are bundled in the APK. If a required packaged file is missing or fails SHA-256 verification, show **«Ресурс отсутствует или повреждён в APK»** and stop that content from starting. Do not offer a network retry in Android. Browser-only staging tests may simulate first-download, retry and offline-cache-miss states; those flows are not part of the production APK. A preflight warning appears above 250 MiB; the hard shipped-asset ceiling remains 1024 MiB.

Run the browser test from localhost:

```sh
python3 -m http.server 8080
```

Open `http://127.0.0.1:8080/tests/asset-manager-offline.html`. It verifies persistent cache reuse in simulated offline mode and asserts that an offline cache miss does not issue another fetch.


The local runtime list is `assets/manifest/runtime-assets.json`; its `localAssets` map can assign a `zone` and `required` flag to packaged local paths such as `textures/zone-a/walls.ktx2`. Each runtime record must point to a file already present under `app/src/main/assets/textures`, `models`, or `audio`. The manifest generator calculates and checks the exact byte size and SHA-256. No remote host or CORS setup is used by the APK. The source ZIP list is not a runtime download list. The `game/asset-runtime.js` adapter accepts the `ArrayBuffer` from AssetManager, lazily loads local KTX2Loader/GLTFLoader decoders, caches decoded models/textures by zone, and exposes disposal helpers. The pinned local dependencies are fetched by `scripts/download-three-addons.sh` (Three.js r160, KTX2Loader/Basis, GLTFLoader, DRACOLoader, MeshoptDecoder and their helper modules). `asset-runtime.js` imports these modules lazily: KTX2 transcoding and GLB/Draco/Meshopt decoding happen only when the corresponding asset is requested.


### Zone streaming call pattern

```js
await GameApp.preloadZone("forest-edge");
const tree = await AssetRuntime.loadGLB("pine-tree-near", {
  renderer: renderer,
  zone: "forest-edge"
});
scene.add(tree.scene);
const ground = await AssetRuntime.loadKTX2("forest-ground", renderer, "forest-edge");
groundMesh.material.map = ground;

// When the player leaves this zone:
GameApp.releaseZone("forest-edge");
```

The example is the intended integration contract. Seven manifest zones are streamed by player distance; their procedural district geometry remains resident and uses LOD/instancing, while zone-specific GLB/KTX2 resources are decoded on demand and released outside the active neighborhood. `clearCache()` refuses to run while downloads are active to avoid racing a write.


### Current implementation boundary

The runtime cache, local asset adapters and player-distance zone streamer are present. `zone-start` loads five bundled original GLTF props and the core PBR set; four district-only material families are loaded as the player approaches woodland, industrial, railway/drainage and outer-estate areas. The world still uses mostly procedural low-poly geometry, and the complete library of high-detail environment models and recorded ambience is not yet populated. The APK remains offline-only: every enabled runtime file must be bundled, hashed and verified before a playable build is considered complete.


### RAM guard

The compressed in-memory Blob LRU is capped at 24 MiB. The runtime decoder separately estimates decoded geometry and texture allocations and refuses additional decoded assets above a 160 MiB per-zone budget; `GameApp.getAssetMemoryStats()` exposes the estimate and counts. This leaves headroom for WebView, Three.js, scene objects and Android overhead. It is a guardrail, not a measured guarantee of a 350–450 MiB whole-process footprint: measure the actual APK on the target phone. Switch zones through `GameApp.preloadZone()` and call `GameApp.releaseZone()` when leaving the active area. A failed zone preload also disposes partially decoded resources.
