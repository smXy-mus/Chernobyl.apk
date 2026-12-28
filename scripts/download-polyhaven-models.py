#!/usr/bin/env python3
"""Download curated, self-contained CC0 Poly Haven GLB scenery models.

The public API requires a project-specific User-Agent. Every downloaded archive
is checked against the API's MD5 and every packaged GLB is SHA-256 catalogued by
build-asset-manifest.py. Only scenery props are selected; no character or weapon
assets are part of this pipeline.
"""
import hashlib
import json
import math
import os
import shutil
import subprocess
import tempfile
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP_ASSETS = ROOT / "app/src/main/assets"
RUNTIME_FILE = ROOT / "assets/manifest/runtime-assets.json"
USER_AGENT = "CHERNOBYL_FP/1.0 (https://github.com/smXy-mus/Chernobyl.apk; offline Android environment assets)"
MAX_DOWNLOAD = 64 * 1024 * 1024

# Verified Poly Haven model slugs (case-sensitive where the catalogue uses capitals).
# Environment, vegetation and ordinary furnishing models are included. Source geometry quality is reviewed first; runtime optimization is a later stage.


# Poly Haven files_hash pins the complete source asset revision. If an upstream
# pack changes, fail this asset instead of silently replacing the game asset.
PINNED_FILES_HASH = {
    "SchoolChair_01": "f78668ddf3cabcf60afe57e8df1e1982a482617c",
    "SchoolDesk_01": "6de377a9a619e91fff0b2b89a601e99e408b29a0",
    "WoodenChair_01": "62044fc04038e8a8192783c6c0db8cb879935209",
    "plastic_monobloc_chair_01": "fc7be38d51f2483fd3194fdbc6321cf5873742ae",
    "shrub_02": "b8a0252030e27a0d209db5e564cd6aa62e2bb9db",
    "tree_stump_01": "a61e4018508b545a75a5a705d54d5de8e9c8df9f",
    "tree_stump_02": "014e407e84af210a9ec49adba0505c7581706544",
    "dead_tree_trunk": "1e56e4393417d157e43e26bd8b7b019189d313ed",
    "dry_branches_medium_01": "9707cc29f837b6946d6787c231b522dc2ed69573",
    "dead_quiver_branch_01": "30e0f1dc491198a52d5ed34408d9a7f15c2c5546",
    "old_tyre": "8b7362724dd9d54081fe99703e32f434f75d1f0e",
    "metal_trash_can": "3ecbee3adbcc53b4af3c8f010e76e10c5b7558a2",
    "modular_street_seating": "95d5a9ba8bf29d4db6c9089297b8bdb920994f6d",
    "mounted_fluorescent_lights": "925136bf6f55350a58bffea032832379144afa3b",
    "plastic_crate_01": "36b3e3c35a3d3963a306cee3b5d0bdf3a85ac1fd",
    "industrial_storage_cart": "d2b1ec4d992c8396e8ca8d13622099c97d3209cb",
    "portable_generator": "4ea064acd90f178f248c29e92bd80d653a7533af",
    "plastic_crate_02": "737f7e99fed3ca816db75495d979d5258ffba7a0",
    "wooden_ladder": "1eb972069ef0ca5548d764c37713e44e5b9d665b",
    "tool_cart": "ffd5240692136646c8dd6bb237aa08ec8410d805",
    "metal_office_desk": "13ee4406fb7e01400933d6fb6fc0a852faebe799",
}

