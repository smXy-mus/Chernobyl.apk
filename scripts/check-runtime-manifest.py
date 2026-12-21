#!/usr/bin/env python3
"""Validate generated offline asset manifests and embedded glTF 2.0 payloads."""
import base64
import hashlib
import json
import math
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


def gltf_complexity(path):
    """Return geometry complexity from accessor metadata without decoding vertex buffers."""
    document = json.loads(path.read_text(encoding="utf-8"))
    accessors = document.get("accessors", [])
    vertex_count = 0
    triangle_count = 0
    material_slots = set()
    primitive_count = 0
    for mesh in document.get("meshes", []):
        for primitive in mesh.get("primitives", []):
            primitive_count += 1
            position_index = primitive.get("attributes", {}).get("POSITION")
            if position_index is not None and 0 <= int(position_index) < len(accessors):
                vertex_count += int(accessors[int(position_index)].get("count", 0))
            mode = int(primitive.get("mode", 4))
            if mode in (4, 5, 6):
                index = primitive.get("indices")
                count = (int(accessors[int(index)].get("count", 0))
                         if index is not None and 0 <= int(index) < len(accessors)
                         else int(accessors[int(position_index)].get("count", 0))
                         if position_index is not None else 0)
                triangle_count += count // 3 if mode == 4 else max(0, count - 2)
            material = primitive.get("material")
            if material is not None:
                material_slots.add(int(material))
    return {
        "vertices": vertex_count,
        "triangles": triangle_count,
        "materials": len(material_slots),
        "primitives": primitive_count,
    }


def generated_model_zone_extent(path, position, rotation, scale, zone_center):
    """Measure the farthest generated mesh corner from its streaming-zone centre."""
    document = json.loads(path.read_text(encoding="utf-8"))
    if "CHERNOBYL_FP merged environment asset generator" not in document.get("asset", {}).get("generator", ""):
        return None
    accessors = document.get("accessors", [])
    scale_values = scale if isinstance(scale, list) else [scale, scale, scale]
    rotation = rotation if isinstance(rotation, list) else [0.0, 0.0, 0.0]
    if len(scale_values) != 3 or len(rotation) != 3:
        raise SystemExit(f"Invalid generated model transform: {path}")
    sx, sy, sz = (float(value) for value in scale_values)
    rx, ry, rz = (float(value) for value in rotation)
    cx, sxr = math.cos(rx), math.sin(rx)
    cy, syr = math.cos(ry), math.sin(ry)
    cz, szr = math.cos(rz), math.sin(rz)
    max_distance = 0.0
    found_bounds = False
    for mesh in document.get("meshes", []):
        for primitive in mesh.get("primitives", []):
            index = primitive.get("attributes", {}).get("POSITION")
            if index is None:
                continue
            accessor = accessors[int(index)]
            minimum, maximum = accessor.get("min"), accessor.get("max")
            if not isinstance(minimum, list) or not isinstance(maximum, list):
                raise SystemExit(f"Generated model POSITION accessor lacks bounds: {path}")
            found_bounds = True
            for x in (float(minimum[0]), float(maximum[0])):
                for y in (float(minimum[1]), float(maximum[1])):
                    for z in (float(minimum[2]), float(maximum[2])):
                        x, y, z = x * sx, y * sy, z * sz
                        # Three.js Euler XYZ rotation, matching Object3D.rotation.
                        world_x = cy * cz * x + (cx * szr * -1 + sxr * syr * cz) * y + (sxr * szr + cx * syr * cz) * z
                        world_y = cy * szr * x + (cx * cz + sxr * syr * szr) * y + (-sxr * cz + cx * syr * szr) * z
                        world_z = -syr * x + sxr * cy * y + cx * cy * z
                        dx = float(position[0]) + world_x - float(zone_center[0])
                        dz = float(position[2]) + world_z - float(zone_center[2])
                        max_distance = max(max_distance, math.hypot(dx, dz))
    if not found_bounds:
        raise SystemExit(f"Generated model contains no bounded POSITION geometry: {path}")
    return max_distance


