# Android platform — implementation contract

This document tracks the native Android shell separately from game-content completion. The final Redmi 12 installation, GPU, touch, thermal and memory pass is intentionally deferred until the end of the project, as requested. Until then, 100% means source implementation plus repeatable CI/build validation; it does not mean real-device validation has happened.

## Fixed platform contract

- Native Java Activity + Android WebView; no Cordova, Capacitor, NDK or native game runtime.
- Android package: `com.mira.chernobyl`.
- `compileSdk 34`, `targetSdk 34`, `minSdk 24` (Android 7.0+), Java 17.
- Supported ABIs declared: `arm64-v8a` and `armeabi-v7a`.
- Landscape-only, hardware-accelerated, immersive sticky window.
- Local entry point: `file:///android_asset/index.html`.
- Three.js r160 and every loader/decoder are bundled under Android assets.
- No `INTERNET` or `ACCESS_NETWORK_STATE` permission. WebView network loads are blocked; content navigation is restricted to packaged assets.
- WebGL2 startup capability check shows an explicit recovery screen instead of leaving a black canvas.
- Debug console and in-game diagnostics are disabled in release builds. Release shrinking keeps the JavaScript bridge methods.

## Native lifecycle and recovery

- WebView DOM storage is enabled for settings and save metadata; remote content access is disabled.
- WebView state is saved/restored when Android recreates the Activity.
- The Activity forwards pause/resume to the game loop and also responds to document visibility changes.
- Immersive mode is re-applied after window focus returns.
- System Back is routed through game UI first, then exits if no game panel consumes it. Android 13+ uses the platform back dispatcher; older supported versions use Activity back handling.
- Renderer termination on API 26+ is isolated in an API-specific WebViewClient subclass so Android 7.0/7.1 do not need to resolve the newer callback type.
- Main-frame load failures and renderer termination show a readable retry/exit panel.
- Debug builds enable WebView inspection and console logging; release builds do not.

## Automated validation

GitHub Actions must pass all of the following before native platform source is considered complete:

1. JavaScript engine and quest tests.
2. Browser asset/WebGL smoke tests.
3. Runtime asset manifest and embedded model validation.
4. Android contract script checks SDK levels, Java version, ABI declarations, permissions, offline WebView policy, lifecycle callbacks, WebGL2 fallback, debug/release separation and ProGuard bridge retention.
5. Windows portable setup validation.
6. Gradle compilation of both `:app:assembleDebug` and `:app:assembleRelease`.
7. Non-empty Debug and Release APK files and successful artifact upload.

The CI Release APK is unsigned by design. A distributable update must be aligned and signed with the project's persistent release keystore using the documented `zipalign` and `apksigner` steps.

## Deferred final-device validation

Do not mark these as passed before the final Redmi 12 project test:

- Install/update/uninstall and package signature behavior.
- WebGL2 context creation and Mali-G52 rendering.
- Resume after Home/app switching, screen lock and process recreation.
- System Back from gameplay, journal, saves and debug UI.
- Touch multitouch, safe-area layout and landscape orientation.
- Audio focus, interruptions and return from background.
- Long-session stability, thermal behavior, FPS and total process memory.
- Full offline session with airplane mode enabled.

The project CI cannot emulate the Redmi 12's Android System WebView version, Mali GPU driver, memory pressure or touch hardware. These remain explicit final acceptance checks, not claims inferred from a successful APK build.
