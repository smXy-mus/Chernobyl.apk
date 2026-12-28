#!/usr/bin/env python3
"""Audit physical source dimensions, intended world scale and per-instance transforms."""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "assets/manifest/runtime-assets.json").read_text(encoding="utf-8"))
local = DATA.get("localAssets", {})
models = {path: item for path, item in local.items() if path.endswith(".glb")}
if len(models) != 21:
    raise SystemExit(f"Model transform audit failed: expected 21 sourced models, got {len(models)}")

def vector(value, length, label, positive=False):
    if not isinstance(value, list) or len(value) != length:
        raise SystemExit(f"Model transform audit failed: invalid {label}")
    try:
        values = [float(part) for part in value]
    except (TypeError, ValueError):
        raise SystemExit(f"Model transform audit failed: non-numeric {label}")
    if not all(math.isfinite(part) and (not positive or part > 0) for part in values):
        raise SystemExit(f"Model transform audit failed: non-finite or non-positive {label}")
    return values

placement_count = 0
for path, asset in sorted(models.items()):
    label = Path(path).stem
    source_cm = vector(asset.get("sourceDimensionsCm"), 3, label + " sourceDimensionsCm", True)
    scaled_m = vector(asset.get("scaledDimensionsMeters"), 3, label + " scaledDimensionsMeters", True)
    base_scale = vector(asset.get("scale"), 3, label + " scale", True)
    target_max = float(asset.get("intendedMaxDimensionMeters", 0))
    if not math.isfinite(target_max) or target_max <= 0:
        raise SystemExit(f"Model transform audit failed: {label} has no intended physical size")
    if max(base_scale) - min(base_scale) > 1e-6:
        raise SystemExit(f"Model transform audit failed: {label} uses non-uniform base scale")
    calculated = [round(source_cm[i] * base_scale[i] / 100.0, 6) for i in range(3)]
    if any(abs(calculated[i] - scaled_m[i]) > 0.002 for i in range(3)):
        raise SystemExit(f"Model transform audit failed: {label} scaled bounds disagree with source dimensions")
    if abs(max(scaled_m) - target_max) > max(0.005, target_max * 0.01):
        raise SystemExit(f"Model transform audit failed: {label} maximum world dimension {max(scaled_m):.3f} m != intended {target_max:.3f} m")
    instances = asset.get("instances")
    transforms = instances if isinstance(instances, list) else [{
        "position": asset.get("position"),
        "rotation": asset.get("rotation", [0, 0, 0]),
        "scale": base_scale,
    }]
    if not transforms:
        raise SystemExit(f"Model transform audit failed: {label} has an empty instances array")
    for index, transform in enumerate(transforms):
        pos = vector(transform.get("position"), 3, f"{label}[{index}] position")
        rot = vector(transform.get("rotation", [0, 0, 0]), 3, f"{label}[{index}] rotation")
        scale = vector(transform.get("scale", base_scale), 3, f"{label}[{index}] scale", True)
        if max(scale) - min(scale) > 1e-6:
            raise SystemExit(f"Model transform audit failed: {label}[{index}] uses non-uniform instance scale")
        ratio = scale[0] / base_scale[0]
        if not 0.9 <= ratio <= 1.1:
            raise SystemExit(f"Model transform audit failed: {label}[{index}] scale override {ratio:.3f} is outside the reviewed ±10% variation")
        instance_max = max(scaled_m) * ratio
        if not math.isfinite(instance_max) or instance_max <= 0:
            raise SystemExit(f"Model transform audit failed: {label}[{index}] has invalid effective bounds")
        placement_count += 1

print(f"Model transform audit: PASS — {len(models)} source models, {placement_count} placements; source dimensions, intended world size, uniform scales and finite transforms verified.")
