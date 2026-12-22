#!/usr/bin/env python3
"""Inspect an approved Poly Haven model candidate without importing it.

This is a discovery gate: it records the exact API revision and selected
self-contained glTF/GLB package, but never modifies the runtime asset manifest.
"""
import json
import math
import re
import urllib.parse

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import importlib.util

DOWNLOADER = ROOT / "scripts" / "download-polyhaven-models.py"
SPEC = importlib.util.spec_from_file_location("polyhaven_downloader", DOWNLOADER)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

CANDIDATE_ID = "shrub_03"
CANDIDATE_IDS = ("shrub_03", "shrub_04", "fern_02")
TREE_SCREEN_IDS = (
    "tree_small_02", "jacaranda_tree", "fir_tree_01", "island_tree_02",
    "island_tree_01", "fir_sapling_medium", "pine_tree_01",
    "quiver_tree_02", "pine_sapling_medium", "island_tree_03",
    "pine_sapling_small", "fir_sapling", "quiver_tree_01",
)
MAX_TRIANGLES = 120_000
MAX_PACKAGE_BYTES = 64 * 1024 * 1024


def _positive_size(value, label):
    try:
        size = int(value)
    except (TypeError, ValueError):
        raise RuntimeError(f"{label}: missing valid byte size")
    if size <= 0:
        raise RuntimeError(f"{label}: byte size must be positive")
    return size


def _variant_path(url):
    path = urllib.parse.urlparse(url).path
    marker = "/Models/"
    if marker not in path:
        raise RuntimeError("selected model URL does not identify its Poly Haven Models path")
    return path.split(marker, 1)[1]


def inspect_candidate(asset_id=CANDIDATE_ID):
    info = MODULE.request_json(f"https://api.polyhaven.com/info/{asset_id}")
    if int(info.get("type", -1)) != 2:
        raise RuntimeError(f"{asset_id}: official API record is not a model")

    revision = str(info.get("files_hash") or "").lower()
    if not re.fullmatch(r"[a-f0-9]{40}", revision):
        raise RuntimeError(f"{asset_id}: missing valid immutable files_hash revision")

    triangles = int(info.get("polycount") or 0)
    if triangles <= 0 or triangles > MAX_TRIANGLES:
        raise RuntimeError(
            f"{asset_id}: triangle count {triangles} is outside the 1..{MAX_TRIANGLES} screening budget"
        )

    raw_dimensions = info.get("dimensions")
    if not isinstance(raw_dimensions, list) or len(raw_dimensions) != 3:
        raise RuntimeError(f"{asset_id}: official API dimensions must contain three axes")
    try:
        dimensions_mm = [float(value) for value in raw_dimensions]
    except (TypeError, ValueError):
        raise RuntimeError(f"{asset_id}: official API dimensions are not numeric")
    if not all(math.isfinite(value) and value > 0 for value in dimensions_mm):
        raise RuntimeError(f"{asset_id}: official API dimensions must be finite and positive")
    # Poly Haven's API reports model dimensions in millimetres; convert to metres
    # for the game's world-space placement and keep the raw values for provenance.
    dimensions_m = [round(value / 1000.0, 6) for value in dimensions_mm]

    tree = MODULE.request_json(f"https://api.polyhaven.com/files/{asset_id}")
    candidates = []
    for path, record in MODULE.collect_files(tree):
        source_url = str(record.get("url", ""))
        if not source_url.startswith("https://"):
            continue
        extension = urllib.parse.urlparse(source_url).path.lower()
        if not (extension.endswith(".glb") or extension.endswith(".gltf")):
            continue
        path_text = "/".join(path).lower()
        resolution_rank = 0 if "1k" in path_text else 1 if "2k" in path_text else 2 if "4k" in path_text else 3
        format_rank = 0 if extension.endswith(".glb") else 1
        source_bytes = _positive_size(record.get("size"), asset_id)
        dependency_files = []
        for dependency_name, dependency in (record.get("include") or {}).items():
            dependency_path = str(dependency_name).replace("\\", "/")
            path_parts = dependency_path.split("/")
            if dependency_path.startswith("/") or any(part in ("", ".", "..") for part in path_parts):
                raise RuntimeError(f"{asset_id}: unsafe dependency path: {dependency_name}")
            dependency_url = str(dependency.get("url") or urllib.parse.urljoin(source_url, dependency_path))
            if not dependency_url.startswith("https://"):
                raise RuntimeError(f"{asset_id}: dependency {dependency_name} has no safe HTTPS URL")
            dependency_size = _positive_size(dependency.get("size"), dependency_name)
            dependency_md5 = str(dependency.get("md5") or "").lower()
            if dependency_md5 and not re.fullmatch(r"[a-f0-9]{32}", dependency_md5):
                raise RuntimeError(f"{asset_id}: dependency {dependency_name} has malformed MD5")
            dependency_files.append({
                "path": str(dependency_name),
                "url": dependency_url,
                "size": dependency_size,
                "md5": dependency_md5 or None,
            })
        dependency_bytes = sum(item["size"] for item in dependency_files)
        package_bytes = source_bytes + dependency_bytes
        candidates.append((
            (resolution_rank, format_rank, package_bytes),
            path,
            record,
            dependency_files,
            dependency_bytes,
            package_bytes,
        ))

    if not candidates:
        raise RuntimeError(f"{asset_id}: official API exposes no downloadable GLB/glTF variant")

    _, path, record, dependency_files, dependency_bytes, package_bytes = min(candidates, key=lambda item: item[0])
    if package_bytes <= 0 or package_bytes > MAX_PACKAGE_BYTES:
        raise RuntimeError(
            f"{asset_id}: selected package size {package_bytes} exceeds the {MAX_PACKAGE_BYTES}-byte screening budget"
        )

    source_url = str(record["url"])
    md5 = str(record.get("md5") or "").lower()
    if not re.fullmatch(r"[a-f0-9]{32}", md5):
        raise RuntimeError(f"{asset_id}: selected source variant has no valid MD5")

    alpha_candidates = []
    for alpha_path, alpha_record in MODULE.collect_files(tree):
        alpha_path_text = "/".join(alpha_path).lower()
        alpha_url = str(alpha_record.get("url", ""))
        alpha_extension = urllib.parse.urlparse(alpha_url).path.lower()
        if "alpha" not in alpha_path_text or not alpha_url.startswith("https://"):
            continue
        if not (alpha_extension.endswith(".png") or alpha_extension.endswith(".jpg") or alpha_extension.endswith(".jpeg")):
            continue
        alpha_md5 = str(alpha_record.get("md5") or "").lower()
        if not re.fullmatch(r"[a-f0-9]{32}", alpha_md5):
            continue
        alpha_resolution = 0 if "1k" in alpha_path_text else 1 if "2k" in alpha_path_text else 2 if "4k" in alpha_path_text else 3
        alpha_format = 0 if alpha_extension.endswith(".png") else 1
        alpha_candidates.append((
            (alpha_resolution, alpha_format, _positive_size(alpha_record.get("size"), asset_id)),
            {
                "variantPath": _variant_path(alpha_url),
                "url": alpha_url,
                "size": int(alpha_record["size"]),
                "md5": alpha_md5,
            },
        ))
    alpha_map = min(alpha_candidates, key=lambda item: item[0])[1] if alpha_candidates else None

    authors = info.get("authors") or {}
    return {
        "id": asset_id,
        "sourcePage": f"https://polyhaven.com/a/{asset_id}",
        "license": "CC0-1.0",
        "author": ", ".join(sorted(authors.keys())) if authors else "Poly Haven contributors",
        "sourceRevision": revision,
        "triangleCount": triangles,
        "dimensionsMillimeters": [round(value, 3) for value in dimensions_mm],
        "dimensionsMeters": dimensions_m,
        "variantPath": _variant_path(source_url),
        "sourceURL": source_url,
        "sourceMD5": md5,
        "sourceBytes": _positive_size(record.get("size"), asset_id),
        "alphaMap": alpha_map,
        "dependencyFiles": dependency_files,
        "dependencyBytes": dependency_bytes,
        "packageBytes": package_bytes,
        "admission": "CANDIDATE_ONLY_NOT_IMPORTED",
    }


