#!/usr/bin/env python3
"""Verify physical scale and semantic placement of the opening Pripyat block."""
import importlib.util
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GENERATOR = ROOT / "scripts/build-original-assets.py"
WORLD_FILE = ROOT / "app/src/main/assets/game/engine/world/world.js"
SPEC = importlib.util.spec_from_file_location("build_original_assets", GENERATOR)
if SPEC is None or SPEC.loader is None:
    raise SystemExit("Cannot load original asset generator")
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)
WORLD = WORLD_FILE.read_text(encoding="utf-8")


def require(condition, message):
    if not condition:
        raise SystemExit("Start-area layout check failed: " + message)


def apartment(name):
    number = r"(-?\d+(?:\.\d+)?)"
    pattern = (
        r'apartment\("' + re.escape(name) + r'",\s*' +
        r"\s*,\s*".join([number] * 5)
    )
    match = re.search(pattern, WORLD)
    require(match is not None, f"{name}: missing procedural building placement")
    values = tuple(float(value) for value in match.groups())
    return {
        "x": values[0], "z": values[1], "width": values[2],
        "depth": values[3], "floors": int(values[4]),
    }


def model_bounds(asset_id):
    parts = MODULE.ASSETS[asset_id].get("parts", [])
    require(bool(parts), f"{asset_id}: model has no mesh parts")
    minimum = [math.inf, math.inf, math.inf]
    maximum = [-math.inf, -math.inf, -math.inf]
    for part in parts:
        for axis in range(3):
            center = float(part["translation"][axis])
            half = abs(float(part["scale"][axis])) / 2.0
            minimum[axis] = min(minimum[axis], center - half)
            maximum[axis] = max(maximum[axis], center + half)
    return minimum, maximum


def placement(asset_id):
    value = MODULE.PLACEMENTS.get(asset_id, {}).get("position")
    require(isinstance(value, (list, tuple)) and len(value) == 3,
            f"{asset_id}: missing world transform")
    return tuple(float(item) for item in value)


# 1 world unit = 1 m; the player eye height and avenue width anchor human scale.
player_source = (ROOT / "app/src/main/assets/game/engine/player/player.js").read_text(encoding="utf-8")
require("new THREE.Vector3(0,0,4)" in player_source, "opening spawn moved without review")
require("settings.cameraHeight||1.7" in player_source, "human-height scale anchor changed")
require('road("lenin-avenue",12,184,0,-49)' in WORLD, "Lenin Avenue width no longer matches approved scale")

# Facade glazing must read at human scale: first-storey centre near 1.65 m,
# with a 1.45 m opening rather than a short strip close to the player's feet.
require("const apartmentWindowHeight=1.45" in WORLD,
        "apartment window height must be 1.45 m")
require("wy=1.65+floor*2.72" in WORLD,
        "apartment ground-floor window centre must be 1.65 m")
require("new THREE.BoxGeometry(1.2,windowHeight,.08)" in WORLD,
        "low-building windows must be widened to 1.2 m")
require("1.65+floor*2.25" in WORLD,
        "low-building first-storey window centre must be 1.65 m")

west = apartment("microdistrict-1-block-a")
east = apartment("microdistrict-1-block-b")
for label, block, expected_x in (("west", west, -30.0), ("east", east, 30.0)):
    require(abs(block["x"] - expected_x) <= 0.01,
            f"{label} block must sit outside the central avenue corridor, got x={block['x']}")
    require(block["width"] >= 34.0 and block["depth"] >= 10.0,
            f"{label} block footprint is undersized: {block}")
    require(block["floors"] >= 9,
            f"{label} block must read as a full nine-storey Pripyat residential slab: {block}")

# Sidewalk outer edges are at x=±8.2 m. The two slabs must leave a broad,
# uninterrupted central street corridor, not touch the lane or pavement.
sidewalk_outer_edge = 8.2
west_east_edge = west["x"] + west["width"] / 2.0
east_west_edge = east["x"] - east["width"] / 2.0
west_clearance = -sidewalk_outer_edge - west_east_edge
east_clearance = east_west_edge - sidewalk_outer_edge
require(west_clearance >= 4.0,
        f"west slab leaves only {west_clearance:.2f} m beyond the sidewalk")
