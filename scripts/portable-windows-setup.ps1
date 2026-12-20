$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$Tools = Join-Path $Root ".portable"
$Downloads = Join-Path $Tools "downloads"
$JdkDir = Join-Path $Tools "jdk"
$PythonDir = Join-Path $Tools "python"
$GradleDir = Join-Path $Tools "gradle-8.9"
$SdkRoot = Join-Path $Tools "android-sdk"
$Temp = Join-Path $Tools "extract"
New-Item -ItemType Directory -Force -Path $Downloads,$Tools | Out-Null

function Get-Archive([string]$Url,[string]$File) {
    $Path = Join-Path $Downloads $File
    if (-not (Test-Path $Path)) {
        Write-Host "Downloading $File"
        Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $Path
    }
    return $Path
}
function Expand-Clean([string]$Archive,[string]$Destination) {
    if (Test-Path $Temp) { Remove-Item $Temp -Recurse -Force }
    New-Item -ItemType Directory -Force -Path $Temp | Out-Null
    Expand-Archive -LiteralPath $Archive -DestinationPath $Temp -Force
    $Top = Get-ChildItem $Temp | Select-Object -First 1
    if ($Top -and $Top.PSIsContainer -and (Get-ChildItem $Temp).Count -eq 1) {
        if (Test-Path $Destination) { Remove-Item $Destination -Recurse -Force }
        Move-Item $Top.FullName $Destination
    } else {
        if (Test-Path $Destination) { Remove-Item $Destination -Recurse -Force }
        Move-Item $Temp $Destination
    }
    if (Test-Path $Temp) { Remove-Item $Temp -Recurse -Force }
}

if (-not (Test-Path (Join-Path $JdkDir "bin\java.exe"))) {
    $archive = Get-Archive "https://api.adoptium.net/v3/binary/latest/17/ga/windows/x64/jdk/hotspot/normal/eclipse" "temurin-jdk17.zip"
    Expand-Clean $archive $JdkDir
}
if (-not (Test-Path (Join-Path $PythonDir "python.exe"))) {
    $archive = Get-Archive "https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip" "python-3.11.9-embed-amd64.zip"
    Expand-Clean $archive $PythonDir
}
if (-not (Test-Path (Join-Path $GradleDir "bin\gradle.bat"))) {
    $archive = Get-Archive "https://services.gradle.org/distributions/gradle-8.9-bin.zip" "gradle-8.9-bin.zip"
    Expand-Clean $archive $GradleDir
}
$SdkManager = Join-Path $SdkRoot "cmdline-tools\latest\bin\sdkmanager.bat"
if (-not (Test-Path $SdkManager)) {
    $archive = Get-Archive "https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip" "android-command-line-tools.zip"
    $Stage = Join-Path $Tools "sdk-stage"
    if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
    New-Item -ItemType Directory -Force -Path $Stage | Out-Null
    Expand-Archive -LiteralPath $archive -DestinationPath $Stage -Force
    New-Item -ItemType Directory -Force -Path (Join-Path $SdkRoot "cmdline-tools\latest") | Out-Null
    Copy-Item (Join-Path $Stage "cmdline-tools\*") (Join-Path $SdkRoot "cmdline-tools\latest") -Recurse -Force
    Remove-Item $Stage -Recurse -Force
}

$env:JAVA_HOME = $JdkDir
$env:ANDROID_HOME = $SdkRoot
$env:ANDROID_SDK_ROOT = $SdkRoot
$env:ANDROID_USER_HOME = Join-Path $Tools ".android"
$env:GRADLE_USER_HOME = Join-Path $Tools "gradle-home"
$env:Path = "$(Join-Path $JdkDir 'bin');$(Join-Path $SdkRoot 'cmdline-tools\latest\bin');$(Join-Path $SdkRoot 'platform-tools');$(Join-Path $GradleDir 'bin');$env:Path"
New-Item -ItemType Directory -Force -Path $env:ANDROID_USER_HOME,$env:GRADLE_USER_HOME | Out-Null

Write-Host "Accepting Android SDK licenses..."
1..30 | ForEach-Object { "y" } | & $SdkManager --licenses
if ($LASTEXITCODE -ne 0) { throw "Android SDK license setup failed." }
& $SdkManager --install "platform-tools" "platforms;android-34" "build-tools;34.0.0"
if ($LASTEXITCODE -ne 0) { throw "Android SDK package installation failed." }

Write-Host ""
Write-Host "Portable toolchain is ready in: $Tools"
Write-Host "No JDK, Python, Gradle or Android SDK was installed system-wide."
