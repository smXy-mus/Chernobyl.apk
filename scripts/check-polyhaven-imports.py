#!/usr/bin/env python3
"""Validate the complete pinned Poly Haven import before manifest generation."""
import importlib.util
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "download-polyhaven-models.py"
SPEC = importlib.util.spec_from_file_location("polyhaven_downloader", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

RUNTIME = json.loads((ROOT / "assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))
LOCAL = RUNTIME.get("localAssets", {})
errors = []
selected_ids = {spec["id"] for spec in MODULE.ASSETS}
if set(MODULE.PINNED_FILES_HASH) != selected_ids:
    errors.append("immutable Poly Haven source-revision lock must cover every selected model")
for asset_id, revision in MODULE.PINNED_FILES_HASH.items():
    if not re.fullmatch(r"[a-f0-9]{40}", str(revision).lower()):
        errors.append(f"{asset_id}: invalid pinned Poly Haven files_hash revision")
for spec in MODULE.ASSETS:
    relative = f"models/polyhaven/{spec['id']}.glb"
    path = ROOT / "app/src/main/assets" / relative
    metadata = LOCAL.get(relative)
    if not path.is_file() or path.stat().st_size < 128:
        errors.append(f"{relative}: missing or truncated packaged GLB")
        continue
    payload = path.read_bytes()
    if payload[:4] != b"glTF" or len(payload) < 20:
        errors.append(f"{relative}: invalid GLB header")
    elif int.from_bytes(payload[4:8], "little") != 2 or int.from_bytes(payload[8:12], "little") != len(payload):
        errors.append(f"{relative}: invalid GLB version or declared length")
    if not isinstance(metadata, dict):
        errors.append(f"{relative}: missing localAssets provenance")
        continue
    source_revision = str(metadata.get("sourceRevision", "")).lower()
    if not re.fullmatch(r"[a-f0-9]{40}", source_revision):
        errors.append(f"{relative}: missing verified immutable Poly Haven source revision")
    expected_revision = MODULE.PINNED_FILES_HASH.get(spec["id"])
    if expected_revision and source_revision != expected_revision:
        errors.append(f"{relative}: source revision does not match its enforced Poly Haven files_hash pin")
    if metadata.get("license") != "CC0-1.0":
        errors.append(f"{relative}: license must be CC0-1.0")
    if not metadata.get("author") or not metadata.get("source", "").startswith("Poly Haven CC0 model: https://polyhaven.com/a/"):
        errors.append(f"{relative}: missing author or exact source page")
    if not re.fullmatch(r"[a-fA-F0-9]{32}", str(metadata.get("sourceFileMD5", ""))):
        errors.append(f"{relative}: missing verified upstream source-file MD5")
    if not str(metadata.get("sourceFileURL", "")).startswith("https://"):
        errors.append(f"{relative}: missing exact upstream download URL")
    if not metadata.get("sourceVariantPath"):
        errors.append(f"{relative}: missing selected upstream variant path")
    if metadata.get("zone") != spec["zone"] or metadata.get("target") != spec["target"]:
        errors.append(f"{relative}: zone/target differs from the reviewed placement")
    if not isinstance(metadata.get("position"), list) or len(metadata["position"]) != 3:
        errors.append(f"{relative}: invalid world placement")
    if not isinstance(metadata.get("scale"), list) or len(metadata["scale"]) != 3:
        errors.append(f"{relative}: invalid normalized scale")

if errors:
    raise SystemExit("Poly Haven import audit failed:\n- " + "\n- ".join(errors))
print(f"Poly Haven import audit: PASS — {len(MODULE.ASSETS)} packaged GLBs, provenance, upstream MD5, placement and GLB headers.")
