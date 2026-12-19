# CHERNOBYL_FP

Offline-first first-person 3D story game set in the Chernobyl Exclusion Zone.

## Target
- Android: MediaTek Helio G88 / Mali-G52 MP2 class devices.
- Expected performance: about 20–30 FPS in ordinary scenes and 15–25 FPS in heavier scenes; actual results depend on device thermals and WebView/GPU drivers.
- Runtime memory target: 350–450 MB maximum.
- Landscape only.
- Android package: `com.mira.chernobyl`.

## Stack
- Native Android shell: Java + Android WebView.
- Game: HTML/CSS/JavaScript + Three.js, WebGL2.
- Build: Gradle, Android Gradle Plugin; no Cordova, Capacitor, npm, or Node.
- All runtime assets are local. Network access is not requested by the app.

## Build
Install a JDK 17 and Android SDK platform/build-tools 35, then run from the project root:

```sh
gradle :app:assembleDebug
```

The APK is written to `app/build/outputs/apk/debug/app-debug.apk`.

If Gradle cannot find the Android SDK, set `ANDROID_HOME` to its location and install platform 35 plus build-tools 35.0.0.

## Current foundation
The Android shell opens the bundled WebView game page in immersive landscape mode. The browser-side bootstrap creates a minimal foggy Three.js scene at a deliberately low internal resolution. This is a technical foundation, not a finished level or gameplay loop.

## Architecture
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