def inspect_candidates(asset_ids=CANDIDATE_IDS):
    """Probe a curated shortlist; candidates remain metadata-only until admitted."""
    return [inspect_candidate(asset_id) for asset_id in asset_ids]


def screen_tree_catalog(asset_ids=TREE_SCREEN_IDS):
    """Screen the approved-source tree catalog before downloading any large model."""
    screened = []
    for asset_id in asset_ids:
        info = MODULE.request_json(f"https://api.polyhaven.com/info/{asset_id}")
        if int(info.get("type", -1)) != 2:
            raise RuntimeError(f"{asset_id}: official API record is not a model")
        revision = str(info.get("files_hash") or "").lower()
        if not re.fullmatch(r"[a-f0-9]{40}", revision):
            raise RuntimeError(f"{asset_id}: missing valid immutable files_hash revision")
        triangles = int(info.get("polycount") or 0)
        if triangles <= 0:
            raise RuntimeError(f"{asset_id}: missing positive triangle count")
        raw_dimensions = info.get("dimensions")
        if not isinstance(raw_dimensions, list) or len(raw_dimensions) != 3:
            raise RuntimeError(f"{asset_id}: official API dimensions must contain three axes")
        dimensions_mm = [float(value) for value in raw_dimensions]
        if not all(math.isfinite(value) and value > 0 for value in dimensions_mm):
            raise RuntimeError(f"{asset_id}: official API dimensions must be finite and positive")
        authors = info.get("authors") or {}
        screened.append({
            "id": asset_id,
            "sourcePage": f"https://polyhaven.com/a/{asset_id}",
            "sourceRevision": revision,
            "author": ", ".join(sorted(authors.keys())) if authors else "Poly Haven contributors",
            "triangleCount": triangles,
            "dimensionsMillimeters": [round(value, 3) for value in dimensions_mm],
            "dimensionsMeters": [round(value / 1000.0, 6) for value in dimensions_mm],
            "screeningBudget": MAX_TRIANGLES,
            "screening": "CANDIDATE_METADATA_ONLY" if triangles <= MAX_TRIANGLES else "REJECTED_TRIANGLE_BUDGET",
            "admission": "NOT_DOWNLOADED_NOT_IMPORTED",
        })
    return screened


if __name__ == "__main__":
    for candidate in inspect_candidates():
        print(json.dumps(candidate, ensure_ascii=False, sort_keys=True))
    print(json.dumps({
        "treeCatalogScreen": screen_tree_catalog(),
        "note": "Tree models are metadata-screened only; no tree model is downloaded or imported by this pass.",
    }, ensure_ascii=False, sort_keys=True))
