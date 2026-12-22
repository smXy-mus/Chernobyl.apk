#!/usr/bin/env python3
"""Offline regression tests for the Poly Haven vegetation candidate probe."""
import importlib.util
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "probe-polyhaven-candidate.py"
SPEC = importlib.util.spec_from_file_location("polyhaven_candidate_probe", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

original_request_json = MODULE.MODULE.request_json

info = {
    "type": 2,
    "files_hash": "a" * 40,
    "polycount": 17000,
    "dimensions": [1400.0, 95.0, 1200.0],
    "authors": {"Rico Cilliers": "All"},
}
files = {
    "gltf": {
        "1k": {
            "gltf": {
                "url": "https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/shrub_03/shrub_03_1k.gltf",
                "size": 1000,
                "md5": "b" * 32,
                "include": {
                    "shrub_03.bin": {
                        "size": 500,
                        "md5": "c" * 32,
                    }
                },
            }
        },
        "2k": {
            "gltf": {
                "url": "https://dl.polyhaven.org/file/ph-assets/Models/gltf/2k/shrub_03/shrub_03_2k.gltf",
                "size": 2000,
                "md5": "d" * 32,
            }
        },
    },
    "alpha": {
        "png": {
            "1k": {
                "png": {
                    "url": "https://dl.polyhaven.org/file/ph-assets/Models/png/1k/shrub_03/shrub_03_alpha_1k.png",
                    "size": 250,
                    "md5": "e" * 32,
                }
            }
        }
    },
}

try:
    def fake_request(url):
        return info if "/info/" in url else files

    MODULE.MODULE.request_json = fake_request
    result = MODULE.inspect_candidate()
    shortlist = MODULE.inspect_candidates(("shrub_03", "shrub_04", "fern_02"))
    assert [item["id"] for item in shortlist] == ["shrub_03", "shrub_04", "fern_02"]
    assert all(item["admission"] == "CANDIDATE_ONLY_NOT_IMPORTED" for item in shortlist)
    assert result["sourceRevision"] == "a" * 40
    assert result["triangleCount"] == 17000
    assert result["variantPath"] == "gltf/1k/shrub_03/shrub_03_1k.gltf"
    assert result["dimensionsMillimeters"] == [1400.0, 95.0, 1200.0]
    assert result["dimensionsMeters"] == [1.4, 0.095, 1.2]
    assert result["packageBytes"] == 1500
    assert result["alphaMap"]["variantPath"] == "png/1k/shrub_03/shrub_03_alpha_1k.png"
    assert result["alphaMap"]["size"] == 250
    assert result["dependencyFiles"][0]["path"] == "shrub_03.bin"
    assert result["dependencyFiles"][0]["url"] == "https://dl.polyhaven.org/file/ph-assets/Models/gltf/1k/shrub_03/shrub_03.bin"
    assert result["admission"] == "CANDIDATE_ONLY_NOT_IMPORTED"

    info["polycount"] = 5_000_000
    high_poly_candidate = MODULE.inspect_candidate()
    assert high_poly_candidate["triangleCount"] == 5_000_000
    assert high_poly_candidate["optimizationRequired"] is True

    info["polycount"] = 17000
    info["files_hash"] = "bad-revision"
    try:
        MODULE.inspect_candidate()
    except RuntimeError as error:
        assert "files_hash" in str(error)
    else:
        raise AssertionError("candidate without immutable revision was accepted")

    info["files_hash"] = "a" * 40
    info["dimensions"] = [1400.0, float("nan"), 1200.0]
    try:
        MODULE.inspect_candidate()
    except RuntimeError as error:
        assert "dimensions" in str(error)
    else:
        raise AssertionError("candidate with invalid dimensions was accepted")

    info["dimensions"] = [1400.0, 95.0, 1200.0]
    files["gltf"]["1k"]["gltf"]["include"]["shrub_03.bin"]["url"] = "http://insecure.invalid/shrub_03.bin"
    try:
        MODULE.inspect_candidate()
    except RuntimeError as error:
        assert "HTTPS URL" in str(error)
    else:
        raise AssertionError("candidate with an insecure dependency URL was accepted")

    files["gltf"]["1k"]["gltf"]["include"]["shrub_03.bin"].pop("url")
    files["gltf"]["1k"]["gltf"]["include"]["../escape.bin"] = {"size": 20, "md5": "e" * 32}
    try:
        MODULE.inspect_candidate()
    except RuntimeError as error:
        assert "unsafe dependency path" in str(error)
    else:
        raise AssertionError("candidate with a path-traversal dependency was accepted")
    tree_counts = {
        "tree_small_02": 5000000,
        "jacaranda_tree": 312000,
        "fir_tree_01": 8000000,
        "pine_sapling_small": 398000,
    }
    def fake_tree_info(url):
        asset_id = url.rsplit("/", 1)[-1]
        return {
            "type": 2,
            "files_hash": "f" * 40,
            "polycount": tree_counts[asset_id],
            "dimensions": [4600.0, 2100.0, 1900.0],
            "authors": {"Rico Cilliers": "Modeling"},
        }
    MODULE.MODULE.request_json = fake_tree_info
    screened = MODULE.screen_tree_catalog(tuple(tree_counts))
    assert [item["id"] for item in screened] == list(tree_counts)
    assert all(item["screening"] == "CANDIDATE_METADATA_ONLY" for item in screened)
    assert all(item["optimizationRequired"] for item in screened)
    assert all(item["admission"] == "NOT_DOWNLOADED_NOT_IMPORTED" for item in screened)
    assert screened[0]["dimensionsMeters"] == [4.6, 2.1, 1.9]

    tree_counts["jacaranda_tree"] = 100000
    screened = MODULE.screen_tree_catalog(("jacaranda_tree",))
    assert screened[0]["screening"] == "CANDIDATE_METADATA_ONLY"
    assert screened[0]["optimizationRequired"] is False

    def fake_bad_revision(url):
        return {
            "type": 2, "files_hash": "invalid", "polycount": 1000,
            "dimensions": [1000, 1000, 1000], "authors": {},
        }
    MODULE.MODULE.request_json = fake_bad_revision
    try:
        MODULE.screen_tree_catalog(("tree_small_02",))
    except RuntimeError as error:
        assert "files_hash" in str(error)
    else:
        raise AssertionError("tree without immutable source revision was accepted")
finally:
    MODULE.MODULE.request_json = original_request_json

print("Poly Haven candidate probe: shortlist, alpha-map discovery, revision, dimensions, dependency integrity, tree catalog screening, 1K variant and optimization-flag tests PASS")