ASSETS = [
    {"id": "SchoolChair_01", "zone": "zone-estate", "position": [-0.85, 0, -371.2], "target": "school-classroom-furniture", "size": 0.85},
    {"id": "SchoolDesk_01", "zone": "zone-estate", "position": [0, 0, -370], "target": "school-classroom-furniture", "size": 1.2},
    {"id": "WoodenChair_01", "zone": "zone-estate", "position": [0.85, 0, -371.2], "target": "school-classroom-furniture", "size": 0.9},
    {"id": "plastic_monobloc_chair_01", "zone": "zone-village", "position": [-252, 0, 238], "target": "village-yard-furniture", "size": 0.9},
    {"id": "shrub_02", "zone": "zone-woodland", "position": [-235, 0, -240], "target": "woodland-shrubs", "size": 1.2},
    {"id": "tree_stump_01", "zone": "zone-woodland", "position": [-264, 0, -235], "target": "woodland-stumps", "size": 1.6},
    {"id": "tree_stump_02", "zone": "zone-woodland", "position": [-248, 0, -255], "target": "woodland-stumps", "size": 1.5},
    {"id": "dead_tree_trunk", "zone": "zone-woodland", "position": [-258, 0, -248], "target": "woodland-deadfall-log", "size": 2.4},
    {"id": "dry_branches_medium_01", "zone": "zone-woodland", "position": [-240, 0, -257], "target": "woodland-dry-branches", "size": 1.3},
    {"id": "dead_quiver_branch_01", "zone": "zone-woodland", "position": [-270, 0, -246], "target": "woodland-dead-branch", "size": 0.65},
    {"id": "old_tyre", "zone": "zone-industrial", "position": [270, 0, -252], "target": "industrial-yard-debris", "size": 0.85},
    {"id": "metal_trash_can", "zone": "zone-start", "position": [16.5, 0, -95], "target": "pripyat-park-furniture", "size": 0.9},
    {"id": "modular_street_seating", "zone": "zone-start", "position": [15, 0, -95], "target": "pripyat-park-furniture", "size": 1.8},
    {"id": "mounted_fluorescent_lights", "zone": "zone-estate", "position": [0, 2.8, -372], "target": "school-corridor-lighting", "size": 1.2},
    {"id": "plastic_crate_01", "zone": "zone-village", "position": [-246, 0, 242], "target": "village-yard-storage", "size": 0.6},
    {"id": "industrial_storage_cart", "zone": "zone-industrial", "position": [256, 0, -252], "target": "industrial-workshop-storage-cart", "size": 1.6},
    {"id": "portable_generator", "zone": "zone-industrial", "position": [264, 0, -258], "target": "industrial-yard-portable-generator", "size": 0.82},
    {"id": "plastic_crate_02", "zone": "zone-village", "position": [-248, 0, 245], "target": "village-yard-plastic-crate-02", "size": 0.5},
    {"id": "wooden_ladder", "zone": "zone-estate", "position": [7, 0, -372], "target": "school-maintenance-ladder", "size": 1.3},
    {"id": "tool_cart", "zone": "zone-industrial", "position": [271, 0, -247], "target": "industrial-workshop-tool-cart", "size": 1.3},
    {"id": "metal_office_desk", "zone": "zone-industrial", "position": [259, 0, -260], "target": "industrial-workshop-office-desk", "size": 2.0},
]

# Every listed model is part of the intended Android package, not a best-effort extra.
REQUIRED_ASSET_IDS = {spec["id"] for spec in ASSETS}

def request_bytes(url):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=90) as response:
        return response.read()

def request_json(url):
    return json.loads(request_bytes(url).decode("utf-8"))

def collect_files(node, path=()):
    if isinstance(node, dict):
        if isinstance(node.get("url"), str) and isinstance(node.get("size"), int):
            yield path, node
        for key, value in node.items():
            if isinstance(value, (dict, list)):
                yield from collect_files(value, path + (str(key),))
    elif isinstance(node, list):
        for index, value in enumerate(node):
            yield from collect_files(value, path + (str(index),))

def choose_variant(tree):
    files = list(collect_files(tree))
    candidates = []
    for path, record in files:
        extension = urllib.parse.urlparse(record["url"]).path.lower()
        if extension.endswith(".glb"):
            kind_rank = 0
        elif extension.endswith(".gltf"):
            kind_rank = 1
        elif extension.endswith(".zip") and any("gltf" in part.lower() for part in path):
            kind_rank = 2
        else:
            continue
        path_text = "/".join(path).lower()
        resolution_rank = 0 if "1k" in path_text else 1 if "2k" in path_text else 2 if "4k" in path_text else 3
        dependency_size = sum(int(item.get("size", 0)) for item in (record.get("include") or {}).values())
        candidates.append(((resolution_rank, kind_rank, record["size"] + dependency_size), path, record))
    if not candidates:
        return None
    _, path, record = min(candidates, key=lambda item: item[0])
    return path, record

def publish_verified_output(staged_output, output):
    """Atomically replace a runtime model only after a complete staged file exists."""
    if not staged_output.is_file() or staged_output.stat().st_size < 128:
        raise RuntimeError("staged GLB is missing or unexpectedly small")
    output.parent.mkdir(parents=True, exist_ok=True)
    # Stage beside the destination so os.replace stays on one filesystem.
    temporary_output = output.with_name("." + output.name + ".staging")
    try:
        shutil.copyfile(staged_output, temporary_output)
        if temporary_output.stat().st_size != staged_output.stat().st_size:
            raise RuntimeError("staged GLB copy size mismatch")
        os.replace(temporary_output, output)
    finally:
        if temporary_output.exists():
            temporary_output.unlink()
    staged_output.unlink()


