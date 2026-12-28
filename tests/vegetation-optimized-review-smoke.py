#!/usr/bin/env python3
"""Offline tests for Meshopt/KTX2 vegetation LOD packaging."""
import importlib.util
import json
import struct
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "vegetation_optimized_review", ROOT / "scripts" / "build-vegetation-optimized-review.py"
)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


def write_glb(path, document):
    encoded = json.dumps(document, separators=(",", ":")).encode("utf-8")
    encoded += b" " * ((4 - len(encoded) % 4) % 4)
    chunk = struct.pack("<II", len(encoded), 0x4E4F534A) + encoded
    Path(path).write_bytes(b"glTF" + struct.pack("<II", 2, 12 + len(chunk)) + chunk)


def model_doc(compressed=False):
    doc = {
        "asset": {"version": "2.0"},
        "accessors": [{"count": 300, "type": "SCALAR"}],
        "meshes": [{"primitives": [{"attributes": {}, "indices": 0, "material": 0}]}],
        "materials": [{"name": "leaves", "alphaMode": "MASK", "alphaCutoff": 0.5}],
        "images": [{"mimeType": "image/ktx2", "bufferView": 0}] if compressed else [{"mimeType": "image/png", "bufferView": 0}],
        "textures": [{"extensions": {"KHR_texture_basisu": {"source": 0}}}] if compressed else [{"source": 0}],
        "bufferViews": [{"buffer": 0, "byteLength": 4, "extensions": {"EXT_meshopt_compression": {"buffer": 0, "byteLength": 4}}}] if compressed else [{"buffer": 0, "byteLength": 4}],
    }
    if compressed:
        doc["extensionsUsed"] = ["KHR_texture_basisu", "EXT_meshopt_compression"]
    return doc


