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
    "dimensions": [140.0, 95.0, 120.0],
    "authors": {"Rico Cilliers": "All"},
}
files = {
    "gltf": {
        "1k": {
            "shrub_03_1k.gltf": {
                "url": "https://dl.polyhaven.org/shrub_03_1k.gltf",
                "size": 1000,
                "md5": "b" * 32,
                "include": {"shrub_03.bin": {"size": 500}},
            }
        },
        "2k": {
            "shrub_03_2k.gltf": {
                "url": "https://dl.polyhaven.org/shrub_03_2k.gltf",
                "size": 2000,
                "md5": "c" * 32,
            }
        },
    }
}

try:
    def fake_request(url):
        return info if "/info/" in url else files

    MODULE.MODULE.request_json = fake_request
    result = MODULE.inspect_candidate()
    assert result["sourceRevision"] == "a" * 40
    assert result["triangleCount"] == 17000
    assert result["variantPath"] == "gltf/1k/shrub_03_1k.gltf"
    assert result["packageBytes"] == 1500
    assert result["admission"] == "CANDIDATE_ONLY_NOT_IMPORTED"

    info["polycount"] = 120001
    try:
        MODULE.inspect_candidate()
    except RuntimeError as error:
        assert "triangle count" in str(error)
    else:
        raise AssertionError("over-budget model candidate was accepted")

    info["polycount"] = 17000
    info["files_hash"] = "bad-revision"
    try:
        MODULE.inspect_candidate()
    except RuntimeError as error:
        assert "files_hash" in str(error)
    else:
        raise AssertionError("candidate without immutable revision was accepted")
finally:
    MODULE.MODULE.request_json = original_request_json

print("Poly Haven candidate probe: revision, 1K variant and mobile budget tests PASS")
