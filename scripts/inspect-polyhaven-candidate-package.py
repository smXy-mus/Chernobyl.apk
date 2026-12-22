#!/usr/bin/env python3
"""Download and inspect a pinned Poly Haven glTF candidate without importing it.

The gate verifies every external package byte and every glTF URI reference,
then reports scene/material/alpha/LOD metadata. It never writes runtime assets.
"""
import hashlib
import importlib.util
import json
import posixpath
import re
import sys
import tempfile
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
PROBE_SPEC = importlib.util.spec_from_file_location(
    "polyhaven_candidate_probe", ROOT / "scripts" / "probe-polyhaven-candidate.py"
)
PROBE = importlib.util.module_from_spec(PROBE_SPEC)
PROBE_SPEC.loader.exec_module(PROBE)


def _image_header(payload):
    """Read basic PNG/JPEG dimensions without adding an image-library dependency."""
    if payload.startswith(b"\x89PNG\r\n\x1a\n") and len(payload) >= 26 and payload[12:16] == b"IHDR":
        width = int.from_bytes(payload[16:20], "big")
        height = int.from_bytes(payload[20:24], "big")
        bit_depth = payload[24]
        color_type = payload[25]
        channels = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}.get(color_type)
        if width > 0 and height > 0 and channels is not None:
            return {
                "format": "png",
                "width": width,
                "height": height,
                "bitDepth": bit_depth,
                "colorType": color_type,
                "channels": channels,
                "hasAlphaChannel": color_type in (4, 6),
            }
    if payload.startswith(b"\xff\xd8"):
        index = 2
        sof_markers = {0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF}
        while index + 4 <= len(payload):
            if payload[index] != 0xFF:
                index += 1
                continue
            while index < len(payload) and payload[index] == 0xFF:
                index += 1
            if index >= len(payload):
                break
            marker = payload[index]
            index += 1
            if marker in (0xD8, 0xD9, 0x01) or 0xD0 <= marker <= 0xD7:
                continue
            if index + 2 > len(payload):
                break
            segment_length = int.from_bytes(payload[index:index + 2], "big")
            if segment_length < 2 or index + segment_length > len(payload):
                break
            if marker in sof_markers and segment_length >= 8:
                bit_depth = payload[index + 2]
                height = int.from_bytes(payload[index + 3:index + 5], "big")
                width = int.from_bytes(payload[index + 5:index + 7], "big")
                channels = payload[index + 7]
                if width > 0 and height > 0:
                    return {
                        "format": "jpeg",
                        "width": width,
                        "height": height,
                        "bitDepth": bit_depth,
                        "channels": channels,
                        "hasAlphaChannel": False,
                    }
            index += segment_length
    return None


def _safe_relative_uri(uri, label):
    parsed = urllib.parse.urlsplit(str(uri))
    if parsed.scheme or parsed.netloc or parsed.query or parsed.fragment:
        raise RuntimeError(f"{label}: external or decorated URI is not allowed in an offline asset package")
    decoded = urllib.parse.unquote(parsed.path).replace("\\", "/")
    raw_parts = decoded.split("/")
    if decoded.startswith("/") or any(part in ("", ".", "..") for part in raw_parts):
        raise RuntimeError(f"{label}: unsafe relative URI: {uri}")
    normalized = posixpath.normpath(decoded)
    if not normalized or normalized in (".", "..") or normalized.startswith("../"):
        raise RuntimeError(f"{label}: unsafe relative URI: {uri}")
    return normalized