def merge_model_metadata(existing, spec, scale, author, source_revision, source_md5, variant_path, source_url, triangle_count=0, source_dimensions_cm=None):
    """Refresh verified source fields without discarding reviewed runtime transforms."""
    metadata = dict(existing) if isinstance(existing, dict) else {}
    metadata.update({
        "required": False,
        "zone": spec["zone"],
        "target": spec["target"],
        "position": spec["position"],
        "scale": [round(scale, 6)] * 3,
        "license": "CC0-1.0",
        "author": author,
        "source": f"Poly Haven CC0 model: https://polyhaven.com/a/{spec['id']}",
        "sourceRevision": source_revision or None,
        "sourceFileMD5": source_md5,
        "sourceVariantPath": variant_path,
        "sourceFileURL": source_url,
        "triangleCount": int(triangle_count),
        "optimizationRequired": int(triangle_count) > 120_000,
    })
    if not isinstance(source_dimensions_cm, (list, tuple)) or len(source_dimensions_cm) != 3:
        raise ValueError("Poly Haven API did not provide three source dimensions for " + spec["id"])
    dimensions = [float(value) for value in source_dimensions_cm]
    if not all(math.isfinite(value) and value > 0 for value in dimensions):
        raise ValueError("Source dimensions must be finite positive centimeters for " + spec["id"])
    scaled_dimensions = [round(value * float(scale) / 100.0, 6) for value in dimensions]
    metadata.update({
        "sourceDimensionsCm": [round(value, 3) for value in dimensions],
        "scaledDimensionsMeters": scaled_dimensions,
        "intendedMaxDimensionMeters": round(float(spec["size"]), 4),
    })
    return metadata


def safe_extract(zip_path, destination):
    base = destination.resolve()
    with zipfile.ZipFile(zip_path) as archive:
        for member in archive.infolist():
            target = (destination / member.filename).resolve()
            if base not in target.parents and target != base:
                raise RuntimeError("Unsafe path in Poly Haven archive")
        archive.extractall(destination)

def run_gltf_transform(source, output):
    command = ["npx", "--yes", "@gltf-transform/cli@4.1.1", "copy", str(source), str(output)]
    subprocess.run(command, cwd=ROOT, check=True, timeout=240)