with tempfile.TemporaryDirectory(prefix="chernobyl-optimized-lod-") as temp:
    root = Path(temp)
    source = root / "tree_small_02_lod1.glb"
    output = root / "tree_small_02_lod1_meshopt_ktx2.glb"
    write_glb(source, model_doc(False))

    def fake_runner(command, **kwargs):
        assert command[1] in ("optimize", "uastc", "etc1s")
        if command[1] == "optimize":
            assert "--compress" in command and command[command.index("--compress") + 1] == "meshopt"
            assert "--texture-compress" in command and command[command.index("--texture-compress") + 1] == "false"
            write_glb(command[3], model_doc(False))
        elif command[1] == "uastc":
            assert command[command.index("--slots") + 1] == "{normalTexture}"
            assert command[command.index("--level") + 1] == "1"
            write_glb(command[3], model_doc(True))
        else:
            assert command[command.index("--quality") + 1] == "255"
            write_glb(command[3], model_doc(True))
        return type("Result", (), {"returncode": 0, "stdout": "", "stderr": ""})()

    report = MODULE.optimize_lod("tree_small_02", "lod1", source, output, runner=fake_runner)
    assert report["sourceTriangles"] == 100
    assert report["outputTriangles"] == 100
    assert report["ktx2TextureCount"] == 1
    assert report["meshoptBufferViewCount"] == 1
    assert report["admission"] == "OPTIMIZED_REVIEW_ONLY_NOT_IMPORTED"
    assert report["status"] == "OPTIMIZED"

    def timed_out_runner(command, **kwargs):
        if command[1] == "optimize":
            write_glb(command[3], model_doc(False))
            return type("Result", (), {"returncode": 0, "stdout": "", "stderr": ""})()
        Path(command[3]).write_bytes(b"partial output")
        raise subprocess.TimeoutExpired(command, kwargs["timeout"], stderr=b"UASTC encoder still running")

    timed_out_output = root / "timed-out.glb"
    timed_out = MODULE.optimize_lod(
        "tree_small_02", "lod1", source, timed_out_output,
        runner=timed_out_runner, timeout=7
    )
    assert timed_out["status"] == "OPTIMIZATION_TIMEOUT_REVIEW_REQUIRED"
    assert timed_out["admission"] == "NOT_ADMITTED"
    assert timed_out["timeoutSeconds"] == 7
    assert timed_out["failedStage"] == "normal_uastc"
    assert "UASTC encoder still running" in timed_out["error"]
    assert not timed_out_output.exists(), "partial optimizer output must be removed"

    # One slow variant must not prevent the remaining seven review variants
    # from being generated and included in the summary.
    input_root = root / "all-inputs"
    output_root = root / "all-outputs"
    for asset_id in MODULE.CANDIDATES:
        for level in MODULE.LEVELS:
            folder = input_root / asset_id
            folder.mkdir(parents=True, exist_ok=True)
            write_glb(folder / f"{asset_id}_{level}.glb", model_doc(False))
    calls = []
    variant_starts = 0

    def one_timeout_then_success(command, **kwargs):
        nonlocal variant_starts
        calls.append(command[1])
        if command[1] == "optimize":
            variant_starts += 1
            if variant_starts == 1:
                Path(command[3]).write_bytes(b"partial output")
                raise subprocess.TimeoutExpired(command, kwargs["timeout"])
            write_glb(command[3], model_doc(False))
        else:
            write_glb(command[3], model_doc(True))
        return type("Result", (), {"returncode": 0, "stdout": "", "stderr": ""})()

    summary = MODULE.build_all(
        input_root, output_root, runner=one_timeout_then_success, timeout=9
    )
    assert len(summary["variants"]) == 8
    assert variant_starts == 8, "pipeline stopped after a timed-out variant"
    assert calls.count("optimize") == 8 and calls.count("uastc") == 7 and calls.count("etc1s") == 7
    assert len(summary["incompleteVariants"]) == 1
    assert summary["incompleteVariants"][0]["status"] == "OPTIMIZATION_TIMEOUT_REVIEW_REQUIRED"
    assert sum(item["status"] == "OPTIMIZED" for item in summary["variants"]) == 7
    saved_summary = json.loads((output_root / "optimized-review-summary.json").read_text())
    assert len(saved_summary["variants"]) == 8

    def missing_ktx(command, **kwargs):
        write_glb(command[3], model_doc(False))
        return type("Result", (), {"returncode": 0, "stdout": "", "stderr": ""})()

    try:
        MODULE.optimize_lod("tree_small_02", "lod1", source, root / "bad.glb", runner=missing_ktx)
    except RuntimeError as error:
        assert "no KTX2" in str(error)
    else:
        raise AssertionError("uncompressed texture output was accepted")

    def missing_meshopt(command, **kwargs):
        doc = model_doc(True)
        doc["bufferViews"][0]["extensions"] = {}
        doc["extensionsUsed"] = ["KHR_texture_basisu"]
        write_glb(command[3], doc)
        return type("Result", (), {"returncode": 0, "stdout": "", "stderr": ""})()

    try:
        MODULE.optimize_lod("tree_small_02", "lod1", source, root / "bad-meshopt.glb", runner=missing_meshopt)
    except RuntimeError as error:
        assert "no declared Meshopt" in str(error)
    else:
        raise AssertionError("output without declared Meshopt compression was accepted")

    bad = root / "bad-alpha.glb"
    doc = model_doc(True)
    doc["materials"][0]["alphaMode"] = "OPAQUE"
    write_glb(bad, doc)
    original = MODULE.read_glb
    try:
        MODULE.read_glb = lambda path: doc if Path(path) == bad else original(path)
        try:
            MODULE.validate_foliage_materials(MODULE.read_glb(bad), "bad-alpha")
        except RuntimeError as error:
            assert "masked foliage" in str(error)
        else:
            raise AssertionError("optimizer output without alpha mask was accepted")
    finally:
        MODULE.read_glb = original

print("Vegetation optimized LOD smoke: Meshopt/KTX2 markers, alpha-mask preservation and invalid-output rejection PASS")
