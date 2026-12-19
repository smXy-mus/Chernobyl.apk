$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
$Base = "https://raw.githubusercontent.com/mrdoob/three.js/r160"
$Out = Join-Path $Root "app/src/main/assets/lib"
$Three = Join-Path $Out "three"
$Paths = @(
    "addons/loaders",
    "addons/utils",
    "addons/libs/basis",
    "addons/libs/draco/gltf"
)
New-Item -ItemType Directory -Force -Path $Out | Out-Null
foreach ($Path in $Paths) {
    New-Item -ItemType Directory -Force -Path (Join-Path $Three $Path) | Out-Null
}
$Files = @(
    @("build/three.module.js", "three.module.js"),
    @("LICENSE", "three/LICENSE"),
    @("examples/jsm/loaders/KTX2Loader.js", "three/addons/loaders/KTX2Loader.js"),
    @("examples/jsm/loaders/GLTFLoader.js", "three/addons/loaders/GLTFLoader.js"),
    @("examples/jsm/loaders/DRACOLoader.js", "three/addons/loaders/DRACOLoader.js"),
    @("examples/jsm/loaders/RGBELoader.js", "three/addons/loaders/RGBELoader.js"),
    @("examples/jsm/utils/WorkerPool.js", "three/addons/utils/WorkerPool.js"),
    @("examples/jsm/utils/BufferGeometryUtils.js", "three/addons/utils/BufferGeometryUtils.js"),
    @("examples/jsm/libs/ktx-parse.module.js", "three/addons/libs/ktx-parse.module.js"),
    @("examples/jsm/libs/zstddec.module.js", "three/addons/libs/zstddec.module.js"),
    @("examples/jsm/libs/meshopt_decoder.module.js", "three/addons/libs/meshopt_decoder.module.js"),
    @("examples/jsm/libs/basis/basis_transcoder.js", "three/addons/libs/basis/basis_transcoder.js"),
    @("examples/jsm/libs/basis/basis_transcoder.wasm", "three/addons/libs/basis/basis_transcoder.wasm"),
    @("examples/jsm/libs/draco/gltf/draco_decoder.js", "three/addons/libs/draco/gltf/draco_decoder.js"),
    @("examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js", "three/addons/libs/draco/gltf/draco_wasm_wrapper.js"),
    @("examples/jsm/libs/draco/gltf/draco_decoder.wasm", "three/addons/libs/draco/gltf/draco_decoder.wasm")
)
foreach ($Entry in $Files) {
    $RelativeSource = $Entry[0]
    $RelativeTarget = $Entry[1]
    $Target = Join-Path $Out $RelativeTarget
    $Url = "$Base/$RelativeSource"
    Write-Host "==> $RelativeTarget"
    $Downloaded = $false
    for ($Attempt = 1; $Attempt -le 3; $Attempt++) {
        try {
            Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $Target -TimeoutSec 180
            if ((Test-Path $Target) -and (Get-Item $Target).Length -gt 0) {
                $Downloaded = $true
                break
            }
            throw "Downloaded file is empty."
        } catch {
            if ($Attempt -eq 3) { throw }
            Start-Sleep -Seconds ([Math]::Pow(2, $Attempt))
        }
    }
    if (-not $Downloaded) { throw "Failed to download $Url" }
}
$Encoding = New-Object System.Text.UTF8Encoding($false)
$ModuleFiles = @(
    "three/addons/loaders/KTX2Loader.js",
    "three/addons/loaders/GLTFLoader.js",
    "three/addons/loaders/DRACOLoader.js",
    "three/addons/loaders/RGBELoader.js",
    "three/addons/utils/BufferGeometryUtils.js"
)
foreach ($Relative in $ModuleFiles) {
    $Path = Join-Path $Out $Relative
    $Source = [System.IO.File]::ReadAllText($Path)
    $Source = $Source.Replace("from 'three';", "from '../../../three.module.js';")
    [System.IO.File]::WriteAllText($Path, $Source, $Encoding)
}
Write-Host ""
Write-Host "Three.js r160 + KTX2/Basis + GLTF/Draco/Meshopt installed locally."
Write-Host "The app loads these bundled files without a runtime CDN."
