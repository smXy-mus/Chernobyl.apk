# CHERNOBYL_FP

Offline Android first-person 3D game foundation. Native shell: Java + Android WebView. Game: HTML/CSS/JavaScript + Three.js WebGL2.

## Hardware target and renderer budget

Target device: Redmi 12 4G, MediaTek Helio G88 / Mali-G52 MP2, 4 GB physical RAM. Keep the whole-game process target at 350–450 MB; this is a design budget, not a measured result.

- Internal framebuffer is calculated from the real WebView window size, never upscaled by devicePixelRatio above 1. Preset caps follow the project requirement: Low and Medium max 1280×720 (720p), High max 1920×1080 (1080p); the actual buffer is fitted to the WebView viewport and CSS stretches it to the display.
- Frame pacing target: 20–30 FPS in ordinary scenes and 15–25 FPS in heavier scenes; these are design targets, not measured results. Actual performance depends on thermal state, WebView and GPU drivers.
- Whole-process runtime memory target: 350–450 MB; must be measured on-device.
- Dynamic shadow-casting lights: maximum 1; disabled in the initial Low profile.
- Static lights: maximum 4–6.
- Draw calls: target <=180 per frame (design budget 150–200).
- LOD transitions use a 15 m near band and a quality-dependent far transition (Low 42 m, Medium 68 m, High 95 m) with 3 m hysteresis.
- Low: no dynamic shadows and no full-screen post pass. Medium: 1024 shadow map, no post pass. High: 2048 shadow map and one grade/vignette/grain pass. PCF shadows only; no PCFSoft, bloom, SSAO or volumetrics.
- Future level content must merge static geometry, atlas materials, reuse materials, pool effects, and limit transparency/particles.

These are design budgets, not a claim that the placeholder already contains a complete LOD system or has been benchmarked.

## Project structure

    settings.gradle
    build.gradle
    gradle.properties
    app/build.gradle
    app/proguard-rules.pro
    app/src/main/AndroidManifest.xml
    app/src/main/java/com/mira/chernobyl/MainActivity.java
    app/src/main/res/values/strings.xml
    app/src/main/res/values/styles.xml
    app/src/main/res/values/colors.xml
    app/src/main/res/drawable/ic_launcher_foreground.xml
    app/src/main/res/drawable/ic_launcher_background.xml
    app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml
    app/src/main/res/mipmap-anydpi/ic_launcher.xml
    app/src/main/assets/index.html
    app/src/main/assets/lib/three.module.js
    app/src/main/assets/game/game.js
    app/src/main/assets/game/game.css
    app/src/main/assets/game/asset-manager.js
    app/src/main/assets/game/asset-runtime.js
    assets/manifest.js (source) and generated app/src/main/assets/manifest.js (APK copy)
    app/src/main/assets/textures/
    app/src/main/assets/models/
    app/src/main/assets/audio/

The start zone currently bundles five original low-poly GLTF props: a field radio, bus-stop prop kit, park bench, street lamp and electrical cabinet; the solid prop kits include collision metadata. The world also builds deterministic tiled surface-noise textures procedurally. Three.js r160 and the KTX2/Basis, GLTF, Draco and Meshopt modules are downloaded into the APK assets at build preparation time. The downloader rewrites addon imports to local relative paths; no bundler, import map or runtime CDN is used.

## Toolchain

- JDK 17
- Android Gradle Plugin 8.7.3
- Gradle 8.9
- compileSdk 34, targetSdk 34, minSdk 24
- Java 17
- ABIs arm64-v8a and armeabi-v7a
- No NDK, Cordova, Capacitor, npm, or Node dependency in the Android app or runtime. Node.js + Playwright are used only by GitHub Actions smoke tests.

## Termux build on Android

Allow approximately 2.5–3 GB free storage and internet for the first setup/build. The installed game itself is offline.

### 1. Install packages

    pkg update -y
    pkg upgrade -y
    pkg install -y openjdk-17 wget unzip zip git python curl
    java -version

### 2. Set JDK environment

    export JAVA_HOME="$PREFIX/lib/jvm/java-17-openjdk"
    export PATH="$JAVA_HOME/bin:$PATH"
    java -version
    javac -version

Persist the variables:

    printf '\nexport JAVA_HOME="$PREFIX/lib/jvm/java-17-openjdk"\nexport PATH="$JAVA_HOME/bin:$PATH"\n' >> "$HOME/.bashrc"
    source "$HOME/.bashrc"

