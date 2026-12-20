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
COMPONENTS = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
TYPE_WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT2": 4, "MAT3": 9, "MAT4": 16}


def load_manifest(path):
    source = path.read_text(encoding="utf-8")
    match = re.search(r"window\.ASSET_MANIFEST\s*=\s*(\{.*\});\s*$", source, re.S)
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
    views = doc.get("bufferViews", [])
    for view in views:
        index = int(view.get("buffer", -1))
        start = int(view.get("byteOffset", 0))
        length = int(view.get("byteLength", -1))
        if index < 0 or index >= len(buffers) or start < 0 or length < 0 or start + length > len(buffers[index]):
            raise SystemExit(f"Invalid glTF bufferView range: {path}")
        if int(view.get("byteStride", 4)) % 4:
            raise SystemExit(f"Invalid glTF byteStride alignment: {path}")
    for accessor in doc.get("accessors", []):
        view_index = int(accessor.get("bufferView", -1))
        component = int(accessor.get("componentType", -1))
        width = TYPE_WIDTH.get(accessor.get("type"))
        if view_index < 0 or view_index >= len(views) or int(accessor.get("count", 0)) <= 0:
            raise SystemExit(f"Invalid glTF accessor reference/count: {path}")
        if component not in COMPONENTS or width is None:
            raise SystemExit(f"Invalid glTF accessor component/type: {path}")
        view = views[view_index]
        element_size = COMPONENTS[component] * width
        stride = int(view.get("byteStride", element_size))
        offset = int(accessor.get("byteOffset", 0))
        required = offset + (int(accessor["count"]) - 1) * stride + element_size
        if offset < 0 or stride < element_size or required > int(view["byteLength"]):
            raise SystemExit(f"glTF accessor exceeds its bufferView: {path}")
    meshes = doc.get("meshes", [])
    for mesh in meshes:
        for primitive in mesh.get("primitives", []):
            if not primitive.get("attributes"):
                raise SystemExit(f"glTF primitive has no attributes: {path}")
            refs = list(primitive["attributes"].values())
            if "indices" in primitive:
                refs.append(primitive["indices"])
            if any(int(ref) < 0 or int(ref) >= len(doc.get("accessors", [])) for ref in refs):
                raise SystemExit(f"glTF primitive references an invalid accessor: {path}")
    nodes = doc.get("nodes", [])
    for node in nodes:
        mesh = node.get("mesh")
        if mesh is not None and (int(mesh) < 0 or int(mesh) >= len(meshes)):
            raise SystemExit(f"Invalid glTF node mesh reference: {path}")
        for child in node.get("children", []):
            if int(child) < 0 or int(child) >= len(nodes):
                raise SystemExit(f"Invalid glTF child node reference: {path}")
        collider = node.get("extras", {}).get("collider")
        if collider and (collider.get("type") != "aabb" or len(collider.get("min", [])) != 3 or len(collider.get("max", [])) != 3):
            raise SystemExit(f"Invalid collider extras: {path}")
    for scene in doc.get("scenes", []):
        for node in scene.get("nodes", []):
            if int(node) < 0 or int(node) >= len(nodes):
                raise SystemExit(f"Invalid glTF scene node: {path}")
    return len(nodes)


def main():
    source_runtime = json.loads((ROOT / "assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))
    source_items = source_runtime.get("assets", [])
    local_metadata = source_runtime.get("localAssets", {})
    manifests = [ROOT / "assets/manifest.js", APP / "manifest.js"]
    loaded = [load_manifest(path) for path in manifests]
    if loaded[0] != loaded[1]:
        raise SystemExit("Source and APK-generated manifests differ")
    manifest = loaded[0]
    assets = manifest.get("assets", [])
    ids = [item.get("id") for item in assets]
    if len(ids) != len(set(ids)):
        raise SystemExit("Duplicate asset IDs in generated manifest")
    by_url = {item.get("url"): item for item in assets}
    for item in source_items:
        if item.get("enabled") is False:
            continue
        generated = by_url.get(item.get("url"))
        if not generated:
            raise SystemExit(f"runtime-assets.json entry missing from generated manifest: {item.get('url')}")
        for key in ("id", "type", "format", "size", "checksum", "required"):
            if generated.get(key) != item.get(key):
                raise SystemExit(f"Runtime metadata mismatch for {item.get('url')}: {key}")
    for url, metadata in local_metadata.items():
        generated = by_url.get(url)
        if not generated or not generated.get("bundled"):
            raise SystemExit(f"localAssets entry is not bundled in generated manifest: {url}")
        for key in ("required", "zone", "position", "rotation", "scale"):
            if key in metadata and generated.get(key) != metadata[key]:
                raise SystemExit(f"localAssets metadata mismatch for {url}: {key}")
        for key in ("position", "rotation"):
            if key in metadata:
                value = metadata[key]
                if not isinstance(value, list) or len(value) != 3 or any(not isinstance(v, (int, float)) for v in value):
                    raise SystemExit(f"Invalid {key} transform for {url}")
        if "scale" in metadata:
            value = metadata["scale"]
            values = value if isinstance(value, list) else [value] * 3
            if len(values) != 3 or any(not isinstance(v, (int, float)) or v <= 0 for v in values):
                raise SystemExit(f"Invalid scale transform for {url}")

    bundled = [item for item in assets if item.get("bundled") and item.get("enabled", True)]
    total = sum(int(item.get("size", 0)) for item in bundled)
    if total > LIMIT:
        raise SystemExit(f"Bundled asset budget exceeded: {total} bytes")
    for item in bundled:
        relative = Path(item.get("url", ""))
        if relative.is_absolute() or ".." in relative.parts or not relative.parts or relative.parts[0] not in ("textures", "models", "audio"):
            raise SystemExit(f"Bundled asset URL is not a safe local path: {item.get('url')}")
        path = APP / relative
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
        missing = set(zone.get("assets", [])) - set(ids)
        if missing:
            raise SystemExit(f"Zone {zone['id']} references unknown assets: {sorted(missing)}")
        not_bundled = set(zone.get("assets", [])) - {item["id"] for item in bundled}
        if not_bundled:
            raise SystemExit(f"Zone {zone['id']} references non-bundled/disabled assets: {sorted(not_bundled)}")
    for path in manifests:
        print(f"Validated {path.relative_to(ROOT)}: {len(bundled)} bundled files, {total / 1048576:.3f} MiB / 1024 MiB")
    print("Offline runtime manifest, asset integrity, budget and embedded glTF validation: PASS")


if __name__ == "__main__":
    main()
