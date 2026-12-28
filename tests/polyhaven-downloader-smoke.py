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

    # Every selected model is locked to its reviewed immutable Poly Haven revision.
    import re
    pins = MODULE.PINNED_FILES_HASH
    if len(pins) != 21 or set(pins) != expected_ids:
        raise AssertionError("all 21 selected Poly Haven models must have immutable source-revision pins")
    if any(not re.fullmatch(r"[a-f0-9]{40}", value) for value in pins.values()):
        raise AssertionError("Poly Haven files_hash pins must be 40-character hexadecimal revisions")
    source = SCRIPT.read_text(encoding="utf-8")
    if "SOURCE_REVISION_CANDIDATE" not in source:
        raise AssertionError("downloader must expose verified source revision candidates in CI logs")

    # Refreshing upstream provenance must preserve reviewed instance transforms.
    reviewed_instances = [
        {"position": [-300, 0, -240], "rotation": [0, 1.2, 0], "scale": [.02, .02, .02]},
        {"position": [-210, 0, -290], "rotation": [0, 2.4, 0], "scale": [.02, .02, .02]},
    ]
    merged = MODULE.merge_model_metadata(
        {"instances": reviewed_instances, "rotation": [0, .4, 0], "customReview": "keep"},
        {"id": "shrub_02", "zone": "zone-woodland", "target": "woodland-shrubs", "position": [-235, 0, -240], "size": 0.226},
        .048603, "Rico Cilliers", "a" * 40, "b" * 32,
        "source/model.glb", "https://cdn.polyhaven.com/model.glb",
        triangle_count=5_000_000,
        source_dimensions_cm=[292.1435, 429.2874, 464.9934],
    )
    if merged.get("instances") != reviewed_instances or merged.get("rotation") != [0, .4, 0]:
        raise AssertionError("Poly Haven re-import discarded reviewed runtime placements")
    if merged.get("customReview") != "keep":
        raise AssertionError("Poly Haven metadata refresh discarded unrelated review metadata")
    if merged.get("sourceRevision") != "a" * 40 or merged.get("sourceFileMD5") != "b" * 32:
        raise AssertionError("Poly Haven provenance fields were not refreshed")
    if merged.get("triangleCount") != 5_000_000 or merged.get("optimizationRequired") is not True:
        raise AssertionError("high-poly source must be retained and explicitly marked for later optimization")
    if merged.get("sourceDimensionsCm") != [292.144, 429.287, 464.993]:
        raise AssertionError("source physical dimensions must be preserved in centimeters")
    if merged.get("scaledDimensionsMeters") != [0.141991, 0.208647, 0.226001]:
        raise AssertionError("scaled physical bounds must be calculated in meters")
    if merged.get("intendedMaxDimensionMeters") != 0.226:
        raise AssertionError("intended maximum model dimension must be recorded")
    for invalid in (None, [1, 2], [1, 0, 3], [1, float("nan"), 3]):
        try:
            MODULE.merge_model_metadata({}, {"id": "bad-model", "zone": "zone-woodland", "target": "test", "position": [0, 0, 0], "size": 0.2}, .1, "test", "a" * 40, "b" * 32, "model.glb", "https://example.invalid/model.glb", source_dimensions_cm=invalid)
        except (ValueError, TypeError):
            pass
        else:
            raise AssertionError("missing, malformed or non-positive source dimensions must be rejected")
    if "exceeds the mobile scenery budget" in source:
        raise AssertionError("the importer must not reject assets solely by triangle count")
    if source.index("updated_metadata = merge_model_metadata") > source.index("publish_verified_output(staged_output, output)\\n"):
        raise AssertionError("physical dimensions must be validated before replacing an existing model")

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
