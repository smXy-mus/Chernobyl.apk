#!/usr/bin/env python3
"""Regression checks for the Yanivsky Zaton cargo-port district."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORLD = (ROOT / "app/src/main/assets/game/engine/world/world.js").read_text(encoding="utf-8")
RUNTIME = __import__("json").loads((ROOT / "assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))


def require(condition, message):
    if not condition:
        raise SystemExit("Cargo-port map check failed: " + message)


markers = (
    'pad("yaniv-cargo-quay-apron",300,330,194,74',
    'road("yaniv-cargo-port-access-road",335,242.5,9,85)',
    'road("yaniv-cargo-yard-entry-road",310,285,50,9)',
    'block("yaniv-cargo-port-gatehouse",349.5,289,6,5,3.2',
    'yaniv-cargo-port-gatehouse',
    'new THREE.BoxGeometry(180,.05,3)',
    'new THREE.BoxGeometry(180,.16,.13)',
    'for(const offset of [-.72,.72])rails.push({x:250,y:.23,z:z+offset})',
    'block("yaniv-cargo-warehouse-west",220,307,28,20,8.2',
    'block("yaniv-cargo-warehouse-east",380,307,28,20,8.2',
    'yaniv-cargo-rail-spur-rails',
    'yaniv-cargo-rail-spur-buffer-stops',
    'yaniv-cargo-dock-hazard-stripes',
    'yaniv-cargo-dock-bumpers',
    'yaniv-cargo-warehouse-drain-grates',
    'yaniv-cargo-rail-crossing-deck-north',
    'cargoCrossing.position.set(335,.025,260)',
    'cargoCrossingNorth.position.set(335,.025,225)',
    'yaniv-cargo-crossing-signal-posts',
    'yaniv-cargo-crossing-signal-heads',
    'yaniv-cargo-crossing-red-lenses',
    'yaniv-cargo-crossing-amber-lenses',
    'yaniv-cargo-crossing-gate-post-collider-',
    'yaniv-cargo-rail-spur-crossing-deck',
    'yaniv-cargo-container-end-doors',
    'yaniv-cargo-container-lock-bars',
    'yaniv-cargo-containers-rust',
    'yaniv-cargo-containers-blue',
    'yaniv-cargo-containers-green',
    'yaniv-cargo-container-corrugation',
    'yaniv-cargo-container-collider-',
    'yaniv-cargo-quay-water',
    'yaniv-cargo-quay-retaining-wall',
    'yaniv-cargo-quay-rubber-fenders',
    'yaniv-cargo-quay-ladder-rails',
    'yaniv-cargo-quay-ladder-rungs',
    'yaniv-cargo-water-basin-collider',
    'yaniv-cargo-yard-fence-side-rails',
    'yaniv-cargo-yard-fence-cross-rails',
    'yaniv-cargo-yard-north-fence-west',
    'yaniv-cargo-yard-north-fence-east',
    'yaniv-cargo-yard-south-fence-west',
    'yaniv-cargo-yard-south-fence-east',
    'yanivsky-zaton-cargo-port',
)
for marker in markers:
    require(marker in WORLD, f"missing cargo-port map feature: {marker}")

cargo = RUNTIME.get("localAssets", {}).get("models/environment/yanivsky-zaton-four-cargo-cranes.gltf", {})
require(cargo.get("zone") == "zone-cargo-port", "four-crane model must remain in its own streaming zone")
require(cargo.get("position") == [300, 0, 350], "cargo crane landmark anchor changed unexpectedly")
zone = next((item for item in RUNTIME.get("zones", []) if item.get("id") == "zone-cargo-port"), None)
require(zone is not None, "cargo-port streaming zone is missing")
require(zone.get("center") == [285, 0, 335] and zone.get("radius", 0) >= 180,
        "cargo-port streaming zone no longer covers the expanded district")

# The weathered concrete PBR triplet must stream with both the school and the new cargo buildings.
concrete_targets = {
    "outer-estate-school-shell",
    "yaniv-cargo-warehouse-west-shell",
    "yaniv-cargo-warehouse-east-shell",
    "yaniv-cargo-port-gatehouse-shell",
}
for suffix in ("color", "normal", "roughness"):
    texture = next((item for item in RUNTIME.get("assets", [])
                    if item.get("id") == f"surface-concrete034-{suffix}"), None)
    require(texture is not None, f"Concrete034 {suffix} map is missing")
    require(texture.get("zone") == "zone-estate" and
            "zone-estate" in texture.get("zones", []) and
            "zone-cargo-port" in texture.get("zones", []),
            f"Concrete034 {suffix} map does not stream to estate and cargo port")
    actual_targets = {texture.get("target")} | set(texture.get("targets", []))
    require(concrete_targets.issubset(actual_targets),
            f"Concrete034 {suffix} map is missing school or cargo building targets")
require('if(!((z===280&&x>=277&&x<=343)||(z===358&&x>=280&&x<=320)))' in WORLD and
        'new THREE.BoxGeometry(.12,.12,8)' in WORLD and 'new THREE.BoxGeometry(8,.12,.12)' in WORLD,
        "cargo yard must preserve both railway and quay gate openings")
require('id:"yaniv-cargo-quay-edge-collider"' in WORLD and 'id:"yaniv-cargo-water-basin-collider"' in WORLD,
        "water-edge collision is missing")

# Rust001 weathering must stream to the cargo gatehouse and exposed yard steel.
rust_targets = {
    "gatehouse-roof-vent",
    "gatehouse-downpipe",
    "gatehouse-canopy-post-0",
    "gatehouse-canopy-post-1",
    "yaniv-cargo-container-lock-bars",
    "yaniv-cargo-crossing-signal-posts",
}
for suffix in ("color", "normal", "roughness"):
    texture = next((item for item in RUNTIME.get("assets", [])
                    if item.get("id") == f"surface-rust001-{suffix}"), None)
    require(texture is not None, f"Rust001 {suffix} map is missing")
    require("zone-cargo-port" in texture.get("zones", []),
            f"Rust001 {suffix} map does not stream to the cargo port")
    actual_targets = {texture.get("target")} | set(texture.get("targets", []))
    require(rust_targets.issubset(actual_targets),
            f"Rust001 {suffix} map is missing cargo steel targets")

print("Yanivsky Zaton cargo-port district layout and streaming anchor: PASS")
