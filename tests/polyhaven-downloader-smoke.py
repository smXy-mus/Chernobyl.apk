#!/usr/bin/env python3
"""Regression tests for safe publication of downloaded Poly Haven GLB assets."""
import importlib.util
import tempfile
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "download-polyhaven-models.py"
SPEC = importlib.util.spec_from_file_location("polyhaven_downloader", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

with tempfile.TemporaryDirectory(prefix="chernobyl-polyhaven-test-") as temp:
    root = Path(temp)
    output = root / "models" / "existing.glb"
    output.parent.mkdir(parents=True)
    original = b"previously verified model" * 16
    output.write_bytes(original)

    missing_stage = root / "missing-stage.glb"
    try:
        MODULE.publish_verified_output(missing_stage, output)
    except RuntimeError:
        pass
    else:
        raise AssertionError("publishing a missing staged file must fail")

    if output.read_bytes() != original:
        raise AssertionError("failed publication modified the previously verified model")

    staged = root / "staged.glb"
    replacement = b"new verified model" * 32
    staged.write_bytes(replacement)
    MODULE.publish_verified_output(staged, output)

    if output.read_bytes() != replacement:
        raise AssertionError("verified staged model was not atomically published")
    if staged.exists():
        raise AssertionError("staged model remained after successful publication")

    # All 21 selected model definitions must be mandatory for a successful package build.
    expected_ids = {item["id"] for item in MODULE.ASSETS}
    if MODULE.REQUIRED_ASSET_IDS != expected_ids or len(expected_ids) != 21:
        raise AssertionError("every selected Poly Haven model must be required")

    # Reject ZIP path traversal before extracting any archive content.
    import zipfile
    archive_path = root / "unsafe.zip"
    with zipfile.ZipFile(archive_path, "w") as archive:
        archive.writestr("../escaped.txt", "must not escape")
    extraction = root / "extract"
    extraction.mkdir()
    try:
        MODULE.safe_extract(archive_path, extraction)
    except RuntimeError as error:
        if "Unsafe path" not in str(error):
            raise
    else:
        raise AssertionError("unsafe ZIP member path was accepted")
    if (root / "escaped.txt").exists():
        raise AssertionError("ZIP traversal wrote outside the extraction directory")

print("Poly Haven downloader atomic publication, required inventory and ZIP safety tests: PASS")
