#!/usr/bin/env python3
"""Regression checks for Pripyat tree silhouettes, Yaniv station and Unit 4 visibility."""
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORLD = (ROOT / "app/src/main/assets/game/engine/world/world.js").read_text(encoding="utf-8")
ENGINE = (ROOT / "app/src/main/assets/game/engine/index.js").read_text(encoding="utf-8")


def require(condition, message):
    if not condition:
        raise SystemExit("Vegetation/reactor visibility check failed: " + message)


# Unit 4 is intentionally a distant south-east landmark, not a city-centre prop.
camera = re.search(r"new THREE\.PerspectiveCamera\([^;]*?,\s*([0-9]+)\s*\)", ENGINE)
require(camera is not None, "cannot locate the main perspective camera far plane")
far_plane = float(camera.group(1))
distance = math.hypot(670.0, 740.0)
require(far_plane >= distance + 100.0,
        f"camera far plane {far_plane:.1f} does not cover Unit 4 at {distance:.1f} m with margin")
require("group.position.set(670,0,740)" in WORLD,
        "Unit 4 must remain beyond the south-east playable footprint")
require(WORLD.count("fog:false") >= 7,
        "all distant reactor and NSC materials must bypass exponential scene fog")
require('id:"chernobyl-npp-unit-4"' in WORLD,
        "Unit 4 must be exposed as a map/debug landmark")
require("chernobyl-reactor-4-new-safe-confinement" in WORLD and
        "chernobyl-nsc-transverse-arches" in WORLD,
        "the distant silhouette must retain the NSC shell and transverse ribs")

# Standing trees need trunks and clustered crowns; a single cone/flat billboard is
# not enough to represent the mixed birch, poplar and broadleaf cover in Pripyat.
require("_addTreeCanopies(name,positions,shape=\"broadleaf\")" in WORLD,
        "shared instanced canopy builder is missing")
require("this.lodGroups.push({name,center,radius,levels,current:0})" in WORLD and
        "const clusterCount=lod===0?3:(lod===1?2:1)" in WORLD,
        "tree canopy batches must retain the three distance-based LOD tiers")
require("shape===\"willow\"" in WORLD and "shape===\"poplar\"" in WORLD and "new THREE.SphereGeometry(1,7,5)" in WORLD and
        "new THREE.CylinderGeometry(.12,.22,3.4,5)" in WORLD,
        "tree crowns and trunks must use the optimized low-poly instanced geometry")
require("fairground-trees" in WORLD and "pripyat-birch-and-poplar" in WORLD and "pripyat-poplar" in WORLD and
        "trees(\"woodland-dense-birch\",-250,-245,92,67,61,\"birch\")" in WORLD and
        "trees(\"drainage-reeds-and-willows\",0,335,56,105,48,\"willow\")" in WORLD and
        "trees(\"outer-estate-green-belt\",0,-365,46,116,61,\"poplar\")" in WORLD and
        "village-garden-trees" in WORLD,
        "one or more major tree belts lost their canopy builder")

# The fairground wheel is now loaded as one offline GLTF landmark, not duplicated in world.js.
require("ferris-wheel-rim" not in WORLD and "ferris-wheel-gondolas" not in WORLD,
        "procedural duplicate Ferris wheel must stay removed from the scene script")

# Yaniv station should read as a passenger building, not only a generic depot box.
for marker in ("yaniv-station-ticket-hall-glazing", "yaniv-station-sign-panel",
               "yaniv-station-canopy", "yaniv-station-roof-cornice"):
    require(marker in WORLD, f"missing station landmark detail: {marker}")
require('station.userData.landmark="Yaniv railway station"' in WORLD and
        'id:"yaniv-railway-station"' in WORLD,
        "railway building landmark metadata is missing")

print(f"Vegetation canopy, Yaniv station and Unit 4 visibility contracts: PASS (camera {far_plane:.0f} m, reactor {distance:.1f} m)")
