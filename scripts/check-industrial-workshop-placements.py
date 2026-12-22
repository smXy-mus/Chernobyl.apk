#!/usr/bin/env python3
"""Validate the four CI-generated industrial workshop props."""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
data = json.loads((ROOT / "assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))
local = data.get("localAssets", {})
zones = {item["id"]: item for item in data.get("zones", [])}
zone = zones.get("zone-industrial")
if not zone or zone.get("center") != [250, 0, -245]:
    raise SystemExit("Industrial workshop audit failed: unexpected industrial zone")

EXPECTED = {
    "industrial_storage_cart": (256, -252),
    "portable_generator": (264, -258),
    "tool_cart": (271, -247),
    "metal_office_desk": (259, -260),
}
points = []
for model, (ex, ez) in EXPECTED.items():
    path = f"models/polyhaven/{model}.glb"
    asset = local.get(path)
    if not asset or asset.get("zone") != "zone-industrial":
        raise SystemExit(f"Industrial workshop audit failed: missing or mis-zoned {path}")
    pos, rot, scale = asset.get("position"), asset.get("rotation", [0, 0, 0]), asset.get("scale")
    if not isinstance(pos, list) or len(pos) != 3 or not all(math.isfinite(float(v)) for v in pos):
        raise SystemExit(f"Industrial workshop audit failed: invalid position for {model}")
    if rot is None:
        rot = [0, 0, 0]
    if not isinstance(rot, list) or len(rot) != 3 or not all(math.isfinite(float(v)) for v in rot):
        raise SystemExit(f"Industrial workshop audit failed: invalid rotation for {model}")
    if not isinstance(scale, list) or len(scale) != 3 or not all(math.isfinite(float(v)) and float(v) > 0 for v in scale):
        raise SystemExit(f"Industrial workshop audit failed: invalid scale for {model}")
    x, y, z = map(float, pos)
    if abs(x-ex) > .01 or abs(z-ez) > .01:
        raise SystemExit(f"Industrial workshop audit failed: {model} expected {(ex, ez)}, got {pos}")
    if not (250 <= x <= 280 and -270 <= z <= -235):
        raise SystemExit(f"Industrial workshop audit failed: {model} leaves the reviewed workshop apron")
    if math.hypot(x-zone["center"][0], z-zone["center"][2]) >= zone["radius"]:
        raise SystemExit(f"Industrial workshop audit failed: {model} is outside zone-industrial")
    # The service road is centered at x=250; the four props stay on its east apron.
    if x < 255:
        raise SystemExit(f"Industrial workshop audit failed: {model} intrudes into the service-road buffer")
    points.append((model, x, z))

# Preserve access gaps between the cart, generator, desk and tool cart.
for i, (name, x, z) in enumerate(points):
    for other, ox, oz in points[i+1:]:
        if math.hypot(x-ox, z-oz) < 5:
            raise SystemExit(f"Industrial workshop audit failed: {name} overlaps/crowds {other}")
print("Industrial workshop model placement audit: PASS — four CI-generated props have finite transforms, remain on the reviewed east workshop apron, clear the service-road buffer and retain 5 m mutual spacing.")
