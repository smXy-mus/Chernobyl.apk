#!/usr/bin/env python3
"""Build review-only Meshopt + KTX2 compressed variants of vegetation LODs."""
import argparse
import hashlib
import json
import shutil
import subprocess
import time
from pathlib import Path

CANDIDATES = ("shrub_03", "shrub_04", "fern_02", "tree_small_02")
LEVELS = ("lod1", "lod2")


def read_glb(path):
    payload = Path(path).read_bytes()
    if len(payload) < 20 or payload[:4] != b"glTF":
        raise RuntimeError(f"{path}: invalid GLB header")
    version = int.from_bytes(payload[4:8], "little")
    declared = int.from_bytes(payload[8:12], "little")
    if version != 2 or declared != len(payload):
        raise RuntimeError(f"{path}: invalid GLB version or declared length")
    offset, document = 12, None
    while offset + 8 <= len(payload):
        size = int.from_bytes(payload[offset:offset + 4], "little")
        kind = int.from_bytes(payload[offset + 4:offset + 8], "little")
        offset += 8
        if offset + size > len(payload):
            raise RuntimeError(f"{path}: GLB chunk exceeds file bounds")
        chunk = payload[offset:offset + size]
        offset += size
        if kind == 0x4E4F534A:
            if document is not None:
                raise RuntimeError(f"{path}: duplicate JSON chunk")
            document = json.loads(chunk.decode("utf-8").rstrip(" \\t\\r\\n\\0"))
    if document is None or offset != len(payload):
        raise RuntimeError(f"{path}: missing JSON chunk or trailing bytes")
    return document


def triangle_count(document):
    total = 0
    for mesh in document.get("meshes", []):
        for primitive in mesh.get("primitives", []):
            if int(primitive.get("mode", 4)) != 4:
                continue
            accessor = primitive.get("indices")
            if accessor is None:
                accessor = primitive.get("attributes", {}).get("POSITION")
                if accessor is None:
                    raise RuntimeError("triangle primitive has no POSITION accessor")
            count = int(document.get("accessors", [])[int(accessor)]["count"])
            if count % 3:
                raise RuntimeError("triangle primitive count is not divisible by three")
            total += count // 3
    if total <= 0:
        raise RuntimeError("GLB contains no triangle geometry")
    return total


def validate_foliage_materials(document, label):
    materials = document.get("materials", [])
    masked = [m for m in materials if m.get("alphaMode") == "MASK"]
    if not masked or any("alphaCutoff" not in m for m in masked):
        raise RuntimeError(f"{label}: masked foliage material or alphaCutoff was lost")
    return len(masked)


