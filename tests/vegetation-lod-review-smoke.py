#!/usr/bin/env python3
"""Offline tests for review-only vegetation LOD generation."""
import importlib.util
import json
import struct
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "vegetation_lod_review", ROOT / "scripts" / "build-vegetation-lod-review.py"
)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


def make_glb(path, indices_count):
    document = {
        "asset": {"version": "2.0"},
        "accessors": [{"count": indices_count, "type": "SCALAR"}],
        "meshes": [{"primitives": [{"attributes": {}, "indices": 0, "material": 0}]}],
        "materials": [{"name": "foliage", "alphaMode": "MASK", "alphaCutoff": 0.5}],
    }
    encoded = json.dumps(document, separators=(",", ":")).encode("utf-8")
    encoded += b" " * ((4 - len(encoded) % 4) % 4)
    chunk = struct.pack("<II", len(encoded), 0x4E4F534A) + encoded
    Path(path).write_bytes(b"glTF" + struct.pack("<II", 2, 12 + len(chunk)) + chunk)


with tempfile.TemporaryDirectory(prefix="chernobyl-lod-smoke-") as temp:
    root = Path(temp)
    source = root / "shrub_03_alpha_fixed.gltf"
    source.write_text(json.dumps({
        "asset": {"version": "2.0"},
        "accessors": [{"count": 900, "type": "SCALAR"}],
        "meshes": [{"primitives": [{"attributes": {}, "indices": 0, "material": 0}]}],
        "materials": [{"name": "foliage", "alphaMode": "MASK", "alphaCutoff": 0.5}],
    }), encoding="utf-8")

    def fake_runner(command, **kwargs):
        ratio = float(command[command.index("--ratio") + 1])
        make_glb(command[3], int(900 * ratio))
        return type("Result", (), {"returncode": 0, "stdout": "", "stderr": ""})()

    report = MODULE.generate_candidate_lods(
        "shrub_03", source, root / "out", tool="gltf-transform", runner=fake_runner
    )
    assert report["sourceTriangles"] == 300
    assert [item["triangles"] for item in report["levels"]] == [195, 105]
    assert report["lodChainStatus"] == "REVIEW_CANDIDATE"
    assert all(item["status"] == "REDUCED_REVIEW_CANDIDATE" for item in report["levels"])
    assert MODULE.lod_levels_for("shrub_03") == (("lod1", 0.65), ("lod2", 0.35))
    assert MODULE.lod_levels_for("tree_small_02") == (("lod1", 0.20), ("lod2", 0.05))
    tree_report = MODULE.generate_candidate_lods(
        "tree_small_02", source, root / "tree-out", tool="gltf-transform", runner=fake_runner
    )
    assert [item["targetVertexRatio"] for item in tree_report["levels"]] == [0.20, 0.05]
    assert [item["triangles"] for item in tree_report["levels"]] == [60, 15]
    assert (root / "out" / "shrub_03_lod1.glb").is_file()
    assert (root / "out" / "lod-review.json").is_file()

    def no_reduction(command, **kwargs):
        make_glb(command[3], 900)
        return type("Result", (), {"returncode": 0, "stdout": "", "stderr": ""})()

    rejected = MODULE.generate_candidate_lods(
        "shrub_03", source, root / "rejected", tool="gltf-transform", runner=no_reduction
    )
    assert rejected["lodChainStatus"] == "REJECTED"
    assert rejected["levels"][0]["status"] == "REJECTED_NO_TRIANGLE_REDUCTION"

    bad = root / "bad.gltf"
    bad.write_text(json.dumps({
        "asset": {"version": "2.0"},
        "accessors": [{"count": 9, "type": "SCALAR"}],
        "meshes": [{"primitives": [{"attributes": {}, "indices": 0, "material": 0}]}],
        "materials": [{"name": "foliage", "alphaMode": "BLEND"}],
    }), encoding="utf-8")
    try:
        MODULE.generate_candidate_lods("shrub_03", bad, root / "bad-out", runner=fake_runner)
    except RuntimeError as error:
        assert "alpha MASK" in str(error)
    else:
        raise AssertionError("source without alpha MASK was accepted")

print("Vegetation LOD review smoke: GLB validation, reduction chain, alpha-mask preservation and rejection tests PASS")
