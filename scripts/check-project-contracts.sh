#!/usr/bin/env bash
set -euo pipefail
MANIFEST="app/src/main/AndroidManifest.xml"
BUILD="app/build.gradle"
ACTIVITY="app/src/main/java/com/mira/chernobyl/MainActivity.java"
QUALITY="app/src/main/assets/game/engine/core/quality.js"
RENDERER="app/src/main/assets/game/engine/core/renderer.js"
grep -q 'android:screenOrientation="landscape"' "$MANIFEST"
grep -q 'android:glEsVersion="0x00030000"' "$MANIFEST"
grep -q 'android:enableOnBackInvokedCallback="true"' "$MANIFEST"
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
grep -q 'onWindowFocusChanged' "$ACTIVITY"
grep -q 'OnBackInvokedDispatcher.PRIORITY_DEFAULT' "$ACTIVITY"
grep -q 'unregisterOnBackInvokedCallback' "$ACTIVITY"
grep -q 'WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)' "$ACTIVITY"
grep -q 'MIXED_CONTENT_NEVER_ALLOW' "$ACTIVITY"
grep -q 'onRenderProcessGone' "$ACTIVITY"
grep -q 'Api26GameWebViewClient' "$ACTIVITY"
grep -q 'Build.VERSION.SDK_INT >= Build.VERSION_CODES.O' "$ACTIVITY"
grep -q 'startsWith("/android_asset/")' "$ACTIVITY"
grep -q 'shouldOverrideUrlLoading' "$ACTIVITY"
grep -q 'setAllowFileAccessFromFileURLs(true)' "$ACTIVITY"
grep -q 'rendererPriorityAtExit' "$ACTIVITY"
grep -q 'ПЕРЕЗАПУСТИТЬ ИГРУ' "$ACTIVITY"
grep -q 'onNativePause' "$ACTIVITY"
grep -q 'onNativeResume' "$ACTIVITY"
# Native Android lifecycle, local-only WebView, and release-safety contracts.
grep -q 'onSaveInstanceState' "$ACTIVITY"
grep -q 'saveState(webState)' "$ACTIVITY"
grep -q 'restoreState(savedState)' "$ACTIVITY"
grep -q 'gameView.onPause()' "$ACTIVITY"
grep -q 'gameView.onResume()' "$ACTIVITY"
grep -q 'setDomStorageEnabled(true)' "$ACTIVITY"
grep -q 'setJavaScriptEnabled(true)' "$ACTIVITY"
grep -q 'setAllowContentAccess(false)' "$ACTIVITY"
grep -q 'setAllowUniversalAccessFromFileURLs(false)' "$ACTIVITY"
grep -q 'setSafeBrowsingEnabled(true)' "$ACTIVITY"
grep -q 'android:allowBackup="false"' "$MANIFEST"
grep -q 'android:hardwareAccelerated="true"' "$MANIFEST"
! grep -Eq 'uses-permission[^>]+(INTERNET|ACCESS_NETWORK_STATE)' "$MANIFEST"
grep -q 'debuggable false' "$BUILD"
grep -q 'minifyEnabled true' "$BUILD"
grep -q 'JavascriptInterface' app/proguard-rules.pro
grep -q 'onNativePause(){engine&&engine.pause();}' app/src/main/assets/game/game.js
grep -q 'onNativeResume(){engine&&engine.resume();}' app/src/main/assets/game/game.js
grep -q 'function webgl2Available()' app/src/main/assets/game/game.js
grep -q 'if(!webgl2Available())' app/src/main/assets/game/game.js
grep -q '.release-build #debug-open' app/src/main/assets/game/game.css
grep -q '.release-build #debug-panel' app/src/main/assets/game/game.css
grep -q 'shadows:false' "$QUALITY"
grep -q 'postEffects:false' "$QUALITY"
grep -q 'shadowMap:1024' "$QUALITY"
grep -q 'maxWidth:1280, maxHeight:720' "$QUALITY"
grep -q 'maxWidth:1920, maxHeight:1080' "$QUALITY"
grep -q 'getRenderSize(w,h,presetId,dpr,pixelRatioSetting)' "$RENDERER"
grep -q 'THREE.PCFSoftShadowMap' "$RENDERER"
grep -q 'pixelRatio:number(stored.pixelRatio,1,0.5,2)' app/src/main/assets/game/engine/index.js
grep -q 'id="pixel-ratio"' app/src/main/assets/index.html
grep -q 'function readBundled(asset)' app/src/main/assets/game/asset-manager.js
grep -q 'a.required === true' app/src/main/assets/game/asset-manager.js
grep -q 'optional asset skipped' app/src/main/assets/game/engine/world/world.js
grep -q 'warnings:\[\]' app/src/main/assets/game/engine/world/world.js
python3 - <<'PY'
import json
from pathlib import Path
data = json.loads(Path("assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))
textures = [item for item in data.get("assets", []) if item.get("type") == "texture" and item.get("enabled") is not False]
assert textures, "No runtime PBR textures are configured"
assert all(item.get("required") is False for item in textures), "PBR textures must remain optional so GPU/transcoder issues cannot block the procedural start zone"
zones = {item.get("id"): item for item in data.get("zones", [])}
assert "zone-start" in zones, "Mandatory central Pripyat start zone is missing"
print(f"Startup fallback contract: {len(textures)} optional PBR maps; zone-start present")
PY
test -s scripts/convert-ambientcg-textures.py
test -s scripts/download-selected-textures.sh
test -s scripts/check-texture-targets.py
grep -q 'loadKTX2(selectedId' app/src/main/assets/game/engine/world/world.js
grep -q 'getObjectByName(targets\[targetIndex\])' app/src/main/assets/game/engine/world/world.js
grep -q 'material.clone()' app/src/main/assets/game/engine/world/world.js
grep -q 'materialOverrides' app/src/main/assets/game/engine/world/world.js
! grep -q 'function surfaceTexture(' app/src/main/assets/game/engine/world/world.js
grep -q 'function makeMaterial(color,roughness=1){return new THREE.MeshStandardMaterial({color,roughness,metalness:0.02});}' app/src/main/assets/game/engine/world/world.js
grep -q 'chernobyl-reactor-4-new-safe-confinement' app/src/main/assets/game/engine/world/world.js
grep -q 'PerspectiveCamera(this.settings.fov,1,.08,1500)' app/src/main/assets/game/engine/index.js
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
# Runtime KTX2 files are generated by the Android build workflow; source validation
# checks the deterministic converter selection without requiring generated outputs.
for texture in surface-concrete043b-color surface-asphalt001-color surface-plaster001-color surface-rust001-color surface-wood001-color surface-metal001-color surface-bricks100-color surface-ground111-color surface-metal010-color; do
  grep -q "$texture" scripts/convert-ambientcg-textures.py
done
grep -q 'id="inventory-panel"' app/src/main/assets/index.html
grep -q 'inventoryOpen' app/src/main/assets/game/game.js
grep -q '_renderInventory' app/src/main/assets/game/engine/index.js
grep -q 'data-action="sprint"' app/src/main/assets/index.html
grep -q 'action==="sprint"' app/src/main/assets/game/engine/input/input.js
grep -q 'staminaDrain' app/src/main/assets/game/engine/player/player.js
grep -q 'id="stamina-fill"' app/src/main/assets/index.html
grep -q 'staminaFill' app/src/main/assets/game/engine/index.js
! grep -Fq '\\n#stamina' app/src/main/assets/game/game.css
! grep -Fq '\\n    <div id="stamina-meter"' app/src/main/assets/index.html
bash -n "$0"
grep -Fq 'onAndroidBack(){if(engine&&engine.debugOpen)' app/src/main/assets/game/game.js
grep -q 'id="debug-panel"' app/src/main/assets/index.html
grep -q 'id="debug-open"' app/src/main/assets/index.html
grep -q 'F2' app/src/main/assets/game/engine/index.js
grep -q '_renderDebugStats' app/src/main/assets/game/engine/index.js
grep -q 'debugReloadZone' app/src/main/assets/game/engine/index.js
echo "Android manifest/build, journal UI and Helio G88 rendering contracts: PASS"

# Optional gameplay bridge is compatibility-only; no combat module is loaded.
test -s app/src/main/assets/game/engine/combat-bridge.js
grep -q "createCombatBridge" app/src/main/assets/game/engine/index.js
grep -q "combat:state.combat" app/src/main/assets/game/engine/save/save.js
