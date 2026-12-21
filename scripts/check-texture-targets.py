#!/usr/bin/env python3
"""Verify selected KTX2 targets resolve to meshes, not merely named groups."""
import ast
import json
import re
from urllib.parse import parse_qs, urlparse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONVERTER = ROOT / "scripts/convert-ambientcg-textures.py"
WORLD = ROOT / "app/src/main/assets/game/engine/world/world.js"
MODELS = ROOT / "app/src/main/assets/models"
APP = ROOT / "app/src/main/assets"
SOURCE_MANIFEST = ROOT / "assets/manifest/asset-sources.json"
RUNTIME_MANIFEST = ROOT / "assets/manifest/runtime-assets.json"
DOWNLOAD_SCRIPT = ROOT / "scripts/download-selected-textures.sh"


def glb_node_names(path):
    """Read node names from the JSON chunk of a self-contained GLB."""
    payload = path.read_bytes()
    if len(payload) < 20 or payload[:4] != b"glTF":
        raise SystemExit(f"Invalid GLB while checking texture targets: {path}")
    if int.from_bytes(payload[4:8], "little") != 2:
        raise SystemExit(f"Unsupported GLB version while checking texture targets: {path}")
    declared_length = int.from_bytes(payload[8:12], "little")
    if declared_length != len(payload):
        raise SystemExit(f"Invalid GLB length while checking texture targets: {path}")
    offset = 12
    while offset + 8 <= len(payload):
        length = int.from_bytes(payload[offset:offset + 4], "little")
        chunk_type = int.from_bytes(payload[offset + 4:offset + 8], "little")
        start, end = offset + 8, offset + 8 + length
        if end > len(payload):
            raise SystemExit(f"Truncated GLB chunk while checking texture targets: {path}")
        if chunk_type == 0x4E4F534A:
            try:
                document = json.loads(payload[start:end].rstrip(b"\x00 \t\r\n").decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError) as error:
                raise SystemExit(f"Invalid GLB JSON while checking texture targets: {path}: {error}")
            return {node.get("name") for node in document.get("nodes", []) if node.get("name")}
        offset = end
    raise SystemExit(f"GLB JSON chunk missing while checking texture targets: {path}")


tree = ast.parse(CONVERTER.read_text(encoding="utf-8"))
selection = None
for node in tree.body:
    if isinstance(node, ast.Assign) and any(
        isinstance(target, ast.Name) and target.id == "SELECTION"
        for target in node.targets
    ):
        selection = ast.literal_eval(node.value)
        break
if not isinstance(selection, dict) or not selection:
    raise SystemExit("Texture converter SELECTION is missing or empty")

# Keep the converter, source manifest and packaged runtime maps in lockstep.
# This catches stale asset counts and prevents an unverified ZIP from silently
# becoming a claimed source for a shipped material.
source_data = json.loads(SOURCE_MANIFEST.read_text(encoding="utf-8"))
source_packs = {}
for item in source_data.get("assets", []):
    if item.get("type") != "texture":
        continue
    filename = parse_qs(urlparse(item.get("url", "")).query).get("file", [""])[0]
    pack = filename.removesuffix("_1K-JPG.zip")
    if pack:
        source_packs[pack] = item

selected_packs = set(selection)
download_script = DOWNLOAD_SCRIPT.read_text(encoding="utf-8")
pack_line = next(
    (line.strip() for line in download_script.splitlines()
     if line.strip().startswith("PACKS=(")),
    "",
)
if not pack_line.endswith(")") or not pack_line.startswith("PACKS=("):
    raise SystemExit("Canonical texture downloader PACKS list is missing or malformed")
downloaded_by_script = set(pack_line[len("PACKS=("):-1].split())
if downloaded_by_script != selected_packs:
    raise SystemExit(
        "Texture downloader/converter selection mismatch; "
        f"downloader-only={sorted(downloaded_by_script - selected_packs)}; "
        f"converter-only={sorted(selected_packs - downloaded_by_script)}"
    )