### 3. Install Android SDK command-line tools

    mkdir -p "$PREFIX/android-sdk/cmdline-tools"
    cd "$PREFIX"
    wget -O commandlinetools.zip https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
    mkdir -p sdk-tmp
    unzip -q commandlinetools.zip -d sdk-tmp
    mkdir -p "$PREFIX/android-sdk/cmdline-tools/latest"
    cp -R sdk-tmp/cmdline-tools/. "$PREFIX/android-sdk/cmdline-tools/latest/"
    rm -rf sdk-tmp commandlinetools.zip
    export ANDROID_HOME="$PREFIX/android-sdk"
    export ANDROID_SDK_ROOT="$ANDROID_HOME"
    export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"
    sdkmanager --version

Persist SDK variables:

    printf '\nexport ANDROID_HOME="$PREFIX/android-sdk"\nexport ANDROID_SDK_ROOT="$ANDROID_HOME"\nexport PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"\n' >> "$HOME/.bashrc"
    source "$HOME/.bashrc"

### 4. Accept licenses and install SDK packages

    yes | sdkmanager --licenses
    sdkmanager "platform-tools" "platforms;android-34" "build-tools;34.0.0"
    sdkmanager --list_installed

If sdkmanager cannot run on-device because the official Android command-line tools require a host environment unsupported by the current Termux build, use the PC build path below or a supported Linux environment. Do not install patched SDK binaries from untrusted sources.

### 5. Clone project and download Three.js

    cd "$HOME"
    git clone https://github.com/smXy-mus/Chernobyl.apk.git
    cd Chernobyl.apk
    mkdir -p app/src/main/assets/lib app/src/main/assets/textures app/src/main/assets/models app/src/main/assets/audio
    bash scripts/download-three-addons.sh
    python3 scripts/build-original-assets.py --models-only
    python3 scripts/build-asset-manifest.py
    test -s app/src/main/assets/lib/three.module.js && wc -c app/src/main/assets/lib/three.module.js

### 6. Install Gradle 8.9

    cd "$HOME"
    wget -O gradle-8.9-bin.zip https://services.gradle.org/distributions/gradle-8.9-bin.zip
    mkdir -p "$HOME/.gradle-dist"
    unzip -q gradle-8.9-bin.zip -d "$HOME/.gradle-dist"
    rm gradle-8.9-bin.zip
    export PATH="$HOME/.gradle-dist/gradle-8.9/bin:$PATH"
    gradle --version

Persist the path:

    printf '\nexport PATH="$HOME/.gradle-dist/gradle-8.9/bin:$PATH"\n' >> "$HOME/.bashrc"
    source "$HOME/.bashrc"

### 7. Build debug APK

    cd "$HOME/Chernobyl.apk"
    export JAVA_HOME="$PREFIX/lib/jvm/java-17-openjdk"
    export ANDROID_HOME="$PREFIX/android-sdk"
    export ANDROID_SDK_ROOT="$ANDROID_HOME"
    export PATH="$JAVA_HOME/bin:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$HOME/.gradle-dist/gradle-8.9/bin:$PATH"
    gradle --no-daemon --max-workers=1 :app:assembleDebug
    ls -lh app/build/outputs/apk/debug/app-debug.apk

APK output: app/build/outputs/apk/debug/app-debug.apk.

### 8. Install debug APK

For ADB installation with USB debugging:

    adb install -r app/build/outputs/apk/debug/app-debug.apk

For direct installation on the same phone:

    termux-setup-storage
    cp app/build/outputs/apk/debug/app-debug.apk "$HOME/storage/downloads/CHERNOBYL-debug.apk"

Then install CHERNOBYL-debug.apk from Downloads and approve installation from that source if Android asks.

### 9. Create release keystore once

Do not lose this JKS file or its passwords. Keep a secure backup. If it is lost, updates cannot be signed with the same key.

    mkdir -p "$HOME/keys"
    keytool -genkeypair -v -keystore "$HOME/keys/chernobyl-release.jks" -alias chernobyl -keyalg RSA -keysize 4096 -validity 10000

### 10. Build, align, sign, and verify release APK

    cd "$HOME/Chernobyl.apk"
    gradle --no-daemon --max-workers=1 :app:assembleRelease

Align before signing:

    "$ANDROID_HOME/build-tools/34.0.0/zipalign" -f -v 4 app/build/outputs/apk/release/app-release-unsigned.apk app/build/outputs/apk/release/app-release-aligned.apk

Sign:

    "$ANDROID_HOME/build-tools/34.0.0/apksigner" sign --ks "$HOME/keys/chernobyl-release.jks" --ks-key-alias chernobyl --out app/build/outputs/apk/release/CHERNOBYL-release.apk app/build/outputs/apk/release/app-release-aligned.apk

