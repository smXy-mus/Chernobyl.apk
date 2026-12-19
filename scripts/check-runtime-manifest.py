#!/usr/bin/env python3
"""Validate generated offline asset manifests and embedded glTF 2.0 payloads."""
import base64
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "app/src/main/assets"
LIMIT = 1024 * 1024 * 1024


def load_manifest(path):
    source = path.read_text(encoding="utf-8")
    match = re.search(r"window\\.ASSET_MANIFEST\\s*=\\s*(\\{.*\\});\\s*$", source, re.S)
    if not match:
        raise SystemExit(f"Generated manifest assignment not found: {path}")
    return json.loads(match.group(1))


def validate_gltf(path):
    doc = json.loads(path.read_text(encoding="utf-8"))
    if doc.get("asset", {}).get("version") != "2.0":
        raise SystemExit(f"Not glTF 2.0: {path}")
    buffers = []
    for buffer in doc.get("buffers", []):
        uri = buffer.get("uri", "")
        if not uri.startswith("data:") or ";base64," not in uri:
            raise SystemExit(f"External or unsupported glTF buffer URI in {path}")
        payload = base64.b64decode(uri.split(",", 1)[1], validate=True)
        if len(payload) != int(buffer.get("byteLength", -1)):
            raise SystemExit(f"glTF buffer byteLength mismatch: {path}")
        buffers.append(payload)
    for view in doc.get("bufferViews", []):
        index = int(view.get("buffer", -1))
        start = int(view.get("byteOffset", 0))
        length = int(view.get("byteLength", -1))
        if index < 0 or index >= len(buffers) or start < 0 or length < 0 or start + length > len(buffers[index]):
            raise SystemExit(f"Invalid glTF bufferView range: {path}")
    for accessor in doc.get("accessors", []):
        view = int(accessor.get("bufferView", -1))
        if view < 0 or view >= len(doc.get("bufferViews", [])) or int(accessor.get("count", 0)) <= 0:
            raise SystemExit(f"Invalid glTF accessor: {path}")
    meshes = doc.get("meshes", [])
    for node in doc.get("nodes", []):
        mesh = node.get("mesh")
        if mesh is not None and (int(mesh) < 0 or int(mesh) >= len(meshes)):
            raise SystemExit(f"Invalid glTF node mesh reference: {path}")
        collider = node.get("extras", {}).get("collider")
        if collider:
            if collider.get("type") != "aabb" or len(collider.get("min", [])) != 3 or len(collider.get("max", [])) != 3:
                raise SystemExit(f"Invalid collider extras: {path}")
    for scene in doc.get("scenes", []):
        for node in scene.get("nodes", []):
            if int(node) < 0 or int(node) >= len(doc.get("nodes", [])):
                raise SystemExit(f"Invalid glTF scene node: {path}")
    return len(doc.get("nodes", []))


def main():
    manifests = [ROOT / "assets/manifest.js", APP / "manifest.js"]
    for manifest_path in manifests:
        manifest = load_manifest(manifest_path)
        assets = manifest.get("assets", [])
        bundled = [item for item in assets if item.get("bundled") and item.get("enabled", True)]
        total = sum(int(item.get("size", 0)) for item in bundled)
        if total > LIMIT:
            raise SystemExit(f"Bundled asset budget exceeded: {total} bytes")
        ids = {item["id"] for item in assets}
        for item in bundled:
            path = APP / item["url"]
            if not path.is_file():
                raise SystemExit(f"Bundled asset missing: {path}")
            if path.stat().st_size != int(item["size"]):
                raise SystemExit(f"Bundled asset size mismatch: {path}")
            digest = hashlib.sha256(path.read_bytes()).hexdigest()
            if digest != item["checksum"].lower():
                raise SystemExit(f"Bundled asset SHA-256 mismatch: {path}")
            if item.get("format") == "gltf":
                node_count = validate_gltf(path)
                print(f"Validated glTF: {item['id']} ({node_count} nodes)")
        zone_ids = set()
        for zone in manifest.get("zones", []):
            if not isinstance(zone, dict) or not zone.get("id") or zone["id"] in zone_ids:
                raise SystemExit("Zone manifest must contain unique {id, assets} objects")
            zone_ids.add(zone["id"])
            missing = set(zone.get("assets", [])) - ids
            if missing:
                raise SystemExit(f"Zone {zone['id']} references unknown assets: {sorted(missing)}")
        print(f"Validated {manifest_path.relative_to(ROOT)}: {len(bundled)} bundled files, {total / 1048576:.3f} MiB / 1024 MiB")
    print("Offline runtime manifest and embedded glTF validation: PASS")


if __name__ == "__main__":
    main()