def _validate_gltf_references(gltf, dependency_map, asset_id):
    """Validate glTF cross-references and the scene graph before admission."""
    keys = ("buffers", "bufferViews", "accessors", "images", "textures",
            "materials", "meshes", "nodes", "scenes", "samplers")
    for key in keys:
        if key in gltf and not isinstance(gltf[key], list):
            raise RuntimeError(f"{asset_id}: glTF {key} must be an array")
    buffers, views = gltf.get("buffers", []), gltf.get("bufferViews", [])
    accessors, images = gltf.get("accessors", []), gltf.get("images", [])
    textures, materials = gltf.get("textures", []), gltf.get("materials", [])
    meshes, nodes = gltf.get("meshes", []), gltf.get("nodes", [])
    scenes, samplers = gltf.get("scenes", []), gltf.get("samplers", [])
    sizes = []
    for i, buf in enumerate(buffers):
        uri = buf.get("uri")
        if uri and str(uri).startswith("data:"):
            sizes.append(int(buf.get("byteLength", 0)))
            continue
        if not uri:
            raise RuntimeError(f"{asset_id}: buffer {i} has no URI")
        rel = _safe_relative_uri(uri, f"{asset_id} buffer {i}")
        if rel not in dependency_map:
            raise RuntimeError(f"{asset_id}: buffer URI is missing from package: {rel}")
        actual, declared = int(dependency_map[rel]["size"]), int(buf.get("byteLength", 0))
        if declared <= 0 or declared > actual:
            raise RuntimeError(f"{asset_id}: buffer {rel} byteLength exceeds downloaded file")
        sizes.append(actual)
    for i, view in enumerate(views):
        bi = int(view.get("buffer", -1))
        if not 0 <= bi < len(sizes):
            raise RuntimeError(f"{asset_id}: bufferView {i} references invalid buffer")
        off, length = int(view.get("byteOffset", 0)), int(view.get("byteLength", 0))
        if off < 0 or length <= 0 or off + length > sizes[bi]:
            raise RuntimeError(f"{asset_id}: bufferView {i} exceeds its source buffer")
        stride = view.get("byteStride")
        if stride is not None and (int(stride) < 4 or int(stride) > 252 or int(stride) % 4):
            raise RuntimeError(f"{asset_id}: bufferView {i} has invalid byteStride")
    for i, accessor in enumerate(accessors):
        vi = accessor.get("bufferView")
        if vi is not None and not 0 <= int(vi) < len(views):
            raise RuntimeError(f"{asset_id}: accessor {i} references invalid bufferView")
        if int(accessor.get("count", 0)) <= 0:
            raise RuntimeError(f"{asset_id}: accessor {i} has non-positive count")
        if accessor.get("type") not in ("SCALAR", "VEC2", "VEC3", "VEC4", "MAT2", "MAT3", "MAT4"):
            raise RuntimeError(f"{asset_id}: accessor {i} has invalid type")
        sparse = accessor.get("sparse")
        if sparse:
            count = int(sparse.get("count", 0))
            if count <= 0 or count > int(accessor["count"]):
                raise RuntimeError(f"{asset_id}: accessor {i} has invalid sparse count")
            for part in ("indices", "values"):
                svi = int(sparse.get(part, {}).get("bufferView", -1))
                if not 0 <= svi < len(views):
                    raise RuntimeError(f"{asset_id}: accessor {i} sparse {part} references invalid bufferView")
    for i, image in enumerate(images):
        vi = image.get("bufferView")
        if vi is not None and not 0 <= int(vi) < len(views):
            raise RuntimeError(f"{asset_id}: image {i} references invalid bufferView")
    for i, texture in enumerate(textures):
        si, sampler = texture.get("source"), texture.get("sampler")
        if si is not None and not 0 <= int(si) < len(images):
            raise RuntimeError(f"{asset_id}: texture {i} references invalid image")
        if sampler is not None and not 0 <= int(sampler) < len(samplers):
            raise RuntimeError(f"{asset_id}: texture {i} references invalid sampler")
    for mi, material in enumerate(materials):
        pbr = material.get("pbrMetallicRoughness", {})
        slots = [pbr.get("baseColorTexture"), pbr.get("metallicRoughnessTexture")]
        slots.extend(material.get(k) for k in ("normalTexture", "occlusionTexture", "emissiveTexture"))
        for slot in slots:
            if slot is not None and not 0 <= int(slot.get("index", -1)) < len(textures):
                raise RuntimeError(f"{asset_id}: material {mi} references invalid texture")
    for mi, mesh in enumerate(meshes):
        for primitive in mesh.get("primitives", []):
            for semantic, ai in primitive.get("attributes", {}).items():
                if not 0 <= int(ai) < len(accessors):
                    raise RuntimeError(f"{asset_id}: mesh {mi} attribute {semantic} references invalid accessor")
            ai = primitive.get("indices")
            if ai is not None and not 0 <= int(ai) < len(accessors):
                raise RuntimeError(f"{asset_id}: mesh {mi} has invalid indices accessor")
            mat = primitive.get("material")
            if mat is not None and not 0 <= int(mat) < len(materials):
                raise RuntimeError(f"{asset_id}: mesh {mi} references invalid material")
            if not 0 <= int(primitive.get("mode", 4)) <= 6:
                raise RuntimeError(f"{asset_id}: mesh {mi} has invalid primitive mode")
    parents, lod_count = [0] * len(nodes), 0
    for ni, node in enumerate(nodes):
        mesh = node.get("mesh")
        if mesh is not None and not 0 <= int(mesh) < len(meshes):
            raise RuntimeError(f"{asset_id}: node {ni} references invalid mesh")
        for child in node.get("children", []):
            child = int(child)
            if child < 0 or child >= len(nodes) or child == ni:
                raise RuntimeError(f"{asset_id}: node {ni} has invalid child")
            parents[child] += 1
            if parents[child] > 1:
                raise RuntimeError(f"{asset_id}: node {child} has multiple parents")
        lod_ids = node.get("extensions", {}).get("MSFT_lod", {}).get("ids", [])
        lod_count += len(lod_ids)
        for lod in lod_ids:
            if int(lod) < 0 or int(lod) >= len(nodes) or int(lod) == ni:
                raise RuntimeError(f"{asset_id}: node {ni} has invalid MSFT_lod reference")
    visiting, visited = set(), set()
    def visit(ni):
        if ni in visiting:
            raise RuntimeError(f"{asset_id}: glTF node graph contains a cycle")
        if ni in visited:
            return
        visiting.add(ni)
        for child in nodes[ni].get("children", []):
            visit(int(child))
        visiting.remove(ni)
        visited.add(ni)
    for ni in range(len(nodes)):
        visit(ni)
    for si, scene in enumerate(scenes):
        for root in scene.get("nodes", []):
            if int(root) < 0 or int(root) >= len(nodes):
                raise RuntimeError(f"{asset_id}: scene {si} references invalid root node")
    default_scene = gltf.get("scene")
    if default_scene is not None and not 0 <= int(default_scene) < len(scenes):
        raise RuntimeError(f"{asset_id}: default scene index is invalid")
    return {"validatedBufferViewCount": len(views), "validatedAccessorCount": len(accessors),
            "validatedSceneGraphNodes": len(nodes), "msftLodReferenceCount": lod_count}