def main():
    APP_ASSETS.mkdir(parents=True, exist_ok=True)
    runtime = json.loads(RUNTIME_FILE.read_text(encoding="utf-8"))
    local = runtime.setdefault("localAssets", {})
    added = 0
    added_ids = set()
    skipped = []
    with tempfile.TemporaryDirectory(prefix="chernobyl-polyhaven-") as temp_dir:
        temp = Path(temp_dir)
        for spec in ASSETS:
            asset_id = spec["id"]
            output = APP_ASSETS / "models" / "polyhaven" / f"{asset_id}.glb"
            relative = output.relative_to(APP_ASSETS).as_posix()
            staged_output = temp / f"{asset_id}.verified.glb"
            try:
                info = request_json(f"https://api.polyhaven.com/info/{asset_id}")
                expected_files_hash = PINNED_FILES_HASH.get(asset_id)
                actual_files_hash = str(info.get("files_hash") or "").lower()
                if expected_files_hash and actual_files_hash != expected_files_hash:
                    raise RuntimeError(
                        f"{asset_id}: Poly Haven source revision changed; "
                        f"expected {expected_files_hash}, got {actual_files_hash or 'missing'}"
                    )
                if int(info.get("type", -1)) != 2:
                    skipped.append(f"{asset_id}: API record is not a model")
                    continue
                polycount = int(info.get("polycount") or 0)
                if polycount <= 0:
                    skipped.append(f"{asset_id}: source has no valid positive triangle count")
                    continue
                print(f"MODEL_GEOMETRY {asset_id} {polycount} triangles; optimizeLater={polycount > 120000}")
                tree = request_json(f"https://api.polyhaven.com/files/{asset_id}")
                selected = choose_variant(tree)
                if not selected:
                    skipped.append(f"{asset_id}: no self-contained GLB or glTF package exposed")
                    continue
                _, record = selected
                dependency_size = sum(int(item.get("size", 0)) for item in (record.get("include") or {}).values())
                if record["size"] + dependency_size > MAX_DOWNLOAD:
                    skipped.append(f"{asset_id}: selected source and dependencies exceed {MAX_DOWNLOAD // 1048576} MiB")
                    continue
                payload = request_bytes(record["url"])
                if len(payload) != record["size"]:
                    raise RuntimeError(f"{asset_id}: download size mismatch")
                expected_md5 = str(record.get("md5", "")).lower()
                actual_md5 = hashlib.md5(payload).hexdigest()
                if len(actual_files_hash) != 40 or any(char not in "0123456789abcdef" for char in actual_files_hash):
                    raise RuntimeError(f"{asset_id}: missing or invalid immutable Poly Haven source revision")
                print(f"SOURCE_REVISION_CANDIDATE {asset_id} {actual_files_hash}")
                if expected_md5 and actual_md5 != expected_md5:
                    raise RuntimeError(f"{asset_id}: API MD5 mismatch")
                downloaded = temp / f"{asset_id}.source"
                downloaded.write_bytes(payload)
                output.parent.mkdir(parents=True, exist_ok=True)
                source_extension = urllib.parse.urlparse(record["url"]).path.lower()
                if source_extension.endswith(".glb"):
                    staged_output.write_bytes(payload)
                elif source_extension.endswith(".gltf"):
                    source_dir = temp / f"{asset_id}-gltf"
                    source_dir.mkdir()
                    source_model = source_dir / f"{asset_id}.gltf"
                    source_model.write_bytes(payload)
                    for dependency_name, dependency in (record.get("include") or {}).items():
                        dependency_relative = Path(dependency_name)
                        if dependency_relative.is_absolute() or ".." in dependency_relative.parts:
                            raise RuntimeError(f"{asset_id}: unsafe dependency path")
                        dependency_path = source_dir / dependency_relative
                        dependency_path.parent.mkdir(parents=True, exist_ok=True)
                        dependency_payload = request_bytes(dependency["url"])
                        if len(dependency_payload) != int(dependency["size"]):
                            raise RuntimeError(f"{asset_id}: dependency size mismatch: {dependency_name}")
                        dependency_md5 = str(dependency.get("md5", "")).lower()
                        if dependency_md5 and hashlib.md5(dependency_payload).hexdigest() != dependency_md5:
                            raise RuntimeError(f"{asset_id}: dependency MD5 mismatch: {dependency_name}")
                        dependency_path.write_bytes(dependency_payload)
                    run_gltf_transform(source_model, staged_output)
                else:
                    extracted = temp / asset_id
                    extracted.mkdir()
                    safe_extract(downloaded, extracted)
                    candidates = list(extracted.rglob("*.glb"))
                    if candidates:
                        source_model = min(candidates, key=lambda p: p.stat().st_size)
                        shutil.copyfile(source_model, staged_output)
                    else:
                        gltf_files = list(extracted.rglob("*.gltf"))
                        if not gltf_files:
                            skipped.append(f"{asset_id}: archive contained no GLB/glTF model")
                            continue
                        source_model = min(gltf_files, key=lambda p: p.stat().st_size)
                        run_gltf_transform(source_model, staged_output)
                if not staged_output.is_file() or staged_output.stat().st_size < 128:
                    raise RuntimeError(f"{asset_id}: staged output GLB is missing or unexpectedly small")
                dimensions = info.get("dimensions") or []
                if not isinstance(dimensions, list) or len(dimensions) != 3:
                    raise RuntimeError(f"{asset_id}: Poly Haven API dimensions are missing or malformed")
                dimension_values = [float(value) for value in dimensions]
                if not all(math.isfinite(value) and value > 0 for value in dimension_values):
                    raise RuntimeError(f"{asset_id}: Poly Haven API dimensions must be finite positive centimeters")
                physical_max = max(dimension_values) / 100.0
                scale = spec["size"] / physical_max
                authors = info.get("authors") or {}
                author = ", ".join(sorted(authors.keys())) if authors else "Poly Haven contributors"
                updated_metadata = merge_model_metadata(
                    local.get(relative), spec, scale, author, actual_files_hash,
                    actual_md5, "/".join(selected[0]), record["url"], triangle_count=polycount,
                    source_dimensions_cm=dimension_values,
                )
                # Validate and calculate every metadata field before replacing a prior model.
                publish_verified_output(staged_output, output)
                local[relative] = updated_metadata
                added += 1
                added_ids.add(asset_id)
                print(f"ADDED {relative}: {output.stat().st_size} bytes; author={author}; scale={scale:.6f}; source MD5 verified")
            except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError, RuntimeError, subprocess.SubprocessError, zipfile.BadZipFile) as error:
                # Never delete a previously verified model because an upstream download failed.
                if staged_output.exists():
                    staged_output.unlink()
                skipped.append(f"{asset_id}: {error}")
    if added:
        runtime["version"] = int(runtime.get("version", 1)) + 1
        RUNTIME_FILE.write_text(json.dumps(runtime, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Poly Haven CC0 models added: {added}/{len(ASSETS)}")
    for item in skipped:
        print("SKIPPED " + item)
    missing_required = sorted(REQUIRED_ASSET_IDS - added_ids)
    if missing_required:
        raise SystemExit("Required Poly Haven models were not imported: " + ", ".join(missing_required))
    if added < 3:
        raise SystemExit("Fewer than three Poly Haven scenery models were verified; refusing to count this asset batch as complete.")

if __name__ == "__main__":
    main()