Verify:

    "$ANDROID_HOME/build-tools/34.0.0/apksigner" verify --verbose --print-certs app/build/outputs/apk/release/CHERNOBYL-release.apk

Install:

    adb install -r app/build/outputs/apk/release/CHERNOBYL-release.apk

## Portable PC build (Windows)

The portable build keeps the complete toolchain and its caches inside the project folder. Nothing is installed system-wide. Download the repository as a ZIP from GitHub and extract it to a folder such as `CHERNOBYL_BUILD`, then open PowerShell in that folder:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\scripts\portable-windows-build.ps1
```

On the first run, the script downloads and prepares:
- Temurin JDK 17
- Python 3.11.9 (embeddable distribution)
- Gradle 8.9
- Android command-line tools, platform-tools, Android 34 and Build-Tools 34.0.0
- Three.js r160 modules and local decoders used by the game

Toolchain archives, SDK packages, Gradle dependencies and build caches are kept under `.portable\\` in the project folder. Three.js runtime modules are stored in `app\\src\\main\\assets\\lib\\` because they are packaged into the APK; this directory is also inside the same project folder. The setup script accepts Android SDK licenses and installs the required SDK packages. An internet connection is required for the initial setup and for downloading Three.js modules.

The debug APK is written to:

`app\\build\\outputs\\apk\\debug\\app-debug.apk`

To remove the entire development environment, close PowerShell and delete the one `CHERNOBYL_BUILD` folder. This also deletes the source checkout, toolchain, SDK, caches and build outputs. Keep a separate copy of any APK or release signing key you want to preserve.

The portable build scripts do not install Git, Android Studio, Node.js or the Android emulator. Downloading the repository ZIP avoids requiring Git. This setup builds the APK; it does not emulate an Android device.

## Troubleshooting

### Low memory / Gradle stops

Close other apps and reduce Gradle heap/workers:

    gradle --stop
    gradle --no-daemon --max-workers=1 -Dorg.gradle.jvmargs="-Xmx1024m -XX:MaxMetaspaceSize=384m -Dfile.encoding=UTF-8" :app:assembleDebug
    free -h
    cat /proc/swaps

Termux cannot reliably create or enable system zram without root. Inspect existing zram if present:

    cat /sys/block/zram0/disksize 2>/dev/null
    cat /proc/swaps

Do not run swapon or write to /sys/block/zram0 on a non-rooted phone; Android controls those facilities. A swapfile in ordinary Termux storage is not a dependable replacement for system swap and may be blocked by Android/filesystem policy.

### SDK license errors

    yes | sdkmanager --licenses
    sdkmanager "platforms;android-34" "build-tools;34.0.0"

Verify ANDROID_HOME points to the SDK root and that the directory is writable.

### Gradle / Java / AGP mismatch

Use JDK 17 + AGP 8.7.3 + Gradle 8.9:

    java -version
    gradle --version
    grep -n "com.android.application" build.gradle

### Slow first build

The first build downloads Gradle, Android Gradle Plugin dependencies, SDK components, and build tools. Keep internet available until it finishes. Later builds can use cached dependencies.

### White screen / WebGL2 unavailable

Inspect Android logs:

    adb logcat -c
    adb logcat -s CHERNOBYL_WEB chromium AndroidRuntime System.err

On a PC with USB debugging, open Chrome and navigate to:

    chrome://inspect/#devices

Inspect the WebView Console. Update Android System WebView / Chrome. The game page displays an explicit message if WebGL2 is unavailable.

### APK install fails: signature conflict

Debug and release APKs use different signing keys. Uninstall the old package (this deletes app data) or install an update signed with the same key:

    adb uninstall com.mira.chernobyl
    adb install app/build/outputs/apk/debug/app-debug.apk

Never lose the release JKS keystore.

### WebView cannot load local assets

    test -s app/src/main/assets/index.html
    test -s app/src/main/assets/lib/three.module.js
    test -s app/src/main/assets/game/game.js
    test -s app/src/main/assets/game/game.css
    unzip -l app/build/outputs/apk/debug/app-debug.apk | grep 'assets/'

The Activity loads file:///android_asset/index.html. Keep paths relative and case-correct. The APK manifest deliberately contains no INTERNET or ACCESS_NETWORK_STATE permission. The WebView also blocks network loads; all runtime assets must be bundled locally and verified before APK assembly.

## Android platform status

The native Java/WebView shell, local-only loading policy, lifecycle recovery, WebGL2 startup fallback, API 24+ compatibility handling, Debug/Release configuration and build contracts are tracked in [ANDROID_PLATFORM.md](ANDROID_PLATFORM.md). GitHub Actions has successfully compiled and uploaded both Debug and unsigned Release APK artifacts. Final Redmi 12 installation, GPU, touch, thermal and memory acceptance tests are intentionally deferred until the end of the project; a CI build is not represented as a real-device test.

## Asset pipeline (Part 2)

The current source shortlist and optimization rules are tracked in the repository. The checked-in source snapshot contains 197 runtime files: 122 models (107 GLTF + 15 GLB), nine mono OGG ambience loops, and 66 KTX2 maps from 22 ambientCG packs, totaling 107.03 MiB. The clean Android/asset-validation build generates five additional village GLTF props, so the actual CI APK catalog contains 202 runtime files: 127 models (112 GLTF + 15 GLB), nine OGG loops, and 66 KTX2 maps, totaling 107.31 MiB. The source manifest contains 41 ambientCG candidates; 22 have been converted into runtime texture packs and 19 remain unshipped. The canonical download script stages the 22 selected 1K JPG archives outside the APK. Licensed field recordings and composed music are not yet included.

- `assets/manifest/ASSET_MANIFEST.md` — 60-slot asset catalog, verified CC0 texture packs, Poly Haven source candidates, and audio/music acceptance criteria.
- `assets/manifest/CREDITS.md` — ready-to-use credits text and attribution policy.
- `assets/manifest/ASSET_PIPELINE.md` — KTX2/Basis, glTF/LOD, OGG, and size-budget workflow.
- `scripts/download-assets.sh` — downloads the 37 selected 1K ambientCG source archives into `assets/source-textures/` (outside the APK assets tree).
- `scripts/convert-ambientcg-textures.py` — converts six selected maps to validated KTX2 files with Basis Universal after source archives are downloaded.

Run from the repository root:

```sh
bash scripts/download-assets.sh
```

Important: source ZIPs are staging files, not runtime assets. Do not copy JPG/PNG maps or ZIPs into the final APK. Convert only selected maps to KTX2/Basis, validate on the Mali-G52 target, and keep the shipped asset payload at or below 1 GiB (1024 MiB). The source archives are staging downloads and are not included in the APK; use only optimized maps and models required by the level. The final packaged runtime asset payload must remain at or below 1 GiB (1024 MiB); this is a ceiling, not a target to fill.

## Offline asset system (Part 3)

- `app/src/main/assets/manifest.js` — generated asset manifest.
- `assets/manifest/asset-sources.json` — Part 2 source shortlist; source ZIPs are disabled until converted into runtime assets and verified.
- `scripts/build-asset-manifest.py` — calculates SHA-256 and exact byte sizes for local runtime files and writes `manifest.js`.
- `app/src/main/assets/game/asset-manager.js` — IndexedDB/Cache API cache, integrity checks, retry queue, progress, and zone API.
- `app/src/main/assets/game/asset-runtime.js` — lazy KTX2/Basis, GLB, Draco and Meshopt adapters.
- `assets/manifest/runtime-assets.json` — local runtime file metadata. Runtime entries must point to a real file under `app/src/main/assets/{textures,models,audio}` and match its exact size and SHA-256.
- `scripts/download-three-addons.sh` — downloads pinned Three.js r160 modules and local decoders before building.
- `tests/asset-manager-offline.html` and `tests/run-asset-tests.mjs` — browser integration tests for cache fallbacks, quota, network interruption, offline-first startup, checksum/size failures, version changes and zone cache clearing.

After cloning, generate the project-authored environment models and their placement metadata before building the manifest. The same generation step is run by Android CI and the portable Windows build; it must not be skipped on a manual build. Run `python3 scripts/build-original-assets.py --models-only` first, then download the pinned Three.js loaders with `bash scripts/download-three-addons.sh`. After downloading source packs and converting only selected maps/models/audio into the runtime folders, rebuild the manifest with:

```sh
python3 scripts/build-asset-manifest.py
```

The manager uses IndexedDB for binary Blobs and metadata; Cache API is a fallback for browser staging/cache tests. Production Android content is bundled in the APK and does not depend on a persistent download cache. It caps its compressed in-RAM Blob cache at 24 MiB and estimates/caps decoded geometry and texture allocations at 160 MiB for the active zone. `GameApp.preloadZone()`, `releaseZone()`, and `getAssetMemoryStats()` expose zone loading, disposal and memory telemetry. The 350–450 MiB whole-process target still requires measurement on the actual Android device. The build-time loader script downloads all Three.js modules and Basis/Draco/Meshopt decoder files locally; the game does not load scripts or decoders from a CDN. localStorage is deliberately not used for asset payloads. Runtime remote files without a real SHA-256 are rejected. The menu stays visible while the local asset manager verifies the packaged manifest; the world is created when the player starts the game. Missing or corrupt required APK assets produce an explicit local-resource error; no network retry is offered in Android.


## Part 4 — first-person game engine

The browser game is now split into modules under `app/src/main/assets/game/engine/`:

- `core/quality.js`, `core/renderer.js`, `core/loop.js`: Low/Medium/High presets, hard render-pixel ceilings, WebGL2, ACES, generated gradient environment/IBL, no post pass on Low/Medium, one vignette + grade + grain pass on High, and a 60 Hz fixed-step loop.
- `world/world.js`: procedural greybox zone, three distance LOD states with hysteresis, instanced trees/grass/poles, >25 m vegetation billboards, dust, point/spot accents, one player-following directional shadow on Medium/High (disabled on Low), grid broadphase, AABB/sphere and GLB-authored colliders, ramps, object pools and lazy zone asset loading.
- `player/player.js`: first-person camera, movement/gravity/jump/crouch, motion-reduction setting, a temporary held-item visual, flashlight, aim pose and smooth look-at interaction.
- `input/input.js`: multitouch virtual stick/action buttons, WASD, pointer-lock mouse look, right-mouse aim, sensitivity and Y inversion.
- `save/save.js`: three manual slots and rolling auto slot in localStorage, 30-second autosave, quicksave, location saves and confirmed deletion.
- `test/auto-test.js`: long-press the bottom-right corner for scene/zone, spawn, asset API, save-storage, save-slot and volume-config checks; results are printed to console and overlay.

The menu contains quality, FOV (75–85°), camera height (1.65–1.75 m), sensitivity, inversion and reduced-motion settings. The selected quality preset is applied on the next launch so the WebGL context can be created with the correct antialias option. The render loop interpolates the first-person camera between fixed physics ticks.

**Validation boundary:** GitHub Actions downloads the pinned local Three.js modules, runs quest/engine Node tests and the Playwright Chromium asset/WebGL smoke suite, generates and verifies the asset manifest, checks Android/game contracts, and builds debug/release APKs. These automated tests are regression checks, not a substitute for a real Android WebView/GPU run. The start zone now includes five checksum-verified original GLTF props (field radio, bus-stop prop kit, park bench, street lamp and electrical cabinet) and deterministic procedural surface textures; the wider city remains a procedural greybox and still needs authored GLB/KTX2 environment assets. The story has three linked exploration chapters with interaction and landmark objectives. Wind/drone ambience, footsteps, radio static and distant structural creaks are synthesized locally; licensed field recordings and composed music are not yet integrated. Optional HDRI loading falls back to the generated gradient when the HDR loader or asset is unavailable. The 350–450 MiB whole-process RAM goal, frame rate, shadows, multitouch, touch feel and full offline playthrough must be profiled on the target Helio G88 phone.


- Engine architecture and current verification limits: [ENGINE_ARCHITECTURE.md](assets/manifest/ENGINE_ARCHITECTURE.md)


## Pripyat world blockout

The first world area is now a reference-based central Pripyat district blockout rather than the earlier single-building test scene. It includes a connected street/square layout, Soviet residential slabs with 5/9/16-storey silhouettes, Hotel Polissya, Energetik Palace of Culture, Prometheus cinema, the fairground Ferris wheel, Avangard stadium and Hospital No. 126. Geometry is deliberately low-cost and remains a blockout; it is not a surveyed 1:1 reconstruction and does not yet contain final authored assets.

- [Pripyat world reference notes](assets/manifest/PRIPYAT_WORLD_REFERENCES.md) — maps, real photographs, landmark relationships and visual rules.
- [Engine architecture and verification limits](assets/manifest/ENGINE_ARCHITECTURE.md).

The map references are used for layout and visual study only. The first level covers central Pripyat; the power-plant complex, Red Forest, Duga radar and rural villages remain separate future areas.

## Windows and browser instructions

- [Run CHERNOBYL_FP in a browser on Windows](docs/BROWSER_RUN_WINDOWS.md) — start the local HTTP server and play the HTML/JavaScript build in Chrome or Edge.
- [Build the Android APK on Windows](docs/WINDOWS_BUILD.md) — use the portable PowerShell toolchain.
- [Audio acquisition candidates and import requirements](assets/manifest/AUDIO_ACQUISITION.md) — verified sources, license notes, and validation gates; candidates are not bundled runtime files.
- [Environment asset coverage audit](assets/manifest/ENVIRONMENT_ASSET_AUDIT.md) — current asset inventory, gaps, and candidate acceptance rules.
