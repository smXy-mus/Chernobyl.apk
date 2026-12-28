#!/usr/bin/env python3
"""Validate streamed woodland model clusters against the clearing and service-track layout."""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "assets/manifest/runtime-assets.json"
data = json.loads(MANIFEST.read_text(encoding="utf-8"))
local = data.get("localAssets", {})
zone = {item["id"]: item for item in data.get("zones", [])}.get("zone-woodland")
if not zone:
    raise SystemExit("Woodland placement check failed: zone-woodland is missing")
center = zone.get("center", [])
radius = float(zone.get("radius", 0))
if len(center) != 3 or radius <= 0:
    raise SystemExit("Woodland placement check failed: invalid zone bounds")

EXPECTED = {
    "models/polyhaven/shrub_02.glb": 16,
    "models/polyhaven/tree_stump_01.glb": 4,
    "models/polyhaven/tree_stump_02.glb": 4,
    "models/polyhaven/dead_tree_trunk.glb": 5,
    "models/polyhaven/dry_branches_medium_01.glb": 5,
    "models/polyhaven/dead_quiver_branch_01.glb": 4,
}
all_points = []
shrub_points = []
for path, expected_count in EXPECTED.items():
    item = local.get(path)
    if not item:
        raise SystemExit(f"Woodland placement check failed: missing {path}")
    if item.get("zone") != "zone-woodland":
        raise SystemExit(f"Woodland placement check failed: {path} is not assigned to zone-woodland")
    instances = item.get("instances")
    if not isinstance(instances, list) or len(instances) != expected_count:
        actual = len(instances) if isinstance(instances, list) else 0
        raise SystemExit(f"Woodland placement check failed: {path} expected {expected_count} instances, got {actual}")
    for index, instance in enumerate(instances):
        pos = instance.get("position")
        rot = instance.get("rotation")
        scale = instance.get("scale")
        if not isinstance(pos, list) or len(pos) != 3 or not all(math.isfinite(float(v)) for v in pos):
            raise SystemExit(f"Woodland placement check failed: {path}[{index}] has invalid position")
        if not isinstance(rot, list) or len(rot) != 3 or not all(math.isfinite(float(v)) for v in rot):
            raise SystemExit(f"Woodland placement check failed: {path}[{index}] has invalid rotation")
        if not isinstance(scale, list) or len(scale) != 3 or not all(math.isfinite(float(v)) and float(v) > 0 for v in scale):
            raise SystemExit(f"Woodland placement check failed: {path}[{index}] has invalid scale")
        x, y, z = map(float, pos)
        if abs(x - float(center[0])) > 71 or abs(z - float(center[2])) > 66:
            raise SystemExit(f"Woodland placement check failed: {path}[{index}] lies outside the clearing footprint: {pos}")
        if math.hypot(x - float(center[0]), z - float(center[2])) >= radius:
            raise SystemExit(f"Woodland placement check failed: {path}[{index}] lies outside the streaming radius: {pos}")
        # The service track is 5 m wide and runs north/south through x=-250.
        if abs(x + 250.0) < 6.0 and -309.0 <= z <= -181.0:
            raise SystemExit(f"Woodland placement check failed: {path}[{index}] blocks the service track: {pos}")
        # Keep model bases away from the utility hut and pump-house footprints.
        for name, bx, bz, exclusion in (
            ("utility hut", -278.0, -232.0, 13.0),
            ("pump house", -222.0, -268.0, 13.0),
        ):
            if math.hypot(x - bx, z - bz) < exclusion:
                raise SystemExit(f"Woodland placement check failed: {path}[{index}] overlaps {name}: {pos}")
        # The overhead power-pole line runs along x=-318.
        if abs(x + 318.0) < 7.0 and -300.0 <= z <= -175.0:
            raise SystemExit(f"Woodland placement check failed: {path}[{index}] crowds the power-line corridor: {pos}")
        all_points.append((path, index, x, y, z))
        if path == "models/polyhaven/shrub_02.glb":
            shrub_points.append((x, z))

REVIEWED_ADDITIONS = {(-238.0, -182.0), (-206.0, -182.0), (-258.0, -194.0), (-182.0, -230.0)}
actual_additions = {(round(x, 3), round(z, 3)) for x, z in shrub_points if (round(x, 3), round(z, 3)) in REVIEWED_ADDITIONS}
if actual_additions != REVIEWED_ADDITIONS:
    raise SystemExit("Woodland placement check failed: reviewed outer-clearing shrub placements changed")
for index, point in enumerate(shrub_points):
    for other in shrub_points[index + 1:]:
        if math.hypot(point[0] - other[0], point[1] - other[1]) < 12.0:
            raise SystemExit("Woodland placement check failed: shrub instances are too tightly clustered")
coords = [(round(p[2], 3), round(p[4], 3)) for p in all_points]
if len(coords) != len(set(coords)):
    raise SystemExit("Woodland placement check failed: duplicate model instance coordinates")
print("Woodland model placement audit: PASS — 38 sourced model instances; zone, footprint, service track, utility hut, pump-house and power-line clearances checked.")
