#!/usr/bin/env python3
"""Offline tests for Poly Haven foliage alpha-map preparation."""
import hashlib
import importlib.util
import json
import tempfile
from io import BytesIO
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "prepare-polyhaven-vegetation.py"
SPEC = importlib.util.spec_from_file_location("polyhaven_vegetation_prepare", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


def image_bytes(mode, size, color, fmt):
    image = Image.new(mode, size, color)
    output = BytesIO()
    image.save(output, format=fmt)
    return output.getvalue()


diffuse = image_bytes("RGB", (4, 4), (35, 80, 42), "JPEG")
normal = image_bytes("RGB", (4, 4), (128, 128, 255), "JPEG")
alpha = Image.new("L", (4, 4), 0)
for x in range(2):
    for y in range(4):
        alpha.putpixel((x, y), 255)
alpha_out = BytesIO()
alpha.save(alpha_out, format="PNG")
alpha_payload = alpha_out.getvalue()
buffer = b"model-buffer"
gltf_bytes = json.dumps({
    "asset": {"version": "2.0"},
    "buffers": [{"uri": "model.bin", "byteLength": len(buffer)}],
    "images": [
        {"uri": "textures/diffuse.jpg", "mimeType": "image/jpeg"},
        {"uri": "textures/normal.jpg", "mimeType": "image/jpeg"},
        {"uri": "textures/branch.jpg", "mimeType": "image/jpeg"},
    ],
    "textures": [{"source": 0}, {"source": 1}, {"source": 2}],
    "materials": [
        {
            "name": "leaves",
            "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}},
            "normalTexture": {"index": 1},
        },
        {
            "name": "branch bark",
            "pbrMetallicRoughness": {"baseColorTexture": {"index": 2}},
        },
    ],
}).encode("utf-8")

candidate = {
    "id": "shrub_03",
    "license": "CC0-1.0",
    "author": "Rico Cilliers",
    "sourcePage": "https://polyhaven.com/a/shrub_03",
    "sourceRevision": "a" * 40,
    "sourceURL": "https://assets.invalid/model.gltf",
    "sourceBytes": len(gltf_bytes),
    "sourceMD5": hashlib.md5(gltf_bytes).hexdigest(),
    "alphaMap": {
        "url": "https://assets.invalid/alpha.png",
        "size": len(alpha_payload),
        "md5": hashlib.md5(alpha_payload).hexdigest(),
    },
    "dependencyFiles": [
        {"path": "model.bin", "url": "https://assets.invalid/model.bin", "size": len(buffer), "md5": hashlib.md5(buffer).hexdigest()},
        {"path": "textures/diffuse.jpg", "url": "https://assets.invalid/diffuse.jpg", "size": len(diffuse), "md5": hashlib.md5(diffuse).hexdigest()},
        {"path": "textures/normal.jpg", "url": "https://assets.invalid/normal.jpg", "size": len(normal), "md5": hashlib.md5(normal).hexdigest()},
        {"path": "textures/branch.jpg", "url": "https://assets.invalid/branch.jpg", "size": len(normal), "md5": hashlib.md5(normal).hexdigest()},
    ],
}
payloads = {
    candidate["sourceURL"]: gltf_bytes,
    candidate["alphaMap"]["url"]: alpha_payload,
    candidate["dependencyFiles"][0]["url"]: buffer,
    candidate["dependencyFiles"][1]["url"]: diffuse,
    candidate["dependencyFiles"][2]["url"]: normal,
    candidate["dependencyFiles"][3]["url"]: normal,
}
original_inspect = MODULE.PROBE.inspect_candidate
original_request = MODULE.PROBE.MODULE.request_bytes
try:
    MODULE.PROBE.inspect_candidate = lambda asset_id: candidate
    MODULE.PROBE.MODULE.request_bytes = lambda url: payloads[url]
    with tempfile.TemporaryDirectory() as temp_dir:
        report = MODULE.prepare_candidate("shrub_03", Path(temp_dir) / "shrub_03")
        output_dir = Path(temp_dir) / "shrub_03"
        prepared = Image.open(output_dir / report["preparedImages"][0]["derivedTexture"])
        assert prepared.mode == "RGBA"
        assert prepared.size == (4, 4)
        assert prepared.getpixel((0, 0))[3] == 255
        assert prepared.getpixel((3, 0))[3] == 0
        fixed = json.loads((output_dir / "shrub_03_alpha_fixed.gltf").read_text(encoding="utf-8"))
        assert fixed["images"][0]["mimeType"] == "image/png"
        assert fixed["images"][2]["mimeType"] == "image/jpeg"
        assert fixed["materials"][0]["alphaMode"] == "MASK"
        assert "alphaMode" not in fixed["materials"][1]
        assert report["alphaAppliedMaterials"] == ["leaves"]
        assert report["alphaSkippedMaterials"] == ["branch bark"]
        assert report["admission"] == "REVIEW_PACKAGE_ONLY_NOT_IMPORTED"
        assert (output_dir / "provenance.json").exists()

    # A mismatched alpha map must never be stretched or silently resampled.
    wrong_image = Image.new("L", (2, 2), 0)
    wrong_image.putpixel((0, 0), 255)
    wrong_output = BytesIO()
    wrong_image.save(wrong_output, format="PNG")
    wrong_alpha = wrong_output.getvalue()
    payloads[candidate["alphaMap"]["url"]] = wrong_alpha
    candidate["alphaMap"]["size"] = len(wrong_alpha)
    candidate["alphaMap"]["md5"] = hashlib.md5(wrong_alpha).hexdigest()
    try:
        with tempfile.TemporaryDirectory() as temp_dir:
            MODULE.prepare_candidate("shrub_03", Path(temp_dir) / "shrub_03")
    except RuntimeError as error:
        assert "dimensions differ" in str(error)
    else:
        raise AssertionError("mismatched alpha-map dimensions were accepted")
finally:
    MODULE.PROBE.inspect_candidate = original_inspect
    MODULE.PROBE.MODULE.request_bytes = original_request

print("Poly Haven alpha preparation: source checksums, RGBA composition, glTF material update and dimension guard PASS")