def optimize_lod(asset_id, level, source, output, tool="gltf-transform", runner=subprocess.run, timeout=600):
    source, output = Path(source), Path(output)
    if not source.is_file():
        raise RuntimeError(f"{asset_id}/{level}: source LOD is missing: {source}")
    source_doc = read_glb(source)
    source_triangles = triangle_count(source_doc)
    validate_foliage_materials(source_doc, f"{asset_id}/{level} source")
    output.parent.mkdir(parents=True, exist_ok=True)
    geometry_output = output.with_name(output.stem + ".geometry.glb")
    normal_output = output.with_name(output.stem + ".normal-ktx2.glb")
    for temporary in (output, geometry_output, normal_output):
        temporary.unlink(missing_ok=True)
    commands = (
        ("geometry_meshopt", [
            tool, "optimize", str(source), str(geometry_output),
            "--compress", "meshopt", "--texture-compress", "false",
        ]),
        ("normal_uastc", [
            tool, "uastc", str(geometry_output), str(normal_output),
            "--slots", "{normalTexture}", "--level", "1", "--resize", "1024",
        ]),
        ("remaining_etc1s", [
            tool, "etc1s", str(normal_output), str(output),
            "--quality", "255", "--resize", "1024",
        ]),
    )
    started = time.monotonic()
    try:
        for stage, command in commands:
            try:
                runner(command, check=True, capture_output=True, text=True, timeout=timeout)
            except subprocess.TimeoutExpired as error:
                for temporary in (output, geometry_output, normal_output):
                    temporary.unlink(missing_ok=True)
                def log_text(value):
                    if value is None:
                        return ""
                    if isinstance(value, bytes):
                        return value.decode("utf-8", errors="replace")
                    return str(value)
                detail = (log_text(error.stderr) or log_text(error.stdout)).strip()
                return {
                    "id": asset_id,
                    "level": level,
                    "sourceFile": source.name,
                    "sourceBytes": source.stat().st_size,
                    "sourceSHA256": hashlib.sha256(source.read_bytes()).hexdigest(),
                    "sourceTriangles": source_triangles,
                    "outputFile": output.name,
                    "outputBytes": 0,
                    "outputSHA256": None,
                    "outputTriangles": None,
                    "sizeRatio": None,
                    "maskedMaterials": len([
                        m for m in source_doc.get("materials", [])
                        if m.get("alphaMode") == "MASK"
                    ]),
                    "ktx2TextureCount": 0,
                    "meshoptBufferViewCount": 0,
                    "failedStage": stage,
                    "timeoutSeconds": timeout,
                    "elapsedSeconds": round(time.monotonic() - started, 2),
                    "error": detail[-2000:] if detail else "optimizer exceeded its time limit",
                    "status": "OPTIMIZATION_TIMEOUT_REVIEW_REQUIRED",
                    "admission": "NOT_ADMITTED",
                }
            if not Path(command[3]).is_file():
                raise RuntimeError(f"{asset_id}/{level}: {stage} produced no intermediate output")
    except subprocess.CalledProcessError as error:
        detail = (error.stderr or error.stdout or str(error)).strip()
        raise RuntimeError(
            f"{asset_id}/{level}: glTF Transform optimization failed: {detail[-6000:]}"
        ) from error
    finally:
        geometry_output.unlink(missing_ok=True)
        normal_output.unlink(missing_ok=True)
    except subprocess.CalledProcessError as error:
        detail = (error.stderr or error.stdout or str(error)).strip()
        raise RuntimeError(
            f"{asset_id}/{level}: glTF Transform optimization failed: {detail[-6000:]}"
        ) from error
    if not output.is_file():
        raise RuntimeError(f"{asset_id}/{level}: optimizer produced no output")
    optimized_bytes = output.read_bytes()
    document = read_glb(output)
    optimized_triangles = triangle_count(document)
    masked_materials = validate_foliage_materials(document, f"{asset_id}/{level} optimized")
    if optimized_triangles > source_triangles:
        raise RuntimeError(f"{asset_id}/{level}: optimization unexpectedly increased triangle count")
    textures = document.get("textures", [])
    images = document.get("images", [])
    ktx2_count = sum(
        1 for image in images
        if image.get("mimeType") == "image/ktx2" or str(image.get("uri", "")).lower().endswith(".ktx2")
    )
    if not ktx2_count:
        ktx2_count = sum(1 for texture in textures if "KHR_texture_basisu" in texture.get("extensions", {}))
    meshopt_count = sum(
        1 for view in document.get("bufferViews", [])
        if "EXT_meshopt_compression" in view.get("extensions", {})
    )
    if not ktx2_count:
        raise RuntimeError(f"{asset_id}/{level}: optimizer output contains no KTX2/Basis textures")
    if ktx2_count != len(images):
        raise RuntimeError(f"{asset_id}/{level}: not every image was converted to KTX2")
    extensions_used = set(document.get("extensionsUsed", []))
    if "KHR_texture_basisu" not in extensions_used:
        raise RuntimeError(f"{asset_id}/{level}: KHR_texture_basisu is not declared in extensionsUsed")
    if not meshopt_count or "EXT_meshopt_compression" not in extensions_used:
        raise RuntimeError(f"{asset_id}/{level}: optimizer output contains no declared Meshopt-compressed bufferViews")
    return {
        "id": asset_id,
        "level": level,
        "sourceFile": source.name,
        "sourceBytes": source.stat().st_size,
        "sourceSHA256": hashlib.sha256(source.read_bytes()).hexdigest(),
        "sourceTriangles": source_triangles,
        "outputFile": output.name,
        "outputBytes": len(optimized_bytes),
        "outputSHA256": hashlib.sha256(optimized_bytes).hexdigest(),
        "outputTriangles": optimized_triangles,
        "sizeRatio": round(len(optimized_bytes) / max(1, source.stat().st_size), 6),
        "maskedMaterials": masked_materials,
        "ktx2TextureCount": ktx2_count,
        "meshoptBufferViewCount": meshopt_count,
        "status": "OPTIMIZED",
        "admission": "OPTIMIZED_REVIEW_ONLY_NOT_IMPORTED",
    }


def build_all(input_root, output_root, tool="gltf-transform", runner=subprocess.run, timeout=600):
    input_root, output_root = Path(input_root), Path(output_root)
    reports = []
    for asset_id in CANDIDATES:
        for level in LEVELS:
            source = input_root / asset_id / f"{asset_id}_{level}.glb"
            output = output_root / asset_id / f"{asset_id}_{level}_meshopt_ktx2.glb"
            reports.append(optimize_lod(asset_id, level, source, output, tool, runner, timeout=timeout))
    output_root.mkdir(parents=True, exist_ok=True)
    summary = {
        "toolPackage": "@gltf-transform/cli@4.5.1",
        "compression": {"geometry": "EXT_meshopt_compression", "textures": "KHR_texture_basisu / KTX2", "normalTextures": "UASTC level 1", "otherTextures": "ETC1S quality 255", "textureMaxDimension": 1024},
        "variants": reports,
        "incompleteVariants": [
            {"id": item["id"], "level": item["level"], "status": item["status"]}
            for item in reports if item.get("status") != "OPTIMIZED"
        ],
        "note": "Compressed variants are review-only. Normal maps use UASTC level 1; other textures use ETC1S quality 255. Timed-out variants are explicitly not admitted; successful variants remain available for review. Visual alpha/silhouette checks and Android device profiling are still required.",
    }
    (output_root / "optimized-review-summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2, sort_keys=True), encoding="utf-8"
    )
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Compress review-only vegetation LODs with Meshopt and KTX2.")
    parser.add_argument("--input-root", type=Path, required=True)
    parser.add_argument("--output-root", type=Path, required=True)
    parser.add_argument("--tool", default=shutil.which("gltf-transform") or "gltf-transform")
    parser.add_argument("--timeout-seconds", type=int, default=600)
    args = parser.parse_args()
    if args.timeout_seconds <= 0:
        parser.error("--timeout-seconds must be greater than zero")
    result = build_all(args.input_root, args.output_root, tool=args.tool, timeout=args.timeout_seconds)
    for variant in result["variants"]:
        print(json.dumps(variant, ensure_ascii=False, sort_keys=True))