def inspect_package(asset_id="shrub_03"):
    candidate = PROBE.inspect_candidate(asset_id)
    if not re.fullmatch(r"[a-f0-9]{40}", str(candidate.get("sourceRevision", ""))):
        raise RuntimeError(f"{asset_id}: candidate revision is not pinned")
    source_url = candidate["sourceURL"]
    if not source_url.startswith("https://"):
        raise RuntimeError(f"{asset_id}: source URL must use HTTPS")

    source_payload = PROBE.MODULE.request_bytes(source_url)
    if len(source_payload) != int(candidate["sourceBytes"]):
        raise RuntimeError(f"{asset_id}: glTF source byte size mismatch")
    if hashlib.md5(source_payload).hexdigest() != candidate["sourceMD5"]:
        raise RuntimeError(f"{asset_id}: glTF source MD5 mismatch")

    dependency_map = {}
    dependency_bytes = 0
    alpha_map_report = None
    with tempfile.TemporaryDirectory(prefix=f"polyhaven-{asset_id}-inspect-") as temp_dir:
        package_root = Path(temp_dir)
        for dependency in candidate.get("dependencyFiles", []):
            relative = _safe_relative_uri(dependency["path"], f"{asset_id} dependency")
            if relative in dependency_map:
                raise RuntimeError(f"{asset_id}: duplicate dependency path {relative}")
            url = str(dependency.get("url", ""))
            if not url.startswith("https://"):
                raise RuntimeError(f"{asset_id}: dependency {relative} must use HTTPS")
            payload = PROBE.MODULE.request_bytes(url)
            expected_size = int(dependency["size"])
            if len(payload) != expected_size:
                raise RuntimeError(f"{asset_id}: dependency size mismatch: {relative}")
            expected_md5 = dependency.get("md5")
            actual_md5 = hashlib.md5(payload).hexdigest()
            if expected_md5 and actual_md5 != expected_md5:
                raise RuntimeError(f"{asset_id}: dependency MD5 mismatch: {relative}")
            target = package_root.joinpath(*relative.split("/"))
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(payload)
            dependency_map[relative] = {
                "size": len(payload),
                "md5": actual_md5,
                "url": url,
                "imageInfo": _image_header(payload),
            }
            dependency_bytes += len(payload)

        try:
            alpha_map = candidate.get("alphaMap")
            if alpha_map:
                alpha_url = str(alpha_map.get("url", ""))
                if not alpha_url.startswith("https://"):
                    raise RuntimeError(f"{asset_id}: auxiliary alpha-map URL must use HTTPS")
                alpha_payload = PROBE.MODULE.request_bytes(alpha_url)
                if len(alpha_payload) != int(alpha_map["size"]):
                    raise RuntimeError(f"{asset_id}: auxiliary alpha-map size mismatch")
                alpha_md5 = hashlib.md5(alpha_payload).hexdigest()
                if alpha_md5 != alpha_map.get("md5"):
                    raise RuntimeError(f"{asset_id}: auxiliary alpha-map MD5 mismatch")
                alpha_map_report = {
                    "variantPath": alpha_map.get("variantPath"),
                    "url": alpha_url,
                    "size": len(alpha_payload),
                    "md5": alpha_md5,
                    "imageInfo": _image_header(alpha_payload),
                    "verified": True,
                }

            gltf = json.loads(source_payload.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise RuntimeError(f"{asset_id}: selected .gltf is not valid UTF-8 JSON: {error}")
        if gltf.get("asset", {}).get("version") != "2.0":
            raise RuntimeError(f"{asset_id}: selected source is not glTF 2.0")
        structure_report = _validate_gltf_references(gltf, dependency_map, asset_id)

        referenced = set()
        buffer_reports = []
        for index, buffer in enumerate(gltf.get("buffers", [])):
            uri = buffer.get("uri")
            if not uri:
                raise RuntimeError(f"{asset_id}: external .gltf buffer {index} has no URI")
            if str(uri).startswith("data:"):
                continue
            relative = _safe_relative_uri(uri, f"{asset_id} buffer {index}")
            if relative not in dependency_map:
                raise RuntimeError(f"{asset_id}: buffer URI is missing from the package: {relative}")
            actual_size = dependency_map[relative]["size"]
            declared_size = int(buffer.get("byteLength", 0))
            if declared_size <= 0 or declared_size > actual_size:
                raise RuntimeError(f"{asset_id}: buffer {relative} byteLength exceeds its downloaded file")
            referenced.add(relative)
            buffer_reports.append({"uri": relative, "declaredBytes": declared_size, "downloadedBytes": actual_size})

        image_reports = []
        images = gltf.get("images", [])
        for index, image in enumerate(images):
            uri = image.get("uri")
            if uri:
                if str(uri).startswith("data:"):
                    image_reports.append({"index": index, "embedded": True, "mimeType": image.get("mimeType")})
                    continue
                relative = _safe_relative_uri(uri, f"{asset_id} image {index}")
                if relative not in dependency_map:
                    raise RuntimeError(f"{asset_id}: image URI is missing from the package: {relative}")
                referenced.add(relative)
                image_reports.append({
                    "index": index,
                    "uri": relative,
                    "mimeType": image.get("mimeType"),
                    "bytes": dependency_map[relative]["size"],
                    "imageInfo": dependency_map[relative]["imageInfo"],
                })
            elif "bufferView" in image:
                view_index = int(image["bufferView"])
                if view_index < 0 or view_index >= len(gltf.get("bufferViews", [])):
                    raise RuntimeError(f"{asset_id}: image {index} has an invalid bufferView")
                image_reports.append({"index": index, "embedded": True, "mimeType": image.get("mimeType")})
            else:
                raise RuntimeError(f"{asset_id}: image {index} has neither URI nor bufferView")

        texture_reports = []
        for index, texture in enumerate(gltf.get("textures", [])):
            source_index = texture.get("source")
            if source_index is not None and (int(source_index) < 0 or int(source_index) >= len(images)):
                raise RuntimeError(f"{asset_id}: texture {index} references an invalid image")
            texture_reports.append({"index": index, "sourceImage": source_index})

        mesh_reports = []
        material_mesh_attributes = {}
        for mesh_index, mesh in enumerate(gltf.get("meshes", [])):
            primitive_reports = []
            for primitive_index, primitive in enumerate(mesh.get("primitives", [])):
                attributes = primitive.get("attributes", {})
                material_index = primitive.get("material")
                if material_index is not None:
                    material_mesh_attributes.setdefault(int(material_index), []).append(attributes)
                color_alpha = None
                color_accessor_index = attributes.get("COLOR_0")
                if color_accessor_index is not None:
                    accessor_index = int(color_accessor_index)
                    if accessor_index < 0 or accessor_index >= len(gltf.get("accessors", [])):
                        raise RuntimeError(f"{asset_id}: mesh {mesh_index} has invalid COLOR_0 accessor")
                    accessor = gltf["accessors"][accessor_index]
                    if accessor.get("type") == "VEC4":
                        accessor_min = accessor.get("min")
                        accessor_max = accessor.get("max")
                        if isinstance(accessor_min, list) and len(accessor_min) == 4:
                            color_alpha = {
                                "min": accessor_min[3],
                                "max": accessor_max[3] if isinstance(accessor_max, list) and len(accessor_max) == 4 else None,
                            }
                primitive_reports.append({
                    "primitive": primitive_index,
                    "material": material_index,
                    "attributes": sorted(attributes.keys()),
                    "vertexColorAlpha": color_alpha,
                })
            mesh_reports.append({
                "name": mesh.get("name", f"mesh-{mesh_index}"),
                "primitives": primitive_reports,
            })

        material_reports = []
        alpha_coverage_warnings = []
        for index, material in enumerate(gltf.get("materials", [])):
            pbr = material.get("pbrMetallicRoughness", {})
            texture_slots = {
                "baseColor": pbr.get("baseColorTexture"),
                "metallicRoughness": pbr.get("metallicRoughnessTexture"),
                "normal": material.get("normalTexture"),
                "occlusion": material.get("occlusionTexture"),
                "emissive": material.get("emissiveTexture"),
            }
            for slot, texture_info in texture_slots.items():
                if texture_info is None:
                    continue
                texture_index = int(texture_info.get("index", -1))
                if texture_index < 0 or texture_index >= len(texture_reports):
                    raise RuntimeError(f"{asset_id}: material {index} has invalid {slot} texture index")

            factor = pbr.get("baseColorFactor", [1, 1, 1, 1])
            factor_alpha = float(factor[3]) if isinstance(factor, list) and len(factor) == 4 else 1.0
            base_color_mime = None
            base_color_image_info = None
            base_color_info = texture_slots["baseColor"]
            if base_color_info is not None:
                base_texture = texture_reports[int(base_color_info["index"])]
                source_image = base_texture.get("sourceImage")
                if source_image is not None and 0 <= int(source_image) < len(image_reports):
                    base_color_mime = image_reports[int(source_image)].get("mimeType")
                    base_color_image_info = image_reports[int(source_image)].get("imageInfo")

            vertex_alpha = []
            for attributes in material_mesh_attributes.get(index, []):
                accessor_index = attributes.get("COLOR_0")
                if accessor_index is None:
                    continue
                accessor = gltf.get("accessors", [])[int(accessor_index)]
                bounds = accessor.get("min")
                if accessor.get("type") == "VEC4" and isinstance(bounds, list) and len(bounds) == 4:
                    vertex_alpha.append(float(bounds[3]))

            if factor_alpha < 0.999:
                alpha_source = "baseColorFactor"
            elif any(value < 0.999 for value in vertex_alpha):
                alpha_source = "vertexColorAlpha"
            elif base_color_mime in ("image/png", "image/webp", "image/avif"):
                alpha_source = "baseColorTexture_may_have_alpha"
            else:
                alpha_source = "not_detected"

            alpha_mode = material.get("alphaMode", "OPAQUE")
            if alpha_mode not in ("OPAQUE", "MASK", "BLEND"):
                raise RuntimeError(f"{asset_id}: material {index} has invalid alphaMode {alpha_mode}")
            alpha_dimensions_match = None
            if alpha_map_report and alpha_map_report.get("imageInfo") and base_color_image_info:
                alpha_dimensions_match = (
                    alpha_map_report["imageInfo"].get("width") == base_color_image_info.get("width")
                    and alpha_map_report["imageInfo"].get("height") == base_color_image_info.get("height")
                )
            warning = alpha_mode in ("MASK", "BLEND") and alpha_source == "not_detected"
            if warning:
                alpha_coverage_warnings.append(material.get("name", f"material-{index}"))
            material_reports.append({
                "name": material.get("name", f"material-{index}"),
                "alphaMode": alpha_mode,
                "alphaCutoff": material.get("alphaCutoff"),
                "doubleSided": bool(material.get("doubleSided", False)),
                "baseColorTextureMimeType": base_color_mime,
                "alphaCoverageSource": alpha_source,
                "alphaCoverageWarning": warning,
                "alphaMapDimensionsMatchBaseColor": alpha_dimensions_match,
                "textureSlots": [slot for slot, value in texture_slots.items() if value is not None],
            })

        mesh_count = len(gltf.get("meshes", []))
        primitive_count = sum(len(mesh.get("primitives", [])) for mesh in gltf.get("meshes", []))
        lod_nodes = [
            node.get("name", f"node-{index}")
            for index, node in enumerate(gltf.get("nodes", []))
            if "_LOD" in str(node.get("name", "")).upper()
        ]
        lod_extension = "MSFT_lod" in gltf.get("extensionsUsed", [])
        missing_unreferenced = sorted(set(dependency_map) - referenced)

    return {
        "id": asset_id,
        "sourceRevision": candidate["sourceRevision"],
        "sourceMD5Verified": True,
        "dependencyFilesVerified": len(dependency_map),
        "dependencyBytesVerified": dependency_bytes,
        "packageBytesVerified": len(source_payload) + dependency_bytes,
        "auxiliaryAlphaMap": alpha_map_report,
        "bufferCount": len(buffer_reports),
        "buffers": buffer_reports,
        "imageCount": len(image_reports),
        "images": image_reports,
        "textureCount": len(texture_reports),
        "materialCount": len(material_reports),
        "materials": material_reports,
        "alphaCoverageWarnings": alpha_coverage_warnings,
        "meshReports": mesh_reports,
        "meshCount": mesh_count,
        "primitiveCount": primitive_count,
        "nodeCount": len(gltf.get("nodes", [])),
        "sceneCount": len(gltf.get("scenes", [])),
        "lodNodeNames": lod_nodes,
        "hasMSFTLodExtension": lod_extension,
        "msftLodReferenceCount": structure_report["msftLodReferenceCount"],
        "validatedBufferViewCount": structure_report["validatedBufferViewCount"],
        "validatedAccessorCount": structure_report["validatedAccessorCount"],
        "validatedSceneGraphNodes": structure_report["validatedSceneGraphNodes"],
        "unreferencedDependencies": missing_unreferenced,
        "admission": "CANDIDATE_ONLY_NOT_IMPORTED",
    }


if __name__ == "__main__":
    for asset_id in PROBE.CANDIDATE_IDS:
        print(json.dumps(inspect_package(asset_id), ensure_ascii=False, sort_keys=True))
