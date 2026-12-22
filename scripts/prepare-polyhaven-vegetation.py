#!/usr/bin/env python3
"""Prepare a review-only vegetation glTF with the official Poly Haven alpha map.

This creates a derived, corrected texture package in a temporary/output folder.
It does not alter the runtime manifest or importer allowlist.
"""
import argparse
import hashlib
import importlib.util
import json
import sys
import tempfile
from io import BytesIO
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
PROBE_SPEC = importlib.util.spec_from_file_location(
    "polyhaven_candidate_probe", ROOT / "scripts" / "probe-polyhaven-candidate.py"
)
PROBE = importlib.util.module_from_spec(PROBE_SPEC)
PROBE_SPEC.loader.exec_module(PROBE)


def _download_verified(url, size, md5, label):
    if not str(url).startswith("https://"):
        raise RuntimeError(f"{label}: source URL must use HTTPS")
    payload = PROBE.MODULE.request_bytes(url)
    if len(payload) != int(size):
        raise RuntimeError(f"{label}: byte-size mismatch")
    actual_md5 = hashlib.md5(payload).hexdigest()
    if actual_md5 != md5:
        raise RuntimeError(f"{label}: MD5 mismatch")
    return payload


def prepare_candidate(asset_id, output_dir):
    candidate = PROBE.inspect_candidate(asset_id)
    alpha_map = candidate.get("alphaMap")
    if not alpha_map:
        raise RuntimeError(f"{asset_id}: no official 1K alpha map is available")

    source_payload = _download_verified(
        candidate["sourceURL"], candidate["sourceBytes"], candidate["sourceMD5"], f"{asset_id} glTF"
    )
    dependency_payloads = {}
    for dependency in candidate.get("dependencyFiles", []):
        dependency_payloads[dependency["path"]] = _download_verified(
            dependency["url"], dependency["size"], dependency["md5"], f"{asset_id} {dependency['path']}"
        )
    alpha_payload = _download_verified(
        alpha_map["url"], alpha_map["size"], alpha_map["md5"], f"{asset_id} alpha map"
    )

    try:
        gltf = json.loads(source_payload.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise RuntimeError(f"{asset_id}: invalid glTF JSON: {error}")
    if gltf.get("asset", {}).get("version") != "2.0":
        raise RuntimeError(f"{asset_id}: expected glTF 2.0")

    alpha_image = Image.open(BytesIO(alpha_payload)).convert("L")
    alpha_extrema = alpha_image.getextrema()
    if alpha_extrema[0] == alpha_extrema[1]:
        raise RuntimeError(f"{asset_id}: alpha map has no useful opacity variation")

    output_dir = Path(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    for dependency_path, payload in dependency_payloads.items():
        destination = output_dir.joinpath(*dependency_path.split("/"))
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_bytes(payload)

    updated_images = []
    used_diffuse_paths = set()
    materials = gltf.get("materials", [])
    base_color_materials = [
        (index, material) for index, material in enumerate(materials)
        if material.get("pbrMetallicRoughness", {}).get("baseColorTexture")
    ]
    foliage_hints = ("leaf", "leaves", "foliage", "canopy")
    alpha_target_indices = {
        index for index, material in base_color_materials
        if any(hint in str(material.get("name", "")).lower() for hint in foliage_hints)
    }
    if not alpha_target_indices:
        if len(base_color_materials) == 1:
            alpha_target_indices = {base_color_materials[0][0]}
        else:
            raise RuntimeError(
                f"{asset_id}: alpha-map target is ambiguous; no leaf/foliage material name found"
            )
    for material_index, material in enumerate(materials):
        if material_index not in alpha_target_indices:
            continue
        pbr = material.get("pbrMetallicRoughness", {})
        base_color = pbr.get("baseColorTexture")
        if not base_color:
            continue
        texture_index = int(base_color.get("index", -1))
        textures = gltf.get("textures", [])
        if texture_index < 0 or texture_index >= len(textures):
            raise RuntimeError(f"{asset_id}: material {material_index} has an invalid base-color texture")
        image_index = int(textures[texture_index].get("source", -1))
        images = gltf.get("images", [])
        if image_index < 0 or image_index >= len(images):
            raise RuntimeError(f"{asset_id}: base-color texture references an invalid image")
        diffuse_uri = images[image_index].get("uri")
        if not diffuse_uri or diffuse_uri not in dependency_payloads:
            raise RuntimeError(f"{asset_id}: base-color image is not a packaged dependency: {diffuse_uri}")

        diffuse_image = Image.open(BytesIO(dependency_payloads[diffuse_uri])).convert("RGB")
        if diffuse_image.size != alpha_image.size:
            raise RuntimeError(
                f"{asset_id}: diffuse/alpha dimensions differ: {diffuse_image.size} vs {alpha_image.size}"
            )
        diffuse_image.putalpha(alpha_image)
        combined_relative = f"textures/{asset_id}_diff_alpha_1k.png"
        combined_path = output_dir / combined_relative
        combined_path.parent.mkdir(parents=True, exist_ok=True)
        diffuse_image.save(combined_path, format="PNG", optimize=True)

        images[image_index]["uri"] = combined_relative
        images[image_index]["mimeType"] = "image/png"
        material["alphaMode"] = "MASK"
        material.setdefault("alphaCutoff", 0.5)
        updated_images.append({
            "material": material.get("name", f"material-{material_index}"),
            "imageIndex": image_index,
            "sourceDiffuse": diffuse_uri,
            "derivedTexture": combined_relative,
            "width": diffuse_image.width,
            "height": diffuse_image.height,
            "alphaExtrema": list(alpha_extrema),
            "derivedBytes": combined_path.stat().st_size,
            "derivedMD5": hashlib.md5(combined_path.read_bytes()).hexdigest(),
        })
        used_diffuse_paths.add(diffuse_uri)

    if not updated_images:
        raise RuntimeError(f"{asset_id}: no material references a base-color texture")

    # The original JPEG diffuse is superseded by the RGBA PNG in this review package.
    for diffuse_uri in used_diffuse_paths:
        original_path = output_dir.joinpath(*diffuse_uri.split("/"))
        if original_path.exists():
            original_path.unlink()

    gltf_path = output_dir / f"{asset_id}_alpha_fixed.gltf"
    gltf_path.write_text(json.dumps(gltf, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    metadata = {
        "id": asset_id,
        "license": candidate["license"],
        "author": candidate["author"],
        "sourcePage": candidate["sourcePage"],
        "sourceRevision": candidate["sourceRevision"],
        "sourceGltfURL": candidate["sourceURL"],
        "sourceGltfMD5": candidate["sourceMD5"],
        "alphaMapURL": alpha_map["url"],
        "alphaMapMD5": alpha_map["md5"],
        "alphaMapBytes": alpha_map["size"],
        "alphaMapDimensions": list(alpha_image.size),
        "alphaMapExtrema": list(alpha_extrema),
        "preparedImages": updated_images,
        "alphaAppliedMaterials": [materials[index].get("name", f"material-{index}") for index in sorted(alpha_target_indices)],
        "alphaSkippedMaterials": [materials[index].get("name", f"material-{index}") for index, _ in base_color_materials if index not in alpha_target_indices],
        "lodIncluded": False,
        "admission": "REVIEW_PACKAGE_ONLY_NOT_IMPORTED",
    }
    (output_dir / "provenance.json").write_text(
        json.dumps(metadata, ensure_ascii=False, indent=2, sort_keys=True), encoding="utf-8"
    )
    return metadata


def prepare_all(output_root=None):
    reports = []
    if output_root is not None:
        root = Path(output_root)
        root.mkdir(parents=True, exist_ok=True)
        for asset_id in PROBE.CANDIDATE_IDS:
            reports.append(prepare_candidate(asset_id, root / asset_id))
        readme = [
            "# Poly Haven vegetation alpha review packages",
            "",
            "These are derived review packages only. They are not imported into the game or runtime manifest.",
            "The official 1K alpha map is combined with the diffuse texture as RGBA PNG.",
            "The source glTF exports contain no LOD nodes; LOD generation and visual acceptance remain open.",
            "",
        ]
        for report in reports:
            readme.append(f"- {report['id']}: {report['preparedImages'][0]['width']}x{report['preparedImages'][0]['height']} RGBA, {report['preparedImages'][0]['derivedBytes']} bytes; CC0; source revision {report['sourceRevision']}.")
        (root / "README.md").write_text("\\n".join(readme), encoding="utf-8")
        return reports

    with tempfile.TemporaryDirectory(prefix="chernobyl-vegetation-alpha-review-") as temp_dir:
        root = Path(temp_dir)
        for asset_id in PROBE.CANDIDATE_IDS:
            reports.append(prepare_candidate(asset_id, root / asset_id))
    return reports


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Prepare corrected alpha-texture review packages.")
    parser.add_argument("--output", type=Path, help="Persist review packages in this directory.")
    args = parser.parse_args()
    for report in prepare_all(args.output):
        print(json.dumps(report, ensure_ascii=False, sort_keys=True))
