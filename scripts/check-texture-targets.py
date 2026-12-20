#!/usr/bin/env python3
"""Verify selected KTX2 targets resolve to meshes, not merely named groups."""
import ast
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONVERTER = ROOT / "scripts/convert-ambientcg-textures.py"
WORLD = ROOT / "app/src/main/assets/game/engine/world/world.js"
MODELS = ROOT / "app/src/main/assets/models"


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
