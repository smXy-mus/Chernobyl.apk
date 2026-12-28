#!/usr/bin/env python3
"""Validate sourced school furniture, corridor lighting and the CI ladder placement."""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
data = json.loads((ROOT / "assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))
local = data.get("localAssets", {})
zones = {item["id"]: item for item in data.get("zones", [])}
zone = zones.get("zone-estate")
if not zone or zone.get("center") != [0, 0, -365]:
    raise SystemExit("School placement audit failed: unexpected zone-estate center")

# The furniture cluster and maintenance ladder occupy the reviewed school
# interior/corridor footprint; the fluorescent fixture is intentionally raised.
EXPECTED = {
    "models/polyhaven/SchoolChair_01.glb": (-0.85, 0, -371.2),
    "models/polyhaven/SchoolDesk_01.glb": (0, 0, -370),
    "models/polyhaven/WoodenChair_01.glb": (0.85, 0, -371.2),
    "models/polyhaven/mounted_fluorescent_lights.glb": (0, 2.8, -372),
    "models/polyhaven/wooden_ladder.glb": (7, 0, -372),
}
footprint = (-9.0, 9.0, -378.0, -364.0)

for path, expected in EXPECTED.items():
    asset = local.get(path)
    model = Path(path).stem
    if not asset or asset.get("zone") != "zone-estate":
        raise SystemExit(f"School placement audit failed: missing or mis-zoned {path}")
    pos, scale = asset.get("position"), asset.get("scale")
    if not isinstance(pos, list) or len(pos) != 3:
        raise SystemExit(f"School placement audit failed: invalid position for {model}")
    if not all(math.isfinite(float(v)) for v in pos):
        raise SystemExit(f"School placement audit failed: non-finite position for {model}")
    if not isinstance(scale, list) or len(scale) != 3 or not all(math.isfinite(float(v)) and float(v) > 0 for v in scale):
        raise SystemExit(f"School placement audit failed: invalid scale for {model}")
    rotation = asset.get("rotation")
    if rotation is not None and (not isinstance(rotation, list) or len(rotation) != 3 or not all(math.isfinite(float(v)) for v in rotation)):
        raise SystemExit(f"School placement audit failed: invalid rotation for {model}")
    x, y, z = map(float, pos)
    if any(abs(actual - target) > 0.01 for actual, target in zip((x, y, z), expected)):
        raise SystemExit(f"School placement audit failed: {model} expected {expected}, got {pos}")
    if not (footprint[0] <= x <= footprint[1] and footprint[2] <= z <= footprint[3]):
        raise SystemExit(f"School placement audit failed: {model} leaves the reviewed school interior footprint")
    if math.hypot(x - zone["center"][0], z - zone["center"][2]) >= zone["radius"]:
        raise SystemExit(f"School placement audit failed: {model} is outside zone-estate")
    if model == "mounted_fluorescent_lights" and not (2.5 <= y <= 3.1):
        raise SystemExit("School placement audit failed: fluorescent fixture is not ceiling-height")
    if model != "mounted_fluorescent_lights" and abs(y) > 0.05:
        raise SystemExit(f"School placement audit failed: floor prop {model} is not grounded")

# The two chairs belong to the same desk cluster; reject the former 7 m spread.
chair_a = tuple(map(float, local["models/polyhaven/SchoolChair_01.glb"]["position"]))
desk = tuple(map(float, local["models/polyhaven/SchoolDesk_01.glb"]["position"]))
chair_b = tuple(map(float, local["models/polyhaven/WoodenChair_01.glb"]["position"]))
for label, chair in (("SchoolChair_01", chair_a), ("WoodenChair_01", chair_b)):
    distance = math.hypot(chair[0] - desk[0], chair[2] - desk[2])
    if not 1.0 <= distance <= 1.8:
        raise SystemExit(f"School placement audit failed: {label} is not arranged as desk seating (distance {distance:.2f} m)")
if math.hypot(chair_a[0] - chair_b[0], chair_a[2] - chair_b[2]) < 1.5:
    raise SystemExit("School placement audit failed: the two chairs overlap or are implausibly close")
print("School model placement audit: PASS — compact shared desk cluster, ceiling lighting, grounded floor props and zone bounds checked.")