def validate_glb(path):
    """Validate a self-contained glTF 2.0 binary container."""
    payload = path.read_bytes()
    if len(payload) < 20 or payload[:4] != b"glTF":
        raise SystemExit(f"Invalid GLB magic/header: {path}")
    version = int.from_bytes(payload[4:8], "little")
    declared_length = int.from_bytes(payload[8:12], "little")
    if version != 2 or declared_length != len(payload):
        raise SystemExit(f"Invalid GLB version/declared length: {path}")
    offset = 12
    document = None
    binary_length = 0
    while offset < len(payload):
        if offset + 8 > len(payload):
            raise SystemExit(f"Truncated GLB chunk header: {path}")
        chunk_length = int.from_bytes(payload[offset:offset+4], "little")
        chunk_type = int.from_bytes(payload[offset+4:offset+8], "little")
        start = offset + 8
        end = start + chunk_length
        if end > len(payload):
            raise SystemExit(f"GLB chunk exceeds container length: {path}")
        chunk = payload[start:end]
        if chunk_type == 0x4E4F534A:
            if document is not None:
                raise SystemExit(f"GLB contains multiple JSON chunks: {path}")
            try:
                document = json.loads(chunk.rstrip(b"\x00 \t\r\n").decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError) as error:
                raise SystemExit(f"Invalid GLB JSON chunk in {path}: {error}")
        elif chunk_type == 0x004E4942:
            binary_length = max(binary_length, chunk_length)
        offset = end
    if offset != len(payload) or not isinstance(document, dict):
        raise SystemExit(f"GLB JSON chunk is missing or malformed: {path}")
    if document.get("asset", {}).get("version") != "2.0":
        raise SystemExit(f"GLB is not glTF 2.0: {path}")
    buffers = document.get("buffers", [])
    for buffer in buffers:
        uri = buffer.get("uri")
        if uri and not uri.startswith("data:"):
            raise SystemExit(f"GLB references an external buffer URI: {path}")
        if not uri and int(buffer.get("byteLength", 0)) > binary_length:
            raise SystemExit(f"GLB buffer exceeds embedded BIN chunk: {path}")
    views = document.get("bufferViews", [])
    for view in views:
        buffer_index = int(view.get("buffer", 0))
        if buffer_index < 0 or buffer_index >= max(1, len(buffers)):
            raise SystemExit(f"GLB bufferView references an invalid buffer: {path}")
        start = int(view.get("byteOffset", 0))
        end = start + int(view.get("byteLength", -1))
        if start < 0 or end < start:
            raise SystemExit(f"Invalid GLB bufferView range: {path}")
        if buffers and not buffers[buffer_index].get("uri") and end > binary_length:
            raise SystemExit(f"GLB bufferView exceeds embedded BIN chunk: {path}")
    for image in document.get("images", []):
        uri = image.get("uri")
        if uri and not uri.startswith("data:"):
            raise SystemExit(f"GLB references an external image URI: {path}")
        if not uri and "bufferView" not in image:
            raise SystemExit(f"GLB image has no embedded source: {path}")
        if "bufferView" in image and not (0 <= int(image["bufferView"]) < len(views)):
            raise SystemExit(f"GLB image references an invalid bufferView: {path}")
    nodes = document.get("nodes", [])
    meshes = document.get("meshes", [])
    for node in nodes:
        mesh = node.get("mesh")
        if mesh is not None and not (0 <= int(mesh) < len(meshes)):
            raise SystemExit(f"GLB node references an invalid mesh: {path}")
    for scene in document.get("scenes", []):
        for node in scene.get("nodes", []):
            if not (0 <= int(node) < len(nodes)):
                raise SystemExit(f"GLB scene references an invalid node: {path}")
    return len(nodes)


