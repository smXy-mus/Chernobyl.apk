#!/usr/bin/env python3
"""Guard the landmark asset placements against known Pripyat scene anchors."""
import importlib.util
import json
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
require_position("yanivsky-zaton-four-cargo-cranes", (300.0, 0.0, 350.0))
require_position("riverside-reed-cluster", (118.0, 0.0, 317.0))
for asset_id in ("riverport-pier-mooring-kit", "meteor-hydrofoil-static-display",
                 "riverside-reed-cluster"):
    require_zone(asset_id, "zone-drainage")
require_zone("yanivsky-zaton-four-cargo-cranes", "zone-cargo-port")
pier_names = [part["name"] for part in ASSETS["riverport-pier-mooring-kit"]["parts"]]
require("pier-deck" in pier_names and "shore-approach-ramp" in pier_names,
        "Passenger pier deck or shore approach ramp is missing")
crane_parts = ASSETS["yanivsky-zaton-four-cargo-cranes"]["parts"]
crane_names = [part["name"] for part in crane_parts]
require(sum(name.endswith("-pedestal") for name in crane_names) == 4,
        "Yanivsky Zaton must contain four separate pedestal cranes")
require(sum(name.endswith("-lattice-jib") for name in crane_names) == 4,
        "One or more cargo crane lattice jibs are missing")

