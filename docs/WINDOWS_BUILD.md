# Windows build guide

This guide builds the **Debug APK** on 64-bit Windows 10 or Windows 11 using the repository's portable PowerShell toolchain. It does not require Android Studio, a system-wide JDK, Python, Gradle, Git, Node.js, or an Android emulator.

## What you need

- 64-bit Windows 10/11.
- PowerShell 5.1 or newer (included with supported Windows versions).
- Several GB of free disk space for the project, Android SDK, Gradle dependencies and build outputs.
- Internet access for the first setup/build. The installed game itself runs from packaged local assets and does not need internet at runtime.

## 1. Download the source

1. Open the repository on GitHub: https://github.com/smXy-mus/Chernobyl.apk
2. Select **Code → Download ZIP**.
3. Extract the ZIP to a normal local folder, for example `C:\\CHERNOBYL_BUILD`.
4. Open that extracted project folder. It must contain `settings.gradle`, `app\\` and `scripts\\portable-windows-build.ps1`.

Git is not required when using the ZIP download. If you already use Git, you can instead clone the repository and open PowerShell in the clone.

## 2. Run the portable build

In File Explorer, open the project folder, click the address bar, type `powershell`, and press Enter. Then run:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
.\\scripts\\portable-windows-build.ps1
```

The execution-policy change applies only to this PowerShell window; it does not change the machine-wide policy.

On the first run, the scripts download and configure these tools under the project-local `.portable\\` directory:

- Eclipse Temurin JDK 17
- Python 3.11.9 embeddable distribution
- Gradle 8.9
- Android command-line tools, platform-tools, Android SDK Platform 34 and Build-Tools 34.0.0

The build then downloads the pinned Three.js r160 modules and local decoders, generates the project's original environment models, rebuilds and validates the runtime asset manifest, and runs the Gradle Debug build. Keep the PowerShell window open and leave the internet connection available until the command finishes. The first run can take noticeably longer than later builds.

No JDK, Python, Gradle or Android SDK is installed system-wide. The toolchain, SDK, Gradle user cache and downloads remain inside `.portable\\`. The Three.js files are placed in `app\\src\\main\\assets\\lib\\` because they are packaged into the APK.

## 3. Find the APK

A successful run prints `BUILD SUCCESS` and the APK path:

```text
app\\build\\outputs\\apk\\debug\\app-debug.apk
```

You can verify that the file exists and inspect its size from PowerShell:

```powershell
Test-Path .\\app\\build\\outputs\\apk\\debug\\app-debug.apk
Get-Item .\\app\\build\\outputs\\apk\\debug\\app-debug.apk | Select-Object FullName,Length
```

Copy the APK to your Android phone and install it. Android may ask you to allow installation from the file manager or browser you used.

## 4. Optional: install over USB with ADB

The portable setup includes Android platform-tools. On the phone, enable Developer options and USB debugging, connect it to the PC, accept the debugging authorization prompt, then run from the project PowerShell window:

```powershell
.\\.portable\\android-sdk\\platform-tools\\adb.exe devices
.\\.portable\\android-sdk\\platform-tools\\adb.exe install -r .\\app\\build\\outputs\\apk\\debug\\app-debug.apk
```

If `adb devices` shows `unauthorized`, unlock the phone and accept its RSA authorization prompt, then run the command again.

## 5. Build again later

Keep the extracted project folder. Open PowerShell in it and run the same two commands:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
.\\scripts\\portable-windows-build.ps1
```

The local toolchain and Gradle caches are reused. The script still refreshes the required local Three.js modules and regenerates/checks the asset manifest before building.

## Troubleshooting

### PowerShell says scripts are disabled

Run the process-scoped command below in the same PowerShell window, then retry the build:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
```

Do not change the LocalMachine execution policy just for this project.

### A download was interrupted or an archive is corrupt

Close the build, remove only the affected archive from `.portable\\downloads\\`, and run the build script again. The setup script downloads missing archives; it does not need you to delete the whole project.

### The build reports that a toolchain component is missing

Run the build script again from the repository root. If the local installation is incomplete, inspect `.portable\\` and the first error printed by PowerShell. As a last resort, close PowerShell and delete only `.portable\\` to force the portable toolchain to be downloaded and configured again. This also removes local SDK and Gradle caches, so the next setup will take longer.

### Gradle fails or runs out of memory

Close memory-heavy applications and retry. The build script already limits Gradle to one worker and disables the persistent Gradle daemon. Check the first Gradle error rather than treating every later message as the root cause.

### The APK builds but does not run on a phone

A successful Windows build confirms compilation and packaging, not physical-device acceptance. Test installation, WebGL2 availability, touch input, frame pacing, thermal behavior and memory on the target Android device separately.

## Scope and limitations

- This script produces the **Debug APK**. It does not create a signed release APK or configure a release keystore.
- It does not install or launch an Android emulator.
- The Windows build does not require Node.js; Node is used by some repository CI/browser test jobs, not by this portable APK build script.
- Keep the project folder intact between builds. Deleting it removes the source, local toolchain, SDK, caches and APK outputs.
- Back up any APK you want to keep before deleting or replacing the project folder.
