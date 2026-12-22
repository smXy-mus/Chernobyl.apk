#!/usr/bin/env python3
"""Offline package-integrity and glTF structure tests for vegetation candidates."""
import hashlib
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "inspect-polyhaven-candidate-package.py"
SPEC = importlib.util.spec_from_file_location("polyhaven_candidate_package", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

def make_jpeg(width, height):
    components = bytes([1, 0x11, 0, 2, 0x11, 0, 3, 0x11, 0])
    return (
        bytes([0xFF, 0xD8, 0xFF, 0xC0])
        + (17).to_bytes(2, "big")
        + bytes([8])
        + height.to_bytes(2, "big")
        + width.to_bytes(2, "big")
        + bytes([3])
        + components
        + bytes([0xFF, 0xD9])
    )


def make_png(width, height, color_type=0):
    return (
        bytes([0x89]) + b"PNG" + bytes([13, 10, 26, 10])
        + (13).to_bytes(4, "big")
        + b"IHDR"
        + width.to_bytes(4, "big")
        + height.to_bytes(4, "big")
        + bytes([8, color_type, 0, 0, 0])
    )

buffer = b"abc"
albedo = make_jpeg(1024, 1024)
normal = make_jpeg(1024, 1024)
alpha_mask = make_png(1024, 1024)
source = json.dumps({
    "asset": {"version": "2.0"},
    "buffers": [{"uri": "shrub_03.bin", "byteLength": 3}],
    "bufferViews": [],
    "images": [
        {"uri": "textures/albedo.jpg", "mimeType": "image/jpeg"},
        {"uri": "textures/normal.jpg", "mimeType": "image/jpeg"},
    ],
    "textures": [{"source": 0}, {"source": 1}],
    "materials": [{
        "name": "leaf-material",
        "alphaMode": "MASK",
        "alphaCutoff": 0.45,
        "doubleSided": True,
        "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}},
        "normalTexture": {"index": 1},
    }],
    "accessors": [{"type": "VEC3", "count": 1}, {"type": "VEC4", "count": 1, "min": [0, 0, 0, 0.2], "max": [1, 1, 1, 1]}],
    "meshes": [{"primitives": [{"attributes": {"POSITION": 0, "COLOR_0": 1}, "material": 0}]}],
    "nodes": [{"name": "shrub_03_LOD0", "mesh": 0}],
    "scenes": [{"nodes": [0]}],
}).encode("utf-8")

candidate = {
    "id": "shrub_03",
    "sourceRevision": "a" * 40,
    "sourceURL": "https://assets.invalid/shrub_03.gltf",
    "sourceBytes": len(source),
    "sourceMD5": hashlib.md5(source).hexdigest(),
    "alphaMap": {
        "variantPath": "png/1k/shrub_03/shrub_03_alpha_1k.png",
        "url": "https://assets.invalid/alpha.png",
        "size": len(alpha_mask),
        "md5": hashlib.md5(alpha_mask).hexdigest(),
    },
    "dependencyFiles": [
        {"path": "shrub_03.bin", "url": "https://assets.invalid/shrub_03.bin", "size": len(buffer), "md5": hashlib.md5(buffer).hexdigest()},
        {"path": "textures/albedo.jpg", "url": "https://assets.invalid/albedo.jpg", "size": len(albedo), "md5": hashlib.md5(albedo).hexdigest()},
        {"path": "textures/normal.jpg", "url": "https://assets.invalid/normal.jpg", "size": len(normal), "md5": hashlib.md5(normal).hexdigest()},
    ],
}
payloads = {
    candidate["sourceURL"]: source,
    candidate["dependencyFiles"][0]["url"]: buffer,
    candidate["dependencyFiles"][1]["url"]: albedo,
    candidate["dependencyFiles"][2]["url"]: normal,
    candidate["alphaMap"]["url"]: alpha_mask,
}

original_inspect = MODULE.PROBE.inspect_candidate
original_request = MODULE.PROBE.MODULE.request_bytes
assert MODULE._safe_relative_uri("textures\\leaf.jpg", "separator test") == "textures/leaf.jpg"
for unsafe in ("../escape.bin", "textures/../escape.bin", "%2e%2e/escape.bin"):
    try:
        MODULE._safe_relative_uri(unsafe, "traversal test")
    except RuntimeError as error:
        assert "unsafe relative URI" in str(error)
    else:
        raise AssertionError(f"unsafe URI was accepted: {unsafe}")
try:
    MODULE.PROBE.inspect_candidate = lambda asset_id: candidate
    MODULE.PROBE.MODULE.request_bytes = lambda url: payloads[url]
    result = MODULE.inspect_package()
    assert result["sourceMD5Verified"] is True
    assert result["dependencyFilesVerified"] == 3
    assert result["auxiliaryAlphaMap"]["verified"] is True
    assert result["auxiliaryAlphaMap"]["size"] == len(alpha_mask)
    assert result["auxiliaryAlphaMap"]["imageInfo"]["width"] == 1024
    assert result["auxiliaryAlphaMap"]["imageInfo"]["height"] == 1024
    assert result["materials"][0]["alphaMapDimensionsMatchBaseColor"] is True
    assert result["images"][0]["imageInfo"]["format"] == "jpeg"
    assert result["packageBytesVerified"] == len(source) + len(buffer) + len(albedo) + len(normal)
    assert result["materialCount"] == 1
    assert result["materials"][0]["alphaMode"] == "MASK"
    assert result["materials"][0]["doubleSided"] is True
    assert result["materials"][0]["alphaCoverageSource"] == "vertexColorAlpha"
    assert result["materials"][0]["alphaCoverageWarning"] is False
    assert result["meshReports"][0]["primitives"][0]["vertexColorAlpha"]["min"] == 0.2
    assert result["alphaCoverageWarnings"] == []
    assert result["lodNodeNames"] == ["shrub_03_LOD0"]
    assert result["unreferencedDependencies"] == []
    assert result["validatedAccessorCount"] == 2
    assert result["validatedSceneGraphNodes"] == 1

    bad = json.loads(source.decode("utf-8"))
    bad["meshes"][0]["primitives"][0]["attributes"]["POSITION"] = 99
    try:
        MODULE._validate_gltf_references(bad, {"shrub_03.bin": {"size": 3}}, "shrub_03")
    except RuntimeError as error:
        assert "invalid accessor" in str(error)
    else:
        raise AssertionError("invalid mesh accessor was accepted")

    bad = json.loads(source.decode("utf-8"))
    bad["nodes"][0]["children"] = [9]
    try:
        MODULE._validate_gltf_references(bad, {"shrub_03.bin": {"size": 3}}, "shrub_03")
    except RuntimeError as error:
        assert "invalid child" in str(error)
    else:
        raise AssertionError("invalid node child was accepted")

    bad = json.loads(source.decode("utf-8"))
    bad["nodes"][0]["extensions"] = {"MSFT_lod": {"ids": [9]}}
    try:
        MODULE._validate_gltf_references(bad, {"shrub_03.bin": {"size": 3}}, "shrub_03")
    except RuntimeError as error:
        assert "MSFT_lod" in str(error)
    else:
        raise AssertionError("invalid LOD reference was accepted")

    bad = json.loads(source.decode("utf-8"))
    bad["bufferViews"] = [{"buffer": 0, "byteOffset": 2, "byteLength": 2}]
    try:
        MODULE._validate_gltf_references(bad, {"shrub_03.bin": {"size": 3}}, "shrub_03")
    except RuntimeError as error:
        assert "exceeds its source buffer" in str(error)
    else:
        raise AssertionError("out-of-range bufferView was accepted")

    candidate["dependencyFiles"][0]["md5"] = "0" * 32
    try:
        MODULE.inspect_package()
    except RuntimeError as error:
        assert "MD5 mismatch" in str(error)
    else:
        raise AssertionError("package with a dependency MD5 mismatch was accepted")

    candidate["dependencyFiles"][0]["md5"] = hashlib.md5(buffer).hexdigest()
    candidate["dependencyFiles"][0]["path"] = "../escape.bin"
    try:
        MODULE.inspect_package()
    except RuntimeError as error:
        assert "unsafe relative URI" in str(error)
    else:
        raise AssertionError("package with a traversal path was accepted")

    candidate["dependencyFiles"][0]["path"] = "shrub_03.bin"
    bad_source = json.dumps({
        "asset": {"version": "2.0"},
        "buffers": [{"uri": "../escape.bin", "byteLength": 3}],
    }).encode("utf-8")
    payloads[candidate["sourceURL"]] = bad_source
    candidate["sourceBytes"] = len(bad_source)
    candidate["sourceMD5"] = hashlib.md5(bad_source).hexdigest()
    try:
        MODULE.inspect_package()
    except RuntimeError as error:
        assert "unsafe relative URI" in str(error)
    else:
        raise AssertionError("glTF with a traversal URI was accepted")
finally:
    MODULE.PROBE.inspect_candidate = original_inspect
    MODULE.PROBE.MODULE.request_bytes = original_request

print("Poly Haven package inspector: source/dependency hashes, glTF references, materials, alpha and LOD tests PASS")