downloaded_packs = {
    pack for pack, item in source_packs.items()
    if item.get("sourceDownloaded") is True
    and item.get("sizeEstimated") is False
    and re.fullmatch(r"[a-fA-F0-9]{64}", str(item.get("checksum", "")))
}
if not selected_packs.issubset(downloaded_packs):
    missing_sources = sorted(selected_packs - downloaded_packs)
    raise SystemExit(
        "Texture converter references source archives that are not verified: "
        f"{missing_sources}"
    )

runtime_data = json.loads(RUNTIME_MANIFEST.read_text(encoding="utf-8"))
runtime_assets = {
    item.get("id"): item for item in runtime_data.get("assets", [])
    if item.get("enabled", True)
}
expected_map_ids = set()
for pack, (target, color_id, repeat) in selection.items():
    base_id = color_id.rsplit("-", 1)[0]
    map_specs = (
        (color_id, "map", "srgb"),
        (base_id + "-normal", "normalMap", "linear"),
        (base_id + "-roughness", "roughnessMap", "linear"),
    )
    for asset_id, expected_slot, expected_color_space in map_specs:
        if asset_id in expected_map_ids:
            raise SystemExit(f"Texture converter map ID collision: {asset_id}")
        expected_map_ids.add(asset_id)
        item = runtime_assets.get(asset_id)
        if not item or item.get("type") != "texture" or item.get("format") != "ktx2":
            raise SystemExit(f"Selected source pack is missing a bundled KTX2 runtime map: {asset_id}")
        if item.get("slot") != expected_slot or item.get("colorSpace") != expected_color_space:
            raise SystemExit(
                f"Incorrect PBR slot/color-space metadata for {asset_id}: "
                f"expected {expected_slot}/{expected_color_space}"
            )
        if list(item.get("repeat", [])) != list(repeat):
            raise SystemExit(f"Texture repeat metadata differs from converter selection: {asset_id}")
        targets = item.get("targets") or ([item["target"]] if item.get("target") else [])
        if target not in targets:
            raise SystemExit(f"Texture {asset_id} is not wired to its declared scene target: {target}")
        relative = Path(item.get("url", ""))
        if relative.is_absolute() or ".." in relative.parts or not relative.parts:
            raise SystemExit(f"Unsafe KTX2 runtime path: {asset_id}")
        local_file = APP / relative
        if not local_file.is_file() or local_file.stat().st_size != int(item.get("size", -1)):
            raise SystemExit(f"Selected KTX2 runtime file is missing or has a size mismatch: {asset_id}")
if len(expected_map_ids) != len(selection) * 3:
    raise SystemExit("Texture converter must define exactly three distinct maps per pack")

world = WORLD.read_text(encoding="utf-8")
available_model_nodes = set()
for path in MODELS.rglob("*.gltf"):
    document = json.loads(path.read_text(encoding="utf-8"))
    available_model_nodes.update(
        node.get("name") for node in document.get("nodes", []) if node.get("name")
    )
for path in MODELS.rglob("*.glb"):
    available_model_nodes.update(glb_node_names(path))

# These helpers create a THREE.Group named after the first argument and a
# separate material-bearing child mesh. Treat the generated child name as the
# valid texture target, and reject the group name itself.
group_names = set()
generated_mesh_names = set()
for helper, suffix in (("block", "-shell"), ("apartment", "-shell"), ("lowBuilding", "-body")):
    pattern = r"\b" + helper + r'\(\s*["\']([^"\']+)["\']'
    for name in re.findall(pattern, world):
        group_names.add(name)
        generated_mesh_names.add(name + suffix)

missing = []
groups = []
for pack, (target, _asset_id, _repeat) in selection.items():
    if target in group_names and target not in available_model_nodes:
        groups.append((pack, target))
    elif target not in world and target not in available_model_nodes and target not in generated_mesh_names:
        missing.append((pack, target))

if groups or missing:
    for pack, target in groups:
        print(f"INVALID texture target (group has no material): {pack} -> {target}")
    for pack, target in missing:
        print(f"MISSING texture target: {pack} -> {target}")
    raise SystemExit(
        f"Texture target validation failed: {len(groups)} group target(s), "
        f"{len(missing)} missing target(s)"
    )

print(
    f"Verified {len(selection)} KTX2 texture targets against material-bearing "
    "scene meshes and glTF/GLB nodes: PASS"
)