# The fairground Ferris wheel is a standalone offline landmark model, not a primitive duplicate.
wheel_id = "pripyat-ferris-wheel-landmark-kit"
require_position(wheel_id, (21.0, 0.0, -48.0))
require_zone(wheel_id, "zone-start")
# Runtime metadata drives the streamed GLTF transform; generator placement alone is not enough.
runtime_data_for_wheel = json.loads((ROOT / "assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))
wheel_runtime = runtime_data_for_wheel.get("localAssets", {}).get("models/environment/pripyat-ferris-wheel-landmark-kit.gltf", {})
require(wheel_runtime.get("zone") == "zone-start", "Ferris wheel GLTF is not assigned to the central zone")
require(wheel_runtime.get("position") == [21, 0, -48], "Ferris wheel GLTF runtime position does not match the fairground anchor")
require(wheel_runtime.get("target") == "pripyat-amusement-park", "Ferris wheel GLTF target metadata is missing")
wheel_parts = ASSETS[wheel_id]["parts"]
wheel_names = [part["name"] for part in wheel_parts]
wheel_materials = {part["material"] for part in wheel_parts}
require(sum(name.startswith("outer-rim-segment-") for name in wheel_names) == 16,
        "Ferris wheel outer rim must have 16 segmented steel sections")
require(sum(name.startswith("radial-spoke-") for name in wheel_names) == 16,
        "Ferris wheel radial structure is incomplete")
require(sum(name.startswith("gondola-body-") for name in wheel_names) == 12,
        "Ferris wheel must have twelve passenger gondola bodies")
require(sum(name.startswith("gondola-front-glass-") for name in wheel_names) == 12,
        "Ferris wheel gondola glazing is incomplete")
require(all(name in MODULE.MATS for name in wheel_materials),
        "Ferris wheel references an undefined material")

# The generator's placement zones and the runtime manifest must describe the same
# centres/radii; otherwise the models can pass validation but never stream in-game.
import json
runtime_data = json.loads((ROOT / "assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))
runtime_local_assets = runtime_data.get("localAssets", {})
# Every generated environment GLTF must have runtime metadata matching the exact
# generator transform. This catches stale positions that would otherwise pass
# source-only geometry checks but place the packaged model somewhere else in-game.
for asset_id, spec in ASSETS.items():
    relative = f"models/environment/{asset_id}.gltf"
    metadata = runtime_local_assets.get(relative)
    require(isinstance(metadata, dict),
            f"{asset_id}: missing runtime localAssets metadata for {relative}")
    require(metadata.get("zone") == spec["zone"] and
            metadata.get("target") == spec["target"],
            f"{asset_id}: runtime zone/target differs from generator metadata")
    expected_transform = PLACEMENTS[asset_id]
    for transform_key in ("position", "rotation", "scale"):
        expected = expected_transform.get(transform_key)
        actual = metadata.get(transform_key)
        if expected is None:
            require(actual is None,
                    f"{asset_id}: stale runtime {transform_key} remains after generator transform removal")
            continue
        require(isinstance(actual, (list, tuple)) and len(actual) == len(expected) and
                all(near(float(a), float(e), 1e-4) for a, e in zip(actual, expected)),
                f"{asset_id}: runtime {transform_key} {actual} differs from generator {expected}")

runtime_zones = {item["id"]: item for item in runtime_data.get("zones", [])}
# First-wave props are generated outside ASSETS, but their manifest transforms
# are still applied by the same placement table and must not retain stale values.
for asset_id, expected_transform in PLACEMENTS.items():
    if asset_id in ASSETS:
        continue
    candidates = (
        ROOT / "app/src/main/assets/models/props" / f"{asset_id}.gltf",
        ROOT / "app/src/main/assets/models/environment" / f"{asset_id}.gltf",
        ROOT / "app/src/main/assets/models/polyhaven" / f"{asset_id}.glb",
    )
    model_path = next((path for path in candidates if path.is_file()), None)
    if model_path is None:
        continue
    relative = model_path.relative_to(ROOT / "app/src/main/assets").as_posix()
    metadata = runtime_local_assets.get(relative)
    require(isinstance(metadata, dict),
            f"{asset_id}: missing runtime localAssets metadata for {relative}")
    for transform_key in ("position", "rotation", "scale"):
        expected = expected_transform.get(transform_key)
        actual = metadata.get(transform_key)
        if expected is None:
            require(actual is None,
                    f"{asset_id}: stale runtime {transform_key} remains after generator transform removal")
            continue
        require(isinstance(actual, (list, tuple)) and len(actual) == len(expected) and
                all(near(float(a), float(e), 1e-4) for a, e in zip(actual, expected)),
                f"{asset_id}: runtime {transform_key} {actual} differs from generator {expected}")

for zone_id, (center, radius) in MODULE.ZONE_LAYOUT.items():
    require(zone_id in runtime_zones, f"{zone_id}: missing runtime streaming definition")
    definition = runtime_zones[zone_id]
    require(len(definition.get("center", [])) == 3, f"{zone_id}: invalid runtime center")
    require(near(float(definition["center"][0]), float(center[0]), 1e-4) and
            near(float(definition["center"][2]), float(center[1]), 1e-4),
            f"{zone_id}: generator/runtime streaming centers disagree")
    require(near(float(definition.get("radius", 0)), float(radius), 1e-4),
            f"{zone_id}: generator/runtime streaming radii disagree")

# Roofline details must sit on their actual target shells, not cut across upper floors.
# Values below are part centers; half-height is checked against the shell roof elevation.
def require_roof_part(asset_id, part_name, expected_bottom, tolerance=0.08):
    parts = {part["name"]: part for part in ASSETS[asset_id]["parts"]}
    require(part_name in parts, f"{asset_id}: missing {part_name}")
    part_data = parts[part_name]
    actual_bottom = float(part_data["translation"][1]) - float(part_data["scale"][1]) / 2.0
    require(near(actual_bottom, expected_bottom, tolerance),
            f"{asset_id}/{part_name}: expected bottom at roof y={expected_bottom}, got {actual_bottom}")

require_roof_part("hotel-polissya-facade-detail-pack", "roof-parapet", 16.6)
require_roof_part("energetik-long-facade-extension", "roof-coping", 8.3)
require_roof_part("jupiter-factory-window-and-stairwell-pack", "roof-parapet", 11.16)
require_roof_part("residential-nine-storey-corner-balcony-pack", "roof-parapet", 24.8)

# Avangard's entry kit is a separate, static exterior assembly placed beyond the
# southern edge of the oval; it must not overlap the field or the existing terrace.
stadium_gate = "avangard-stadium-entry-gate-kit"
require(stadium_gate in ASSETS, "Avangard stadium entrance gate asset is missing")
gate_parts = ASSETS[stadium_gate]["parts"]
gate_names = [part["name"] for part in gate_parts]
require("gate-pier-left" in gate_names and "gate-pier-right" in gate_names,
        "Avangard gate is missing its concrete piers")
require(sum(name.startswith("gate-bar-") for name in gate_names) == 17,
        "Avangard gate grille is incomplete")
require("ticket-kiosk-window" in gate_names and "turnstile-post" in gate_names,
        "Avangard entrance kiosk or turnstile is missing")
gate_placement = MODULE.PLACEMENTS[stadium_gate]["position"]
require(gate_placement == [57.0, 0.0, -145.0],
        "Avangard gate placement no longer matches the stadium entrance")
require_zone(stadium_gate, "zone-start")
require(ASSETS[stadium_gate].get("target") == "avangard-stadium",
        "Avangard gate target metadata is incorrect")

# Yanivsky Zaton gatehouse belongs beside the cargo-yard entrance, outside the road lane.
cargo_gatehouse = "yaniv-cargo-port-gatehouse-facade-kit"
require(cargo_gatehouse in ASSETS, "Yanivsky cargo gatehouse facade asset is missing")
gatehouse_parts = {part["name"]: part for part in ASSETS[cargo_gatehouse]["parts"]}
for required_part in ("gatehouse-staff-door", "gatehouse-inspection-window",
                      "gatehouse-canopy", "gatehouse-roof-vent", "gatehouse-downpipe"):
    require(required_part in gatehouse_parts, f"Cargo gatehouse is missing {required_part}")
require(sum(name.startswith("letter-") for name in gatehouse_parts) >= 20,
        "Cargo gatehouse must contain the generated Cyrillic КПП sign glyphs")
sign = gatehouse_parts["gatehouse-sign-panel"]
canopy = gatehouse_parts["gatehouse-canopy"]
require(float(sign["translation"][1]) - float(sign["scale"][1]) / 2.0 >
        float(canopy["translation"][1]) + float(canopy["scale"][1]) / 2.0,
        "Cargo gatehouse sign must sit above the entrance canopy")
require(float(sign["translation"][2]) > 2.70,
        "Cargo gatehouse sign must clear the front edge of the roof slab")
require_zone(cargo_gatehouse, "zone-cargo-port")
require(ASSETS[cargo_gatehouse].get("target") == "yaniv-cargo-port-gatehouse",
        "Cargo gatehouse target metadata is incorrect")
require_position(cargo_gatehouse, (349.5, 0.0, 291.5), tolerance=0.01)

# Schoolyard court must remain beside School No.1 and stream with the estate.
school_court = "school-yard-sports-court-kit"
require(school_court in ASSETS, "School No.1 sports-court dressing is missing")
court_names = [part["name"] for part in ASSETS[school_court]["parts"]]
for required_part in ("court-asphalt-pad", "basketball-backboard", "basketball-hoop-front",
                      "yard-fence-top-rail", "yard-bench-seat", "yard-bin-body"):
    require(required_part in court_names, f"School No.1 court is missing {required_part}")
require(sum(name.startswith("yard-fence-mesh-bar-") for name in court_names) == 40,
        "School No.1 court perimeter mesh is incomplete")
require(sum(name.startswith("yard-fence-side-mesh-") for name in court_names) == 54,
        "School No.1 court side mesh is incomplete")
entry_mesh = [part for part in ASSETS[school_court]["parts"]
              if part["name"].startswith("yard-fence-entry-mesh-")]
require(len(entry_mesh) == 26 and len({round(float(part["translation"][0]), 3) for part in entry_mesh}) == 26,
        "School No.1 court entry mesh bars must be distinct and leave a central gate opening")
require(sum(name.startswith("yard-fence-entry-post-") for name in court_names) == 4,
        "School No.1 court entry gate posts are incomplete")
require_zone(school_court, "zone-estate")
require(ASSETS[school_court].get("target") == "outer-estate-school",
        "Schoolyard court target metadata is incorrect")
require_position(school_court, (31.5, 0.0, -410.0), tolerance=0.01)

# Rural yard shed sits within the first village garden plot without crossing its fence.
village_shed = "village-yard-shed-kit"
require(village_shed in ASSETS, "Village garden shed asset is missing")
shed_names = [part["name"] for part in ASSETS[village_shed]["parts"]]
for required_part in ("shed-floor", "shed-rear-wall", "shed-door", "shed-window-glass",
                      "shed-roof-left", "shed-roof-right", "rain-barrel-body"):
    require(required_part in shed_names, f"Village shed is missing {required_part}")
require_zone(village_shed, "zone-village")
require(ASSETS[village_shed].get("target") == "village-house-0",
        "Village shed must attach to the first village house yard")
require_position(village_shed, (-306.0, 0.0, 202.0), tolerance=0.01)

# Woodland utility hut facade details are anchored to the hut shell and remain in its zone.
woodland_hut = "woodland-utility-hut-facade-kit"
require(woodland_hut in ASSETS, "Woodland utility hut facade kit is missing")
hut_names = [part["name"] for part in ASSETS[woodland_hut]["parts"]]
for required_part in ("hut-service-door", "hut-window-0", "hut-window-1",
                      "hut-window-reveal-top-0", "hut-window-reveal-side-1-1",
                      "hut-roof-vent-left", "hut-downpipe"):
    require(required_part in hut_names, f"Woodland utility hut is missing {required_part}")
require_zone(woodland_hut, "zone-woodland")
require(ASSETS[woodland_hut].get("target") == "woodland-utility-hut",
        "Woodland utility hut target metadata is incorrect")
require_position(woodland_hut, (-278.0, 0.0, -232.0), tolerance=0.01)

# The village shed roof must form a pitched ridge, not an inverted V.
shed_parts = {part["name"]: part for part in ASSETS[village_shed]["parts"]}
require(float(shed_parts["shed-roof-left"]["rotationZ"]) > 0,
        "Village shed left roof slope is inverted")
require(float(shed_parts["shed-roof-right"]["rotationZ"]) < 0,
        "Village shed right roof slope is inverted")
require(near(float(shed_parts["shed-ridge-cap"]["translation"][1]), 3.17, 0.01),
        "Village shed ridge cap no longer meets the roof peak")

# Woodland window trims sit behind the glazing so they cannot occlude it.
hut_parts = {part["name"]: part for part in ASSETS[woodland_hut]["parts"]}
require(float(hut_parts["hut-window-reveal-top-0"]["translation"][2]) <
        float(hut_parts["hut-window-0"]["translation"][2]),
        "Woodland hut window reveal must remain behind the glass")


# The expanded village yard receives a coherent rural prop cluster. Guard both
# the streaming zone and the distinctive geometry so a future generator edit
# cannot silently replace these pieces with empty placeholders.
village_asset_specs = {
    "village-yard-shed-kit": {
        "position": (-306.0, 0.0, 202.0),
        "parts": {"shed-floor", "shed-rear-wall", "shed-door-hinge-0",
                  "shed-door-hinge-2", "shed-latch-plate", "shed-door-handle",
                  "shed-window-sill", "shed-window-mullion-v",
                  "shed-roof-left", "shed-roof-right", "shed-ridge-cap",
                  "shed-roof-seam-0", "shed-roof-seam-10", "rain-gutter",
                  "rain-downpipe-elbow", "rain-barrel-hoop-0",
                  "rain-barrel-hoop-1", "rain-barrel-tap-body"},
    },
    "village-yard-picket-fence-run": {
        "position": (-282.0, 0.0, 226.0),
        "parts": {"fence-post-0", "fence-post-8", "fence-top-rail-0",
                  "fence-bottom-rail-7", "fence-picket-0", "fence-picket-30"},
    },
    "village-outdoor-masonry-stove": {
        "position": (-311.0, 0.0, 197.0),
        "parts": {"masonry-body", "firebox-shadow", "cooktop-slab",
                  "chimney-stack", "chimney-cap"},
    },
    "village-cellar-entry-hatch": {
        "position": (-268.0, 0.0, 202.0),
        "parts": {"left-retaining-cheek", "right-retaining-cheek",
                  "left-hatch-door", "right-hatch-door", "front-step"},
    },
    "village-garden-tool-rack": {
        "position": (-306.0, 0.0, 204.9),
        "parts": {"rack-top-rail", "tool-handle-0", "shovel-blade",
                  "rake-head", "fork-head"},
    },
    "village-roadside-route-board": {
        "position": (-240.0, 0.0, 177.0),
        "parts": {"left-sign-post", "right-sign-post", "sign-backboard",
                  "sign-face", "rain-cap"},
    },
    "village-well": {
        "position": (-270.0, 0.0, 250.0),
        "parts": {"well-base", "well-ring", "winch-crank-arm",
                  "well-bucket-body", "well-coping-stone-0", "canopy-roof-left",
                  "canopy-roof-right", "canopy-ridge-cap"},
    },
    "village-yard-gate": {
        "position": (-313.0, 0.0, 202.0),
        "parts": {"post-left", "gate-left-frame", "gate-hinge-strap-0-0",
                  "gate-centre-latch", "gate-drop-bolt"},
    },
    "village-fence-gate": {
        "position": (-259.0, 0.0, 202.0),
        "parts": {"post-left", "board-0", "cross-brace",
                  "hinge-upper-strap", "gate-latch-pin"},
    },
    "village-woodpile": {
        "position": (-272.0, 0.0, 254.0),
        "parts": {"log-0", "log-8", "top-weather-board",
                  "log-end-grain-0", "support-left"},
    },
    "village-wash-tub": {
        "position": (-235.0, 0.0, 250.0),
        "parts": {"basin", "rim", "handle-left", "washboard-board", "soap-block"},
    },
}
for asset_id, expected in village_asset_specs.items():
    require(asset_id in ASSETS, f"village prop {asset_id} is missing")
    require_zone(asset_id, "zone-village")
    require_position(asset_id, expected["position"], tolerance=0.01)
    parts = ASSETS[asset_id]["parts"]
    part_names = {part["name"] for part in parts}
    missing = expected["parts"] - part_names
    require(not missing, f"{asset_id}: missing geometry parts {sorted(missing)}")
    require(all(part["material"] in MODULE.MATS for part in parts),
            f"{asset_id}: references an undefined material")
    require(len(parts) >= len(expected["parts"]),
            f"{asset_id}: geometry definition is unexpectedly sparse")
    collider = ASSETS[asset_id].get("collider")
    require(isinstance(collider, dict) and set(collider) == {"type", "min", "max"} and collider.get("type") == "aabb" and
            len(collider["min"]) == 3 and len(collider["max"]) == 3 and
            all(float(collider["min"][i]) < float(collider["max"][i]) for i in range(3)),
            f"{asset_id}: missing or invalid collision bounds")
    generated_model = ROOT / "app/src/main/assets/models/environment" / f"{asset_id}.gltf"
    require(generated_model.is_file(), f"{asset_id}: generated GLTF is missing")
    gltf = json.loads(generated_model.read_text(encoding="utf-8"))
    collision_root = next((node for node in gltf.get("nodes", [])
                           if node.get("name") == f"{asset_id}-collision-root"), None)
    require(collision_root is not None, f"{asset_id}: GLTF collision root is missing")
    actual_collider = collision_root.get("extras", {}).get("collider")
    require(actual_collider == collider, f"{asset_id}: GLTF collider differs from placement specification")
    child_indices = collision_root.get("children", [])
    expected_materials = {part["material"] for part in parts}
    expected_child_indices = {
        index for index, node in enumerate(gltf.get("nodes", []))
        if node.get("name") in expected_materials and "mesh" in node
    }
    require(len(expected_child_indices) == len(expected_materials) and
            len(child_indices) == len(expected_child_indices) and
            set(child_indices) == expected_child_indices and
            all(0 <= index < len(gltf.get("nodes", [])) and
                "mesh" in gltf["nodes"][index] for index in child_indices),
            f"{asset_id}: collision root does not parent every distinct material mesh")

    geometry_bounds = []
    for child_index in child_indices:
        mesh_index = gltf["nodes"][child_index]["mesh"]
        require(0 <= mesh_index < len(gltf.get("meshes", [])),
                f"{asset_id}: collision child references a missing mesh")
        for primitive in gltf["meshes"][mesh_index].get("primitives", []):
            accessor_index = primitive.get("attributes", {}).get("POSITION")
            require(isinstance(accessor_index, int) and
                    0 <= accessor_index < len(gltf.get("accessors", [])),
                    f"{asset_id}: mesh has no valid POSITION accessor")
            accessor = gltf["accessors"][accessor_index]
            require(len(accessor.get("min", [])) == 3 and len(accessor.get("max", [])) == 3,
                    f"{asset_id}: POSITION accessor has no 3D bounds")
            geometry_bounds.append((accessor["min"], accessor["max"]))
    require(bool(geometry_bounds), f"{asset_id}: no geometry bounds found")
    for axis in range(3):
        geometry_min = min(float(bounds[0][axis]) for bounds in geometry_bounds)
        geometry_max = max(float(bounds[1][axis]) for bounds in geometry_bounds)
        lower_margin = geometry_min - float(collider["min"][axis])
        upper_margin = float(collider["max"][axis]) - geometry_max
        require(lower_margin >= -0.015 and upper_margin >= -0.015,
                f"{asset_id}: collider does not enclose generated geometry on axis {axis} "
                f"(geometry {geometry_min:.4f}..{geometry_max:.4f}, "
                f"collider {float(collider['min'][axis]):.4f}..{float(collider['max'][axis]):.4f})")
        require(lower_margin <= 0.50 and upper_margin <= 0.50,
                f"{asset_id}: collider is excessively loose on axis {axis}")


# Large static props must block traversal where their full AABB is a safe fit.
# Open shelters and open-frame play equipment are deliberately excluded because a
# single AABB would seal off their walk-through space.
solid_prop_specs = {
    "concrete-road-barrier": {
        "zone": "zone-start", "position": (4.0, 0.0, -24.0),
        "parts": {"barrier-body", "base-foot", "reflector-left", "reflector-right"},
    },
    "industrial-damaged-cabinet": {
        "zone": "zone-industrial", "position": (248.0, 0.0, -254.0),
        "parts": {"cabinet-body", "front-panel", "side-panel", "base", "warning-plate"},
    },
    "industrial-concrete-pipe": {
        "zone": "zone-industrial", "position": (278.0, 0.0, -246.0),
        "parts": {"pipe-shell", "inner-dark", "rim"},
    },
    "school-desk": {
        "zone": "zone-estate", "position": (8.0, 0.0, -362.0),
        "parts": {"desk-top", "leg-front-left", "leg-front-right",
                  "leg-back-left", "leg-back-right", "modesty-panel"},
    },
    "school-locker": {
        "zone": "zone-estate", "position": (14.0, 0.0, -368.0),
        "parts": {"cabinet", "door-left", "door-right", "base"},
    },
    "classroom-chair": {
        "zone": "zone-estate", "position": (17.0, 0.0, -365.0),
        "parts": {"seat", "backrest", "leg-front-left", "leg-front-right",
                  "leg-back-left", "leg-back-right"},
    },
    "school-corridor-door": {
        "zone": "zone-estate", "position": (5.0, 0.0, -372.0),
        "parts": {"door-leaf", "upper-panel", "lower-panel", "handle",
                  "frame-left", "frame-right", "frame-top"},
    },
    "apartment-stairwell-bench": {
        "zone": "zone-estate", "position": (-20.0, 0.0, -366.0),
        "parts": {"seat", "support-left", "support-right", "back"},
    },
    "railway-signal": {
        "zone": "zone-railway", "position": (268.0, 0.0, 234.0),
        "parts": {"mast", "base", "signal-housing", "red-lens", "amber-lens", "green-lens"},
    },
    "railway-platform-bench": {
        "zone": "zone-railway", "position": (252.0, 0.0, 248.0),
        "parts": {"seat", "back", "leg-left", "leg-right", "back-slat-0", "back-slat-1"},
    },
    "railway-trackside-cabinet": {
        "zone": "zone-railway", "position": (258.0, 0.0, 242.0),
        "parts": {"plinth", "cabinet", "door", "handle", "hood"},
    },
    "railway-platform-clock": {
        "zone": "zone-railway", "position": (250.0, 0.0, 252.0),
        "parts": {"post", "clock-case", "clock-face", "base"},
    },
    "broken-fence-panel": {
        "zone": "zone-industrial", "position": (240.0, 0.0, -268.0),
        "parts": {"post-left", "post-right", "top-rail", "middle-rail",
                  "bottom-rail", "vertical-bar-0", "vertical-bar-1",
                  "vertical-bar-2", "vertical-bar-3", "vertical-bar-4"},
    },
    "industrial-steel-drum": {
        "zone": "zone-industrial", "position": (260.0, 0.0, -270.0),
        "parts": {"barrel", "top", "bottom-ring", "top-rim"},
    },
    "drainage-ladder": {
        "zone": "zone-drainage", "position": (18.0, 0.0, 337.0),
        "parts": {"rail-left", "rail-right", "rung-0", "rung-7"},
    },
    "drainage-bank-ladder": {
        "zone": "zone-drainage", "position": (24.0, 0.0, 342.0),
        "parts": {"rail-left", "rail-right", "rung-0", "rung-7",
                  "anchor-left", "anchor-right"},
    },
    "woodland-concrete-culvert": {
        "zone": "zone-woodland", "position": (-244.0, 0.0, -224.0),
        "parts": {"outer-ring", "opening", "top-lip", "base"},
    },
    "meteor-hydrofoil-static-display": {
        "zone": "zone-drainage", "position": (82.0, 0.0, 343.0),
        "parts": {"hydrofoil-hull", "bow-upper", "stern-upper", "deck",
                  "passenger-cabin", "hydrofoil-front-wing", "hydrofoil-rear-wing"},
    },
    "water-pump-unit": {
        "zone": "zone-woodland", "position": (-256.0, 0.0, -246.0),
        "parts": {"concrete-base", "pump-body", "motor-cap", "pipe-left",
                  "pipe-up", "pipe-right", "control-box"},
    },
    "electrical-transformer": {
        "zone": "zone-woodland", "position": (-238.0, 0.0, -256.0),
        "parts": {"plinth", "cabinet", "front-door", "top-cover",
                  "insulator-a", "insulator-b", "insulator-c"},
    },
    "park-trash-bin": {
        "zone": "zone-start", "position": (15.0, 0.0, -9.0),
        "parts": {"bin-body", "bin-rim", "bin-lid", "leg-a", "leg-b", "leg-c", "leg-d"},
    },
    "industrial-cable-reel": {
        "zone": "zone-industrial", "position": (264.0, 0.0, -260.0),
        "parts": {"axle", "left-drum", "right-drum", "wound-cable", "support-left",
                  "support-right", "barrel-rib-0", "barrel-rib-1", "barrel-rib-2",
                  "barrel-rib-3"},
    },
    "street-bollard": {
        "zone": "zone-start", "position": (-15.0, 0.0, -20.0),
        "parts": {"concrete-post", "paint-band", "base"},
    },
    "playground-slide": {
        "zone": "zone-start", "position": (-22.0, 0.0, -18.0),
        "parts": {"left-leg", "right-leg", "platform", "ladder-left",
                  "ladder-right", "slide-chute", "side-rail-left", "side-rail-right"},
    },
    "park-fountain": {
        "zone": "zone-start", "position": (0.0, 0.0, -42.0),
        "parts": {"basin-base", "basin-rim", "inner-bowl", "pedestal", "top-bowl", "finial"},
    },
    "industrial-drum-stack": {
        "zone": "zone-industrial", "position": (274.0, 0.0, -258.0),
        "parts": {"drum-a-body", "drum-a-top", "drum-b-body", "drum-b-top",
                  "drum-c-body", "drum-c-top", "drum-d-body", "drum-d-top"},
    },
    "industrial-valve-assembly": {
        "zone": "zone-industrial", "position": (242.0, 0.0, -238.0),
        "parts": {"pipe-horizontal", "flange-left", "flange-right", "valve-body",
                  "valve-stem", "valve-wheel", "support-left", "support-right"},
    },
    "park-bench-broken": {
        "zone": "zone-start", "position": (5.0, 0.0, -32.0),
        "parts": {"seat-left", "seat-right", "back", "leg-left", "leg-right"},
    },
}
for asset_id, expected in solid_prop_specs.items():
    require(asset_id in ASSETS, f"solid prop {asset_id} is missing")
    require_zone(asset_id, expected["zone"])
    require_position(asset_id, expected["position"], tolerance=0.01)
    parts = ASSETS[asset_id]["parts"]
    part_names = {part["name"] for part in parts}
    missing = expected["parts"] - part_names
    require(not missing, f"{asset_id}: missing geometry parts {sorted(missing)}")
    require(all(part["material"] in MODULE.MATS for part in parts),
            f"{asset_id}: references an undefined material")
    collider = ASSETS[asset_id].get("collider")
    require(isinstance(collider, dict) and collider.get("type") == "aabb" and
            len(collider.get("min", [])) == 3 and len(collider.get("max", [])) == 3 and
            all(float(collider["min"][axis]) < float(collider["max"][axis]) for axis in range(3)),
            f"{asset_id}: missing or invalid AABB collision metadata")
    gltf_path = ROOT / "app/src/main/assets/models/environment" / f"{asset_id}.gltf"
    require(gltf_path.is_file(), f"{asset_id}: generated GLTF is missing")
    gltf = json.loads(gltf_path.read_text(encoding="utf-8"))
    root = next((node for node in gltf.get("nodes", [])
                 if node.get("name") == f"{asset_id}-collision-root"), None)
    require(root is not None, f"{asset_id}: generated GLTF collision root is missing")
    require(root.get("extras", {}).get("collider") == collider,
            f"{asset_id}: generated GLTF collider differs from generator metadata")
    children = root.get("children", [])
    expected_materials = {part["material"] for part in parts}
    expected_children = {
        index for index, node in enumerate(gltf.get("nodes", []))
        if node.get("name") in expected_materials and "mesh" in node
    }
    require(len(expected_children) == len(expected_materials) and
            len(children) == len(expected_children) and
            set(children) == expected_children and
            all(0 <= index < len(gltf.get("nodes", [])) and
                "mesh" in gltf["nodes"][index] for index in children),
            f"{asset_id}: collision root does not parent every distinct material mesh")
    bounds = []
    for child in children:
        mesh_index = gltf["nodes"][child]["mesh"]
        require(0 <= mesh_index < len(gltf.get("meshes", [])),
                f"{asset_id}: collision child references a missing mesh")
        for primitive in gltf["meshes"][mesh_index].get("primitives", []):
            accessor_index = primitive.get("attributes", {}).get("POSITION")
            require(isinstance(accessor_index, int) and
                    0 <= accessor_index < len(gltf.get("accessors", [])),
                    f"{asset_id}: mesh has no valid POSITION accessor")
            accessor = gltf["accessors"][accessor_index]
            require(len(accessor.get("min", [])) == 3 and len(accessor.get("max", [])) == 3,
                    f"{asset_id}: POSITION accessor has no 3D bounds")
            bounds.append((accessor["min"], accessor["max"]))
    require(bool(bounds), f"{asset_id}: no generated mesh bounds found")
    for axis in range(3):
        geometry_min = min(float(bound[0][axis]) for bound in bounds)
        geometry_max = max(float(bound[1][axis]) for bound in bounds)
        lower_margin = geometry_min - float(collider["min"][axis])
        upper_margin = float(collider["max"][axis]) - geometry_max
        require(lower_margin >= -0.001 and upper_margin >= -0.001,
                f"{asset_id}: AABB does not enclose generated mesh bounds on axis {axis} "
                f"({geometry_min:.4f}..{geometry_max:.4f} vs "
                f"{float(collider['min'][axis]):.4f}..{float(collider['max'][axis]):.4f})")
        require(lower_margin <= 0.50 and upper_margin <= 0.50,
                f"{asset_id}: AABB has excessive slack on axis {axis}")

# Detail regression checks for the legacy village props that were repositioned.
well_parts = {part["name"]: part for part in ASSETS["village-well"]["parts"]}
require(near(float(well_parts["canopy-roof-left"]["rotationZ"]), .36, 1e-4) and
        near(float(well_parts["canopy-roof-right"]["rotationZ"]), -.36, 1e-4),
        "village well canopy must retain a symmetrical pitched roof")
require(all(name in well_parts for name in
            ("well-ring-back", "well-ring-left", "well-ring-right", "well-bucket-body",
             "well-bucket-handle", "well-rope", "canopy-ridge-cap")),
        "village well is missing its open ring, bucket, rope or ridge detail")
require(near(float(well_parts["well-bucket-body"]["translation"][1]), .55, .01) and
        near(float(well_parts["winch-axle"]["scale"][0]), 1.65, .01),
        "village well bucket or winch axle has drifted from the shaft")

yard_gate_parts = [part["name"] for part in ASSETS["village-yard-gate"]["parts"]]
fence_gate_parts = [part["name"] for part in ASSETS["village-fence-gate"]["parts"]]
require(sum(name.startswith("gate-hinge-strap-") for name in yard_gate_parts) == 4 and
        "gate-drop-bolt" in yard_gate_parts and "gate-centre-latch" in yard_gate_parts,
        "double-leaf yard gate is missing its hinge or latch hardware")
require({"hinge-upper-strap", "hinge-lower-strap", "gate-latch-loop", "gate-latch-pin"}
        <= set(fence_gate_parts),
        "timber garden gate is missing its hinge or latch detail")
for asset_id in ("village-yard-gate", "village-fence-gate"):
    rotation = PLACEMENTS[asset_id].get("rotation", (0.0, 0.0, 0.0))
    require(len(rotation) == 3 and near(float(rotation[1]), math.pi / 2.0, 1e-4),
            f"{asset_id}: gate must rotate into its garden side-fence opening")

woodpile_parts = ASSETS["village-woodpile"]["parts"]
woodpile_logs = [part for part in woodpile_parts if part["name"].startswith("log-")
                 and not part["name"].startswith("log-end-grain-")]
require(len(woodpile_logs) == 9 and
        all(near(float(part["translation"][0]), 0.0, .001) and
            near(float(part["scale"][0]), 1.15, .001) for part in woodpile_logs),
        "firewood stack must contain nine parallel full-length logs")
require(sum(part["name"].startswith("log-end-grain-") for part in woodpile_parts) == 18,
        "firewood stack must expose both ends of all nine logs")

tub_parts = {part["name"]: part for part in ASSETS["village-wash-tub"]["parts"]}
require(sum(name.startswith("washboard-rib-") for name in tub_parts) == 6 and
        "washboard-board" in tub_parts and "soap-block" in tub_parts,
        "wash tub is missing washboard ribs or soap detail")
require(near(float(tub_parts["washboard-board"]["rotationZ"]), -.22, 1e-4),
        "washboard must retain its leaning angle")

shed_parts = {part["name"]: part for part in ASSETS["village-yard-shed-kit"]["parts"]}
require(sum(name.startswith("shed-door-hinge-") and name.rsplit("-", 1)[-1].isdigit()
                    for name in shed_parts) == 3 and
        "shed-latch-plate" in shed_parts and "shed-door-handle" in shed_parts and
        "shed-door-threshold" in shed_parts,
        "rural shed door is missing its hinge, latch, handle or threshold detail")
require({"shed-window-sill", "shed-window-mullion-v", "shed-window-mullion-h"}
        <= set(shed_parts),
        "rural shed window is missing its sill or cross muntins")
require(shed_parts["shed-roof-left"]["material"] == "oxidized-steel" and
        shed_parts["shed-roof-right"]["material"] == "oxidized-steel" and
        near(float(shed_parts["shed-ridge-cap"]["translation"][1]), 3.17, .01),
        "rural shed roof must have weathered sheet metal and a raised ridge cap")
for seam in (shed_parts[f"shed-roof-seam-{i}"] for i in range(11)):
    x = float(seam["translation"][0])
    expected_y = 2.72 + (1.12-abs(x))*.354 + .12
    require(near(float(seam["translation"][1]), expected_y, .002),
            "rural shed roof seam does not follow the roof pitch")
require("rain-gutter" in shed_parts and "rain-downpipe-elbow" in shed_parts and
        {"rain-barrel-hoop-0", "rain-barrel-hoop-1", "rain-barrel-tap-body",
         "rain-barrel-tap-handle"} <= set(shed_parts),
        "rural shed rainwater system is missing gutter, barrel hoops or tap")
require(near(float(PLACEMENTS["village-garden-tool-rack"]["position"][2]), 204.9, .001),
        "garden tool rack must keep clearance from the shed roof/eaves")

# Check the rural cluster against the actual village layout: the first garden plot
# is centred at (-304, 202), the second at (-268, 202), and the cross-lane is z=170.
# These footprint checks prevent props from landing on fences, the shed, house walls,
# or the paved lane even when their centre coordinates remain in the streaming zone.
def footprint(asset_id, half_x, half_z):
    x, _, z = position(asset_id)
    return (x-half_x, x+half_x, z-half_z, z+half_z)

def disjoint(a, b, label):
    require(a[1] <= b[0] or b[1] <= a[0] or a[3] <= b[2] or b[3] <= a[2],
            label)

stove_fp = footprint("village-outdoor-masonry-stove", 1.03, 0.68)
shed_fp = footprint("village-yard-shed-kit", 3.20, 2.26)
disjoint(stove_fp, shed_fp, "outdoor stove overlaps the existing garden shed")
rack_fp = footprint("village-garden-tool-rack", 1.12, .18)
disjoint(rack_fp, shed_fp, "garden tool rack intersects the shed footprint")
first_plot = (-313.0, -295.0, 193.5, 210.5)
second_plot = (-277.0, -259.0, 193.5, 210.5)
for asset_id, expected_plot, half_x, half_z in (
    ("village-outdoor-masonry-stove", first_plot, 1.03, .68),
    ("village-garden-tool-rack", first_plot, 1.10, .18),
    ("village-cellar-entry-hatch", second_plot, 1.33, 1.50),
):
    fp = footprint(asset_id, half_x, half_z)
    require(fp[0] >= expected_plot[0] and fp[1] <= expected_plot[1] and
            fp[2] >= expected_plot[2] and fp[3] <= expected_plot[3],
            f"{asset_id}: footprint crosses its garden plot boundary")
# The roadside board is placed south of the east-west cross-lane, outside its 5 m width.
board_fp = footprint("village-roadside-route-board", 1.28, .18)
require(board_fp[2] > 172.5 and -247.0 <= position("village-roadside-route-board")[0] <= -233.0,
        "route board is not safely beside the village cross-lane")
board_rotation = PLACEMENTS["village-roadside-route-board"].get("rotation", (0,0,0))
require(near(float(board_rotation[1]), math.pi, 1e-4),
        "route board must face back toward the cross-lane")
# The long picket run remains in the open gap between the first and second garden rows.
fence_fp = footprint("village-yard-picket-fence-run", 8.0, .08)
require(fence_fp[2] > 210.5 and fence_fp[3] < 241.5,
        "picket fence run intrudes into a fenced garden or house row")

# Existing village props had previously been placed across the centre of the
# 6 m main lane. Keep every prop outside that road and inside its intended garden.
main_lane = (-253.0, -247.0, 162.5, 307.5)
village_footprints = {
    "village-well": footprint("village-well", 1.32, .98),
    "village-yard-gate": footprint("village-yard-gate", 1.85, .20),
    "village-fence-gate": footprint("village-fence-gate", 1.34, .20),
    "village-woodpile": footprint("village-woodpile", .70, .42),
    "village-wash-tub": footprint("village-wash-tub", 1.02, .43),
}
for asset_id, fp in village_footprints.items():
    disjoint(fp, main_lane, f"{asset_id}: footprint intrudes into the village main lane")
for asset_id, plot in (
    ("village-well", (-277.0, -259.0, 241.5, 258.5)),
    ("village-woodpile", (-277.0, -259.0, 241.5, 258.5)),
    ("village-wash-tub", (-241.0, -223.0, 241.5, 258.5)),
):
    fp = village_footprints[asset_id]
    require(fp[0] >= plot[0] and fp[1] <= plot[1] and
            fp[2] >= plot[2] and fp[3] <= plot[3],
            f"{asset_id}: detailed footprint crosses its intended garden fence")
disjoint(village_footprints["village-well"], village_footprints["village-woodpile"],
         "village well and firewood stack overlap")
disjoint(village_footprints["village-yard-gate"], village_footprints["village-fence-gate"],
         "two separate village gates overlap")
# Both gates sit across the side boundaries of two real garden plots.
# Their local X axes rotate onto world Z; the AABB thickness straddles the
# fence line while the gate leaves occupy only the existing fence span.
for asset_id, plot, boundary_x, half_z in (
    ("village-yard-gate", (-313.0, -295.0, 193.5, 210.5), -313.0, 1.85),
    ("village-fence-gate", (-277.0, -259.0, 193.5, 210.5), -259.0, 1.34),
):
    x, _, z = position(asset_id)
    require(near(x, boundary_x, .01) and
            z-half_z >= plot[2] and z+half_z <= plot[3],
            f"{asset_id}: rotated gate does not fit its garden side-fence opening")


require_position("plastic_monobloc_chair_01", (-255.0, 0.0, 238.0), .01)
require_position("plastic_crate_01", (-244.0, 0.0, 242.0), .01)

require_position("industrial-damaged-cabinet", (256.0, 0.0, -254.0), .01)
cabinet_collider = ASSETS["industrial-damaged-cabinet"]["collider"]
cabinet_position = position("industrial-damaged-cabinet")
require(cabinet_position[0] + float(cabinet_collider["min"][0]) > 254.0,
        "industrial damaged cabinet collider still intrudes into the 8 m yard road")

# Validate every generator-declared AABB collider, not only the village subset.
# This keeps all generated collision roots and their baked geometry in sync.
for asset_id, spec in ASSETS.items():
    collider = spec.get("collider")
    if collider is None:
        continue
    require(isinstance(collider, dict) and collider.get("type") == "aabb" and
            len(collider.get("min", [])) == 3 and len(collider.get("max", [])) == 3 and
            all(float(collider["min"][axis]) < float(collider["max"][axis]) for axis in range(3)),
            f"{asset_id}: invalid generated AABB collider definition")
    gltf_path = ROOT / "app/src/main/assets/models/environment" / f"{asset_id}.gltf"
    require(gltf_path.is_file(), f"{asset_id}: collider model file is missing")
    gltf = json.loads(gltf_path.read_text(encoding="utf-8"))
    root = next((node for node in gltf.get("nodes", [])
                 if node.get("name") == f"{asset_id}-collision-root"), None)
    require(root is not None, f"{asset_id}: collision root is missing from generated GLTF")
    require(root.get("extras", {}).get("collider") == collider,
            f"{asset_id}: generated GLTF collider differs from ASSETS")
    children = root.get("children", [])
    materials = {part["material"] for part in spec["parts"]}
    expected_children = {
        index for index, node in enumerate(gltf.get("nodes", []))
        if node.get("name") in materials and "mesh" in node
    }
    require(len(expected_children) == len(materials) and
            set(children) == expected_children,
            f"{asset_id}: collision root does not parent every merged material mesh")
    geometry_bounds = []
    for child_index in children:
        mesh_index = gltf["nodes"][child_index]["mesh"]
        require(0 <= mesh_index < len(gltf.get("meshes", [])),
                f"{asset_id}: collision child references an invalid mesh")
        for primitive in gltf["meshes"][mesh_index].get("primitives", []):
            accessor_index = primitive.get("attributes", {}).get("POSITION")
            require(isinstance(accessor_index, int) and
                    0 <= accessor_index < len(gltf.get("accessors", [])),
                    f"{asset_id}: collision mesh lacks POSITION bounds")
            accessor = gltf["accessors"][accessor_index]
            require(len(accessor.get("min", [])) == 3 and len(accessor.get("max", [])) == 3,
                    f"{asset_id}: collision mesh has malformed POSITION bounds")
            geometry_bounds.append((accessor["min"], accessor["max"]))
    require(bool(geometry_bounds), f"{asset_id}: collider has no mesh geometry")
    for axis in range(3):
        geometry_min = min(float(bounds[0][axis]) for bounds in geometry_bounds)
        geometry_max = max(float(bounds[1][axis]) for bounds in geometry_bounds)
        require(float(collider["min"][axis]) <= geometry_min + .015 and
                float(collider["max"][axis]) >= geometry_max - .015,
                f"{asset_id}: AABB does not enclose generated geometry on axis {axis}")

print("Landmark and rural village asset anchors, geometry, materials and streaming zones: PASS")
