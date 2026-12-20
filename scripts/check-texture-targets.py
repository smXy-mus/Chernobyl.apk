#!/usr/bin/env python3
"""Verify every selected KTX2 material target exists in the current scene."""
import ast
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONVERTER = ROOT / "scripts/convert-ambientcg-textures.py"
WORLD = ROOT / "app/src/main/assets/game/engine/world/world.js"
MODELS = ROOT / "app/src/main/assets/models"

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
available = set()
for path in MODELS.rglob("*.gltf"):
    doc = json.loads(path.read_text(encoding="utf-8"))
    available.update(node.get("name") for node in doc.get("nodes", []) if node.get("name"))

missing = []
for pack, (target, _asset_id, _repeat) in selection.items():
    if target not in world and target not in available:
        missing.append((pack, target))
if missing:
    for pack, target in missing:
        print(f"MISSING texture target: {pack} -> {target}")
    raise SystemExit(f"{len(missing)} selected texture target(s) do not exist")
print(f"Verified {len(selection)} KTX2 texture targets against scene meshes and GLTF nodes: PASS")