def main():
    source_runtime = json.loads((ROOT / "assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))
    source_items = source_runtime.get("assets", [])
    generated_extent_checks = 0
    widest_zone_extent = (0.0, None)
    local_metadata = source_runtime.get("localAssets", {})
    for url, metadata in local_metadata.items():
        for key in ("license", "author", "source"):
            if not isinstance(metadata.get(key), str) or not metadata[key].strip():
                raise SystemExit(f"Local asset is missing provenance metadata ({key}): {url}")

    source_manifest = json.loads((ROOT / "assets/manifest/asset-sources.json").read_text(encoding="utf-8"))
    source_records = source_manifest.get("assets", [])
    source_ids = [item.get("id") for item in source_records]
    if len(source_ids) != len(set(source_ids)):
        raise SystemExit("Duplicate source IDs in asset-sources.json")
    for item in source_records:
        for key in ("id", "url", "type", "format", "size", "license", "author", "attribution"):
            if not item.get(key):
                raise SystemExit(f"Source asset record is missing {key}: {item.get('id')}")
        if not str(item["url"]).startswith(("https://", "http://")) or int(item["size"]) <= 0:
            raise SystemExit(f"Source asset URL/size is invalid: {item['id']}")
        if item.get("sourceDownloaded"):
            if item.get("sizeEstimated") or not re.fullmatch(r"[a-fA-F0-9]{64}", str(item.get("checksum", ""))):
                raise SystemExit(f"Downloaded source lacks measured size or SHA-256: {item['id']}")
        elif not item.get("sizeEstimated") or not item.get("note"):
            raise SystemExit(f"Unverified source candidate must be explicitly marked estimated: {item['id']}")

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
    zone_definitions = {
        item.get("id"): item for item in manifest.get("zones", [])
        if isinstance(item, dict) and item.get("id")
    }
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
        if url.lower().endswith((".gltf", ".glb")):
            zone_id = metadata.get("zone")
            position = metadata.get("position")
            zone = zone_definitions.get(zone_id)
            if not zone or not isinstance(position, list) or len(position) != 3:
                raise SystemExit(f"Bundled model lacks a valid streaming zone or position: {url}")
            center = zone.get("center")
            if not isinstance(center, list) or len(center) != 3:
                raise SystemExit(f"Streaming zone has no valid center: {zone_id}")
            radius = max(40.0, float(zone.get("radius") or 185.0))
            distance = math.hypot(float(position[0]) - float(center[0]),
                                  float(position[2]) - float(center[2]))
            if distance > radius:
                raise SystemExit(
                    f"Model is outside its streaming zone ({distance:.1f}m > {radius:.1f}m): {url} [{zone_id}]"
                )
            if url.lower().endswith(".gltf"):
                extent = generated_model_zone_extent(
                    APP / url, position, metadata.get("rotation", [0.0, 0.0, 0.0]),
                    metadata.get("scale", 1.0), center
                )
                if extent is not None:
                    generated_extent_checks += 1
                    if extent > widest_zone_extent[0]:
                        widest_zone_extent = (extent, url)
                    if extent > radius + 0.25:
                        raise SystemExit(
                            f"Generated model geometry crosses its streaming-zone radius "
                            f"({extent:.1f}m > {radius:.1f}m): {url} [{zone_id}]"
                        )
        if "scale" in metadata:
            value = metadata["scale"]
            values = value if isinstance(value, list) else [value] * 3
            if len(values) != 3 or any(not isinstance(v, (int, float)) or v <= 0 for v in values):
                raise SystemExit(f"Invalid scale transform for {url}")

    if generated_extent_checks:
        print(f"Generated model footprint audit: {generated_extent_checks} models checked; "
              f"farthest geometry edge {widest_zone_extent[0]:.1f}m "
              f"({widest_zone_extent[1]}) from its zone centre")

    bundled = [item for item in assets if item.get("bundled") and item.get("enabled", True)]
    total = sum(int(item.get("size", 0)) for item in bundled)
    model_complexity = []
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
            if item.get("type") == "model":
                stats = gltf_complexity(path)
                model_complexity.append((item["id"], stats))
        elif item.get("format") == "glb":
            node_count = validate_glb(path)
            print(f"Validated GLB: {item['id']} ({node_count} nodes; embedded resources only)")
    model_stats_by_id = {
        asset_id: stats for asset_id, stats in model_complexity
    }
    if model_complexity:
        total_vertices = sum(stats["vertices"] for _, stats in model_complexity)
        total_triangles = sum(stats["triangles"] for _, stats in model_complexity)
        total_materials = sum(stats["materials"] for _, stats in model_complexity)
        print(f"Model geometry audit: {len(model_complexity)} glTF models, "
              f"{total_vertices:,} vertices, {total_triangles:,} triangles, "
              f"{total_materials:,} material slots (sum across files)")
        for asset_id, stats in sorted(model_complexity,
                                      key=lambda item: item[1]["triangles"],
                                      reverse=True)[:8]:
            print(f"  Complexity: {asset_id}: {stats['triangles']:,} triangles, "
                  f"{stats['vertices']:,} vertices, {stats['materials']} materials, "
                  f"{stats['primitives']} primitives")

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
    # Zone streaming may keep several nearby districts resident at once. Keep the
    # unique bundled payload for any spatially overlapping set below a conservative
    # budget, leaving headroom under AssetRuntime's 160 MiB decoded-resource ceiling.
    STREAMING_BUNDLE_BUDGET = 112 * 1024 * 1024
    bundled_by_id = {item["id"]: item for item in bundled}
    zone_defs = [zone for zone in manifest.get("zones", [])
                 if isinstance(zone, dict) and isinstance(zone.get("center"), list)
                 and len(zone["center"]) == 3]
    global_ids = set()
    for zone in manifest.get("zones", []):
        if isinstance(zone, dict) and zone.get("id") == "global":
            global_ids.update(zone.get("assets", []))
    if zone_defs:
        min_x = min(float(z["center"][0]) - max(40.0, float(z.get("radius") or 185.0)) for z in zone_defs)
        max_x = max(float(z["center"][0]) + max(40.0, float(z.get("radius") or 185.0)) for z in zone_defs)
        min_z = min(float(z["center"][2]) - max(40.0, float(z.get("radius") or 185.0)) for z in zone_defs)
        max_z = max(float(z["center"][2]) + max(40.0, float(z.get("radius") or 185.0)) for z in zone_defs)
        worst_bytes, worst_point, worst_zones = 0, None, []
        worst_triangles, triangle_point, triangle_zones = 0, None, []
        step = 5.0
        x = min_x
        while x <= max_x:
            z_value = min_z
            while z_value <= max_z:
                active = []
                active_ids = set(global_ids)
                for zone in zone_defs:
                    radius = max(40.0, float(zone.get("radius") or 185.0))
                    dx = x - float(zone["center"][0])
                    dz = z_value - float(zone["center"][2])
                    if dx * dx + dz * dz <= radius * radius:
                        active.append(zone["id"])
                        active_ids.update(zone.get("assets", []))
                resident_bytes = sum(int(bundled_by_id[item].get("size", 0))
                                     for item in active_ids if item in bundled_by_id)
                if resident_bytes > worst_bytes:
                    worst_bytes, worst_point, worst_zones = resident_bytes, (x, z_value), active
                resident_triangles = sum(
                    model_stats_by_id[item]["triangles"]
                    for item in active_ids if item in model_stats_by_id
                )
                if resident_triangles > worst_triangles:
                    worst_triangles, triangle_point, triangle_zones = (
                        resident_triangles, (x, z_value), active
                    )
                z_value += step
            x += step
        if worst_bytes > STREAMING_BUNDLE_BUDGET:
            raise SystemExit(
                f"Overlapping streaming zones need {worst_bytes / 1048576:.1f} MiB "
                f"at {worst_point} ({', '.join(worst_zones)}), above the "
                f"{STREAMING_BUNDLE_BUDGET / 1048576:.0f} MiB resident bundle budget"
            )
        print(f"Peak overlapping-zone bundle: {worst_bytes / 1048576:.2f} MiB "
              f"at {worst_point} ({', '.join(worst_zones)}); "
              f"budget {STREAMING_BUNDLE_BUDGET / 1048576:.0f} MiB")
        print(f"Peak resident model geometry: {worst_triangles:,} triangles "
              f"at {triangle_point} ({', '.join(triangle_zones)}); "
              "sum of enabled model files in active zones, not visible-frame draw count")

    for path in manifests:
        print(f"Validated {path.relative_to(ROOT)}: {len(bundled)} bundled files, {total / 1048576:.3f} MiB / 1024 MiB")
    print("Offline runtime manifest, asset integrity, budget and embedded glTF validation: PASS")


if __name__ == "__main__":
    main()
