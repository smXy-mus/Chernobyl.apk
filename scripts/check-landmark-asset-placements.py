#!/usr/bin/env python3
"""Guard the landmark asset placements against known Pripyat scene anchors."""
import importlib.util
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
GENERATOR = ROOT / "scripts/build-original-assets.py"
SPEC = importlib.util.spec_from_file_location("build_original_assets", GENERATOR)
if SPEC is None or SPEC.loader is None:
    raise SystemExit("Cannot load original asset generator")
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

ASSETS = MODULE.ASSETS
PLACEMENTS = MODULE.PLACEMENTS


def require(condition, message):
    if not condition:
        raise SystemExit("Landmark placement check failed: " + message)


def position(asset_id):
    value = PLACEMENTS.get(asset_id, {}).get("position")
    require(isinstance(value, (list, tuple)) and len(value) == 3,
            f"{asset_id}: missing 3D position")
    return tuple(float(v) for v in value)


def near(actual, expected, tolerance=0.2):
    return abs(actual - expected) <= tolerance


def require_position(asset_id, expected, tolerance=0.2):
    actual = position(asset_id)
    require(all(near(a, e, tolerance) for a, e in zip(actual, expected)),
            f"{asset_id}: expected position {expected}, got {actual}")


def require_zone(asset_id, expected):
    actual = ASSETS.get(asset_id, {}).get("zone")
    require(actual == expected, f"{asset_id}: expected {expected}, got {actual}")


# Jupiter's opaque 42 x 20 m shell is centred at (-78, -126).
# Its +Z facade is at z=-116; facade details must sit just outside that face.
require_position("jupiter-factory-window-and-stairwell-pack", (-78.0, 0.0, -116.1))
require_zone("jupiter-factory-window-and-stairwell-pack", "zone-start")
# The external stair is offset to the western end of the same front facade.
require_position("jupiter-factory-external-stair-kit", (-94.0, 0.0, -114.6))
require_zone("jupiter-factory-external-stair-kit", "zone-start")

# The east apartment's east wall is x=49; rotate the local +Z facade onto +X.
balcony_id = "residential-nine-storey-corner-balcony-pack"
require_position(balcony_id, (49.1, 0.0, -61.0))
rotation = PLACEMENTS.get(balcony_id, {}).get("rotation", (0.0, 0.0, 0.0))
require(len(rotation) == 3 and near(float(rotation[1]), math.pi / 2.0, 1e-4),
        f"{balcony_id}: expected a +90 degree Y rotation, got {rotation}")
require_zone(balcony_id, "zone-start")

# Riverport and cafe sit on the east bank immediately beside the channel
# (the channel occupies z≈318..352 and |x| is bounded near 95).
for asset_id in ("riverport-terminal-facade-kit", "cafe-pripyat-riverside-canopy"):
    x, y, z = position(asset_id)
    require(110.0 <= x <= 150.0 and 290.0 <= z <= 315.0,
            f"{asset_id}: not positioned on the river's east bank: {(x, y, z)}")
    require_zone(asset_id, "zone-drainage")

# Rooftop star posts must reach the 16-storey tower roof (top≈43.8 m).
star_y = position("sixteen-storey-rooftop-star-frame")[1]
require(45.8 <= star_y <= 46.2,
        f"rooftop star frame must be mounted near y=46, got {star_y}")

# Public-realm furniture belongs to the Prometheus forecourt, not the hotel block.
require_position("pripyat-central-square-street-furniture-pack", (75.0, 0.0, -31.0))

# Cafe Pripyat must retain its distinctive lakefront architecture, not regress to a box.
cafe_parts = ASSETS["cafe-pripyat-riverside-canopy"]["parts"]
cafe_names = [part["name"] for part in cafe_parts]
cafe_materials = {part["material"] for part in cafe_parts}
require(sum(name.startswith("stained-glass-pane-") for name in cafe_names) == 8,
        "Cafe Pripyat must retain eight colored stained-glass bays")
require(sum(name.startswith("circular-terrace-segment-") for name in cafe_names) == 16,
        "Cafe Pripyat circular terrace must contain 16 segments")
require(sum(name.startswith("wide-lakeside-stair-") for name in cafe_names) == 16,
        "Cafe Pripyat must have a broad stairway toward the dock")
require(sum(name.startswith("view-platform-post-") for name in cafe_names) == 8,
        "Cafe Pripyat rooftop viewing platform is incomplete")
require(all(name in MODULE.MATS for name in cafe_materials),
        "Cafe Pripyat references an undefined material")
terrace_parts = [part for part in cafe_parts if part["name"].startswith("circular-terrace-segment-")]
require(all(abs(float(part.get("rotationY", 0.0))) > 0.1 for part in terrace_parts),
        "Circular terrace segments must use Y-axis orientation")

# Passenger landing, hydrofoil and industrial cargo quay are separate shoreline elements.
require_position("riverport-pier-mooring-kit", (102.0, 0.0, 337.0))
require_position("meteor-hydrofoil-static-display", (82.0, 0.0, 343.0))
require_position("riverport-cargo-gantry-crane", (157.0, 0.0, 329.0))
require_position("riverside-reed-cluster", (118.0, 0.0, 317.0))
for asset_id in ("riverport-pier-mooring-kit", "meteor-hydrofoil-static-display",
                 "riverport-cargo-gantry-crane", "riverside-reed-cluster"):
    require_zone(asset_id, "zone-drainage")
pier_names = [part["name"] for part in ASSETS["riverport-pier-mooring-kit"]["parts"]]
require("pier-deck" in pier_names and "shore-approach-ramp" in pier_names,
        "Passenger pier deck or shore approach ramp is missing")
crane_names = [part["name"] for part in ASSETS["riverport-cargo-gantry-crane"]["parts"]]
require("gantry-crossbeam" in crane_names and "trolley" in crane_names,
        "Cargo quay crane silhouette is incomplete")

print("Landmark asset anchors, Cafe Pripyat geometry, riverfront kit and streaming zones: PASS")
