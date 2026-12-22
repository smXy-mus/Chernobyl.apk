#!/usr/bin/env python3
"""Regression tests for industrial workshop placement audit defaults and validation."""
import json
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "check-industrial-workshop-placements.py"
EXPECTED = {
    "industrial_storage_cart": (256, -252),
    "portable_generator": (264, -258),
    "tool_cart": (271, -247),
    "metal_office_desk": (259, -260),
}

def manifest(rotation_marker="absent"):
    local = {}
    for name, (x, z) in EXPECTED.items():
        item = {
            "zone": "zone-industrial",
            "position": [x, 0, z],
            "scale": [1, 1, 1],
        }
        if rotation_marker != "absent":
            item["rotation"] = [0, 0, 0] if rotation_marker == "valid" else rotation_marker
        local[f"models/polyhaven/{name}.glb"] = item
    return {"zones": [{"id": "zone-industrial", "center": [250, 0, -245], "radius": 80}], "localAssets": local}

with tempfile.TemporaryDirectory(prefix="chernobyl-workshop-audit-") as temp:
    root = Path(temp)
    manifest_path = root / "assets/manifest/runtime-assets.json"
    manifest_path.parent.mkdir(parents=True)
    # Run a copy of the audit beside the fixture so ROOT resolves to the fixture root.
    script_path = root / "scripts/check-industrial-workshop-placements.py"
    script_path.parent.mkdir(parents=True)
    script_path.write_text(SCRIPT.read_text(encoding="utf-8"), encoding="utf-8")

    for rotation_marker in ("absent", "valid"):
        manifest_path.write_text(json.dumps(manifest(rotation_marker)), encoding="utf-8")
        result = subprocess.run(["python3", str(script_path)], cwd=root, capture_output=True, text=True)
        if result.returncode != 0:
            raise AssertionError(f"valid {rotation_marker} rotation should pass: {result.stdout}{result.stderr}")

    manifest_path.write_text(json.dumps(manifest([0, float("nan"), 0])), encoding="utf-8")
    result = subprocess.run(["python3", str(script_path)], cwd=root, capture_output=True, text=True)
    if result.returncode == 0 or "invalid rotation" not in result.stderr + result.stdout:
        raise AssertionError("non-finite explicit rotation must be rejected")

print("Industrial workshop placement audit optional/default and malformed rotation tests: PASS")
