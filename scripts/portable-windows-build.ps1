$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Setup = Join-Path $PSScriptRoot "portable-windows-setup.ps1"
$Tools = Join-Path $Root ".portable"
if (-not (Test-Path (Join-Path $Tools "android-sdk\platforms\android-34\android.jar"))) {
    & $Setup
    if ($LASTEXITCODE -ne 0) { throw "Portable toolchain setup failed." }
}

$JdkDir = Join-Path $Tools "jdk"
$PythonDir = Join-Path $Tools "python"
$GradleDir = Join-Path $Tools "gradle-8.9"
$SdkRoot = Join-Path $Tools "android-sdk"
$env:JAVA_HOME = $JdkDir
$env:ANDROID_HOME = $SdkRoot
$env:ANDROID_SDK_ROOT = $SdkRoot
$env:ANDROID_USER_HOME = Join-Path $Tools ".android"
$env:GRADLE_USER_HOME = Join-Path $Tools "gradle-home"
$env:Path = "$(Join-Path $JdkDir 'bin');$(Join-Path $SdkRoot 'cmdline-tools\latest\bin');$(Join-Path $SdkRoot 'platform-tools');$(Join-Path $GradleDir 'bin');$env:Path"
$Python = Join-Path $PythonDir "python.exe"
$Gradle = Join-Path $GradleDir "bin\gradle.bat"

Write-Host "Preparing local Three.js modules..."
& (Join-Path $PSScriptRoot "download-three-addons.ps1")
if ($LASTEXITCODE -ne 0) { throw "Three.js download failed." }
& $Python (Join-Path $PSScriptRoot "build-original-assets.py") --models-only\nif ($LASTEXITCODE -ne 0) { throw "Original environment model generation failed." }\n& $Python (Join-Path $PSScriptRoot "build-asset-manifest.py")
if ($LASTEXITCODE -ne 0) { throw "Asset manifest generation failed." }
& $Python (Join-Path $PSScriptRoot "check-runtime-manifest.py")
if ($LASTEXITCODE -ne 0) { throw "Runtime asset validation failed." }

Write-Host "Building debug APK..."
Push-Location $Root
try {
    & $Gradle --no-daemon --max-workers=1 :app:assembleDebug
    if ($LASTEXITCODE -ne 0) { throw "Gradle build failed." }
} finally {
    Pop-Location
}
$Apk = Join-Path $Root "app\build\outputs\apk\debug\app-debug.apk"
if (-not (Test-Path $Apk)) { throw "Build finished but APK was not found." }
Write-Host ""
Write-Host "BUILD SUCCESS: $Apk"
