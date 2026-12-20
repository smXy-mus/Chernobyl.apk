#!/usr/bin/env bash
set -euo pipefail
MANIFEST="app/src/main/AndroidManifest.xml"
BUILD="app/build.gradle"
ACTIVITY="app/src/main/java/com/mira/chernobyl/MainActivity.java"
QUALITY="app/src/main/assets/game/engine/core/quality.js"
RENDERER="app/src/main/assets/game/engine/core/renderer.js"
grep -q 'android:screenOrientation="landscape"' "$MANIFEST"
! grep -q 'android.permission.INTERNET\|android.permission.ACCESS_NETWORK_STATE' "$MANIFEST"
grep -q 'minSdk 24' "$BUILD"
grep -q 'targetSdk 34' "$BUILD"
grep -q 'compileSdk 34' "$BUILD"
grep -q 'buildConfig true' "$BUILD"
grep -q 'JavaVersion.VERSION_17' "$BUILD"
grep -q 'arm64-v8a' "$BUILD"
grep -q 'armeabi-v7a' "$BUILD"
grep -q 'setBlockNetworkLoads(true)' "$ACTIVITY"
grep -q 'Only bundled local assets are allowed' "$ACTIVITY"
! grep -q '"https".equalsIgnoreCase(scheme)' "$ACTIVITY"
grep -q 'window.CHERNOBYL_OFFLINE_ONLY = true' app/src/main/assets/index.html
grep -q 'setAllowFileAccessFromFileURLs(true)' "$ACTIVITY"
grep -q 'View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY' "$ACTIVITY"
grep -q 'shadows:false' "$QUALITY"
grep -q 'postEffects:false' "$QUALITY"
grep -q 'shadowMap:2048' "$QUALITY"
grep -q 'deviceRatio>1?1' "$QUALITY"
grep -q 'THREE.PCFShadowMap' "$RENDERER"
! grep -q 'THREE.PCFSoftShadowMap' "$RENDERER"
grep -q 'function readBundled(asset)' app/src/main/assets/game/asset-manager.js
test -s scripts/convert-ambientcg-textures.py
test -s scripts/download-selected-textures.sh
test -s scripts/check-texture-targets.py
grep -q 'loadKTX2(selectedId' app/src/main/assets/game/engine/world/world.js
grep -q 'getObjectByName(entry.target)' app/src/main/assets/game/engine/world/world.js
grep -q 'material.clone()' app/src/main/assets/game/engine/world/world.js
grep -q 'materialOverrides' app/src/main/assets/game/engine/world/world.js
grep -q 'getPackagedBytes: packagedBytes' app/src/main/assets/game/asset-manager.js
grep -Fq 'MAX_RUNTIME_BYTES = 1024 * 1024 * 1024' scripts/build-asset-manifest.py
grep -Fq 'TEX="$ROOT/assets/source-textures"' scripts/download-assets.sh
! grep -Fq 'app/src/main/assets/textures/source' scripts/download-assets.sh
grep -Fq 'source_dir = ROOT / "assets/source-textures"' scripts/build-asset-manifest.py
grep -q 'models/props/field-radio.gltf' assets/manifest/runtime-assets.json
grep -q 'radio-log' app/src/main/assets/game/engine/quest/quest-manager.js
grep -q 'hospital-register' app/src/main/assets/game/engine/quest/quest-manager.js
grep -q 'playFootstep' app/src/main/assets/game/engine/audio/audio-mixer.js
grep -q 'audio/ambience/pripyat-wind.ogg' assets/manifest/runtime-assets.json
grep -q 'audio_ambience_pripyat-wind_ogg' app/src/main/assets/game/engine/audio/audio-mixer.js
test -s app/src/main/assets/audio/ambience/pripyat-wind.ogg
test -s app/src/main/assets/models/props/field-radio.gltf
grep -q 'bus-stop-prop-kit.gltf' assets/manifest/runtime-assets.json
test -s app/src/main/assets/models/props/bus-stop-prop-kit.gltf
for prop in pripyat-bench pripyat-street-lamp pripyat-electrical-cabinet; do
  grep -q "models/props/${prop}.gltf" assets/manifest/runtime-assets.json
  test -s "app/src/main/assets/models/props/${prop}.gltf"
done
for texture in surface-concrete043b-color surface-asphalt001-color surface-plaster001-color surface-rust001-color surface-wood001-color surface-metal001-color surface-bricks100-color surface-ground111-color surface-metal010-color; do
  grep -q "$texture" assets/manifest/runtime-assets.json
  test -s "app/src/main/assets/textures/surfaces/$texture.ktx2"
done
grep -q 'id="inventory-panel"' app/src/main/assets/index.html
grep -q 'inventoryOpen' app/src/main/assets/game/game.js
grep -q '_renderInventory' app/src/main/assets/game/engine/index.js
grep -q 'data-action="sprint"' app/src/main/assets/index.html
grep -q 'action==="sprint"' app/src/main/assets/game/engine/input/input.js
grep -Fq 'onAndroidBack(){if($("inventory-panel")' app/src/main/assets/game/game.js
echo "Android manifest/build, journal UI and Helio G88 rendering contracts: PASS"
