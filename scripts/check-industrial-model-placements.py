#!/usr/bin/env python3
"""Validate the sourced tire-debris cluster in the industrial service yard."""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
data = json.loads((ROOT / "assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))
local = data.get("localAssets", {})
zones = {item["id"]: item for item in data.get("zones", [])}
zone = zones.get("zone-industrial")
if not zone or zone.get("center") != [250, 0, -245]:
    raise SystemExit("Industrial placement audit failed: expected reviewed zone center [250, 0, -245]")

path = "models/polyhaven/old_tyre.glb"
asset = local.get(path)
if not asset or asset.get("zone") != "zone-industrial":
    raise SystemExit("Industrial placement audit failed: missing zone-assigned old_tyre.glb")
instances = asset.get("instances")
if not isinstance(instances, list) or len(instances) != 4:
    raise SystemExit(f"Industrial placement audit failed: expected 4 tire placements, got {len(instances) if isinstance(instances, list) else 0}")

coords = []
for index, instance in enumerate(instances):
    position, rotation, scale = instance.get("position"), instance.get("rotation"), instance.get("scale")
    if not isinstance(position, list) or len(position) != 3 or not all(math.isfinite(float(v)) for v in position):
        raise SystemExit(f"Industrial placement audit failed: invalid position at {index}")
    if not isinstance(rotation, list) or len(rotation) != 3 or not all(math.isfinite(float(v)) for v in rotation):
        raise SystemExit(f"Industrial placement audit failed: invalid rotation at {index}")
    if not isinstance(scale, list) or len(scale) != 3 or not all(math.isfinite(float(v)) and float(v) > 0 for v in scale):
        raise SystemExit(f"Industrial placement audit failed: invalid scale at {index}")
    x, y, z = map(float, position)
    if not (270 <= x <= 320 and -305 <= z <= -235):
        raise SystemExit(f"Industrial placement audit failed: tire {index} leaves the reviewed yard staging area: {position}")
    if math.hypot(x - zone["center"][0], z - zone["center"][2]) >= zone["radius"]:
        raise SystemExit(f"Industrial placement audit failed: tire {index} is outside zone-industrial")
    # Keep clear of the 8 m north/south service road at x=250.
    if abs(x - 250) < 12:
        raise SystemExit(f"Industrial placement audit failed: tire {index} crowds the service road: {position}")
    # Workshops occupy four 25 x 15 m footprints at z=-220.
    for building_x in (198, 233, 268, 303):
        dx = max(abs(x - building_x) - 12.5, 0)
        dz = max(abs(z + 220) - 7.5, 0)
        if math.hypot(dx, dz) < 12:
            raise SystemExit(f"Industrial placement audit failed: tire {index} overlaps workshop {building_x}: {position}")
    # Three storage tanks stand at x=210/249/288, z=-286.
    for tank_x in (210, 249, 288):
        if math.hypot(x - tank_x, z + 286) < 12:
            raise SystemExit(f"Industrial placement audit failed: tire {index} crowds storage tank {tank_x}: {position}")
    # Keep a 10 m buffer from the eastern fence and both end fences.
    if x > 320 or z < -305 or z > -185:
        raise SystemExit(f"Industrial placement audit failed: tire {index} crowds a yard fence: {position}")
    coords.append((round(x, 3), round(z, 3)))

if len(coords) != len(set(coords)):
    raise SystemExit("Industrial placement audit failed: duplicate tire coordinates")
print("Industrial model placement audit: PASS — 4 sourced tire instances; yard bounds, zone radius, service road, workshop footprints, storage tanks and fence buffers checked.")
