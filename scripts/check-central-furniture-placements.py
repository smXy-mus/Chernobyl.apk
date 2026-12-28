#!/usr/bin/env python3
"""Keep streamed central-district street furniture outside building and route footprints."""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
data = json.loads((ROOT / "assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))
local = data.get("localAssets", {})
zones = {item["id"]: item for item in data.get("zones", [])}
zone = zones.get("zone-start")
if not zone or zone.get("center") != [0, 0, 0]:
    raise SystemExit("Central furniture audit failed: unexpected zone-start center")

EXPECTED = {
    "models/polyhaven/modular_street_seating.glb": [15.0, 0.0, -95.0],
    "models/polyhaven/metal_trash_can.glb": [16.5, 0.0, -95.0],
}
placements = {}
for path, expected in EXPECTED.items():
    asset = local.get(path)
    if not asset or asset.get("zone") != "zone-start":
        raise SystemExit(f"Central furniture audit failed: missing or mis-zoned {path}")
    position = asset.get("position")
    scale = asset.get("scale")
    if not isinstance(position, list) or len(position) != 3 or not all(math.isfinite(float(v)) for v in position):
        raise SystemExit(f"Central furniture audit failed: invalid position for {path}")
    if not isinstance(scale, list) or len(scale) != 3 or not all(math.isfinite(float(v)) and float(v) > 0 for v in scale):
        raise SystemExit(f"Central furniture audit failed: invalid scale for {path}")
    if any(abs(float(position[i]) - expected[i]) > .01 for i in range(3)):
        raise SystemExit(f"Central furniture audit failed: {path} expected {expected}, got {position}")
    x, y, z = map(float, position)
    if math.hypot(x - zone["center"][0], z - zone["center"][2]) >= zone["radius"]:
        raise SystemExit(f"Central furniture audit failed: {path} lies outside zone-start")
    placements[path] = (x, z)

# Known opaque footprints from _buildProceduralZone and _buildExpandedDistricts.
buildings = (
    ("west residential slab", -64, -30, 30, 10),
    ("east residential slab", 95, -31, 30, 10),
    ("Hotel Polissya", 55, -24, 22, 12),
    ("Palace of Culture Energetik", 26, -30, 34, 17),
    ("Cinema Prometheus", 75, -43, 22, 13),
    ("Pripyat Music School", 42, -48, 14, 10),
    ("city administration", 55, -7, 18, 12),
    ("shopping centre", -25, -30, 18, 13),
    ("hospital", 74, -61, 29, 18),
    ("Jupiter factory block", -78, -126, 42, 20),
)
for path, (x, z) in placements.items():
    for name, bx, bz, width, depth in buildings:
        dx = max(abs(x - bx) - width / 2, 0)
        dz = max(abs(z - bz) - depth / 2, 0)
        if math.hypot(dx, dz) < 8:
            raise SystemExit(f"Central furniture audit failed: {path} crowds {name}")

# The two northern microdistrict blocks end at z=-100; retain a 4 m service gap
# for the furniture's physical footprint rather than placing props against the facade.
for path, (x, z) in placements.items():
    for name, bx, bz, width, depth in (
        ("microdistrict-3 west block", -25, -104, 38, 12),
        ("microdistrict-3 east block", 27, -106, 40, 12),
    ):
        dx = max(abs(x - bx) - width / 2, 0)
        dz = max(abs(z - bz) - depth / 2, 0)
        if math.hypot(dx, dz) < 4:
            raise SystemExit(f"Central furniture audit failed: {path} crowds {name}")
    # Lenin Avenue, its east/west sidewalks and the east residential road.
    if abs(x) < 10 or (6 <= x <= 10) or (35 <= x <= 43 and -125 <= z <= -29):
        raise SystemExit(f"Central furniture audit failed: {path} blocks a street or sidewalk")

# Stadium's outer track, the fenced playground and fairground are distinct walkable zones.
if math.hypot(placements["models/polyhaven/modular_street_seating.glb"][0] - 57,
              placements["models/polyhaven/modular_street_seating.glb"][1] + 112) < 32:
    raise SystemExit("Central furniture audit failed: seating crowds Avangard's outer track")
for path, (x, z) in placements.items():
    if -27 <= x <= -15 and -88 <= z <= -79:
        raise SystemExit(f"Central furniture audit failed: {path} intrudes into the playground fence")

# Keep the furniture away from the parked van, repeated street lamps and nearby benches.
for path, (x, z) in placements.items():
    if math.hypot(x - 8, z + 91) < 6.5:
        raise SystemExit(f"Central furniture audit failed: {path} crowds the parked van")
    for lamp_x in (-8.7, 8.7):
        for lamp_z in (12, -5, -22, -39, -56, -73, -90, -107):
            if math.hypot(x - lamp_x, z - lamp_z) < 4:
                raise SystemExit(f"Central furniture audit failed: {path} crowds a street lamp")
    for bench_x, bench_z in (
        (-18.5, -22.64), (-28.04, -23.36), (28.5, -21.64), (18.96, -22.36),
        (-18, -84.86), (-28.6, -85.64), (31, -86.86), (20.4, -85.64),
        (-35, -26), (35, -26),
    ):
        if math.hypot(x - bench_x, z - bench_z) < 7:
            raise SystemExit(f"Central furniture audit failed: {path} overlaps existing courtyard furniture")

seat = placements["models/polyhaven/modular_street_seating.glb"]
bin_pos = placements["models/polyhaven/metal_trash_can.glb"]
seat_bin_distance = math.hypot(seat[0] - bin_pos[0], seat[1] - bin_pos[1])
if not 1.2 <= seat_bin_distance <= 2.5:
    raise SystemExit(f"Central furniture audit failed: trash can is not conveniently adjacent to seating ({seat_bin_distance:.2f} m)")
print("Central furniture placement audit: PASS — sourced props clear civic buildings, playground, stadium, parked van, lamps and existing benches; trash can is adjacent to seating.")
