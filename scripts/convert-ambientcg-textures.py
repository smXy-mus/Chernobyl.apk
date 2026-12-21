#!/usr/bin/env python3
"""Convert a small, explicit ambientCG subset into bundled KTX2 textures.

Requires downloaded source ZIPs in assets/source-textures/ and Basis Universal
(basisu) on PATH. Source archives and extracted JPGs never enter the APK.
"""
import hashlib
import json
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE_DIR = ROOT / "assets/source-textures"
OUTPUT_DIR = ROOT / "app/src/main/assets/textures/surfaces"
RUNTIME_FILE = ROOT / "assets/manifest/runtime-assets.json"

# Keep the selected 22-pack 1K texture tier explicit and reproducible; all maps are validated before packaging.
SELECTION = {
    "Concrete043B": ("pripyat-ground", "surface-concrete043b-color", (16, 16)),
    "Asphalt001": ("lenin-avenue", "surface-asphalt001-color", (8, 8)),
    "Plaster001": ("hotel-central-facade", "surface-plaster001-color", (2, 2)),
    "Rust001": ("cabinet-body", "surface-rust001-color", (1, 1)),
    "Wood001": ("bench-seat", "surface-wood001-color", (1, 1)),
    "Metal001": ("lamp-post", "surface-metal001-color", (1, 1)),
    "Bricks100": ("hotel-roof-penthouse", "surface-bricks100-color", (2, 2)),
    "Ground111": ("fairground-path", "surface-ground111-color", (3, 3)),
    "Metal010": ("energetik-main-sign-panel", "surface-metal010-color", (1, 1)),
    "Ground012": ("woodland-clearing", "surface-ground012-color", (5, 5)),
    "PaintedMetal001": ("industrial-workshop-loading-doors", "surface-paintedmetal001-color", (2, 2)),
    "Concrete041B": ("drainage-concrete-banks", "surface-concrete041b-color", (4, 2)),
    "Wood078": ("outer-estate-bus-shelter-bench", "surface-wood078-color", (2, 2)),
    "Concrete038": ("hotel-central-facade", "surface-concrete038-color", (3, 3)),
    "Concrete049": ("lenin-avenue", "surface-concrete049-color", (4, 4)),
    "Grass001": ("woodland-clearing", "surface-grass001-color", (6, 6)),
    "Moss002": ("hotel-central-facade", "surface-moss002-color", (2, 2)),
    "RoofingTiles001": ("hotel-roof-penthouse", "surface-roofingtiles001-color", (2, 2)),
    "Tiles001": ("drainage-concrete-banks", "surface-tiles001-color", (3, 3)),
    "Concrete034": ("outer-estate-school-shell", "surface-concrete034-color", (3, 3)),
    "Bricks097": ("jupiter-factory-distant-block-shell", "surface-bricks097-color", (3, 3)),
    "Plaster007": ("pripyat-hospital-126-body", "surface-plaster007-color", (2, 2)),
}


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main():
    basisu = shutil.which("basisu")
    if not basisu:
        local_basisu = ROOT / "node_modules/.bin/basisu"
        if local_basisu.is_file():
            basisu = str(local_basisu)
    if not basisu:
        raise SystemExit("basisu was not found on PATH or in node_modules/.bin.")
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    data = json.loads(RUNTIME_FILE.read_text(encoding="utf-8"))
    runtime_assets = {item["id"]: item for item in data.get("assets", [])}
    converted = 0

    for pack, (target, asset_id, repeat) in SELECTION.items():
        archive = SOURCE_DIR / f"{pack}_1K-JPG.zip"
        if not archive.is_file():
            raise SystemExit(f"Missing source archive: {archive}")
        with tempfile.TemporaryDirectory(prefix="chernobyl-texture-") as temp:
            temp_dir = Path(temp)
            with zipfile.ZipFile(archive) as zipped:
                candidates = [name for name in zipped.namelist()
                              if name.lower().endswith((".jpg", ".jpeg"))]
                existing_color = runtime_assets.get(asset_id, {})
                shared_targets = existing_color.get("targets", [])
                shared_zones = existing_color.get("zones") or [existing_color.get("zone", "zone-start")]
                primary_zone = existing_color.get("zone", shared_zones[0])
                map_specs = (
                    ("color", "Color", "map", "srgb"),
                    ("normal", "NormalGL", "normalMap", "linear"),
                    ("roughness", "Roughness", "roughnessMap", "linear"),
                )
                for map_kind, map_suffix, slot, color_space in map_specs:
                    suffix = "_" + map_suffix.lower() + "."
                    matches = [name for name in candidates
                               if suffix in name.lower()
                               or name.lower().endswith("_" + map_suffix.lower() + ".jpg")]
                    if not matches:
                        raise SystemExit(
                            f"No {map_suffix} JPG map found in {archive.name}; "
                            "refusing to silently ship an incomplete PBR material."
                        )
                    extracted = temp_dir / f"{pack}_{map_kind}.jpg"
                    extracted.write_bytes(zipped.read(matches[0]))
                    output_id = asset_id if map_kind == "color" else asset_id.rsplit("-", 1)[0] + "-" + map_kind
                    output = OUTPUT_DIR / f"{output_id}.ktx2"
                    command = [basisu, "-ktx2", "-uastc", "-uastc_rdo_l", "1.0",
                               "-mipmap", "-validate_output", "-output_file", str(output)]
                    if map_kind == "normal":
                        command.append("-normal_map")
                    command.extend(["-file", str(extracted)])
                    subprocess.run(command, check=True)
                    if not output.is_file() or output.stat().st_size == 0:
                        raise SystemExit(f"Basis Universal did not create {output}")
                    subprocess.run([basisu, "-validate", "-file", str(output)], check=True,
                                   stdout=subprocess.DEVNULL)
                    runtime_assets[output_id] = {
                        "id": output_id,
                        "url": output.relative_to(ROOT / "app/src/main/assets").as_posix(),
                        "type": "texture",
                        "format": "ktx2",
                        "size": output.stat().st_size,
                        "checksum": sha256(output),
                        "required": True,
                        "enabled": True,
                        "bundled": True,
                        "zone": primary_zone,
                        "zones": shared_zones,
                        "target": target,
                        "targets": shared_targets,
                        "slot": slot,
                        "colorSpace": color_space,
                        "repeat": list(repeat),
                        "license": "CC0",
                        "author": "ambientCG",
                        "source": f"https://ambientcg.com/view?id={pack}",
                    }
                    print(f"{output.name}: {output.stat().st_size} bytes; SHA-256 {sha256(output)}")
                    converted += 1

    data["assets"] = sorted(runtime_assets.values(), key=lambda item: item["id"])
    data["version"] = int(data.get("version", 1)) + 1
    RUNTIME_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                            encoding="utf-8")
    print(f"Converted and validated {converted} KTX2 textures.")
    print("Next: python3 scripts/build-asset-manifest.py")


if __name__ == "__main__":
    main()
