#!/usr/bin/env python3
"""Validate sourced chair/crate props placed inside the village garden plots."""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
data = json.loads((ROOT / "assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))
local = data.get("localAssets", {})
zones = {item["id"]: item for item in data.get("zones", [])}
zone = zones.get("zone-village")
if not zone or zone.get("center") != [-250, 0, 235]:
    raise SystemExit("Village placement audit failed: unexpected zone-village center")

EXPECTED = {
    "models/polyhaven/plastic_monobloc_chair_01.glb": [
        (-268, 250), (-232, 250), (-304, 202), (-196, 298),
    ],
    "models/polyhaven/plastic_crate_01.glb": [
        (-268, 250), (-232, 250), (-304, 202), (-196, 298),
    ],
}
all_points = []
for path, garden_centers in EXPECTED.items():
    asset = local.get(path)
    if not asset or asset.get("zone") != "zone-village":
        raise SystemExit(f"Village placement audit failed: missing or mis-zoned {path}")
    instances = asset.get("instances")
    if not isinstance(instances, list) or len(instances) != len(garden_centers):
        raise SystemExit(f"Village placement audit failed: {path} expected {len(garden_centers)} placements")
    for index, (instance, (gx, gz)) in enumerate(zip(instances, garden_centers)):
        pos, rot, scale = instance.get("position"), instance.get("rotation"), instance.get("scale")
        if not isinstance(pos, list) or len(pos) != 3 or not all(math.isfinite(float(v)) for v in pos):
            raise SystemExit(f"Village placement audit failed: invalid position {path}[{index}]")
        if not isinstance(rot, list) or len(rot) != 3 or not all(math.isfinite(float(v)) for v in rot):
            raise SystemExit(f"Village placement audit failed: invalid rotation {path}[{index}]")
        if not isinstance(scale, list) or len(scale) != 3 or not all(math.isfinite(float(v)) and float(v) > 0 for v in scale):
            raise SystemExit(f"Village placement audit failed: invalid scale {path}[{index}]")
        x, y, z = map(float, pos)
        if abs(x - gx) > 6 or abs(z - gz) > 6:
            raise SystemExit(f"Village placement audit failed: {path}[{index}] leaves its assigned garden plot: {pos}")
        if math.hypot(x - zone["center"][0], z - zone["center"][2]) >= zone["radius"]:
            raise SystemExit(f"Village placement audit failed: {path}[{index}] is outside zone-village")
        # Main lane is at z=235 (6 m wide); cross lane is at z=170 (5 m wide).
        if abs(z - 235) < 8 or abs(z - 170) < 8:
            raise SystemExit(f"Village placement audit failed: {path}[{index}] crowds a lane: {pos}")
        # Garden plots are 18 x 17 m, with fences at x +/-9 and z +/-8.5.
        if abs(x - gx) >= 8 or abs(z - gz) >= 7:
            raise SystemExit(f"Village placement audit failed: {path}[{index}] crowds a garden fence: {pos}")
        # Each garden belongs to a 12–16 x 9 m house; the yard begins 8.5 m behind it.
        house_x = gx
        house_z = gz - 17
        if abs(x - house_x) < 8 and abs(z - house_z) < 8:
            raise SystemExit(f"Village placement audit failed: {path}[{index}] overlaps its house: {pos}")
        all_points.append((path, index, x, z))

# The paired chair/crate props in each plot must remain separated.
for garden in EXPECTED["models/polyhaven/plastic_crate_01.glb"]:
    gx, gz = garden
    pair = []
    for _, _, x, z in all_points:
        if math.hypot(x - gx, z - gz) < 6:
            pair.append((x, z))
    if len(pair) != 2 or math.hypot(pair[0][0]-pair[1][0], pair[0][1]-pair[1][1]) < 8:
        raise SystemExit(f"Village placement audit failed: chair/crate pair overlaps in garden {(gx, gz)}")

coords = [(round(p[2], 3), round(p[3], 3)) for p in all_points]
if len(coords) != len(set(coords)):
    raise SystemExit("Village placement audit failed: duplicate prop coordinates")
print("Village model placement audit: PASS — 8 sourced props across 4 gardens; zone, plot, fence, house and lane clearances checked.")
