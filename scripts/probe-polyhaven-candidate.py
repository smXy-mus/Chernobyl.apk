#!/usr/bin/env python3
"""Inspect an approved Poly Haven model candidate without importing it.

This is a discovery gate: it records the exact API revision and lowest-resolution
self-contained glTF/GLB variant, but never modifies the runtime asset manifest.
"""
import json
import re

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
MAX_TRIANGLES = 120_000
MAX_PACKAGE_BYTES = 64 * 1024 * 1024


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

    tree = MODULE.request_json(f"https://api.polyhaven.com/files/{asset_id}")
    candidates = []
    for path, record in MODULE.collect_files(tree):
        source_url = str(record.get("url", ""))
        if not source_url.startswith("https://"):
            continue
        extension = source_url.split("?", 1)[0].lower()
        if not (extension.endswith(".glb") or extension.endswith(".gltf")):
            continue
        path_text = "/".join(path).lower()
        resolution_rank = 0 if "1k" in path_text else 1 if "2k" in path_text else 2 if "4k" in path_text else 3
        format_rank = 0 if extension.endswith(".glb") else 1
        dependencies = record.get("include") or {}
        dependency_bytes = sum(int(item.get("size", 0)) for item in dependencies.values())
        package_bytes = int(record.get("size", 0)) + dependency_bytes
        candidates.append((
            (resolution_rank, format_rank, package_bytes),
            path,
            record,
            dependency_bytes,
            package_bytes,
        ))

    if not candidates:
        raise RuntimeError(f"{asset_id}: official API exposes no downloadable GLB/glTF variant")

    _, path, record, dependency_bytes, package_bytes = min(candidates, key=lambda item: item[0])
    if package_bytes <= 0 or package_bytes > MAX_PACKAGE_BYTES:
        raise RuntimeError(
            f"{asset_id}: selected package size {package_bytes} exceeds the {MAX_PACKAGE_BYTES}-byte screening budget"
        )

    md5 = str(record.get("md5") or "").lower()
    if not re.fullmatch(r"[a-f0-9]{32}", md5):
        raise RuntimeError(f"{asset_id}: selected source variant has no valid MD5")

    authors = info.get("authors") or {}
    return {
        "id": asset_id,
        "sourcePage": f"https://polyhaven.com/a/{asset_id}",
        "license": "CC0-1.0",
        "author": ", ".join(sorted(authors.keys())) if authors else "Poly Haven contributors",
        "sourceRevision": revision,
        "triangleCount": triangles,
        "dimensions": info.get("dimensions") or [],
        "variantPath": "/".join(path),
        "sourceURL": record["url"],
        "sourceMD5": md5,
        "sourceBytes": int(record["size"]),
        "dependencyBytes": dependency_bytes,
        "packageBytes": package_bytes,
        "admission": "CANDIDATE_ONLY_NOT_IMPORTED",
    }


if __name__ == "__main__":
    print(json.dumps(inspect_candidate(), ensure_ascii=False, sort_keys=True))
