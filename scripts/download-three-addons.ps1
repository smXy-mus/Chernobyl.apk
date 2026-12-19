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
    @{ Source = "build/three.module.js"; Target = "three.module.js" },
    @{ Source = "LICENSE"; Target = "three/LICENSE" },
    @{ Source = "examples/jsm/loaders/KTX2Loader.js"; Target = "three/addons/loaders/KTX2Loader.js" },
    @{ Source = "examples/jsm/loaders/GLTFLoader.js"; Target = "three/addons/loaders/GLTFLoader.js" },
    @{ Source = "examples/jsm/loaders/DRACOLoader.js"; Target = "three/addons/loaders/DRACOLoader.js" },
    @{ Source = "examples/jsm/loaders/RGBELoader.js"; Target = "three/addons/loaders/RGBELoader.js" },
    @{ Source = "examples/jsm/utils/WorkerPool.js"; Target = "three/addons/utils/WorkerPool.js" },
    @{ Source = "examples/jsm/utils/BufferGeometryUtils.js"; Target = "three/addons/utils/BufferGeometryUtils.js" },
    @{ Source = "examples/jsm/libs/ktx-parse.module.js"; Target = "three/addons/libs/ktx-parse.module.js" },
    @{ Source = "examples/jsm/libs/zstddec.module.js"; Target = "three/addons/libs/zstddec.module.js" },
    @{ Source = "examples/jsm/libs/meshopt_decoder.module.js"; Target = "three/addons/libs/meshopt_decoder.module.js" },
    @{ Source = "examples/jsm/libs/basis/basis_transcoder.js"; Target = "three/addons/libs/basis/basis_transcoder.js" },
    @{ Source = "examples/jsm/libs/basis/basis_transcoder.wasm"; Target = "three/addons/libs/basis/basis_transcoder.wasm" },
    @{ Source = "examples/jsm/libs/draco/gltf/draco_decoder.js"; Target = "three/addons/libs/draco/gltf/draco_decoder.js" },
    @{ Source = "examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js"; Target = "three/addons/libs/draco/gltf/draco_wasm_wrapper.js" },
    @{ Source = "examples/jsm/libs/draco/gltf/draco_decoder.wasm"; Target = "three/addons/libs/draco/gltf/draco_decoder.wasm" }
)
foreach ($Entry in $Files) {
    $RelativeSource = $Entry.Source
    $RelativeTarget = $Entry.Target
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
$Encoding = [System.Text.UTF8Encoding]::new($false)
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
