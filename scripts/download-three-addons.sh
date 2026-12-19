#!/data/data/com.termux/files/usr/bin/bash
# Pinned Three.js r160 module build and local-only compression/model decoders.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE="https://raw.githubusercontent.com/mrdoob/three.js/r160"
OUT="$ROOT/app/src/main/assets/lib"
THREE="$OUT/three"
mkdir -p "$OUT" "$THREE/addons/loaders" "$THREE/addons/utils" \
  "$THREE/addons/libs/basis" "$THREE/addons/libs/draco/gltf"

fetch() {
  local source="$1" target="$2"
  echo "==> $target"
  curl -fL --retry 3 --connect-timeout 20 --max-time 180 "$BASE/$source" -o "$target"
  test -s "$target"
}

fetch "build/three.module.js" "$OUT/three.module.js"
fetch "LICENSE" "$THREE/LICENSE"
fetch "examples/jsm/loaders/KTX2Loader.js" "$THREE/addons/loaders/KTX2Loader.js"
fetch "examples/jsm/loaders/GLTFLoader.js" "$THREE/addons/loaders/GLTFLoader.js"
fetch "examples/jsm/loaders/DRACOLoader.js" "$THREE/addons/loaders/DRACOLoader.js"
fetch "examples/jsm/loaders/RGBELoader.js" "$THREE/addons/loaders/RGBELoader.js"
fetch "examples/jsm/utils/WorkerPool.js" "$THREE/addons/utils/WorkerPool.js"
fetch "examples/jsm/utils/BufferGeometryUtils.js" "$THREE/addons/utils/BufferGeometryUtils.js"
fetch "examples/jsm/libs/ktx-parse.module.js" "$THREE/addons/libs/ktx-parse.module.js"
fetch "examples/jsm/libs/zstddec.module.js" "$THREE/addons/libs/zstddec.module.js"
fetch "examples/jsm/libs/meshopt_decoder.module.js" "$THREE/addons/libs/meshopt_decoder.module.js"
fetch "examples/jsm/libs/basis/basis_transcoder.js" "$THREE/addons/libs/basis/basis_transcoder.js"
fetch "examples/jsm/libs/basis/basis_transcoder.wasm" "$THREE/addons/libs/basis/basis_transcoder.wasm"
fetch "examples/jsm/libs/draco/gltf/draco_decoder.js" "$THREE/addons/libs/draco/gltf/draco_decoder.js"
fetch "examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js" "$THREE/addons/libs/draco/gltf/draco_wasm_wrapper.js"
fetch "examples/jsm/libs/draco/gltf/draco_decoder.wasm" "$THREE/addons/libs/draco/gltf/draco_decoder.wasm"

# Remove the bare "three" package specifier: this app has no bundler/import map.
sed -i "s/from 'three';/from '..\/..\/..\/three.module.js';/" \
  "$THREE/addons/loaders/KTX2Loader.js" \
  "$THREE/addons/loaders/GLTFLoader.js" \
  "$THREE/addons/loaders/DRACOLoader.js" \
  "$THREE/addons/loaders/RGBELoader.js"
sed -i "s/from 'three';/from '..\/..\/..\/three.module.js';/" \
  "$THREE/addons/utils/BufferGeometryUtils.js"

echo
echo "Three.js r160 + KTX2/Basis + GLTF/Draco/Meshopt installed locally."
echo "These files are packaged in the APK; runtime loading does not contact a CDN."