require(east_clearance >= 4.0,
        f"east slab leaves only {east_clearance:.2f} m beyond the sidewalk")
require(east_west_edge - west_east_edge >= 24.0,
        "residential slabs squeeze the central avenue between their facades")

require('apartment("hotel-polissya",63,-24,22,12,6' in WORLD,
        "Hotel Polissya body and frontage must share the revised eastern anchor")
require('lowBuilding("pripyat-city-administration",63,-7,18,12,5.2' in WORLD,
        "City administration body must share the revised eastern anchor")

# Attach the apartment entrance, mailbox bank and radiator to the +Z facade
# of the west slab. Its front wall is z=-7.0 m.
front_wall_z = west["z"] + west["depth"] / 2.0
require(abs(front_wall_z + 7.0) <= 0.01,
        f"west slab frontage unexpectedly moved to z={front_wall_z:.2f}")
for asset_id, expected_x, minimum_gap, maximum_gap in (
    ("apartment-door-frame", -30.0, 0.0, 0.08),
    ("apartment-mailboxes", -33.3, 0.0, 0.03),
    ("apartment-radiator", -39.4, 0.0, 0.03),
):
    pos = placement(asset_id)
    minimum, maximum = model_bounds(asset_id)
    rear_clearance = pos[2] + minimum[2] - front_wall_z
    require(abs(pos[0] - expected_x) <= 0.02,
            f"{asset_id}: x position is not aligned with the reviewed facade")
    require(minimum_gap <= rear_clearance <= maximum_gap,
            f"{asset_id}: rear face is not mounted against facade (gap {rear_clearance:.3f} m)")
    lowest_y = pos[1] + minimum[1]
    require(-0.06 <= lowest_y <= 0.15,
            f"{asset_id}: fixture is floating or buried at y={lowest_y:.3f} m")

radiator_min, radiator_max = model_bounds("apartment-radiator")
radiator_size = [radiator_max[i] - radiator_min[i] for i in range(3)]
require(radiator_size[0] >= 1.70 and radiator_size[1] >= 0.80,
        f"radiator is not human-scale/upright: bounds {radiator_size}")
require(radiator_size[2] <= 0.35,
        f"radiator is too deep to sit against a wall: bounds {radiator_size}")
brackets = [part for part in MODULE.ASSETS["apartment-radiator"]["parts"]
            if part["name"].startswith("wall-mount-bracket-")]
require(len(brackets) == 2, "radiator must include two visible rear wall-mount brackets")

# The fixtures must remain separate, readable facade objects.
fixtures = []
for asset_id in ("apartment-door-frame", "apartment-mailboxes", "apartment-radiator"):
    pos = placement(asset_id)
    low, high = model_bounds(asset_id)
    fixtures.append((asset_id, pos[0] + low[0], pos[0] + high[0]))
fixtures.sort(key=lambda item: item[1])
for left, right in zip(fixtures, fixtures[1:]):
    gap = right[1] - left[2]
    require(gap >= 1.5,
            f"{left[0]} and {right[0]} overlap or are cluttered (clearance {gap:.2f} m)")

require(MODULE.PLACEMENTS["hotel-polissya-window-bay"]["position"] == [63.0, 0.0, -17.85],
        "Hotel Polissya window bay has drifted away from the hotel body")
require(MODULE.PLACEMENTS["hotel-polissya-facade-detail-pack"]["position"] == [63.0, 0.0, -17.85],
        "Hotel Polissya facade dressing has drifted away from the hotel body")
require(MODULE.PLACEMENTS["city-administration-entrance-grid"]["position"] == [63.0, 0.0, -1.0],
        "City administration entrance has drifted away from its body")

print("Opening block: 9-storey slabs, 4 m+ sidewalk buffers, wall-mounted radiator and separated apartment entrance fixtures: PASS")
