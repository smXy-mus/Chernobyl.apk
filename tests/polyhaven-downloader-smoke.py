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

    # Simulate a failed copy: the previous model must remain and the hidden stage must be cleaned.
    failed_stage = root / "failed-stage.glb"
    failed_stage.write_bytes(b"verified replacement" * 16)
    original_after_success = output.read_bytes()
    real_copyfile = MODULE.shutil.copyfile
    def fail_copy(_source, _destination):
        raise OSError("simulated interrupted copy")
    MODULE.shutil.copyfile = fail_copy
    try:
        try:
            MODULE.publish_verified_output(failed_stage, output)
        except OSError:
            pass
        else:
            raise AssertionError("copy failure should abort publication")
    finally:
        MODULE.shutil.copyfile = real_copyfile
    if output.read_bytes() != original_after_success:
        raise AssertionError("copy failure modified the previously published model")
    if (output.parent / ("." + output.name + ".staging")).exists():
        raise AssertionError("hidden staging file was not cleaned after copy failure")

    # All 21 selected model definitions must be mandatory for a successful package build.
    expected_ids = {item["id"] for item in MODULE.ASSETS}
    if MODULE.REQUIRED_ASSET_IDS != expected_ids or len(expected_ids) != 21:
        raise AssertionError("every selected Poly Haven model must be required")

    # The current importer locks six selected models to immutable Poly Haven revisions.
    import re
    pins = MODULE.PINNED_FILES_HASH
    if len(pins) != 6 or not set(pins).issubset(expected_ids):
        raise AssertionError("the six enforced Poly Haven source-revision pins must reference selected models")
    if any(not re.fullmatch(r"[a-f0-9]{40}", value) for value in pins.values()):
        raise AssertionError("Poly Haven files_hash pins must be 40-character hexadecimal revisions")
    if "SOURCE_REVISION_CANDIDATE" not in MODULE.__doc__:
        # The downloader must emit revision candidates in CI logs so the remaining
        # reviewed source revisions can be promoted into the immutable pin map.
        source = SCRIPT.read_text(encoding="utf-8")
        if "SOURCE_REVISION_CANDIDATE" not in source:
            raise AssertionError("downloader must expose verified source revision candidates in CI logs")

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
