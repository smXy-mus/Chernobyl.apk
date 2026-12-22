#!/usr/bin/env python3
"""Validate the complete pinned Poly Haven import before manifest generation."""
import importlib.util
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "scripts" / "download-polyhaven-models.py"
SPEC = importlib.util.spec_from_file_location("polyhaven_downloader", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

RUNTIME = json.loads((ROOT / "assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))
LOCAL = RUNTIME.get("localAssets", {})
ZONES = {item["id"]: item for item in RUNTIME.get("zones", [])}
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
    triangle_count = metadata.get("triangleCount")
    if not isinstance(triangle_count, int) or triangle_count <= 0:
        errors.append(f"{relative}: missing positive source triangle count")
    elif metadata.get("optimizationRequired") is not (triangle_count > 120_000):
        errors.append(f"{relative}: optimizationRequired flag does not match source triangle count")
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
    position = metadata.get("position")
    scale = metadata.get("scale")
    if not isinstance(position, list) or len(position) != 3 or not all(math.isfinite(float(v)) for v in position):
        errors.append(f"{relative}: invalid world placement")
    if not isinstance(scale, list) or len(scale) != 3 or not all(math.isfinite(float(v)) and float(v) > 0 for v in scale):
        errors.append(f"{relative}: invalid normalized scale")

    zone = ZONES.get(spec["zone"])
    if not zone or not isinstance(zone.get("center"), list) or len(zone["center"]) != 3:
        errors.append(f"{relative}: missing reviewed streaming-zone bounds")
    elif isinstance(position, list) and len(position) == 3:
        dx = float(position[0]) - float(zone["center"][0])
        dz = float(position[2]) - float(zone["center"][2])
        if math.hypot(dx, dz) >= float(zone.get("radius", 0)):
            errors.append(f"{relative}: base placement lies outside {spec['zone']}")

    instances = metadata.get("instances")
    if instances is not None:
        if not isinstance(instances, list) or not instances:
            errors.append(f"{relative}: instances must be a non-empty array when present")
        else:
            for index, instance in enumerate(instances):
                if not isinstance(instance, dict):
                    errors.append(f"{relative}: instance {index} is not an object")
                    continue
                ipos, irot, iscale = instance.get("position"), instance.get("rotation"), instance.get("scale")
                if not isinstance(ipos, list) or len(ipos) != 3 or not all(math.isfinite(float(v)) for v in ipos):
                    errors.append(f"{relative}: instance {index} has invalid position")
                    continue
                if not isinstance(irot, list) or len(irot) != 3 or not all(math.isfinite(float(v)) for v in irot):
                    errors.append(f"{relative}: instance {index} has invalid rotation")
                if not isinstance(iscale, list) or len(iscale) != 3 or not all(math.isfinite(float(v)) and float(v) > 0 for v in iscale):
                    errors.append(f"{relative}: instance {index} has invalid scale")
                if zone:
                    idx = float(ipos[0]) - float(zone["center"][0])
                    idz = float(ipos[2]) - float(zone["center"][2])
                    if math.hypot(idx, idz) >= float(zone.get("radius", 0)):
                        errors.append(f"{relative}: instance {index} lies outside {spec['zone']}")

if errors:
    raise SystemExit("Poly Haven import audit failed:\n- " + "\n- ".join(errors))
print(f"Poly Haven import audit: PASS — {len(MODULE.ASSETS)} packaged GLBs, provenance, upstream MD5, placement and GLB headers.")
