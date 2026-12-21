#!/usr/bin/env python3
"""Validate the repeated, human-scale environment placement contract."""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = ROOT / "assets/manifest/runtime-assets.json"
DATA = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
LOCAL = DATA.get("localAssets", {})

EXPECTED = {
    "models/environment/residential-balcony-stack-kit.gltf": 16,
    "models/environment/residential-nine-storey-balcony-grid.gltf": 16,
    "models/environment/residential-nine-storey-corner-balcony-pack.gltf": 4,
    "models/props/pripyat-street-lamp.gltf": 12,
    "models/props/pripyat-bench.gltf": 8,
    "models/environment/park-trash-bin.gltf": 8,
    "models/environment/bus-stop-shelter.gltf": 4,
    "models/environment/soviet-road-sign.gltf": 6,
    "models/environment/street-bollard.gltf": 18,
    "models/environment/woodland-dead-shrub.gltf": 10,
    "models/environment/woodland-stump-cluster.gltf": 8,
    "models/environment/utility-pole.gltf": 6,
    "models/environment/woodland-concrete-culvert.gltf": 3,
    "models/environment/electrical-transformer.gltf": 2,
    "models/environment/industrial-pipe-rack.gltf": 4,
    "models/environment/wooden-pallet.gltf": 8,
    "models/environment/broken-fence-panel.gltf": 6,
    "models/environment/industrial-cable-reel.gltf": 5,
    "models/environment/industrial-drum-stack.gltf": 5,
    "models/environment/industrial-valve-assembly.gltf": 4,
    "models/environment/industrial-damaged-cabinet.gltf": 4,
    "models/environment/industrial-concrete-pipe.gltf": 6,
    "models/environment/industrial-steel-drum.gltf": 11,
    "models/environment/village-fence-gate.gltf": 12,
    "models/environment/village-yard-gate.gltf": 6,
    "models/environment/village-well.gltf": 4,
    "models/environment/village-woodpile.gltf": 6,
    "models/environment/village-wash-tub.gltf": 6,
    "models/environment/village-yard-shed-kit.gltf": 3,
    "models/environment/railway-signal.gltf": 5,
    "models/environment/railway-platform-shelter.gltf": 3,
    "models/environment/railway-platform-bench.gltf": 5,
    "models/environment/railway-crossing-barrier.gltf": 4,
    "models/environment/railway-trackside-cabinet.gltf": 4,
    "models/environment/railway-platform-clock.gltf": 3,
    "models/environment/drainage-grate.gltf": 5,
    "models/environment/drainage-ladder.gltf": 4,
    "models/environment/drainage-concrete-steps.gltf": 4,
    "models/environment/drainage-bank-ladder.gltf": 4,
    "models/environment/riverside-reed-cluster.gltf": 5,
    "models/environment/school-desk.gltf": 6,
    "models/environment/classroom-chair.gltf": 6,
    "models/environment/school-locker.gltf": 5,
    "models/environment/school-blackboard.gltf": 2,
    "models/environment/school-corridor-door.gltf": 3,
    "models/environment/school-wall-radiator.gltf": 3,
    "models/environment/school-coat-hooks.gltf": 3,
    "models/environment/stair-handrail.gltf": 4,
    "models/environment/stairwell-window-frame.gltf": 4,
    "models/environment/apartment-stairwell-bench.gltf": 2,
    "models/environment/apartment-stairwell-mail-slot.gltf": 4,
    "models/environment/apartment-balcony-railing.gltf": 11,
}

def require(condition: bool, message: str) -> None:
    if not condition:
        raise SystemExit("District placement contract failed: " + message)

def finite_vector(value, length: int, label: str) -> None:
    require(isinstance(value, list) and len(value) == length, label + " must be a vector of length " + str(length))
    require(all(isinstance(v, (int, float)) and math.isfinite(v) for v in value), label + " contains a non-finite coordinate")

require(int(DATA.get("version", 0)) >= 58, "runtime manifest version must be at least 53")
for path, expected_count in EXPECTED.items():
    metadata = LOCAL.get(path)
    require(isinstance(metadata, dict), path + " is missing local asset metadata")
    require(metadata.get("batchInstances") is True, path + " must use static GLTF instancing")
    placements = metadata.get("placements")
    require(isinstance(placements, list) and len(placements) == expected_count,
            f"{path} expected {expected_count} placements")
    for index, placement in enumerate(placements):
        require(isinstance(placement, dict), f"{path} placement {index} must be an object")
        finite_vector(placement.get("position"), 3, f"{path} placement {index} position")
        finite_vector(placement.get("rotation", [0, 0, 0]), 3, f"{path} placement {index} rotation")
        if "scale" in placement:
            scale = placement["scale"]
            if isinstance(scale, list):
                finite_vector(scale, 3, f"{path} placement {index} scale")
                require(all(v > 0 for v in scale), f"{path} placement {index} scale must be positive")
            else:
                require(isinstance(scale, (int, float)) and math.isfinite(scale) and scale > 0,
                        f"{path} placement {index} scale must be positive")

total = sum(EXPECTED.values())
require(total == 310, f"expected 310 placements, got {total}")

# The two 30 m residential slabs receive four slightly reduced balcony modules each.
slab_facade = LOCAL["models/environment/residential-balcony-stack-kit.gltf"]["placements"][8:16]
for placement in slab_facade:
    require(placement.get("scale") == [0.98, 0.98, 0.98],
            "30 m residential slab balcony modules must use the measured 0.98 uniform scale")
