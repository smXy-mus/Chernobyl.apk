#!/usr/bin/env python3
"""Build review-only LOD variants for sourced vegetation packages."""
import argparse
import hashlib
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

CANDIDATES = ("shrub_03", "shrub_04", "fern_02", "tree_small_02")
LOD_LEVELS = (("lod1", 0.65), ("lod2", 0.35))
# The broadleaf tree starts at multi-million triangle density. Give its LOD
# chain stronger reductions while preserving the original as the near tier.
LOD_LEVELS_BY_ASSET = {
    "tree_small_02": (("lod1", 0.20), ("lod2", 0.05)),
}


def lod_levels_for(asset_id):
    return LOD_LEVELS_BY_ASSET.get(asset_id, LOD_LEVELS)


def read_glb(path):
    payload = Path(path).read_bytes()
    if len(payload) < 20 or payload[:4] != b"glTF":
        raise RuntimeError(f"{path}: invalid GLB magic/header")
    version = int.from_bytes(payload[4:8], "little")
    declared_length = int.from_bytes(payload[8:12], "little")
    if version != 2 or declared_length != len(payload):
        raise RuntimeError(f"{path}: invalid GLB version or declared length")
    offset = 12
    document = None
    while offset + 8 <= len(payload):
        chunk_length = int.from_bytes(payload[offset:offset + 4], "little")
        chunk_type = int.from_bytes(payload[offset + 4:offset + 8], "little")
        offset += 8
        if offset + chunk_length > len(payload):
            raise RuntimeError(f"{path}: GLB chunk exceeds file bounds")
        chunk = payload[offset:offset + chunk_length]
        offset += chunk_length
        if chunk_type == 0x4E4F534A:
            if document is not None:
                raise RuntimeError(f"{path}: duplicate GLB JSON chunk")
            document = json.loads(chunk.decode("utf-8").rstrip(" \\t\\r\\n\\0"))
    if document is None or offset != len(payload):
        raise RuntimeError(f"{path}: missing JSON chunk or trailing GLB data")
    return document


def triangle_count(document):
    total = 0
    for mesh in document.get("meshes", []):
        for primitive in mesh.get("primitives", []):
            if int(primitive.get("mode", 4)) != 4:
                continue
            indices = primitive.get("indices")
            if indices is None:
                position = primitive.get("attributes", {}).get("POSITION")
                if position is None:
                    raise RuntimeError("triangle primitive has no POSITION accessor")
                count = int(document["accessors"][int(position)]["count"])
            else:
                count = int(document["accessors"][int(indices)]["count"])
            if count % 3:
                raise RuntimeError("triangle primitive count is not divisible by three")
            total += count // 3
    if total <= 0:
        raise RuntimeError("GLB contains no triangle geometry")
    return total


def validate_foliage_materials(document, label):
    materials = document.get("materials", [])
    if not materials:
        raise RuntimeError(f"{label}: no materials found")
    masked = [material for material in materials if material.get("alphaMode") == "MASK"]
    if not masked:
        raise RuntimeError(f"{label}: alpha MASK material was lost")
    if any("alphaCutoff" not in material for material in masked):
        raise RuntimeError(f"{label}: alpha MASK material has no alphaCutoff")
    if not document.get("meshes"):
        raise RuntimeError(f"{label}: simplified GLB contains no meshes")
    return len(masked)


def generate_candidate_lods(asset_id, input_path, output_dir, tool="gltf-transform", runner=subprocess.run):
    input_path, output_dir = Path(input_path), Path(output_dir)
    if not input_path.is_file():
        raise RuntimeError(f"{asset_id}: prepared alpha-fixed GLTF is missing: {input_path}")
    output_dir.mkdir(parents=True, exist_ok=True)
    source_bytes = input_path.read_bytes()
    source_doc = json.loads(source_bytes.decode("utf-8"))
    source_triangles = triangle_count(source_doc)
    source_masked = validate_foliage_materials(source_doc, f"{asset_id} source")
    report = {
        "id": asset_id,
        "sourceFile": input_path.name,
        "sourceSHA256": hashlib.sha256(source_bytes).hexdigest(),
        "sourceTriangles": source_triangles,
        "sourceMaskedMaterials": source_masked,
        "tool": "glTF Transform CLI",
        "toolPackage": "@gltf-transform/cli@4.5.1",
        "levels": [],
        "admission": "REVIEW_ONLY_NOT_IMPORTED",
    }
    previous_triangles = source_triangles
    selected_levels = lod_levels_for(asset_id)
    report["lodTargets"] = [{"level": level, "targetVertexRatio": ratio} for level, ratio in selected_levels]
    for level, ratio in selected_levels:
        destination = output_dir / f"{asset_id}_{level}.glb"
        command = [
            tool, "simplify", str(input_path), str(destination),
            "--ratio", str(ratio), "--error", "0.02",
        ]
        runner(command, check=True, capture_output=True, text=True, timeout=600)
        if not destination.is_file():
            raise RuntimeError(f"{asset_id} {level}: simplifier produced no output")
        document = read_glb(destination)
        triangles = triangle_count(document)
        masked_materials = validate_foliage_materials(document, f"{asset_id} {level}")
        reduced = triangles < previous_triangles
        report["levels"].append({
            "level": level,
            "targetVertexRatio": ratio,
            "triangles": triangles,
            "ratioToPreviousLevel": round(triangles / previous_triangles, 6),
            "maskedMaterials": masked_materials,
            "bytes": destination.stat().st_size,
            "sha256": hashlib.sha256(destination.read_bytes()).hexdigest(),
            "status": "REDUCED_REVIEW_CANDIDATE" if reduced else "REJECTED_NO_TRIANGLE_REDUCTION",
        })
        previous_triangles = triangles
    report["lodChainStatus"] = (
        "REVIEW_CANDIDATE" if all(x["status"] == "REDUCED_REVIEW_CANDIDATE" for x in report["levels"])
        else "REJECTED"
    )
    (output_dir / "lod-review.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2, sort_keys=True), encoding="utf-8"
    )
    return report


def build_all(input_root, output_root, tool="gltf-transform", runner=subprocess.run):
    reports = []
    for asset_id in CANDIDATES:
        source = Path(input_root) / asset_id / f"{asset_id}_alpha_fixed.gltf"
        reports.append(generate_candidate_lods(asset_id, source, Path(output_root) / asset_id, tool, runner))
    root = Path(output_root)
    root.mkdir(parents=True, exist_ok=True)
    summary = {
        "toolPackage": "@gltf-transform/cli@4.5.1",
        "candidates": reports,
        "note": "Generated LODs are review-only derivatives; visual, silhouette, alpha-edge and Android performance acceptance remain required.",
    }
    (root / "lod-review-summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2, sort_keys=True), encoding="utf-8"
    )
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Generate review-only vegetation LOD variants.")
    parser.add_argument("--input-root", type=Path, required=True)
    parser.add_argument("--output-root", type=Path, required=True)
    parser.add_argument("--tool", default=shutil.which("gltf-transform") or "gltf-transform")
    args = parser.parse_args()
    result = build_all(args.input_root, args.output_root, tool=args.tool)
    for candidate in result["candidates"]:
        print(json.dumps(candidate, ensure_ascii=False, sort_keys=True))
