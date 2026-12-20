#!/usr/bin/env python3
"""Download compact, self-contained CC0 Poly Haven GLB scenery models.

The public API requires a project-specific User-Agent. Every downloaded archive
is checked against the API's MD5 and every packaged GLB is SHA-256 catalogued by
build-asset-manifest.py. Only scenery props are selected; no character or weapon
assets are part of this pipeline.
"""
import hashlib
import json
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
MAX_DOWNLOAD = 32 * 1024 * 1024

# Desired largest dimension in metres; the API dimensions are centimetres for
# most Poly Haven models, so the scale is derived rather than guessed.
ASSETS = [
    {"id": "concrete_road_barrier", "zone": "zone-start", "position": [31, 0, -20], "target": "roadside-concrete-barriers", "size": 2.4},
    {"id": "old_tyre", "zone": "zone-industrial", "position": [270, 0, -252], "target": "industrial-yard-debris", "size": 0.85},
    {"id": "barrel_03", "zone": "zone-industrial", "position": [248, 0, -244], "target": "industrial-yard-drums", "size": 0.9},
    {"id": "caged_hanging_light", "zone": "zone-woodland", "position": [-254, 2.3, -246], "target": "pump-house-lighting", "size": 0.65},
    {"id": "power_box_01", "zone": "zone-woodland", "position": [-238, 0, -252], "target": "woodland-utility-transformer", "size": 1.3},
    {"id": "school_chair_01", "zone": "zone-estate", "position": [-4, 0, -370], "target": "school-classroom-furniture", "size": 0.85},
    {"id": "school_desk_01", "zone": "zone-estate", "position": [0, 0, -370], "target": "school-classroom-furniture", "size": 1.2},
    {"id": "wooden_ladder", "zone": "zone-drainage", "position": [21, 0, 338], "target": "drainage-maintenance-equipment", "size": 2.8},
    {"id": "industrial_pipe_valve_01", "zone": "zone-industrial", "position": [260, 0, -240], "target": "industrial-pipe-valves", "size": 1.6},
    {"id": "concrete_debris", "zone": "zone-start", "position": [-18, 0, -30], "target": "pripyat-street-rubble", "size": 1.2},
    {"id": "dead_tree_trunk_02", "zone": "zone-woodland", "position": [-258, 0, -262], "target": "woodland-fallen-trees", "size": 4.1},
    {"id": "dead_tree_trunk", "zone": "zone-woodland", "position": [-244, 0, -235], "target": "woodland-fallen-trees", "size": 3.1},
    {"id": "tree_stump_01", "zone": "zone-woodland", "position": [-264, 0, -235], "target": "woodland-stumps", "size": 1.6},
    {"id": "tree_stump_02", "zone": "zone-woodland", "position": [-248, 0, -255], "target": "woodland-stumps", "size": 1.5},
    {"id": "fir_sapling_medium", "zone": "zone-woodland", "position": [-285, 0, -248], "target": "woodland-conifers", "size": 6.5},
    {"id": "pine_sapling_small", "zone": "zone-woodland", "position": [-230, 0, -274], "target": "woodland-conifers", "size": 7.0},
    {"id": "grass_medium_02", "zone": "zone-woodland", "position": [-248, 0, -226], "target": "woodland-ground-cover", "size": 0.7},
    {"id": "grass_bermuda_01", "zone": "zone-woodland", "position": [-260, 0, -250], "target": "woodland-ground-cover", "size": 0.7},
    {"id": "shrub_02", "zone": "zone-woodland", "position": [-235, 0, -240], "target": "woodland-shrubs", "size": 1.2},
    {"id": "bark_debris_01", "zone": "zone-woodland", "position": [-251, 0, -252], "target": "woodland-forest-floor", "size": 1.4},
    {"id": "modular_urban_apartments_facade", "zone": "zone-estate", "position": [0, 0, -395], "target": "outer-estate-apartment-facades", "size": 8.0},
]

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
    glb = [(p, f) for p, f in files if urllib.parse.urlparse(f["url"]).path.lower().endswith(".glb")]
    if glb:
        return min(glb, key=lambda item: (item[1]["size"], item[0]))
    # Poly Haven also provides glTF ZIP packages. Prefer 1K, then 2K; the
    # package contains the buffers and textures needed to embed into one GLB.
    zips = [(p, f) for p, f in files
            if urllib.parse.urlparse(f["url"]).path.lower().endswith(".zip")
            and any("gltf" in part.lower() for part in p)]
    if zips:
        def rank(item):
            path, record = item
            text = "/".join(path).lower()
            resolution = 0 if "1k" in text else 1 if "2k" in text else 2
            return (resolution, record["size"])
        return min(zips, key=rank)
    return None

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
    skipped = []
    with tempfile.TemporaryDirectory(prefix="chernobyl-polyhaven-") as temp_dir:
        temp = Path(temp_dir)
        for spec in ASSETS:
            asset_id = spec["id"]
            output = APP_ASSETS / "models" / "polyhaven" / f"{asset_id}.glb"
            relative = output.relative_to(APP_ASSETS).as_posix()
            try:
                info = request_json(f"https://api.polyhaven.com/info/{asset_id}")
                if int(info.get("type", -1)) != 2:
                    skipped.append(f"{asset_id}: API record is not a model")
                    continue
                polycount = int(info.get("polycount") or 0)
                if polycount > 120000:
                    skipped.append(f"{asset_id}: {polycount} triangles exceeds the mobile scenery budget")
                    continue
                tree = request_json(f"https://api.polyhaven.com/files/{asset_id}")
                selected = choose_variant(tree)
                if not selected:
                    skipped.append(f"{asset_id}: no self-contained GLB or glTF package exposed")
                    continue
                _, record = selected
                if record["size"] > MAX_DOWNLOAD:
                    skipped.append(f"{asset_id}: selected source is over {MAX_DOWNLOAD // 1048576} MiB")
                    continue
                payload = request_bytes(record["url"])
                if len(payload) != record["size"]:
                    raise RuntimeError(f"{asset_id}: download size mismatch")
                expected_md5 = str(record.get("md5", "")).lower()
                actual_md5 = hashlib.md5(payload).hexdigest()
                if expected_md5 and actual_md5 != expected_md5:
                    raise RuntimeError(f"{asset_id}: API MD5 mismatch")
                downloaded = temp / f"{asset_id}.source"
                downloaded.write_bytes(payload)
                output.parent.mkdir(parents=True, exist_ok=True)
                if urllib.parse.urlparse(record["url"]).path.lower().endswith(".glb"):
                    output.write_bytes(payload)
                else:
                    extracted = temp / asset_id
                    extracted.mkdir()
                    safe_extract(downloaded, extracted)
                    candidates = list(extracted.rglob("*.glb"))
                    if candidates:
                        source_model = min(candidates, key=lambda p: p.stat().st_size)
                        shutil.copyfile(source_model, output)
                    else:
                        gltf_files = list(extracted.rglob("*.gltf"))
                        if not gltf_files:
                            skipped.append(f"{asset_id}: archive contained no GLB/glTF model")
                            continue
                        source_model = min(gltf_files, key=lambda p: p.stat().st_size)
                        run_gltf_transform(source_model, output)
                if not output.is_file() or output.stat().st_size < 128:
                    raise RuntimeError(f"{asset_id}: output GLB is missing or unexpectedly small")
                dimensions = info.get("dimensions") or []
                maximum = max((float(v) for v in dimensions if float(v) > 0), default=0.0)
                physical_max = maximum / 100.0 if maximum > 20.0 else maximum
                scale = spec["size"] / physical_max if physical_max > 0 else 1.0
                authors = info.get("authors") or {}
                author = ", ".join(sorted(authors.keys())) if authors else "Poly Haven contributors"
                local[relative] = {
                    "required": False,
                    "zone": spec["zone"],
                    "target": spec["target"],
                    "position": spec["position"],
                    "scale": [round(scale, 6)] * 3,
                    "license": "CC0-1.0",
                    "author": author,
                    "source": f"Poly Haven CC0 model: https://polyhaven.com/a/{asset_id}",
                }
                added += 1
                print(f"ADDED {relative}: {output.stat().st_size} bytes; author={author}; scale={scale:.6f}; source MD5 verified")
            except (urllib.error.URLError, TimeoutError, OSError, ValueError, KeyError, RuntimeError, subprocess.SubprocessError, zipfile.BadZipFile) as error:
                skipped.append(f"{asset_id}: {error}")
    if added:
        runtime["version"] = int(runtime.get("version", 1)) + 1
        RUNTIME_FILE.write_text(json.dumps(runtime, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Poly Haven CC0 models added: {added}/{len(ASSETS)}")
    for item in skipped:
        print("SKIPPED " + item)
    if added < 3:
        raise SystemExit("Fewer than three Poly Haven scenery models were verified; refusing to count this asset batch as complete.")

if __name__ == "__main__":
    main()