west_x = [placement["position"][0] for placement in slab_facade[:4]]
east_x = [placement["position"][0] for placement in slab_facade[4:]]
require(min(west_x) - 3.724 >= -79 and max(west_x) + 3.724 <= -49,
        "west residential slab facade modules exceed the 30 m shell")
require(min(east_x) - 3.724 >= 80 and max(east_x) + 3.724 <= 110,
        "east residential slab facade modules exceed the 30 m shell")

# Drainage maintenance props belong on the concrete banks, never in the water channel (z=318..352).
for path in (
    "models/environment/drainage-grate.gltf",
    "models/environment/drainage-ladder.gltf",
    "models/environment/drainage-concrete-steps.gltf",
    "models/environment/drainage-bank-ladder.gltf",
):
    for placement in LOCAL[path]["placements"]:
        z = placement["position"][2]
        require(z in (316, 354), path + " must be positioned on a concrete bank")

# School props must be inside the school shell at z=-410, not on the boulevard.
for path in (
    "models/environment/school-desk.gltf",
    "models/environment/classroom-chair.gltf",
    "models/environment/school-locker.gltf",
    "models/environment/school-blackboard.gltf",
    "models/environment/school-corridor-door.gltf",
    "models/environment/school-wall-radiator.gltf",
    "models/environment/school-coat-hooks.gltf",
):
    for placement in LOCAL[path]["placements"]:
        z = placement["position"][2]
        require(-421 <= z <= -399, path + " has a placement outside the school footprint")

# Stairwell furniture belongs inside the central outer-estate slab at z=-322.
for path in (
    "models/environment/stair-handrail.gltf",
    "models/environment/stairwell-window-frame.gltf",
    "models/environment/apartment-stairwell-bench.gltf",
    "models/environment/apartment-stairwell-mail-slot.gltf",
):
    for placement in LOCAL[path]["placements"]:
        z = placement["position"][2]
        require(-328.5 <= z <= -315.5, path + " has a placement outside the apartment slab")

nine_storey = LOCAL["models/environment/residential-nine-storey-balcony-grid.gltf"]["placements"]
z_counts = {}
for placement in nine_storey:
    z = placement["position"][2]
    z_counts[z] = z_counts.get(z, 0) + 1
require(z_counts == {-52: 4, -55: 4, -98: 4, -100: 4},
        "nine-storey facade panels must cover all four central residential slabs")

# PBR maps must resolve against the authored GLTF material-node aliases.
ASSETS_BY_ID = {asset["id"]: asset for asset in DATA.get("assets", [])}
def texture_targets(asset_id: str) -> set[str]:
    asset = ASSETS_BY_ID.get(asset_id, {})
    scoped = asset.get("targetsByZone", {})
    scoped_targets = {target for values in scoped.values() for target in values}
    return scoped_targets | set(asset.get("targets", [])) | ({asset["target"]} if asset.get("target") else set())

for asset in DATA.get("assets", []):
    if asset.get("type") != "texture" or not asset.get("targetsByZone"):
        continue
    owners = {}
    scoped_targets = []
    for zone_id, targets in asset["targetsByZone"].items():
        for target in targets:
            require(target not in owners or owners[target] == zone_id,
                    f"{asset['id']} assigns {target} to multiple streamed zones")
            owners[target] = zone_id
            scoped_targets.append(target)
    require(set(asset.get("targets", [])) == set(scoped_targets),
            f"{asset['id']} flat target list must match its zone-scoped targets")
    require(set(asset.get("zones", [])) == set(asset["targetsByZone"]),
            f"{asset['id']} must only load in zones that use its targets")
    require(asset.get("target") in set(scoped_targets),
            f"{asset['id']} primary target must belong to a streamed zone")

require({"dirty-concrete", "faded-cream"} <= texture_targets("surface-plaster001-color"),
        "plaster color map must cover the concrete and faded-cream facade materials")
require({"oxidized-steel"} <= texture_targets("surface-rust001-color"),
        "rust color map must cover the oxidized-steel facade material")
require({"concrete"} <= texture_targets("surface-concrete038-color"),
        "concrete color map must cover the tower concrete material")
ground_texture = ASSETS_BY_ID.get("surface-concrete043b-color", {})
require("global" in ground_texture.get("zones", []),
        "Pripyat ground texture must be present in the global zone")
require(ground_texture.get("targetsByZone", {}).get("global") == ["pripyat-ground"] and
        "zone-start" not in ground_texture.get("targetsByZone", {}),
        "Pripyat ground texture must not be tied to a streamed district")

def gltf_node_names(relative_path: str) -> set[str]:
    path = ROOT / "app/src/main/assets" / relative_path
    model = json.loads(path.read_text(encoding="utf-8"))
    return {node.get("name", "") for node in model.get("nodes", [])}

require({"dirty-concrete", "glass-dull", "oxidized-steel"} <=
        gltf_node_names("models/environment/residential-nine-storey-balcony-grid.gltf"),
        "nine-storey facade material aliases changed")
require({"dirty-concrete", "faded-cream", "oxidized-steel"} <=
        gltf_node_names("models/environment/residential-nine-storey-corner-balcony-pack.gltf"),
        "corner facade material aliases changed")
require({"concrete", "dirty-concrete", "glass-dull"} <=
        gltf_node_names("models/environment/sixteen-storey-tower-facade-grid.gltf"),
        "tower facade material aliases changed")

zone_counts = {}
for path, count in EXPECTED.items():
    zone = LOCAL[path].get("zone", "global")
    zone_counts[zone] = zone_counts.get(zone, 0) + count

print(f"District placement contract: PASS — {len(EXPECTED)} GLTF kits, {total} instances")
for zone, count in sorted(zone_counts.items()):
    print(f"  {zone}: {count} placements")
