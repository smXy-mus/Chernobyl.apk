#!/usr/bin/env python3
"""Generate compact, original CC0 environment props and ambience for CHERNOBYL_FP.

All geometry is embedded in glTF 2.0 buffers. The generated assets use only
Python's standard library plus ffmpeg for OGG Vorbis encoding.
"""
import argparse
import base64
import hashlib
import json
import math
import random
import shutil
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODEL_DIR = ROOT / "app/src/main/assets/models/environment"
AUDIO_DIR = ROOT / "app/src/main/assets/audio/ambience"
RUNTIME_FILE = ROOT / "assets/manifest/runtime-assets.json"

# Material values are deliberately muted and weathered for the Pripyat setting.
MATS = {
    "oxidized-steel": ([0.19, 0.22, 0.20, 1], 0.52, 0.88),
    "gatehouse-weathered-steel": ([0.19, 0.22, 0.20, 1], 0.52, 0.88),
    "faded-green-paint": ([0.20, 0.27, 0.21, 1], 0.18, 0.92),
    "concrete": ([0.34, 0.35, 0.32, 1], 0.0, 0.98),
    "dirty-concrete": ([0.25, 0.27, 0.25, 1], 0.0, 1.0),
    "weathered-wood": ([0.25, 0.20, 0.13, 1], 0.0, 0.98),
    "dark-rubber": ([0.075, 0.085, 0.078, 1], 0.0, 1.0),
    "glass-dull": ([0.22, 0.29, 0.27, 1], 0.08, 0.42),
    "faded-cream": ([0.55, 0.52, 0.43, 1], 0.0, 0.94),
    "signal-red": ([0.38, 0.075, 0.045, 1], 0.08, 0.48),
    "signal-amber": ([0.42, 0.29, 0.075, 1], 0.08, 0.48),
    "signal-green": ([0.12, 0.29, 0.16, 1], 0.08, 0.48),
    "stained-glass-amber": ([0.48, 0.27, 0.075, 1], 0.04, 0.34),
    "stained-glass-blue": ([0.075, 0.20, 0.31, 1], 0.04, 0.34),
    "stained-glass-green": ([0.10, 0.28, 0.20, 1], 0.04, 0.34),
    "stained-glass-red": ([0.36, 0.10, 0.075, 1], 0.04, 0.34),
    "stained-glass-yellow": ([0.55, 0.42, 0.12, 1], 0.04, 0.34),
    "river-water-dark": ([0.12, 0.19, 0.18, 1], 0.02, 0.62),
    "reed-olive": ([0.24, 0.27, 0.13, 1], 0.0, 0.96),
}

def part(name, material, xyz, scale, rotation_z=0.0, rotation_y=0.0):
    return {"name": name, "material": material, "translation": xyz, "scale": scale,
            "rotationZ": rotation_z, "rotationY": rotation_y}


PIXEL_FONT = {
    "П": ("11111", "10001", "10001", "10001", "10001", "10001", "10001"),
    "О": ("01110", "10001", "10001", "10001", "10001", "10001", "01110"),
    "Л": ("00111", "01001", "10001", "10001", "10001", "10001", "10001"),
    "І": ("00100", "00100", "00100", "00100", "00100", "00100", "00100"),
    "С": ("01111", "10000", "10000", "10000", "10000", "10000", "01111"),
    "Я": ("11110", "10001", "10001", "11110", "10100", "10010", "10001"),
    "Э": ("01111", "10000", "10000", "11110", "10000", "10000", "01111"),
    "Н": ("10001", "10001", "10001", "11111", "10001", "10001", "10001"),
    "Е": ("11111", "10000", "10000", "11110", "10000", "10000", "11111"),
    "Р": ("11110", "10001", "10001", "11110", "10000", "10000", "10000"),
    "Г": ("11111", "10000", "10000", "10000", "10000", "10000", "10000"),
    "И": ("10001", "11001", "10101", "10101", "10011", "10001", "10001"),
    "К": ("10001", "10010", "10100", "11000", "10100", "10010", "10001"),
    "Т": ("11111", "00100", "00100", "00100", "00100", "00100", "00100"),
    "М": ("10001", "11011", "10101", "10101", "10001", "10001", "10001"),
    "Й": ("00100", "00000", "10001", "11001", "10101", "10011", "10001"),
    "Ш": ("10101", "10101", "10101", "10101", "10101", "10101", "11111"),
    "А": ("00100", "01010", "10001", "10001", "11111", "10001", "10001"),
    "1": ("00100", "01100", "00100", "00100", "00100", "00100", "01110"),
}


def ferris_wheel_parts():
    """Compact, static Pripyat fairground wheel with a segmented rim and enclosed gondolas."""
    parts = []

    def beam(name, material, start, end, thickness, depth):
        dx = float(end[0]) - float(start[0])
        dy = float(end[1]) - float(start[1])
        length = math.hypot(dx, dy)
        return part(name, material,
                    [(float(start[0]) + float(end[0])) / 2,
                     (float(start[1]) + float(end[1])) / 2,
                     (float(start[2]) + float(end[2])) / 2],
                    [length, thickness, depth], rotation_z=math.atan2(dy, dx))

    radius, center_y, segments = 6.6, 8.1, 16
    # Segmented steel rim: small joints and a weathered, non-perfect silhouette.
    rim_points = []
    for i in range(segments):
        angle = math.tau * i / segments
        rim_points.append((math.sin(angle) * radius,
                           center_y + math.cos(angle) * radius, 0.0))
    for i in range(segments):
        parts.append(beam(f"outer-rim-segment-{i}", "oxidized-steel",
                          rim_points[i], rim_points[(i + 1) % segments], .22, .24))
    # Radial spokes and a secondary inner brace ring.
    for i in range(16):
        angle = math.tau * i / 16
        end = (math.sin(angle) * radius, center_y + math.cos(angle) * radius, 0.0)
        parts.append(beam(f"radial-spoke-{i}", "oxidized-steel",
                          (0.0, center_y, 0.0), end, .105, .13))
    for i in range(8):
        angle = math.tau * i / 8
        start = (math.sin(angle) * 2.25, center_y + math.cos(angle) * 2.25, .02)
        end = (math.sin(angle + math.tau / 8) * 2.25,
               center_y + math.cos(angle + math.tau / 8) * 2.25, .02)
        parts.append(beam(f"inner-hub-brace-{i}", "oxidized-steel", start, end, .13, .14))
    parts.extend([
        part("central-hub-face", "faded-green-paint", [0, center_y, .11], [.92, .92, .22]),
        part("central-hub-cap", "oxidized-steel", [0, center_y, .24], [.48, .48, .12]),
        part("axle-crossbar", "oxidized-steel", [0, center_y, -.18], [.72, .72, .36]),
    ])

    # Paired A-frame legs, rear braces and concrete footings.
    for side in (-1, 1):
        base = (side * 3.65, .22, .34)
        top = (0.0, center_y, .34)
        parts.append(beam(f"front-support-leg-{side}", "oxidized-steel", base, top, .26, .28))
        rear_base = (side * 3.65, .22, -.34)
        rear_top = (0.0, center_y, -.34)
        parts.append(beam(f"rear-support-leg-{side}", "oxidized-steel", rear_base, rear_top, .22, .24))
        parts.append(part(f"support-footing-{side}", "dirty-concrete",
                          [side * 3.65, .14, 0], [1.35, .28, 1.0]))
    parts.append(part("support-cross-tie", "oxidized-steel", [0, 1.15, 0], [7.0, .18, .24]))

    # Twelve static enclosed passenger cabins, each with a roof, floor and dark glazing.
    for i in range(12):
        angle = math.tau * i / 12
        x = math.sin(angle) * radius
        rim_y = center_y + math.cos(angle) * radius
        cabin_y = max(.82, rim_y - .82)
        z = .10
        parts.extend([
            part(f"gondola-body-{i}", "faded-green-paint", [x, cabin_y, z], [.92, .78, .82]),
            part(f"gondola-roof-{i}", "faded-cream", [x, cabin_y + .43, z], [1.08, .12, .96]),
            part(f"gondola-floor-{i}", "oxidized-steel", [x, cabin_y - .42, z], [1.02, .10, .90]),
            part(f"gondola-front-glass-{i}", "glass-dull", [x, cabin_y, z + .416], [.68, .43, .035]),
            part(f"gondola-rear-glass-{i}", "glass-dull", [x, cabin_y, z - .416], [.68, .43, .035]),
            part(f"gondola-left-glass-{i}", "glass-dull", [x - .466, cabin_y, z], [.035, .43, .58]),
            part(f"gondola-right-glass-{i}", "glass-dull", [x + .466, cabin_y, z], [.035, .43, .58]),
            part(f"gondola-hanger-{i}", "oxidized-steel", [x, cabin_y + .78, z], [.10, .62, .10]),
        ])
    return parts


def pixel_text(value, material, origin, cell=0.10, depth=0.05, spacing=1):
    """Create small, merged block lettering for unmistakable civic landmarks."""
    total_cells = len(value) * 5 + max(0, len(value) - 1) * spacing
    left = float(origin[0]) - total_cells * cell / 2.0
    result = []
    for letter_index, character in enumerate(value):
        if character == " ":
            continue
        pattern = PIXEL_FONT.get(character)
        if pattern is None:
            raise ValueError(f"Unsupported civic sign glyph: {character!r}")
        for row, line in enumerate(pattern):
            for column, bit in enumerate(line):
                if bit != "1":
                    continue
                x = left + (letter_index * (5 + spacing) + column + 0.5) * cell
                y = float(origin[1]) + (3 - row) * cell
                result.append(part(
                    f"letter-{letter_index}-{row}-{column}", material,
                    [x, y, float(origin[2])], [cell * .86, cell * .86, depth]
                ))
    return result

ASSETS = {
    "railway-signal": {
        "zone": "zone-railway", "target": "railway-signals",
        "description": "Low-poly railway signal mast with three weathered indicator lenses; visual scenery prop only.",
        "collider": {"type": "aabb", "min": [-0.26, 0.0, -0.24], "max": [0.26, 3.80, 0.24]},
        "parts": [
            part("mast", "oxidized-steel", [0, 1.9, 0], [.12, 3.8, .12]),
            part("base", "dirty-concrete", [0, .18, 0], [.48, .36, .48]),
            part("signal-housing", "faded-green-paint", [0, 2.85, 0], [.52, 1.12, .34]),
            part("red-lens", "signal-red", [0, 3.18, .19], [.25, .20, .06]),
            part("amber-lens", "signal-amber", [0, 2.86, .19], [.25, .20, .06]),
            part("green-lens", "signal-green", [0, 2.54, .19], [.25, .20, .06]),
        ],
    },
    "railway-platform-shelter": {
        "zone": "zone-railway", "target": "railway-platform-shelter",
        "description": "Compact weathered railway platform shelter with roof, rear panel and bench.",
        "parts": [
            part("left-post", "oxidized-steel", [-1.25, 1.25, -.55], [.12, 2.5, .12]),
            part("right-post", "oxidized-steel", [1.25, 1.25, -.55], [.12, 2.5, .12]),
            part("rear-post-left", "oxidized-steel", [-1.25, 1.25, .55], [.12, 2.5, .12]),
            part("rear-post-right", "oxidized-steel", [1.25, 1.25, .55], [.12, 2.5, .12]),
            part("roof", "faded-green-paint", [0, 2.48, 0], [2.85, .16, 1.5]),
            part("rear-panel", "faded-cream", [0, 1.45, .55], [2.35, 1.55, .08]),
            part("bench-seat", "weathered-wood", [0, .58, -.05], [1.85, .12, .42]),
            part("bench-support-a", "oxidized-steel", [-.72, .29, -.05], [.10, .58, .10]),
            part("bench-support-b", "oxidized-steel", [.72, .29, -.05], [.10, .58, .10]),
        ],
    },
    "pripyat-ferris-wheel-landmark-kit": {
        "zone": "zone-start", "target": "pripyat-amusement-park",
        "description": "Static, low-poly Pripyat fairground Ferris wheel with segmented steel rim, radial bracing, paired A-frame supports and twelve enclosed glazed passenger gondolas.",
        "parts": ferris_wheel_parts(),
    },
    "concrete-road-barrier": {
        "zone": "zone-start", "target": "roadside-concrete-barriers",
        "description": "Heavy weathered roadside concrete barrier with faded reflective panels.",
        "collider": {"type": "aabb", "min": [-1.325, 0.0, -0.41], "max": [1.325, 0.96, 0.41]},
        "parts": [
            part("barrier-body", "concrete", [0, .48, 0], [2.4, .96, .62]),
            part("base-foot", "dirty-concrete", [0, .12, 0], [2.65, .24, .82]),
            part("reflector-left", "faded-cream", [-.72, .55, .321], [.42, .24, .025]),
            part("reflector-right", "faded-cream", [.72, .55, .321], [.42, .24, .025]),
        ],
    },
    "soviet-road-sign": {
        "zone": "zone-start", "target": "pripyat-road-signage",
        "description": "Weathered rectangular roadside sign plate on a simple metal post; blank surface for later in-game lettering.",
        "collider": {"type": "aabb", "min": [-0.625, 0.0, -0.17], "max": [0.625, 3.10, 0.17]},
        "parts": [
            part("sign-post", "oxidized-steel", [0, 1.55, 0], [.10, 3.1, .10]),
            part("sign-panel", "faded-green-paint", [0, 2.55, 0], [1.25, .72, .10]),
            part("sign-face", "faded-cream", [0, 2.55, .057], [1.12, .59, .018]),
            part("post-foot", "dirty-concrete", [0, .12, 0], [.34, .24, .34]),
        ],
    },
    "industrial-pipe-rack": {
        "zone": "zone-industrial", "target": "industrial-pipe-racks",
        "description": "Low-poly industrial pipe rack with three horizontal pipes and two steel supports.",
        "parts": [
            part("support-left", "oxidized-steel", [-1.45, 1.0, 0], [.18, 2.0, .75]),
            part("support-right", "oxidized-steel", [1.45, 1.0, 0], [.18, 2.0, .75]),
            part("pipe-upper", "oxidized-steel", [0, 1.65, -.22], [3.05, .18, .18]),
            part("pipe-middle", "faded-green-paint", [0, 1.0, 0], [3.05, .22, .22]),
            part("pipe-lower", "oxidized-steel", [0, .38, .22], [3.05, .16, .16]),
            part("base-left", "concrete", [-1.45, .12, 0], [.52, .24, .9]),
            part("base-right", "concrete", [1.45, .12, 0], [.52, .24, .9]),
        ],
    },
    "water-pump-unit": {
        "zone": "zone-woodland", "target": "woodland-pump-house-interior",
        "description": "Small abandoned water-pump assembly with motor housing, base and pipe sections.",
        "collider": {"type": "aabb", "min": [-1.10, 0.0, -0.55], "max": [0.97, 1.56, 0.56]},
        "parts": [
            part("concrete-base", "concrete", [0, .18, 0], [1.8, .36, 1.0]),
            part("pump-body", "oxidized-steel", [0, .78, 0], [.78, .82, .72]),
            part("motor-cap", "faded-green-paint", [0, 1.28, 0], [.66, .22, .62]),
            part("pipe-left", "oxidized-steel", [-.72, .92, 0], [.65, .18, .18]),
            part("pipe-up", "oxidized-steel", [-1.0, 1.18, 0], [.18, .52, .18]),
            part("pipe-right", "oxidized-steel", [.65, .58, 0], [.62, .18, .18]),
            part("control-box", "faded-cream", [.25, 1.35, .48], [.38, .42, .16]),
        ],
    },
    "electrical-transformer": {
        "zone": "zone-woodland", "target": "woodland-utility-transformer",
        "description": "Compact outdoor electrical transformer cabinet with insulator blocks and concrete plinth.",
        "collider": {"type": "aabb", "min": [-0.70, 0.0, -0.53], "max": [0.70, 2.10, 0.53]},
        "parts": [
            part("plinth", "concrete", [0, .16, 0], [1.4, .32, 1.05]),
            part("cabinet", "faded-green-paint", [0, 1.02, 0], [1.12, 1.45, .82]),
            part("front-door", "oxidized-steel", [0, 1.02, .42], [.82, 1.08, .045]),
            part("top-cover", "oxidized-steel", [0, 1.80, 0], [1.25, .12, .94]),
            part("insulator-a", "faded-cream", [-.36, 1.98, -.22], [.16, .24, .16]),
            part("insulator-b", "faded-cream", [0, 1.98, -.22], [.16, .24, .16]),
            part("insulator-c", "faded-cream", [.36, 1.98, -.22], [.16, .24, .16]),
        ],
    },
    "drainage-grate": {
        "zone": "zone-drainage", "target": "drainage-channel-grates",
        "description": "Rectangular storm-drain grate with outer frame and parallel metal bars.",
        "parts": [
            part("outer-frame", "oxidized-steel", [0, .06, 0], [1.8, .12, 1.1]),
            *[part(f"bar-{i}", "oxidized-steel", [-.72 + i*.24, .13, 0], [.075, .12, .98]) for i in range(7)],
            part("crossbar-a", "oxidized-steel", [0, .14, -.42], [1.68, .10, .08]),
            part("crossbar-b", "oxidized-steel", [0, .14, .42], [1.68, .10, .08]),
        ],
    },
    "wooden-pallet": {
        "zone": "zone-industrial", "target": "industrial-yard-pallets",
        "description": "Weathered low-poly timber shipping pallet made from runners and deck boards.",
        "collider": {"type": "aabb", "min": [-0.56, 0.0, -0.625], "max": [0.56, 0.28, 0.625]},
        "parts": [
            part("runner-left", "weathered-wood", [-.48, .10, 0], [.16, .20, 1.1]),
            part("runner-mid", "weathered-wood", [0, .10, 0], [.16, .20, 1.1]),
            part("runner-right", "weathered-wood", [.48, .10, 0], [.16, .20, 1.1]),
            *[part(f"deck-board-{i}", "weathered-wood", [-.48 + i*.16, .24, 0], [.13, .08, 1.25]) for i in range(7)],
        ],
    },
    "park-trash-bin": {
        "zone": "zone-start", "target": "pripyat-park-furniture",
        "description": "Old public-park waste bin with metal body, rim and four short supports.",
        "collider": {"type": "aabb", "min": [-0.36, 0.0, -0.37], "max": [0.36, 1.27, 0.37]},
        "parts": [
            part("bin-body", "faded-green-paint", [0, .62, 0], [.62, 1.0, .56]),
            part("bin-rim", "oxidized-steel", [0, 1.14, 0], [.68, .10, .62]),
            part("bin-lid", "oxidized-steel", [0, 1.23, 0], [.72, .08, .66]),
            part("leg-a", "oxidized-steel", [-.22, .12, -.18], [.08, .24, .08]),
            part("leg-b", "oxidized-steel", [.22, .12, -.18], [.08, .24, .08]),
            part("leg-c", "oxidized-steel", [-.22, .12, .18], [.08, .24, .08]),
            part("leg-d", "oxidized-steel", [.22, .12, .18], [.08, .24, .08]),
        ],
    },
    "school-desk": {
        "zone": "zone-estate", "target": "school-classroom-furniture",
        "description": "Simple abandoned classroom desk with a worn wood top, steel legs and modesty panel.",
        "collider": {"type": "aabb", "min": [-0.60, 0.0, -0.36], "max": [0.60, 0.88, 0.36]},
        "parts": [
            part("desk-top", "weathered-wood", [0, .82, 0], [1.2, .12, .72]),
            part("leg-front-left", "oxidized-steel", [-.48, .40, -.25], [.07, .8, .07]),
            part("leg-front-right", "oxidized-steel", [.48, .40, -.25], [.07, .8, .07]),
            part("leg-back-left", "oxidized-steel", [-.48, .40, .25], [.07, .8, .07]),
            part("leg-back-right", "oxidized-steel", [.48, .40, .25], [.07, .8, .07]),
            part("modesty-panel", "weathered-wood", [0, .52, .22], [.88, .35, .07]),
        ],
    },
    "apartment-radiator": {
        "zone": "zone-start", "target": "apartment-interior-radiators",
        "description": "Old sectional radiator with a row of low-poly metal fins and connecting rails.",
        "parts": [
            part("upper-header", "oxidized-steel", [0, .74, 0], [1.6, .10, .18]),
            part("lower-header", "oxidized-steel", [0, .18, 0], [1.6, .10, .18]),
            *[part(f"radiator-fin-{i}", "faded-cream", [-.66 + i*.22, .46, 0], [.15, .55, .30]) for i in range(7)],
            part("pipe-left", "oxidized-steel", [-.82, .40, 0], [.10, .56, .10]),
            part("pipe-right", "oxidized-steel", [.82, .40, 0], [.10, .56, .10]),
        ],
    },
    "utility-pole": {
        "zone": "zone-woodland", "target": "woodland-utility-poles",
        "description": "Weathered utility pole with crossarm and ceramic insulator blocks; static scenery prop.",
        "parts": [
            part("pole", "weathered-wood", [0, 3.0, 0], [.22, 6.0, .22]),
            part("crossarm", "weathered-wood", [0, 5.55, 0], [2.1, .16, .22]),
            part("insulator-left", "faded-cream", [-.82, 5.78, 0], [.20, .32, .20]),
            part("insulator-mid-left", "faded-cream", [-.28, 5.78, 0], [.20, .32, .20]),
            part("insulator-mid-right", "faded-cream", [.28, 5.78, 0], [.20, .32, .20]),
            part("insulator-right", "faded-cream", [.82, 5.78, 0], [.20, .32, .20]),
            part("base", "concrete", [0, .12, 0], [.52, .24, .52]),
        ],
    },
    "broken-fence-panel": {
        "zone": "zone-industrial", "target": "industrial-yard-fence",
        "description": "Weathered metal fence section with two posts and uneven horizontal rails.",
        "collider": {"type": "aabb", "min": [-1.22, 0.0, -0.07], "max": [1.22, 1.90, 0.07]},
        "parts": [
            part("post-left", "oxidized-steel", [-1.15, .95, 0], [.14, 1.9, .14]),
            part("post-right", "oxidized-steel", [1.15, .95, 0], [.14, 1.9, .14]),
            part("top-rail", "faded-green-paint", [0, 1.68, 0], [2.25, .12, .10]),
            part("middle-rail", "oxidized-steel", [0, .96, 0], [2.25, .10, .10]),
            part("bottom-rail", "oxidized-steel", [0, .26, 0], [2.25, .10, .10]),
            *[part(f"vertical-bar-{i}", "oxidized-steel", [-.82 + i*.41, .96, 0], [.07, 1.30, .08]) for i in range(5)],
        ],
    },
    "stair-handrail": {
        "zone": "zone-estate", "target": "apartment-stairwell-handrails",
        "description": "Simple worn stairwell handrail section with two uprights and a sloped top rail.",
        "parts": [
            part("upright-left", "oxidized-steel", [-.85, .48, 0], [.09, .96, .09]),
            part("upright-right", "oxidized-steel", [.85, .82, 0], [.09, 1.64, .09]),
            part("top-rail", "oxidized-steel", [0, .72, 0], [1.9, .10, .10]),
            part("lower-rail", "oxidized-steel", [0, .34, 0], [1.75, .08, .08]),
        ],
    },
    "apartment-door-frame": {
        "zone": "zone-start", "target": "apartment-interior-doors",
        "description": "Worn apartment doorway frame with door leaf and transom panel.",
        "parts": [
            part("door-leaf", "faded-green-paint", [0, 1.05, 0], [1.0, 2.1, .10]),
            part("frame-left", "faded-cream", [-.57, 1.08, 0], [.12, 2.25, .20]),
            part("frame-right", "faded-cream", [.57, 1.08, 0], [.12, 2.25, .20]),
            part("frame-top", "faded-cream", [0, 2.18, 0], [1.25, .12, .20]),
            part("handle", "oxidized-steel", [.36, 1.05, .08], [.08, .18, .08]),
        ],
    },

    "apartment-mailboxes": {
        "zone": "zone-start", "target": "apartment-mailboxes",
        "description": "Weathered Soviet apartment entrance mailbox bank with individual doors and label slots.",
        "parts": [
            part("backplate", "oxidized-steel", [0, .95, -.06], [1.55, 1.9, .12]),
            *[part(f"mailbox-{i}", "faded-green-paint", [-.54 + (i % 3)*.54, .38 + (i // 3)*.48, .04], [.48, .40, .20]) for i in range(6)],
            *[part(f"label-slot-{i}", "faded-cream", [-.54 + (i % 3)*.54, .48 + (i // 3)*.48, .151], [.28, .045, .018]) for i in range(6)],
        ],
    },
    "concrete-planter": {
        "zone": "zone-start", "target": "pripyat-park-planters",
        "description": "Cracked rectangular concrete public-space planter with low soil bed and sparse dead stems.",
        "collider": {"type": "aabb", "min": [-0.95, 0.0, -0.43], "max": [0.95, 1.38, 0.43]},
        "parts": [
            part("planter-body", "dirty-concrete", [0, .32, 0], [1.9, .64, .86]),
            part("soil", "weathered-wood", [0, .66, 0], [1.58, .08, .58]),
            *[part(f"dry-stem-{i}", "weathered-wood", [-.48 + i*.32, .91 + (i%2)*.10, -.12 + (i%3)*.12], [.035, .55 + (i%2)*.18, .035]) for i in range(4)],
        ],
    },
    "stairwell-window-frame": {
        "zone": "zone-estate", "target": "apartment-stairwell-window-frames",
        "description": "Tall worn metal stairwell window frame with divided panes and muted dusty glass.",
        "parts": [
            part("frame-left", "oxidized-steel", [-.82, 1.35, 0], [.12, 2.7, .14]),
            part("frame-right", "oxidized-steel", [.82, 1.35, 0], [.12, 2.7, .14]),
            part("frame-top", "oxidized-steel", [0, 2.64, 0], [1.72, .12, .14]),
            part("frame-bottom", "oxidized-steel", [0, .06, 0], [1.72, .12, .14]),
            part("middle-rail", "oxidized-steel", [0, 1.35, 0], [1.62, .08, .12]),
            part("vertical-mullion", "oxidized-steel", [0, 1.35, 0], [.08, 2.55, .12]),
            part("left-pane", "glass-dull", [-.41, 1.35, -.015], [.70, 2.45, .035]),
            part("right-pane", "glass-dull", [.41, 1.35, -.015], [.70, 2.45, .035]),
        ],
    },
    "industrial-cable-reel": {
        "zone": "zone-industrial", "target": "industrial-yard-cable-reels",
        "description": "Large weathered timber-and-steel cable reel, static industrial yard scenery.",
        "collider": {"type": "aabb", "min": [-1.23, 0.0, -0.83], "max": [1.23, 1.33, 0.83]},
        "parts": [
            part("axle", "oxidized-steel", [0, .72, 0], [.22, .22, 1.65]),
            part("support-left", "weathered-wood", [-.62, .055, 0], [.34, .11, .82]),
            part("support-right", "weathered-wood", [.62, .055, 0], [.34, .11, .82]),
            part("left-drum", "weathered-wood", [-.62, .72, 0], [1.22, 1.22, .14]),
            part("right-drum", "weathered-wood", [.62, .72, 0], [1.22, 1.22, .14]),
            *[part(f"barrel-rib-{i}", "weathered-wood", [(-.62 if i%2==0 else .62), .72, -.48 + (i//2)*.32], [.10, 1.08, .10]) for i in range(4)],
            part("wound-cable", "dark-rubber", [0, .72, 0], [.92, .92, .82]),
        ],
    },
    "railway-platform-bench": {
        "zone": "zone-railway", "target": "railway-platform-furniture",
        "description": "Long weathered railway platform bench with faded timber slats and cast-metal legs.",
        "collider": {"type": "aabb", "min": [-1.20, 0.0, -0.27], "max": [1.20, 1.44, 0.26]},
        "parts": [
            part("seat", "weathered-wood", [0, .62, 0], [2.4, .14, .52]),
            part("back", "weathered-wood", [0, 1.08, -.20], [2.4, .72, .12]),
            part("leg-left", "oxidized-steel", [-.92, .30, 0], [.12, .60, .40]),
            part("leg-right", "oxidized-steel", [.92, .30, 0], [.12, .60, .40]),
            *[part(f"back-slat-{i}", "weathered-wood", [0, .83 + i*.22, -.20], [2.32, .07, .13]) for i in range(2)],
        ],
    },
    "school-locker": {
        "zone": "zone-estate", "target": "school-corridor-lockers",
        "description": "Tall faded school corridor locker cabinet with separate doors and small vents.",
        "collider": {"type": "aabb", "min": [-0.56, 0.0, -0.323], "max": [0.56, 2.0, 0.323]},
        "parts": [
            part("cabinet", "faded-green-paint", [0, 1.0, 0], [1.05, 2.0, .55]),
            part("door-left", "oxidized-steel", [-.26, 1.0, .29], [.48, 1.86, .035]),
            part("door-right", "oxidized-steel", [.26, 1.0, .29], [.48, 1.86, .035]),
            *[part(f"vent-{i}", "dark-rubber", [-.26 + (i%2)*.52, 1.62 - (i//2)*.12, .314], [.18, .025, .018]) for i in range(8)],
            part("base", "dirty-concrete", [0, .06, 0], [1.12, .12, .60]),
        ],
    },
    "classroom-chair": {
        "zone": "zone-estate", "target": "school-classroom-furniture",
        "description": "Simple abandoned classroom chair with worn timber seat and backrest on a tubular steel frame.",
        "collider": {"type": "aabb", "min": [-0.24, 0.0, -0.23], "max": [0.24, 1.19, 0.23]},
        "parts": [
            part("seat", "weathered-wood", [0, .48, 0], [.48, .10, .46]),
            part("backrest", "weathered-wood", [0, .88, -.18], [.48, .62, .10]),
            part("leg-front-left", "oxidized-steel", [-.18, .23, .16], [.045, .46, .045]),
            part("leg-front-right", "oxidized-steel", [.18, .23, .16], [.045, .46, .045]),
            part("leg-back-left", "oxidized-steel", [-.18, .23, -.16], [.045, .46, .045]),
            part("leg-back-right", "oxidized-steel", [.18, .23, -.16], [.045, .46, .045]),
        ],
    },
    "street-bollard": {
        "zone": "zone-start", "target": "pripyat-street-bollards",
        "description": "Short weathered concrete pedestrian bollard with faded paint band.",
        "collider": {"type": "aabb", "min": [-0.29, 0.0, -0.29], "max": [0.29, 0.96, 0.29]},
        "parts": [
            part("concrete-post", "concrete", [0, .48, 0], [.42, .96, .42]),
            part("paint-band", "faded-cream", [0, .72, .215], [.34, .18, .025]),
            part("base", "dirty-concrete", [0, .10, 0], [.58, .20, .58]),
        ],
    },
    "drainage-ladder": {
        "zone": "zone-drainage", "target": "drainage-maintenance-ladders",
        "description": "Fixed maintenance ladder section for the concrete drainage channel, static scenery.",
        "collider": {"type": "aabb", "min": [-0.465, 0.0, -0.05], "max": [0.465, 2.70, 0.05]},
        "parts": [
            part("rail-left", "oxidized-steel", [-.42, 1.35, 0], [.09, 2.7, .10]),
            part("rail-right", "oxidized-steel", [.42, 1.35, 0], [.09, 2.7, .10]),
            *[part(f"rung-{i}", "oxidized-steel", [0, .22 + i*.34, 0], [.92, .075, .10]) for i in range(8)],
        ],
    },
    "bus-stop-shelter": {
        "zone": "zone-start", "target": "pripyat-bus-stop-shelter",
        "description": "Weathered urban bus stop shelter with metal frame, faded roof and rear glass panels.",
        "parts": [
            part("post-left", "oxidized-steel", [-1.65, 1.25, 0], [.12, 2.5, .12]),
            part("post-right", "oxidized-steel", [1.65, 1.25, 0], [.12, 2.5, .12]),
            part("roof", "faded-green-paint", [0, 2.48, 0], [3.55, .16, 1.25]),
            part("rear-panel", "glass-dull", [0, 1.25, -.48], [3.15, 2.35, .045]),
            part("side-panel-left", "glass-dull", [-1.58, 1.25, .02], [.045, 2.35, .88]),
            part("side-panel-right", "glass-dull", [1.58, 1.25, .02], [.045, 2.35, .88]),
            part("bench-seat", "weathered-wood", [0, .58, .12], [2.25, .12, .40]),
        ],
    },

    "playground-slide": {
        "zone": "zone-start", "target": "pripyat-park-playground",
        "description": "Weathered Soviet-era park slide with ladder, raised platform and sloped chute.",
        "collider": {"type": "aabb", "min": [-0.675, -0.01, -1.075], "max": [0.675, 1.32, 1.455]},
        "parts": [
            part("left-leg", "oxidized-steel", [-.55, .65, -.55], [.10, 1.3, .10]),
            part("right-leg", "oxidized-steel", [.55, .65, -.55], [.10, 1.3, .10]),
            part("platform", "weathered-wood", [0, 1.25, -.55], [1.35, .14, 1.05]),
            part("ladder-left", "oxidized-steel", [-.42, .62, -.95], [.08, 1.25, .08]),
            part("ladder-right", "oxidized-steel", [.42, .62, -.95], [.08, 1.25, .08]),
            part("slide-chute", "faded-green-paint", [0, .58, .48], [1.0, .12, 1.95]),
            part("side-rail-left", "oxidized-steel", [-.52, .9, .18], [.08, .55, 1.05]),
            part("side-rail-right", "oxidized-steel", [.52, .9, .18], [.08, .55, 1.05]),
        ],
    },
    "playground-swing-frame": {
        "zone": "zone-start", "target": "pripyat-park-playground",
        "description": "Abandoned playground swing frame with two static hanging seats.",
        "parts": [
            part("top-beam", "oxidized-steel", [0, 2.45, 0], [3.8, .14, .16]),
            part("leg-a", "oxidized-steel", [-1.65, 1.2, -.48], [.14, 2.4, .14]),
            part("leg-b", "oxidized-steel", [-1.65, 1.2, .48], [.14, 2.4, .14]),
            part("leg-c", "oxidized-steel", [1.65, 1.2, -.48], [.14, 2.4, .14]),
            part("leg-d", "oxidized-steel", [1.65, 1.2, .48], [.14, 2.4, .14]),
            part("chain-a", "oxidized-steel", [-.72, 1.55, 0], [.045, 1.75, .045]),
            part("chain-b", "oxidized-steel", [-.28, 1.55, 0], [.045, 1.75, .045]),
            part("seat-a", "weathered-wood", [-.5, .62, 0], [.62, .12, .32]),
            part("chain-c", "oxidized-steel", [.72, 1.55, 0], [.045, 1.75, .045]),
            part("chain-d", "oxidized-steel", [1.16, 1.55, 0], [.045, 1.75, .045]),
            part("seat-b", "weathered-wood", [.94, .62, 0], [.62, .12, .32]),
        ],
    },
    "park-fountain": {
        "zone": "zone-start", "target": "pripyat-park-fountain",
        "description": "Dry circular concrete park fountain with a low basin and central pedestal.",
        "collider": {"type": "aabb", "min": [-2.05, 0.0, -2.05], "max": [2.05, 2.10, 2.05]},
        "parts": [
            part("basin-base", "dirty-concrete", [0, .18, 0], [3.8, .36, 3.8]),
            part("basin-rim", "concrete", [0, .48, 0], [4.1, .22, 4.1]),
            part("inner-bowl", "concrete", [0, .40, 0], [3.35, .16, 3.35]),
            part("pedestal", "dirty-concrete", [0, .95, 0], [.72, .95, .72]),
            part("top-bowl", "concrete", [0, 1.48, 0], [1.55, .22, 1.55]),
            part("finial", "oxidized-steel", [0, 1.82, 0], [.20, .55, .20]),
        ],
    },
    "village-well": {
        "zone": "zone-village", "target": "village-yard-wells",
        "description": "Small rural concrete well with a weathered timber canopy, hand winch, rope, bucket, stone coping and exposed roof rafters.",
        "collider": {"type": "aabb", "min": [-1.10, 0.0, -0.98], "max": [1.32, 2.80, 0.98]},
        "parts": [
            part("well-base", "dirty-concrete", [0, .18, 0], [1.65, .36, 1.65]),
            part("well-ring", "concrete", [0, .62, .58], [1.35, .65, .20]),
            part("well-ring-back", "concrete", [0, .62, -.58], [1.35, .65, .20]),
            part("well-ring-left", "concrete", [-.58, .62, 0], [.20, .65, .95]),
            part("well-ring-right", "concrete", [.58, .62, 0], [.20, .65, .95]),
            part("canopy-post-a", "weathered-wood", [-.78, 1.45, -.55], [.12, 1.7, .12]),
            part("canopy-post-b", "weathered-wood", [.78, 1.45, -.55], [.12, 1.7, .12]),
            part("canopy-post-c", "weathered-wood", [-.78, 1.45, .55], [.12, 1.7, .12]),
            part("canopy-post-d", "weathered-wood", [.78, 1.45, .55], [.12, 1.7, .12]),
            part("canopy-roof-left", "weathered-wood", [-.50, 2.48, 0], [1.12, .14, 1.82], rotation_z=.36),
            part("canopy-roof-right", "weathered-wood", [.50, 2.48, 0], [1.12, .14, 1.82], rotation_z=-.36),
            part("canopy-ridge-cap", "oxidized-steel", [0, 2.68, 0], [.18, .12, 1.92]),
            part("winch-axle", "oxidized-steel", [0, 1.85, 0], [1.65, .10, .10]),
            part("winch-crank-arm", "oxidized-steel", [.91, 2.08, 0], [.10, .48, .10]),
            part("winch-crank-grip", "weathered-wood", [1.08, 2.30, 0], [.42, .10, .10]),
            part("well-rope", "weathered-wood", [0, 1.28, 0], [.035, 1.12, .035]),
            part("well-bucket-body", "oxidized-steel", [0, .55, 0], [.38, .42, .38]),
            part("well-bucket-handle", "oxidized-steel", [0, .79, 0], [.42, .045, .045]),
            *[part(f"well-coping-stone-{i}", "dirty-concrete", pos, size) for i,(pos,size) in enumerate([
                ((0, .99, -.49), (1.05, .13, .28)), ((0, .99, .49), (1.05, .13, .28)),
                ((-.49, .99, 0), (.28, .13, .72)), ((.49, .99, 0), (.28, .13, .72)),
            ])],
            *[part(f"canopy-front-fascia-{side}", "weathered-wood", [x, 2.495, .84], [1.12, .18, .12], rotation_z=angle)
              for side,x,angle in (("left",-.50,.36),("right",.50,-.36))],
            *[part(f"canopy-rear-fascia-{side}", "weathered-wood", [x, 2.495, -.84], [1.12, .18, .12], rotation_z=angle)
              for side,x,angle in (("left",.407,.36),("right",-.407,-.36))],
            *[part(f"canopy-rafter-{i}", "weathered-wood", [x, 2.40, 0], [.10, .12, 1.72], rotation_z=angle)
              for i,(x,angle) in enumerate([(-.72,.36),(.72,-.36)])],
            *[part(f"canopy-roof-batten-{i}", "weathered-wood", [x, y, 0], [.07, .07, 1.72])
              for i,(x,y) in enumerate([(-.8,2.41),(-.4,2.55),(.4,2.55),(.8,2.41)])],
        ],
    },
    "village-yard-gate": {
        "zone": "zone-village", "target": "village-yard-fences",
        "description": "Weathered rural double-leaf metal yard gate with concrete posts, visible strap hinges, central drop bolt and latch plate.",
        "collider": {"type": "aabb", "min": [-1.85, 0.0, -0.20], "max": [1.85, 2.30, 0.20]},
        "parts": [
            part("post-left", "concrete", [-1.65, 1.15, 0], [.32, 2.3, .32]),
            part("post-right", "concrete", [1.65, 1.15, 0], [.32, 2.3, .32]),
            part("gate-left-frame", "oxidized-steel", [-.78, 1.0, 0], [1.45, 1.8, .10]),
            part("gate-right-frame", "oxidized-steel", [.78, 1.0, 0], [1.45, 1.8, .10]),
            part("gate-left-bar-a", "oxidized-steel", [-1.18, 1.0, .08], [.055, 1.65, .055]),
            part("gate-left-bar-b", "oxidized-steel", [-.78, 1.0, .08], [.055, 1.65, .055]),
            part("gate-left-bar-c", "oxidized-steel", [-.38, 1.0, .08], [.055, 1.65, .055]),
            part("gate-right-bar-a", "oxidized-steel", [.38, 1.0, .08], [.055, 1.65, .055]),
            part("gate-right-bar-b", "oxidized-steel", [.78, 1.0, .08], [.055, 1.65, .055]),
            part("gate-right-bar-c", "oxidized-steel", [1.18, 1.0, .08], [.055, 1.65, .055]),
            *[part(f"gate-hinge-strap-{side}-{level}", "oxidized-steel", [x, y, .12], [.62, .075, .045])
              for side,x in enumerate((-1.42, 1.42)) for level,y in enumerate((.42, 1.58))],
            part("gate-centre-latch", "oxidized-steel", [0, 1.02, .14], [.16, .46, .06]),
            part("gate-drop-bolt", "oxidized-steel", [.18, .22, .14], [.06, .42, .06]),
            part("gate-latch-plate", "faded-green-paint", [-.12, 1.02, .13], [.22, .34, .04]),
        ],
    },
    "industrial-drum-stack": {
        "zone": "zone-industrial", "target": "industrial-yard-drums",
        "description": "Static cluster of weathered industrial storage drums with muted painted steel.",
        "collider": {"type": "aabb", "min": [-1.10, 0.0, -1.15], "max": [1.19, 2.29, 0.37]},
        "parts": [
            part("drum-a-body", "oxidized-steel", [-.72, .55, 0], [.72, 1.1, .72]),
            part("drum-a-top", "faded-green-paint", [-.72, 1.12, 0], [.74, .08, .74]),
            part("drum-b-body", "faded-green-paint", [.05, .55, 0], [.72, 1.1, .72]),
            part("drum-b-top", "oxidized-steel", [.05, 1.12, 0], [.74, .08, .74]),
            part("drum-c-body", "oxidized-steel", [.82, .55, 0], [.72, 1.1, .72]),
            part("drum-c-top", "faded-green-paint", [.82, 1.12, 0], [.74, .08, .74]),
            part("drum-d-body", "faded-green-paint", [-.34, 1.68, -.78], [.72, 1.1, .72]),
            part("drum-d-top", "oxidized-steel", [-.34, 2.25, -.78], [.74, .08, .74]),
        ],
    },
    "industrial-valve-assembly": {
        "zone": "zone-industrial", "target": "industrial-pipe-valves",
        "description": "Non-interactive static pipe valve and flanged pipe assembly for industrial scenery.",
        "collider": {"type": "aabb", "min": [-1.40, 0.0, -0.41], "max": [1.40, 2.14, 0.41]},
        "parts": [
            part("pipe-horizontal", "oxidized-steel", [0, .72, 0], [2.8, .24, .24]),
            part("flange-left", "faded-green-paint", [-.95, .72, 0], [.18, .72, .72]),
            part("flange-right", "faded-green-paint", [.95, .72, 0], [.18, .72, .72]),
            part("valve-body", "oxidized-steel", [0, 1.12, 0], [.62, .68, .62]),
            part("valve-stem", "oxidized-steel", [0, 1.72, 0], [.12, .62, .12]),
            part("valve-wheel", "faded-green-paint", [0, 2.08, 0], [.82, .12, .82]),
            part("support-left", "concrete", [-.85, .22, 0], [.35, .44, .48]),
            part("support-right", "concrete", [.85, .22, 0], [.35, .44, .48]),
        ],
    },
    "railway-crossing-barrier": {
        "zone": "zone-railway", "target": "railway-crossing-equipment",
        "description": "Static raised railway crossing barrier with counterweight and striped arm; scenery only.",
        "parts": [
            part("base", "dirty-concrete", [0, .18, 0], [.85, .36, .85]),
            part("post", "oxidized-steel", [0, 1.2, 0], [.18, 2.4, .18]),
            part("pivot", "faded-green-paint", [0, 2.22, 0], [.48, .42, .42]),
            part("arm", "faded-cream", [2.35, 2.18, 0], [4.7, .16, .18]),
            part("stripe-a", "signal-red", [1.0, 2.18, .105], [.42, .18, .025]),
            part("stripe-b", "signal-red", [2.0, 2.18, .105], [.42, .18, .025]),
            part("stripe-c", "signal-red", [3.0, 2.18, .105], [.42, .18, .025]),
            part("counterweight", "oxidized-steel", [-.48, 2.18, 0], [.65, .34, .42]),
        ],
    },
    "school-blackboard": {
        "zone": "zone-estate", "target": "school-classrooms",
        "description": "Old classroom blackboard in a weathered timber frame.",
        "parts": [
            part("board", "oxidized-steel", [0, 1.35, 0], [2.8, 1.65, .10]),
            part("frame-top", "weathered-wood", [0, 2.22, .08], [3.0, .12, .14]),
            part("frame-bottom", "weathered-wood", [0, .48, .08], [3.0, .12, .14]),
            part("frame-left", "weathered-wood", [-1.44, 1.35, .08], [.12, 1.75, .14]),
            part("frame-right", "weathered-wood", [1.44, 1.35, .08], [.12, 1.75, .14]),
            part("chalk-tray", "weathered-wood", [0, .42, .16], [2.75, .10, .28]),
        ],
    },
    "school-corridor-door": {
        "zone": "zone-estate", "target": "outer-estate-school",
        "description": "Worn painted school corridor door with inset panel and handle.",
        "collider": {"type": "aabb", "min": [-0.64, -0.05, -0.09], "max": [0.64, 2.24, 0.16]},
        "parts": [
            part("door-leaf", "faded-green-paint", [0, 1.05, 0], [1.0, 2.1, .12]),
            part("upper-panel", "faded-cream", [0, 1.52, .075], [.68, .68, .035]),
            part("lower-panel", "weathered-wood", [0, .57, .075], [.68, .72, .035]),
            part("handle", "oxidized-steel", [.36, 1.05, .12], [.08, .28, .08]),
            part("frame-left", "weathered-wood", [-.58, 1.08, 0], [.12, 2.25, .18]),
            part("frame-right", "weathered-wood", [.58, 1.08, 0], [.12, 2.25, .18]),
            part("frame-top", "weathered-wood", [0, 2.18, 0], [1.28, .12, .18]),
        ],
    },
    "apartment-balcony-railing": {
        "zone": "zone-estate", "target": "apartment-balcony-details",
        "description": "Weathered prefabricated apartment balcony railing with concrete end returns.",
        "parts": [
            part("top-rail", "oxidized-steel", [0, 1.05, 0], [3.2, .12, .12]),
            part("bottom-rail", "oxidized-steel", [0, .18, 0], [3.2, .12, .12]),
            part("end-left", "concrete", [-1.55, .55, 0], [.18, 1.1, .24]),
            part("end-right", "concrete", [1.55, .55, 0], [.18, 1.1, .24]),
            *[part(f"baluster-{i}", "oxidized-steel", [x,.62,0], [.055,.88,.055]) for i,x in enumerate([-1.2,-.8,-.4,0,.4,.8,1.2])],
        ],
    },
    "drainage-concrete-steps": {
        "zone": "zone-drainage", "target": "drainage-bank-access",
        "description": "Modular concrete maintenance steps descending from the drainage bank.",
        "parts": [
            *[part(f"step-{i}", "dirty-concrete", [0,.12+i*.12,-i*.34], [1.6,.24,.68]) for i in range(6)],
            part("side-left", "concrete", [-.88,.52,-.85], [.16,1.05,2.4]),
            part("side-right", "concrete", [.88,.52,-.85], [.16,1.05,2.4]),
        ],
    },

    "village-fence-gate": {
        "zone": "zone-village", "target": "village-yard-fencing",
        "description": "Weathered rural timber gate with uneven boards, diagonal brace, iron strap hinges and a simple latch.",
        "collider": {"type": "aabb", "min": [-1.34, 0.0, -0.20], "max": [1.34, 1.90, 0.20]},
        "parts": [
            part("post-left", "weathered-wood", [-1.25, .95, 0], [.16, 1.9, .18]),
            part("post-right", "weathered-wood", [1.25, .95, 0], [.16, 1.9, .18]),
            *[part(f"board-{i}", "weathered-wood", [-.9+i*.3, .88, 0], [.25, 1.55, .12]) for i in range(7)],
            part("cross-brace", "oxidized-steel", [0, .95, .09], [2.0, .10, .08]),
            part("hinge-upper-strap", "oxidized-steel", [-.98, 1.42, .12], [.58, .08, .045]),
            part("hinge-lower-strap", "oxidized-steel", [-.98, .42, .12], [.58, .08, .045]),
            part("gate-latch-loop", "oxidized-steel", [.94, .94, .12], [.20, .20, .06]),
            part("gate-latch-pin", "oxidized-steel", [1.03, .94, .16], [.07, .32, .06]),
        ],
    },
    "village-yard-shed-kit": {
        "zone": "zone-village", "target": "village-house-0",
        "description": "Weathered rural plank shed with a split sheet-metal roof, detailed door and window hardware, gutter, downpipe and banded rain barrel; static exterior scenery.",
        "collider": {"type": "aabb", "min": [-2.42, 0.0, -2.20], "max": [3.20, 3.27, 2.26]},
        "parts": [
            part("shed-floor", "dirty-concrete", [0, .12, 0], [4.8, .24, 3.8]),
            part("shed-rear-wall", "weathered-wood", [0, 1.35, -1.78], [4.5, 2.5, .16]),
            part("shed-side-wall-left", "weathered-wood", [-2.18, 1.35, 0], [.16, 2.5, 3.5]),
            part("shed-side-wall-right", "weathered-wood", [2.18, 1.35, 0], [.16, 2.5, 3.5]),
            part("shed-front-wall-left", "weathered-wood", [-1.48, 1.35, 1.78], [1.45, 2.5, .16]),
            part("shed-front-wall-right", "weathered-wood", [1.48, 1.35, 1.78], [1.45, 2.5, .16]),
            part("shed-front-lintel", "weathered-wood", [0, 2.42, 1.78], [1.55, .36, .16]),
            part("shed-door", "faded-green-paint", [0, 1.18, 1.9], [1.18, 2.12, .10]),
            *[part(f"shed-door-plank-{i}", "weathered-wood", [-.46+i*.30, 1.18, 1.97], [.055, 2.0, .035]) for i in range(4)],
            *[part(f"shed-door-hinge-{i}", "oxidized-steel", [-.51, y, 2.015], [.48, .075, .045])
              for i,y in enumerate((.40, 1.18, 1.94))],
            part("shed-door-hinge-leaf", "oxidized-steel", [-.55, 1.18, 2.045], [.09, .40, .035]),
            part("shed-latch-plate", "oxidized-steel", [.46, 1.16, 2.015], [.13, .30, .045]),
            part("shed-door-handle", "oxidized-steel", [.48, 1.15, 2.075], [.08, .12, .08]),
            part("shed-door-threshold", "dirty-concrete", [0, .07, 2.02], [1.52, .14, .42]),
            part("shed-window-frame", "weathered-wood", [1.36, 1.72, 1.9], [.82, .72, .12]),
            part("shed-window-glass", "glass-dull", [1.36, 1.72, 1.97], [.64, .54, .06]),
            part("shed-window-sill", "weathered-wood", [1.36, 1.31, 2.01], [1.02, .12, .30]),
            part("shed-window-mullion-v", "weathered-wood", [1.36, 1.72, 2.015], [.055, .58, .04]),
            part("shed-window-mullion-h", "weathered-wood", [1.36, 1.72, 2.015], [.70, .055, .04]),
            part("shed-roof-left", "oxidized-steel", [-1.12, 2.72, 0], [2.65, .18, 4.25], rotation_z=.34),
            part("shed-roof-right", "oxidized-steel", [1.12, 2.72, 0], [2.65, .18, 4.25], rotation_z=-.34),
            part("shed-ridge-cap", "oxidized-steel", [0, 3.17, 0], [.16, .12, 4.35]),
            *[part(f"shed-eave-fascia-{side}", "weathered-wood", [x, 2.30, 0], [.14, .18, 4.28])
              for side,x in (("left",-2.30),("right",2.30))],
            *[part(f"shed-roof-seam-{i}", "oxidized-steel", [-1.9+i*.38, 2.72+(1.12-abs(-1.9+i*.38))*.354+.12, 0], [.035, .035, 4.18])
              for i in range(11)],
            part("rain-gutter", "oxidized-steel", [2.24, 2.36, 0], [.14, .12, 4.28]),
            *[part(f"rain-gutter-bracket-{i}", "oxidized-steel", [2.24, 2.23, -1.6+i*1.05], [.18, .08, .10])
              for i in range(4)],
            part("rain-downpipe", "oxidized-steel", [2.16, 1.35, -1.2], [.09, 2.55, .09]),
            part("rain-downpipe-elbow", "oxidized-steel", [2.16, .12, -.92], [.10, .10, .52]),
            part("rain-barrel-body", "oxidized-steel", [2.72, .58, -1.0], [.82, 1.16, .82]),
            part("rain-barrel-lid", "dirty-concrete", [2.72, 1.18, -1.0], [.88, .10, .88]),
            *[part(f"rain-barrel-hoop-{i}", "oxidized-steel", [2.72, y, -1.0], [.88, .07, .88])
              for i,y in enumerate((.34, .82))],
            part("rain-barrel-tap-body", "oxidized-steel", [2.72, .34, -.52], [.12, .12, .38]),
            part("rain-barrel-tap-handle", "oxidized-steel", [2.72, .44, -.48], [.30, .045, .045]),
        ],
    },
    "village-woodpile": {
        "zone": "zone-village", "target": "village-yard-storage",
        "description": "Stack of rough cut firewood logs with uneven ends, steel cradle supports and a short weathered cover board.",
        "collider": {"type": "aabb", "min": [-0.70, 0.0, -0.42], "max": [0.70, 0.98, 0.42]},
        "parts": [
            *[part(f"log-{i}", "weathered-wood", [0, .18+(i//3)*.28, -.22+(i%3)*.22], [1.15, .22, .22]) for i in range(9)],
            part("support-left", "oxidized-steel", [-.58, .46, 0], [.10, .92, .72]),
            part("support-right", "oxidized-steel", [.58, .46, 0], [.10, .92, .72]),
            part("top-weather-board", "weathered-wood", [0, .92, 0], [1.35, .08, .82]),
            *[part(f"log-end-grain-{i}", "weathered-wood", [x, y, z], [.025, .18, .18])
              for i,(y,z,x) in enumerate([(level, depth, end) for level in (.18,.46,.74) for depth in (-.22,0,.22) for end in (-.58,.58)])],
        ],
    },
    "village-wash-tub": {
        "zone": "zone-village", "target": "village-yard-furniture",
        "description": "Old galvanized wash tub with rolled rim, short legs, side handles, a leaning washboard and a worn soap block.",
        "collider": {"type": "aabb", "min": [-0.60, 0.0, -0.43], "max": [1.02, 1.12, 0.43]},
        "parts": [
            part("basin", "oxidized-steel", [0, .48, 0], [.95, .62, .72]),
            part("rim", "faded-cream", [0, .82, 0], [1.02, .10, .78]),
            *[part(f"leg-{i}", "oxidized-steel", [x,.16,z], [.07,.32,.07]) for i,(x,z) in enumerate([(-.34,-.24),(.34,-.24),(-.34,.24),(.34,.24)])],
            part("handle-left", "oxidized-steel", [-.53, .58, 0], [.12, .12, .12]),
            part("handle-right", "oxidized-steel", [.53, .58, 0], [.12, .12, .12]),
            part("washboard-board", "weathered-wood", [.84, .64, .06], [.12, .92, .54], rotation_z=-.22),
            *[part(f"washboard-rib-{i}", "weathered-wood", [.91, .30+i*.12, .06], [.035, .045, .48], rotation_z=-.22) for i in range(6)],
            part("soap-block", "faded-cream", [-.20, .84, .02], [.16, .06, .12]),
        ],
    },
    "woodland-utility-hut-facade-kit": {
        "zone": "zone-woodland", "target": "woodland-utility-hut",
        "description": "Weathered facade dressing for the small woodland utility hut: recessed service door, paired dull-glass windows, concrete reveals, ventilation grilles and a simple rainwater downpipe.",
        "parts": [
            part("hut-entry-recess", "dirty-concrete", [-2.6, 1.22, 4.58], [2.05, 2.44, .20]),
            part("hut-service-door", "faded-green-paint", [-2.6, 1.12, 4.72], [1.18, 2.20, .10]),
            part("hut-door-frame-left", "concrete", [-3.25, 1.18, 4.69], [.12, 2.42, .16]),
            part("hut-door-frame-right", "concrete", [-1.95, 1.18, 4.69], [.12, 2.42, .16]),
            part("hut-door-lintel", "concrete", [-2.6, 2.42, 4.69], [1.42, .14, .16]),
            *[part(f"hut-window-{side}", "glass-dull", [x, 1.82, 4.62], [1.65, 1.12, .10])
              for side,x in enumerate((-4.55, 1.45))],
            *[part(f"hut-window-reveal-top-{side}", "dirty-concrete", [x, 2.48, 4.55], [1.92, .12, .14])
              for side,x in enumerate((-4.55, 1.45))],
            *[part(f"hut-window-reveal-bottom-{side}", "dirty-concrete", [x, 1.16, 4.55], [1.92, .12, .14])
              for side,x in enumerate((-4.55, 1.45))],
            *[part(f"hut-window-reveal-side-{side}-{edge}", "dirty-concrete", [x+offset, 1.82, 4.55], [.12, 1.2, .14])
              for side,x in enumerate((-4.55, 1.45)) for edge,offset in enumerate((-.94,.94))],
            *[part(f"hut-window-mullion-{side}", "oxidized-steel", [x, 1.82, 4.76], [.08, 1.1, .08])
              for side,x in enumerate((-4.55, 1.45))],
            part("hut-fascia-front", "dirty-concrete", [0, 3.02, 4.58], [11.8, .24, .38]),
            part("hut-roof-vent-left", "oxidized-steel", [-4.3, 3.42, -.5], [1.15, .55, 1.0]),
            part("hut-roof-vent-right", "oxidized-steel", [3.7, 3.42, -.5], [1.15, .55, 1.0]),
            *[part(f"hut-vent-slat-{i}", "dirty-concrete", [0, 2.55+i*.16, 4.72], [1.25, .055, .06]) for i in range(4)],
            part("hut-downpipe", "oxidized-steel", [5.45, 1.55, 4.48], [.10, 3.1, .10]),
            part("hut-downpipe-offset", "oxidized-steel", [5.45, .16, 4.25], [.10, .32, .56]),
            part("hut-step", "dirty-concrete", [-2.6, .13, 5.0], [1.8, .26, .9]),
            part("hut-wall-base-course", "dirty-concrete", [0, .22, 4.58], [11.8, .22, .30]),
        ],
    },
    "woodland-stump-cluster": {
        "zone": "zone-woodland", "target": "woodland-stumps",
        "description": "Cluster of cut weathered tree stumps and low broken branches.",
        "parts": [
            part("stump-a", "weathered-wood", [-.48,.38,0], [.72,.76,.72]),
            part("stump-b", "weathered-wood", [.48,.27,.25], [.55,.54,.55]),
            part("branch-a", "weathered-wood", [0,.16,-.58], [1.15,.16,.18]),
            part("branch-b", "weathered-wood", [.72,.12,-.45], [.72,.14,.16]),
        ],
    },
    "woodland-dead-shrub": {
        "zone": "zone-woodland", "target": "woodland-shrubs",
        "description": "Sparse leafless shrub with branching dry stems.",
        "parts": [
            part("stem-main", "weathered-wood", [0,.85,0], [.12,1.7,.12]),
            *[part(f"branch-{i}", "weathered-wood", [x,y,z], [.07,.85,.07]) for i,(x,y,z) in enumerate([(-.32,1.05,0),(.30,1.18,.05),(-.18,1.38,.12),(.22,.78,-.12),(-.4,.72,.08)])],
        ],
    },
    "woodland-concrete-culvert": {
        "zone": "zone-woodland", "target": "woodland-drainage-culverts",
        "description": "Short concrete drainage culvert mouth with dark recessed opening.",
        "collider": {"type": "aabb", "min": [-1.125, -0.01, -0.23], "max": [1.125, 1.57, 0.39]},
        "parts": [
            part("outer-ring", "concrete", [0,.72,0], [2.1,1.45,.42]),
            part("opening", "dark-rubber", [0,.66,.23], [1.25,1.05,.05]),
            part("top-lip", "dirty-concrete", [0,1.48,.05], [2.25,.18,.55]),
            part("base", "dirty-concrete", [0,.12,.08], [2.25,.24,.62]),
        ],
    },
    "industrial-damaged-cabinet": {
        "zone": "zone-industrial", "target": "industrial-yard-electrical-cabinets",
        "description": "Abandoned industrial electrical cabinet with ajar-looking panel geometry.",
        "collider": {"type": "aabb", "min": [-0.63, 0.0, -0.44], "max": [0.63, 1.90, 0.44]},
        "parts": [
            part("cabinet-body", "faded-green-paint", [0,.95,0], [1.1,1.9,.72]),
            part("front-panel", "oxidized-steel", [0,.95,.38], [.88,1.58,.06]),
            part("side-panel", "oxidized-steel", [.58,.95,0], [.06,1.72,.62]),
            part("base", "concrete", [0,.12,0], [1.25,.24,.86]),
            part("warning-plate", "faded-cream", [0,1.38,.42], [.36,.22,.025]),
        ],
    },
    "industrial-concrete-pipe": {
        "zone": "zone-industrial", "target": "industrial-yard-pipes",
        "description": "Large weathered concrete pipe section stored in an industrial yard.",
        "collider": {"type": "aabb", "min": [-1.225, 0.05, -0.55], "max": [1.225, 1.19, 0.65]},
        "parts": [
            part("pipe-shell", "concrete", [0,.62,0], [2.4,1.1,1.1]),
            part("inner-dark", "dark-rubber", [0,.62,.56], [1.75,.76,.04]),
            part("rim", "dirty-concrete", [0,.62,.60], [2.45,1.14,.10]),
        ],
    },
    "industrial-steel-drum": {
        "zone": "zone-industrial", "target": "industrial-yard-storage",
        "description": "Weathered closed industrial storage drum with rolled top and base rings.",
        "collider": {"type": "aabb", "min": [-0.39, 0.0, -0.39], "max": [0.39, 1.32, 0.39]},
        "parts": [
            part("barrel", "oxidized-steel", [0,.62,0], [.72,1.24,.72]),
            part("top", "faded-green-paint", [0,1.27,0], [.74,.10,.74]),
            part("bottom-ring", "oxidized-steel", [0,.08,0], [.76,.12,.76]),
            part("top-rim", "oxidized-steel", [0,1.22,0], [.78,.08,.78]),
        ],
    },
    "railway-trackside-cabinet": {
        "zone": "zone-railway", "target": "railway-trackside-infrastructure",
        "description": "Small trackside signal control cabinet on a concrete plinth.",
        "collider": {"type": "aabb", "min": [-0.48, 0.0, -0.36], "max": [0.48, 1.64, 0.36]},
        "parts": [
            part("plinth", "concrete", [0,.16,0], [.95,.32,.72]),
            part("cabinet", "faded-green-paint", [0,.92,0], [.78,1.25,.58]),
            part("door", "oxidized-steel", [0,.92,.30], [.58,1.0,.04]),
            part("handle", "oxidized-steel", [.22,.92,.34], [.05,.16,.04]),
            part("hood", "oxidized-steel", [0,1.58,0], [.88,.12,.68]),
        ],
    },
    "railway-platform-clock": {
        "zone": "zone-railway", "target": "railway-platform-details",
        "description": "Simple round station platform clock housing on a metal post.",
        "collider": {"type": "aabb", "min": [-0.36, 0.0, -0.21], "max": [0.36, 3.21, 0.21]},
        "parts": [
            part("post", "oxidized-steel", [0,1.35,0], [.10,2.7,.10]),
            part("clock-case", "faded-green-paint", [0,2.85,0], [.72,.72,.22]),
            part("clock-face", "faded-cream", [0,2.85,.13], [.58,.58,.035]),
            part("base", "concrete", [0,.12,0], [.42,.24,.42]),
        ],
    },
    "school-wall-radiator": {
        "zone": "zone-estate", "target": "school-classroom-interiors",
        "description": "Long old school corridor radiator with repeated cast-iron fins.",
        "parts": [
            part("upper-pipe", "oxidized-steel", [0,.72,0], [2.1,.10,.14]),
            part("lower-pipe", "oxidized-steel", [0,.18,0], [2.1,.10,.14]),
            *[part(f"fin-{i}", "faded-cream", [-.84+i*.24,.45,0], [.16,.52,.28]) for i in range(8)],
            part("valve-left", "oxidized-steel", [-1.12,.52,0], [.18,.18,.18]),
        ],
    },
    "school-coat-hooks": {
        "zone": "zone-estate", "target": "school-corridor-details",
        "description": "Weathered wooden wall-mounted coat rack with metal hooks.",
        "parts": [
            part("backboard", "weathered-wood", [0,1.35,0], [1.8,.24,.10]),
            *[part(f"hook-{i}", "oxidized-steel", [-.68+i*.34,1.13,.12], [.07,.38,.07]) for i in range(5)],
            *[part(f"tip-{i}", "oxidized-steel", [-.68+i*.34,1.30,.18], [.18,.07,.07]) for i in range(5)],
        ],
    },
    "apartment-stairwell-mail-slot": {
        "zone": "zone-estate", "target": "apartment-stairwell-details",
        "description": "Old apartment stairwell wall mail-slot panel with worn metal doors.",
        "parts": [
            part("panel", "faded-green-paint", [0,1.1,0], [1.0,1.9,.10]),
            *[part(f"slot-{i}", "oxidized-steel", [0,.42+i*.38,.08], [.66,.24,.04]) for i in range(4)],
            *[part(f"label-{i}", "faded-cream", [0,.50+i*.38,.11], [.28,.04,.02]) for i in range(4)],
        ],
    },
    "apartment-stairwell-bench": {
        "zone": "zone-estate", "target": "apartment-stairwell-details",
        "description": "Narrow worn wooden bench for an apartment entrance landing.",
        "collider": {"type": "aabb", "min": [-0.70, 0.0, -0.21], "max": [0.70, 1.08, 0.21]},
        "parts": [
            part("seat", "weathered-wood", [0,.48,0], [1.4,.12,.42]),
            part("support-left", "oxidized-steel", [-.52,.23,0], [.10,.46,.32]),
            part("support-right", "oxidized-steel", [.52,.23,0], [.10,.46,.32]),
            part("back", "weathered-wood", [0,.82,-.16], [1.4,.52,.10]),
        ],
    },
    "playground-climbing-frame": {
        "zone": "zone-start", "target": "pripyat-park-playground",
        "description": "Simple weathered tubular climbing frame for a deserted public playground.",
        "parts": [
            *[part(f"upright-{i}", "oxidized-steel", [x,1.0,z], [.08,2.0,.08]) for i,(x,z) in enumerate([(-1,-1),(1,-1),(-1,1),(1,1)])],
            *[part(f"top-bar-{i}", "oxidized-steel", [x,2.0,z], [2.0,.08,.08]) for i,(x,z) in enumerate([(0,-1),(0,1),(-1,0),(1,0)])],
            part("base-a", "concrete", [-1,.10,-1], [.28,.20,.28]),
            part("base-b", "concrete", [1,.10,1], [.28,.20,.28]),
        ],
    },
    "park-bench-broken": {
        "zone": "zone-start", "target": "pripyat-park-furniture",
        "description": "Damaged public park bench with missing and uneven timber slats.",
        "collider": {"type": "aabb", "min": [-0.90, 0.0, -0.23], "max": [0.90, 1.30, 0.23]},
        "parts": [
            part("seat-left", "weathered-wood", [-.42,.58,0], [.95,.12,.42]),
            part("seat-right", "weathered-wood", [.62,.58,0], [.52,.12,.42]),
            part("back", "weathered-wood", [0,1.02,-.18], [1.8,.55,.10]),
            part("leg-left", "oxidized-steel", [-.65,.28,0], [.10,.56,.34]),
            part("leg-right", "oxidized-steel", [.65,.28,0], [.10,.56,.34]),
        ],
    },
    "street-drain-cover": {
        "zone": "zone-start", "target": "pripyat-street-infrastructure",
        "description": "Round cast-metal street drain cover with a raised outer rim.",
        "parts": [
            part("cover", "oxidized-steel", [0,.06,0], [1.0,.12,1.0]),
            part("rim", "dirty-concrete", [0,.02,0], [1.15,.06,1.15]),
            *[part(f"slot-{i}", "dark-rubber", [-.32+i*.16,.13,0], [.045,.025,.62]) for i in range(5)],
        ],
    },
    "street-utility-hatch": {
        "zone": "zone-start", "target": "pripyat-street-infrastructure",
        "description": "Rectangular worn utility access hatch set in a concrete frame.",
        "parts": [
            part("frame", "dirty-concrete", [0,.08,0], [1.5,.16,1.1]),
            part("hatch", "oxidized-steel", [0,.18,0], [1.28,.08,.88]),
            part("handle-left", "oxidized-steel", [-.42,.24,0], [.12,.08,.12]),
            part("handle-right", "oxidized-steel", [.42,.24,0], [.12,.08,.12]),
        ],
    },
    "drainage-bank-ladder": {
        "zone": "zone-drainage", "target": "drainage-maintenance-ladders",
        "description": "Second fixed maintenance ladder segment with concrete wall anchors.",
        "collider": {"type": "aabb", "min": [-0.51, 0.0, -0.23], "max": [0.51, 2.50, 0.05]},
        "parts": [
            part("rail-left", "oxidized-steel", [-.38,1.25,0], [.08,2.5,.10]),
            part("rail-right", "oxidized-steel", [.38,1.25,0], [.08,2.5,.10]),
            *[part(f"rung-{i}", "oxidized-steel", [0,.22+i*.30,0], [.82,.07,.10]) for i in range(8)],
            part("anchor-left", "concrete", [-.42,1.1,-.12], [.18,.28,.22]),
            part("anchor-right", "concrete", [.42,1.1,-.12], [.18,.28,.22]),
        ],
    },


    "hotel-polissya-window-bay": {
        "zone": "zone-start", "target": "hotel-central-facade",
        "description": "Original low-poly architectural detail kit for the Hotel Polissya facade: repeated dark window recesses, concrete lintels and weathered sill bands. Sized as a facade overlay, not a standalone building.",
        "parts": [
            *[part(f"window-{row}-{col}", "glass-dull", [-5.6+col*2.8, 2.0+row*2.05, 0], [1.18, 1.42, .10]) for row in range(4) for col in range(5)],
            *[part(f"lintel-{row}-{col}", "dirty-concrete", [-5.6+col*2.8, 2.78+row*2.05, .06], [1.42, .12, .18]) for row in range(4) for col in range(5)],
            *[part(f"vertical-pier-{col}", "faded-cream", [-7.0+col*2.8, 4.0, .04], [.14, 8.4, .16]) for col in range(6)],
            part("lower-spandrel", "dirty-concrete", [0, .72, .08], [14.2, .22, .22]),
        ],
    },
    "energetik-glazing-bay-kit": {
        "zone": "zone-start", "target": "energetik-window-bays",
        "description": "Low-poly vertical glazing and concrete mullion kit matching the long public facade of Palace of Culture Energetik.",
        "parts": [
            *[part(f"glazing-{i}", "glass-dull", [-10.5+i*3.5, 3.15, 0], [1.82, 5.7, .12]) for i in range(7)],
            *[part(f"mullion-{i}", "dirty-concrete", [-12.25+i*3.5, 3.15, .08], [.16, 6.25, .20]) for i in range(8)],
            part("upper-beam", "concrete", [0, 6.35, .08], [25.2, .28, .26]),
            part("lower-sill", "dirty-concrete", [0, .16, .08], [25.2, .32, .26]),
        ],
    },
    "prometheus-mosaic-panel": {
        "zone": "zone-start", "target": "cinema-prometheus",
        "description": "Original tiled public-art facade panel for the Prometheus cinema, with a restrained Soviet-era geometric mosaic palette.",
        "parts": [
            part("mosaic-backing", "dirty-concrete", [0, 2.0, 0], [5.8, 4.2, .18]),
            *[part(f"mosaic-tile-{row}-{col}", ("faded-cream" if (row+col)%3==0 else "faded-green-paint"), [-2.35+col*.78, .65+row*.68, .12], [.68, .58, .08]) for row in range(5) for col in range(6)],
            part("mosaic-border-top", "oxidized-steel", [0, 4.18, .16], [6.0, .12, .10]),
            part("mosaic-border-bottom", "oxidized-steel", [0, -.18, .16], [6.0, .12, .10]),
        ],
    },
    "hospital-126-entrance-kit": {
        "zone": "zone-start", "target": "pripyat-hospital-126",
        "description": "Hospital No. 126 entrance detail kit with weathered canopy, structural posts, recessed glazing and restrained wayfinding panel.",
        "parts": [
            part("canopy", "dirty-concrete", [0, 3.5, 1.0], [9.0, .30, 2.8]),
            *[part(f"canopy-post-{i}", "concrete", [-3.6+i*2.4, 1.72, 2.05], [.22, 3.35, .22]) for i in range(4)],
            part("entrance-glass-left", "glass-dull", [-1.0, 1.55, .08], [1.55, 2.7, .12]),
            part("entrance-glass-right", "glass-dull", [1.0, 1.55, .08], [1.55, 2.7, .12]),
            part("wayfinding-panel", "faded-cream", [0, 5.0, .14], [5.8, .72, .16]),
            part("roof-edge", "oxidized-steel", [0, 3.72, 2.32], [9.2, .10, .12]),
        ],
    },
    "residential-balcony-stack-kit": {
        "zone": "zone-start", "target": "residential-slab-east",
        "description": "Repeated Soviet residential slab balcony stack with concrete floor plates, simple metal rails and dark window openings.",
        "parts": [
            *[part(f"balcony-floor-{row}", "dirty-concrete", [0, .75+row*2.72, .78], [7.6, .16, 1.55]) for row in range(5)],
            *[part(f"balcony-rail-{row}", "oxidized-steel", [0, 1.12+row*2.72, 1.48], [7.45, .68, .08]) for row in range(5)],
            *[part(f"balcony-divider-{row}-{col}", "oxidized-steel", [-3.65+col*1.82, 1.12+row*2.72, 1.48], [.07, .72, .10]) for row in range(5) for col in range(5)],
            *[part(f"window-{row}-{col}", "glass-dull", [-2.7+col*2.7, 1.85+row*2.72, 0], [1.42, 1.5, .10]) for row in range(5) for col in range(3)],
        ],
    },
    "school-entrance-facade-kit": {
        "zone": "zone-estate", "target": "outer-estate-school",
        "description": "School entrance facade detail kit with broad concrete canopy, divided glazing and worn entrance doors.",
        "parts": [
            part("entrance-canopy", "dirty-concrete", [0, 3.25, 1.05], [8.4, .28, 2.5]),
            *[part(f"canopy-support-{i}", "concrete", [-3.2+i*2.13, 1.6, 1.95], [.18, 3.1, .18]) for i in range(4)],
            part("door-left", "faded-green-paint", [-.62, 1.18, .10], [1.12, 2.35, .14]),
            part("door-right", "faded-green-paint", [.62, 1.18, .10], [1.12, 2.35, .14]),
            part("transom", "glass-dull", [0, 2.62, .10], [2.55, .48, .12]),
            part("facade-sign", "faded-cream", [0, 4.1, .12], [5.8, .58, .16]),
            *[part(f"side-window-{i}", "glass-dull", [-3.8+i*7.6, 2.0, 0], [1.55, 1.8, .10]) for i in range(2)],
        ],
    },

    "hotel-polissya-rooftop-sign-frame": {
        "zone": "zone-start", "target": "hotel-roof-sign-panel",
        "description": "Original low-poly rooftop sign support and raised parapet frame for the Hotel Polissya skyline silhouette; blank geometry with no copied lettering.",
        "parts": [
            part("sign-backplate", "dirty-concrete", [0, .9, 0], [15.8, 1.8, .34]),
            *[part(f"sign-upright-{i}", "oxidized-steel", [-6.6+i*3.3, 2.0, .24], [.16, 2.4, .16]) for i in range(5)],
            *[part(f"sign-crossbar-{i}", "oxidized-steel", [0, 3.15+i*.55, .24], [14.2, .12, .14]) for i in range(2)],
            part("roof-parapet", "concrete", [0, .18, -.35], [17.0, .36, 1.2]),
            *pixel_text("ПОЛІССЯ", "faded-cream", [0, 3.18, .28], cell=.10, depth=.055),
        ],
    },
    "hotel-polissya-entry-canopy": {
        "zone": "zone-start", "target": "hotel-entrance-marquee",
        "description": "Weathered Hotel Polissya entrance canopy with broad concrete slab, recessed supports and glazed lobby side panels.",
        "parts": [
            part("canopy-slab", "dirty-concrete", [0, 3.05, 1.4], [7.6, .24, 1.5]),
            *[part(f"canopy-pillar-{i}", "concrete", [-3.1+i*1.55, 1.35, 1.62], [.22, 2.65, .22]) for i in range(5)],
            part("lobby-glass-left", "glass-dull", [-2.2, 1.35, .98], [2.2, 2.5, .12]),
            part("lobby-glass-right", "glass-dull", [2.2, 1.35, .98], [2.2, 2.5, .12]),
            part("canopy-edge", "oxidized-steel", [0, 3.0, 2.075], [7.8, .12, .12]),
        ],
    },
    "energetik-colonnade-kit": {
        "zone": "zone-start", "target": "palace-of-culture-energetik",
        "description": "Long Palace of Culture Energetik public facade rhythm with repeated concrete piers, upper fascia and deep entrance recesses.",
        "parts": [
            *[part(f"facade-pier-{i}", "dirty-concrete", [-12.0+i*4.0, 3.1, 0], [.28, 6.2, .38]) for i in range(7)],
            *[part(f"lower-glazing-{i}", "glass-dull", [-10.0+i*4.0, 2.15, .12], [2.9, 3.8, .12]) for i in range(6)],
            part("continuous-fascia", "concrete", [0, 6.35, .06], [26.0, .34, .55]),
            part("entry-recess", "dirty-concrete", [0, 1.55, .30], [5.0, 2.9, .18]),
        ],
    },
    "prometheus-circular-mosaic": {
        "zone": "zone-start", "target": "cinema-prometheus",
        "description": "Original circular Soviet-era geometric mosaic feature for the Prometheus cinema facade, built from muted weathered tile blocks.",
        "parts": [
            part("mosaic-backing", "dirty-concrete", [0, 3.0, 0], [7.6, 7.6, .18]),
            *[part(f"mosaic-ring-{ring}-tile-{i}", ("faded-cream" if (i+ring)%3==0 else "faded-green-paint"), [math.cos(2*math.pi*i/16)*(1.0+ring*.82), 3.0+math.sin(2*math.pi*i/16)*(1.0+ring*.82), .14], [.62, .62, .10]) for ring in range(3) for i in range(16)],
            part("mosaic-center", "signal-amber", [0, 3.0, .22], [1.05, 1.05, .12]),
        ],
    },
    "hospital-ward-window-grid": {
        "zone": "zone-start", "target": "pripyat-hospital-126",
        "description": "Repeated institutional window grid and concrete floor bands for the long Hospital No. 126 ward facade.",
        "parts": [
            *[part(f"ward-window-{row}-{col}", "glass-dull", [-9.0+col*3.0, 1.55+row*2.25, 0], [1.72, 1.55, .12]) for row in range(4) for col in range(7)],
            *[part(f"floor-band-{row}", "dirty-concrete", [0, .45+row*2.25, .10], [22.0, .16, .30]) for row in range(5)],
            *[part(f"vertical-pier-{col}", "concrete", [-10.5+col*3.0, 5.0, .08], [.18, 10.0, .24]) for col in range(8)],
        ],
    },
    "residential-nine-storey-balcony-grid": {
        "zone": "zone-start", "target": "microdistrict-2-nine-storey-east",
        "description": "Nine-storey Soviet residential facade section with stacked balconies, slab edges, vertical drainage risers and dark window bays.",
        "parts": [
            *[part(f"balcony-slab-{row}", "dirty-concrete", [0, .65+row*2.72, .82], [8.6, .16, 1.55]) for row in range(9)],
            *[part(f"balcony-rail-{row}", "oxidized-steel", [0, 1.02+row*2.72, 1.58], [8.35, .68, .10]) for row in range(9)],
            *[part(f"balcony-divider-{row}-{col}", "oxidized-steel", [-4.0+col*2.0, 1.02+row*2.72, 1.58], [.07, .72, .10]) for row in range(9) for col in range(5)],
            *[part(f"window-{row}-{col}", "glass-dull", [-3.0+col*3.0, 1.85+row*2.72, 0], [1.55, 1.65, .10]) for row in range(9) for col in range(3)],
            *[part(f"rainwater-pipe-{col}", "oxidized-steel", [-4.35+col*8.7, 12.0, .12], [.12, 24.0, .12]) for col in range(2)],
        ],
    },
    "school-long-window-bays": {
        "zone": "zone-estate", "target": "outer-estate-school",
        "description": "School facade module with long classroom window bands, concrete mullions and weathered sill courses.",
        "parts": [
            *[part(f"classroom-window-{row}-{col}", "glass-dull", [-9.0+col*3.0, 1.7+row*2.45, 0], [2.05, 1.5, .12]) for row in range(2) for col in range(7)],
            *[part(f"window-mullion-{row}-{col}", "dirty-concrete", [-10.4+col*3.0, 1.7+row*2.45, .08], [.14, 1.75, .20]) for row in range(2) for col in range(8)],
            *[part(f"floor-course-{row}", "concrete", [0, .35+row*2.45, .10], [22.0, .14, .28]) for row in range(3)],
        ],
    },

    "sixteen-storey-tower-facade-grid": {
        "zone": "zone-start", "target": "sixteen-storey-tower",
        "description": "Sixteen-storey Soviet tower facade module with repeated dark window openings, concrete floor bands, narrow piers and roof parapet; sized to the existing tower shell.",
        "parts": [
            *[part(f"tower-window-{row}-{col}", "glass-dull", [-6.0+col*4.0, 1.35+row*2.72, 0], [2.05, 1.65, .12]) for row in range(16) for col in range(4)],
            *[part(f"tower-floor-band-{row}", "dirty-concrete", [0, .45+row*2.72, .12], [17.6, .18, .28]) for row in range(16)],
            *[part(f"tower-vertical-pier-{col}", "concrete", [-8.7+col*5.8, 21.7, .08], [.20, 43.4, .24]) for col in range(4)],
            part("tower-roof-parapet", "dirty-concrete", [0, 43.7, 0], [18.2, .45, 14.2]),
        ],
    },
    "energetik-rooftop-sign-letters": {
        "zone": "zone-start", "target": "palace-of-culture-energetik",
        "description": "Original low-poly Cyrillic rooftop lettering spelling ЭНЕРГЕТИК, sized to the existing Palace of Culture sign panel.",
        "parts": pixel_text("ЭНЕРГЕТИК", "faded-cream", [0, 7.15, .18], cell=.10, depth=.055),
    },
    "prometheus-cinema-sign-letters": {
        "zone": "zone-start", "target": "cinema-prometheus",
        "description": "Original low-poly Cyrillic facade sign spelling ПРОМЕТЕЙ on the cinema frontage.",
        "parts": [
            part("sign-backplate", "faded-green-paint", [0, 0, 0], [6.2, .72, .12]),
            *pixel_text("ПРОМЕТЕЙ", "faded-cream", [0, 0, .10], cell=.075, depth=.055),
        ],
    },
    "school-number-one-sign-letters": {
        "zone": "zone-estate", "target": "outer-estate-school",
        "description": "Original low-poly Cyrillic school sign spelling ШКОЛА 1 on the entrance facade.",
        "parts": [
            part("sign-backplate", "faded-green-paint", [0, 0, 0], [5.4, .72, .12]),
            *pixel_text("ШКОЛА 1", "faded-cream", [0, 0, .10], cell=.075, depth=.055),
        ],
    },
    "five-storey-residential-entrance-kit": {
        "zone": "zone-start", "target": "residential-slab-west",
        "description": "Five-storey Soviet apartment entrance with concrete portal, recessed green door, shallow canopy, steel supports and entry steps.",
        "parts": [
            part("portal-left", "dirty-concrete", [-1.25, 1.35, .15], [.24, 2.7, .32]),
            part("portal-right", "dirty-concrete", [1.25, 1.35, .15], [.24, 2.7, .32]),
            part("portal-lintel", "dirty-concrete", [0, 2.72, .15], [2.74, .24, .32]),
            part("recessed-entry-door", "faded-green-paint", [0, 1.18, .24], [1.42, 2.36, .12]),
            part("entry-canopy", "dirty-concrete", [0, 3.08, .78], [3.7, .24, 1.55]),
            part("canopy-support-left", "oxidized-steel", [-1.55, 1.56, 1.43], [.12, 3.12, .12]),
            part("canopy-support-right", "oxidized-steel", [1.55, 1.56, 1.43], [.12, 3.12, .12]),
            part("entry-steps", "dirty-concrete", [0, .14, .82], [2.8, .28, 1.5]),
            part("mail-slot-panel", "oxidized-steel", [1.92, 1.2, .17], [.62, 1.18, .10]),
        ],
    },
    "city-administration-entrance-grid": {
        "zone": "zone-start", "target": "pripyat-city-administration",
        "description": "Civic administration frontage with a recessed central entrance, broad concrete lintel and evenly spaced dull-glass windows.",
        "parts": [
            *[part(f"admin-window-{row}-{col}", "glass-dull", [-6.5+col*3.25, 1.9+row*2.0, 0], [1.85, 1.45, .12]) for row in range(2) for col in range(4)],
            *[part(f"admin-mullion-{col}", "dirty-concrete", [-8.0+col*3.25, 2.5, .08], [.16, 5.0, .22]) for col in range(6)],
            part("admin-entry-recess", "faded-green-paint", [0, 1.25, .08], [2.8, 2.5, .18]),
            part("admin-entry-canopy", "concrete", [0, 3.05, 1.0], [5.4, .24, 2.1]),
            *[part(f"admin-canopy-pier-{side}", "dirty-concrete", [-2.25+side*4.5, 1.5, 1.75], [.20, 3.0, .20]) for side in range(2)],
            part("admin-sign-panel", "faded-cream", [0, 4.65, .16], [6.8, .48, .16]),
        ],
    },
    "shopping-centre-storefront-bays": {
        "zone": "zone-start", "target": "pripyat-shopping-centre",
        "description": "Pripyat shopping-centre frontage kit with broad shop glazing, concrete piers, weathered fascia and recessed double doors.",
        "parts": [
            *[part(f"shopfront-glass-{i}", "glass-dull", [-5.6+i*5.6, 1.75, 0], [4.1, 2.6, .12]) for i in range(3)],
            *[part(f"shopfront-pier-{i}", "concrete", [-8.4+i*5.6, 2.25, .10], [.28, 4.5, .28]) for i in range(4)],
            part("shopfront-fascia", "dirty-concrete", [0, 4.45, .08], [17.8, .48, .28]),
            part("shopfront-door-left", "faded-green-paint", [-.72, 1.22, .10], [.92, 2.35, .16]),
            part("shopfront-door-right", "faded-green-paint", [.72, 1.22, .10], [.92, 2.35, .16]),
            part("shopfront-step", "concrete", [0, .12, .8], [4.2, .24, 1.6]),
        ],
    },
    "music-school-window-bands": {
        "zone": "zone-start", "target": "pripyat-music-school",
        "description": "Small public music-school facade module with two rows of tall classroom windows, concrete mullions and a shallow entrance canopy.",
        "parts": [
            *[part(f"music-window-{row}-{col}", "glass-dull", [-5.0+col*3.3, 1.65+row*1.75, 0], [2.05, 1.25, .12]) for row in range(2) for col in range(4)],
            *[part(f"music-mullion-{col}", "dirty-concrete", [-6.65+col*3.3, 2.2, .08], [.16, 4.0, .22]) for col in range(5)],
            part("music-entry-canopy", "concrete", [0, 3.15, 1.0], [3.8, .22, 1.8]),
            part("music-entry-door", "faded-green-paint", [0, 1.15, .12], [1.55, 2.3, .16]),
            part("music-facade-sill", "dirty-concrete", [0, .18, .10], [14.0, .22, .24]),
        ],
    },
    "avangard-stadium-entry-gate-kit": {
        "zone": "zone-start", "target": "avangard-stadium",
        "description": "Weathered static entrance gate for Avangard stadium: concrete gate piers, oxidized steel bars, a pedestrian turnstile frame and a low ticket-window kiosk; scenery only.",
        "parts": [
            part("gate-foundation-left", "dirty-concrete", [-5.4, .18, 0], [1.5, .36, 1.4]),
            part("gate-foundation-right", "dirty-concrete", [5.4, .18, 0], [1.5, .36, 1.4]),
            part("gate-pier-left", "dirty-concrete", [-5.4, 1.55, 0], [.72, 2.75, .72]),
            part("gate-pier-right", "dirty-concrete", [5.4, 1.55, 0], [.72, 2.75, .72]),
            part("gate-header", "dirty-concrete", [0, 2.82, 0], [10.8, .34, .68]),
            *[part(f"gate-bar-{i}", "oxidized-steel", [-4.25+i*.53, 1.28, 0], [.095, 2.15, .12]) for i in range(17)],
            part("gate-lower-rail", "oxidized-steel", [0, .38, 0], [9.4, .14, .16]),
            part("gate-upper-rail", "oxidized-steel", [0, 2.22, 0], [9.4, .14, .16]),
            part("turnstile-post", "oxidized-steel", [3.9, .92, .48], [.16, 1.75, .16]),
            *[part(f"turnstile-arm-{i}", "oxidized-steel", [3.9, .92, .48], [1.05, .09, .09], rotation_z=i*math.pi/3) for i in range(3)],
            part("ticket-kiosk-base", "dirty-concrete", [-7.2, .62, -.2], [2.4, 1.24, 1.8]),
            part("ticket-kiosk-window", "glass-dull", [-7.2, 1.0, .74], [1.2, .52, .08]),
            part("ticket-kiosk-roof", "faded-cream", [-7.2, 1.32, -.2], [2.65, .16, 2.0]),
        ],
    },
    "avangard-stadium-terrace": {
        "zone": "zone-start", "target": "stadium-grandstand",
        "description": "Low-poly concrete stadium terrace segment with repeated stepped seating tiers and a weathered access aisle.",
        "parts": [
            *[part(f"terrace-tier-{i}", "dirty-concrete", [0, .22+i*.28, -i*.62], [16.0, .42, 1.45]) for i in range(8)],
            *[part(f"seat-edge-{i}", "concrete", [0, .45+i*.28, -.62-i*.62], [16.0, .10, .12]) for i in range(8)],
            part("side-retaining-wall-left", "concrete", [-8.0, 1.5, -2.0], [.35, 3.0, 10.0]),
            part("side-retaining-wall-right", "concrete", [8.0, 1.5, -2.0], [.35, 3.0, 10.0]),
        ],
    },
    "jupiter-factory-external-stair-kit": {
        "zone": "zone-start", "target": "jupiter-factory-distant-block-shell",
        "description": "Multi-level weathered external industrial escape stair and landing kit for the Jupiter factory shell; static architectural scenery.",
        "parts": [
            *[part(f"landing-{i}", "dirty-concrete", [0, 1.1+i*3.1, 0], [4.8, .22, 2.8]) for i in range(4)],
            *[part(f"stair-flight-{i}", "dirty-concrete", [0, .52+i*3.1, 1.15], [4.1, .18, 2.2]) for i in range(3)],
            *[part(f"stair-stringer-{i}-{side}", "oxidized-steel", [x, .72+i*3.1, 1.12], [.16, 1.9, 2.55]) for i in range(3) for side,x in enumerate((-2.05, 2.05))],
            *[part(f"landing-rail-{i}-{side}", "oxidized-steel", [x, 1.65+i*3.1, -.92], [.10, 1.05, 2.55]) for i in range(4) for side,x in enumerate((-2.25, 2.25))],
            *[part(f"stair-riser-{i}", "dirty-concrete", [0, .25+i*.24, .45+i*.30], [3.7, .12, .18]) for i in range(10)],
        ],
    },
    "riverport-terminal-facade-kit": {
        "zone": "zone-drainage", "target": "pripyat-riverport-terminal",
        "description": "Riverside terminal facade module with repeated tall glazing bays, concrete piers, deep entrance canopy and weathered roof parapet.",
        "parts": [
            part("terminal-foundation", "dirty-concrete", [0, .18, 0], [17.0, .36, 7.0]),
            part("terminal-roof-slab", "dirty-concrete", [0, 5.35, -.15], [17.0, .42, 6.4]),
            part("terminal-rear-wall", "faded-cream", [0, 2.65, -2.95], [16.4, 4.9, .32]),
            part("terminal-side-wall-left", "dirty-concrete", [-8.15, 2.65, -1.35], [.32, 4.9, 3.4]),
            part("terminal-side-wall-right", "dirty-concrete", [8.15, 2.65, -1.35], [.32, 4.9, 3.4]),
            *[part(f"glazing-bay-{i}", "glass-dull", [-7.0+i*2.0, 2.45, 0], [1.45, 4.2, .10]) for i in range(8)],
            *[part(f"pier-{i}", "dirty-concrete", [-8.0+i*2.0, 2.5, .12], [.22, 5.0, .28]) for i in range(9)],
            part("lower-spandrel", "faded-cream", [0, .55, .08], [16.2, .75, .25]),
            part("upper-parapet", "dirty-concrete", [0, 5.05, 0], [16.4, .45, .55]),
            part("entrance-canopy", "dirty-concrete", [0, 3.65, 1.35], [5.4, .24, 2.6]),
            *[part(f"canopy-support-{i}", "oxidized-steel", [x, 1.8, 2.42], [.16, 3.6, .16]) for i,x in enumerate([-2.4,2.4])],
        ],
    },
    "cafe-pripyat-riverside-canopy": {
        "zone": "zone-drainage", "target": "cafe-pripyat-riverfront",
        "description": "Cafe Pripyat landmark shell with a full stained-glass lake-facing facade, broad roof terrace, V-shaped supports and elevated viewing platform.",
        "parts": [
            part("cafe-foundation", "dirty-concrete", [0, .14, 0], [13.8, .28, 7.2]),
            part("cafe-rear-wall", "faded-cream", [0, 1.85, -3.12], [13.0, 3.4, .30]),
            part("cafe-side-wall-left", "dirty-concrete", [-6.35, 1.85, -1.35], [.30, 3.4, 3.8]),
            part("cafe-side-wall-right", "dirty-concrete", [6.35, 1.85, -1.35], [.30, 3.4, 3.8]),
            part("fascia", "faded-cream", [0, 3.72, -.05], [13.3, .48, .52]),
            part("roof-slab", "dirty-concrete", [0, 3.98, .10], [13.8, .24, 7.0]),
            *[part(f"stained-glass-pane-{i}", material, [-5.55+i*1.58, 2.0, .48], [1.38, 2.85, .12])
              for i,material in enumerate(("stained-glass-amber","stained-glass-blue","stained-glass-green","stained-glass-red","stained-glass-yellow","stained-glass-green","stained-glass-blue","stained-glass-amber"))],
            *[part(f"stained-glass-mullion-{i}", "oxidized-steel", [-6.25+i*1.58, 2.0, .57], [.09, 3.0, .16]) for i in range(9)],
            *[part(f"v-support-left-{i}", "dirty-concrete", [-5.0+i*3.33, 1.78, 1.8], [.30, 3.55, .38], rotation_z=-.22)
              for i in range(4)],
            *[part(f"v-support-right-{i}", "dirty-concrete", [-5.0+i*3.33, 1.78, 1.8], [.30, 3.55, .38], rotation_z=.22)
              for i in range(4)],
            *[part(f"circular-terrace-segment-{i}", "dirty-concrete",
                   [8.0*math.cos(i*math.tau/16), .42, 8.0*math.sin(i*math.tau/16)],
                   [3.25, .42, .95], rotation_y=i*math.tau/16+math.pi/2)
              for i in range(16)],
            *[part(f"terrace-outer-rail-{i}", "oxidized-steel",
                   [8.0*math.cos(i*math.tau/16), .95, 8.0*math.sin(i*math.tau/16)],
                   [3.1, .10, .10], rotation_y=i*math.tau/16+math.pi/2)
              for i in range(16)],
            *[part(f"view-platform-post-{i}", "oxidized-steel",
                   [2.2*math.cos(i*math.tau/8), 5.2, 2.2*math.sin(i*math.tau/8)], [.14, 2.45, .14])
              for i in range(8)],
            part("view-platform-deck", "dirty-concrete", [0, 6.45, 0], [5.0, .28, 5.0]),
            part("view-platform-rail-north", "oxidized-steel", [0, 7.0, -2.35], [4.8, .10, .10]),
            part("view-platform-rail-south", "oxidized-steel", [0, 7.0, 2.35], [4.8, .10, .10]),
            part("view-platform-rail-east", "oxidized-steel", [2.35, 7.0, 0], [.10, .10, 4.8]),
            part("view-platform-rail-west", "oxidized-steel", [-2.35, 7.0, 0], [.10, .10, 4.8]),
            *[part(f"wide-lakeside-stair-{i}", "dirty-concrete",
                   [-i*1.15, .78-i*.045, 9.0+i*1.05], [6.8, .18, 1.15],
                   rotation_y=-.46)
              for i in range(16)],
        ],
    },

    "riverport-pier-mooring-kit": {
        "zone": "zone-drainage", "target": "pripyat-riverport-terminal",
        "description": "Passenger landing pier with concrete deck, approach ramp, mooring posts, fenders and safety rails.",
        "parts": [
            part("pier-deck", "dirty-concrete", [0, .35, 0], [24.0, .52, 5.0]),
            *[part(f"pier-support-pile-{i}-{side}", "oxidized-steel", [-10.0+i*4.0, -1.0, z], [.34, 3.0, .34])
              for i in range(6) for side,z in enumerate((-1.8,1.8))],
            *[part(f"pier-edge-fender-{i}", "weathered-wood", [-10.0+i*4.0, .72, 2.35], [.55, .75, .32]) for i in range(6)],
            *[part(f"mooring-bollard-{i}", "oxidized-steel", [-9.0+i*6.0, .95, -1.65], [.36, 1.2, .36]) for i in range(4)],
            *[part(f"pier-rail-post-{i}", "oxidized-steel", [-10.0+i*2.0, .95, -2.35], [.10, 1.2, .10]) for i in range(11)],
            part("pier-rail-top", "oxidized-steel", [0, 1.55, -2.35], [21.0, .10, .10]),
            part("shore-approach-ramp", "dirty-concrete", [0, .28, -6.8], [8.0, .36, 9.0]),
        ],
    },
    "meteor-hydrofoil-static-display": {
        "zone": "zone-drainage", "target": "pripyat-riverport-waterfront",
        "description": "Static low-poly Soviet-era Meteor hydrofoil silhouette as a riverside navigation landmark; non-interactive scenery.",
        "collider": {"type": "aabb", "min": [-8.0, -0.72, -1.75], "max": [8.10, 3.28, 1.75]},
        "parts": [
            part("hydrofoil-hull", "river-water-dark", [0, 1.05, 0], [16.0, 1.25, 3.5]),
            part("bow-upper", "faded-cream", [6.2, 1.55, 0], [3.4, .62, 2.75], rotation_y=0.16),
            part("stern-upper", "faded-cream", [-6.2, 1.55, 0], [3.0, .55, 2.85]),
            part("deck", "dirty-concrete", [0, 1.78, 0], [10.5, .22, 2.75]),
            part("passenger-cabin", "faded-cream", [-.2, 2.55, 0], [7.4, 1.45, 2.35]),
            *[part(f"cabin-window-{i}", "glass-dull", [-3.0+i*1.2, 2.6, 1.20], [.86, .72, .10]) for i in range(6)],
            *[part(f"foil-strut-{i}-{side}", "oxidized-steel", [x, .20, z], [.16, 1.7, .16], rotation_z=.10)
              for i,x in enumerate((-4.0,4.0)) for side,z in enumerate((-.9,.9))],
            part("hydrofoil-front-wing", "oxidized-steel", [0, -.62, 0], [8.5, .18, .42]),
            part("hydrofoil-rear-wing", "oxidized-steel", [-5.4, -.52, 0], [4.2, .16, .36]),
        ],
    },
    "yanivsky-zaton-four-cargo-cranes": {
        "zone": "zone-cargo-port", "target": "yanivsky-zaton-cargo-quay",
        "description": "Four separate weathered pedestal cargo cranes in a distant line on the Yanivsky Zaton quay, based on the real shoreline silhouettes.",
        "parts": [
            *[part(f"crane-{i}-quay-base", "dirty-concrete", [offset, .30, 0], [4.6, .60, 4.6])
              for i,offset in enumerate((-60.0,-20.0,20.0,60.0))],
            *[part(f"crane-{i}-pedestal", "oxidized-steel", [offset, 5.2, 0], [1.35, 9.5, 1.35])
              for i,offset in enumerate((-60.0,-20.0,20.0,60.0))],
            *[part(f"crane-{i}-turntable", "oxidized-steel", [offset, 10.1, 0], [3.8, .55, 3.8])
              for i,offset in enumerate((-60.0,-20.0,20.0,60.0))],
            *[part(f"crane-{i}-machinery-house", "oxidized-steel", [offset, 11.45, 0], [4.4, 2.15, 3.2])
              for i,offset in enumerate((-60.0,-20.0,20.0,60.0))],
            *[part(f"crane-{i}-operator-cabin", "faded-cream", [offset, 11.55, 1.95], [1.9, 1.65, 1.35])
              for i,offset in enumerate((-60.0,-20.0,20.0,60.0))],
            *[part(f"crane-{i}-lattice-jib", "oxidized-steel", [offset+direction*7.5, 14.4, 0], [18.0, .48, .55],
                   rotation_z=direction*.36)
              for i,(offset,direction) in enumerate(zip((-60.0,-20.0,20.0,60.0),(-1,1,-1,1)))],
            *[part(f"crane-{i}-jib-brace-{j}", "oxidized-steel",
                   [offset+direction*(2.0+j*2.0), 14.4+direction*(.8+j*.42), 0],
                   [.18, 2.1, .18], rotation_z=direction*.72)
              for i,(offset,direction) in enumerate(zip((-60.0,-20.0,20.0,60.0),(-1,1,-1,1)))
              for j in range(6)],
            *[part(f"crane-{i}-counterweight", "dirty-concrete", [offset-direction*3.3, 12.7, -.55], [3.4, 1.7, 2.0])
              for i,(offset,direction) in enumerate(zip((-60.0,-20.0,20.0,60.0),(-1,1,-1,1)))],
            *[part(f"crane-{i}-hoist-cable", "oxidized-steel", [offset+direction*15.0, 11.2, 0], [.10, 6.0, .10])
              for i,(offset,direction) in enumerate(zip((-60.0,-20.0,20.0,60.0),(-1,1,-1,1)))],
            *[part(f"crane-{i}-cargo-hook", "oxidized-steel", [offset+direction*15.0, 8.0, 0], [.42, .65, .42])
              for i,(offset,direction) in enumerate(zip((-60.0,-20.0,20.0,60.0),(-1,1,-1,1)))],
        ],
    },
    "yaniv-cargo-port-gatehouse-facade-kit": {
        "zone": "zone-cargo-port", "target": "yaniv-cargo-port-gatehouse",
        "description": "Small freight-yard gatehouse facade with a recessed staff door, inspection window, concrete canopy, roof vent, downpipe and original Cyrillic КПП sign; static industrial scenery.",
        "parts": [
            part("gatehouse-door-recess", "dirty-concrete", [-1.25, 1.18, 2.58], [1.55, 2.36, .18]),
            part("gatehouse-staff-door", "faded-green-paint", [-1.25, 1.12, 2.70], [1.02, 2.18, .10]),
            part("gatehouse-door-frame-left", "oxidized-steel", [-1.82, 1.18, 2.69], [.10, 2.38, .12]),
            part("gatehouse-door-frame-right", "oxidized-steel", [-.68, 1.18, 2.69], [.10, 2.38, .12]),
            part("gatehouse-inspection-window", "glass-dull", [1.15, 1.78, 2.66], [1.55, 1.0, .10]),
            *[part(f"gatehouse-window-reveal-{edge}", "dirty-concrete", [x, y, 2.58], [sx, sy, .14])
              for edge,x,y,sx,sy in (
                  ("top",1.15,2.34,1.78,.12),("bottom",1.15,1.22,1.78,.12),
                  ("left",.27,1.78,.12,1.0),("right",2.03,1.78,.12,1.0))],
            part("gatehouse-canopy", "dirty-concrete", [0, 2.72, 3.12], [4.1, .20, 1.15]),
            *[part(f"gatehouse-canopy-post-{side}", "gatehouse-weathered-steel", [x, 1.35, 3.58], [.12, 2.7, .12])
              for side,x in enumerate((-1.72,1.72))],
            part("gatehouse-sign-panel", "faded-green-paint", [.05, 3.12, 2.82], [1.45, .52, .12]),
            *pixel_text("КПП", "faded-cream", [.05, 3.12, 2.90], cell=.075, depth=.05),
            part("gatehouse-entry-lamp", "signal-amber", [-1.25, 2.62, 2.75], [.28, .18, .10]),
            part("gatehouse-roof-vent", "gatehouse-weathered-steel", [1.8, 3.48, -.35], [.72, .48, .72]),
            part("gatehouse-downpipe", "gatehouse-weathered-steel", [2.78, 1.55, 2.38], [.09, 3.1, .09]),
            part("gatehouse-step", "dirty-concrete", [-1.25, .12, 2.98], [1.65, .24, .72]),
            part("gatehouse-base-course", "dirty-concrete", [0, .18, 2.52], [5.9, .20, .22]),
        ],
    },
    "riverside-reed-cluster": {
        "zone": "zone-drainage", "target": "pripyat-riverbank-vegetation",
        "description": "Sparse irregular riverbank reed clump for the waterline and abandoned shoreline; low-poly environmental groundcover.",
        "parts": [
            *[part(f"reed-stem-{i}", "reed-olive",
                   [math.sin(i*2.4)*.85, .8+(i%3)*.28, math.cos(i*1.7)*.75],
                   [.10, 1.6+(i%3)*.56, .10], rotation_z=(i%2-.5)*.12)
              for i in range(18)],
            *[part(f"reed-seed-head-{i}", "weathered-wood",
                   [math.sin(i*2.4)*.85, 1.8+(i%3)*.28, math.cos(i*1.7)*.75],
                   [.13, .32, .13], rotation_z=(i%2-.5)*.12)
              for i in range(18)],
        ],
    },
    "hotel-polissya-facade-detail-pack": {
        "zone": "zone-start", "target": "hotel-polissya",
        "description": "Large architectural detail pack for the Hotel Polissya landmark: repeated recessed window surrounds, horizontal facade bands, rooftop parapet and entrance-side concrete piers.",
        "parts": [
            *[part(f"window-surround-{row}-{col}", "dirty-concrete", [-7.2+col*2.4, 3.1+row*2.45, .16], [1.55, 1.72, .22]) for row in range(4) for col in range(7)],
            *[part(f"window-shadow-{row}-{col}", "dark-rubber", [-7.2+col*2.4, 3.1+row*2.45, .29], [1.15, 1.30, .08]) for row in range(4) for col in range(7)],
            *[part(f"horizontal-belt-{i}", "faded-cream", [0, 1.75+i*2.45, .12], [18.0, .16, .28]) for i in range(5)],
            *[part(f"vertical-pier-{i}", "dirty-concrete", [-8.4+i*4.2, 5.0, .10], [.30, 10.0, .34]) for i in range(5)],
            part("roof-parapet", "dirty-concrete", [0, 16.875, 0], [18.4, .55, .65]),
            part("entrance-side-column-left", "dirty-concrete", [-2.4, 1.65, .42], [.38, 3.3, .72]),
            part("entrance-side-column-right", "dirty-concrete", [2.4, 1.65, .42], [.38, 3.3, .72]),
        ],
    },
    "energetik-long-facade-extension": {
        "zone": "zone-start", "target": "palace-of-culture-energetik",
        "description": "Extended Energetik civic facade module with repeated vertical glazing bays, concrete fins, deep sill bands and roof coping.",
        "parts": [
            *[part(f"vertical-glazing-{i}", "glass-dull", [-12.0+i*2.0, 2.45, .10], [1.25, 4.0, .12]) for i in range(13)],
            *[part(f"concrete-fin-{i}", "dirty-concrete", [-13.0+i*2.0, 2.5, .25], [.24, 5.0, .42]) for i in range(14)],
            *[part(f"horizontal-spandrel-{i}", "faded-cream", [0, .55+i*2.0, .18], [27.0, .38, .52]) for i in range(3)],
            part("roof-coping", "dirty-concrete", [0, 8.49, 0], [27.4, .38, .75]),
            part("end-pier-left", "dirty-concrete", [-13.25, 2.55, .16], [.5, 5.1, .6]),
            part("end-pier-right", "dirty-concrete", [13.25, 2.55, .16], [.5, 5.1, .6]),
        ],
    },
    "prometheus-entrance-and-plaza-pack": {
        "zone": "zone-start", "target": "cinema-prometheus",
        "description": "Prometheus cinema entrance frontage and plaza architectural kit with broad canopy, poster recesses, facade pilasters and circular mosaic plinth.",
        "parts": [
            part("main-canopy", "dirty-concrete", [0, 4.15, 1.0], [13.0, .34, 2.8]),
            *[part(f"canopy-column-{i}", "dirty-concrete", [-5.4+i*3.6, 2.0, 2.12], [.34, 4.0, .34]) for i in range(4)],
            *[part(f"poster-recess-{i}", "dark-rubber", [-4.5+i*3.0, 2.45, .18], [1.8, 2.2, .12]) for i in range(4)],
            *[part(f"poster-frame-{i}", "faded-cream", [-4.5+i*3.0, 2.45, .27], [1.95, 2.35, .10]) for i in range(4)],
            part("mosaic-plinth", "dirty-concrete", [0, .48, 3.2], [4.8, .96, 1.0]),
            *[part(f"plaza-step-{i}", "concrete", [0, .12+i*.16, 5.0+i*.55], [12.0, .22, .52]) for i in range(3)],
            part("side-pilaster-left", "dirty-concrete", [-6.4, 2.5, .10], [.38, 5.0, .5]),
            part("side-pilaster-right", "dirty-concrete", [6.4, 2.5, .10], [.38, 5.0, .5]),
        ],
    },
    "hospital-126-courtyard-wing-pack": {
        "zone": "zone-start", "target": "pripyat-hospital-126",
        "description": "Hospital No.126 courtyard-side architectural extension with repeated institutional window bays, floor slab bands, corner piers and covered service entrance.",
        "parts": [
            *[part(f"ward-window-{row}-{col}", "glass-dull", [-8.0+col*2.25, 2.0+row*2.4, .12], [1.25, 1.55, .10]) for row in range(3) for col in range(8)],
            *[part(f"window-reveal-{row}-{col}", "dirty-concrete", [-8.0+col*2.25, 2.0+row*2.4, .22], [1.55, 1.82, .18]) for row in range(3) for col in range(8)],
            *[part(f"floor-band-{i}", "faded-cream", [0, .55+i*2.4, .05], [18.2, .24, .38]) for i in range(4)],
            *[part(f"corner-pier-{i}", "dirty-concrete", [-8.9+i*17.8, 3.8, 0], [.42, 7.6, .62]) for i in range(2)],
            part("service-canopy", "dirty-concrete", [0, 3.15, 1.2], [5.0, .24, 2.2]),
            *[part(f"canopy-post-{i}", "oxidized-steel", [-2.2+i*4.4, 1.55, 2.15], [.14, 3.1, .14]) for i in range(2)],
        ],
    },
    "jupiter-factory-window-and-stairwell-pack": {
        "zone": "zone-start", "target": "jupiter-factory-distant-block-shell",
        "description": "Large Jupiter factory shell detail pack with rows of empty industrial window openings, concrete mullions, weathered floor bands and vertical stairwell glazing.",
        "parts": [
            *[part(f"empty-window-{row}-{col}", "dark-rubber", [-9.0+col*3.0, 2.1+row*2.8, .24], [2.0, 1.8, .10]) for row in range(4) for col in range(7)],
            *[part(f"window-mullion-{row}-{col}", "dirty-concrete", [-9.0+col*3.0, 2.1+row*2.8, .34], [.14, 1.95, .18]) for row in range(4) for col in range(7)],
            *[part(f"floor-slab-band-{i}", "dirty-concrete", [0, .65+i*2.8, .08], [21.0, .28, .5]) for i in range(5)],
            *[part(f"stairwell-glass-{i}", "glass-dull", [11.0, 1.6+i*2.8, .12], [1.4, 2.1, .12]) for i in range(4)],
            part("roof-parapet", "dirty-concrete", [0, 11.4, 0], [21.5, .48, .72]),
        ],
    },
    "school-yard-sports-court-kit": {
        "zone": "zone-estate", "target": "outer-estate-school",
        "description": "Static schoolyard sports-court dressing: cracked asphalt pad, faded court markings, a weathered basketball backboard and hoop, low chain-link perimeter panels, and a simple timber bench. Generic exterior scenery, not a survey-grade reconstruction.",
        "parts": [
            part("court-asphalt-pad", "dirty-concrete", [0, .12, 0], [18.0, .24, 14.0]),
            part("court-center-line", "faded-cream", [0, .251, 0], [.10, .018, 12.8]),
            part("court-center-mark-horizontal", "faded-cream", [0, .252, 0], [12.8, .018, .10]),
            part("court-left-boundary", "faded-cream", [-8.35, .252, 0], [.08, .018, 12.8]),
            part("court-right-boundary", "faded-cream", [8.35, .252, 0], [.08, .018, 12.8]),
            part("court-far-boundary", "faded-cream", [0, .252, -6.35], [16.7, .018, .08]),
            part("court-near-boundary", "faded-cream", [0, .252, 6.35], [16.7, .018, .08]),
            part("basketball-pole-base", "dirty-concrete", [0, .32, 5.2], [1.0, .40, 1.0]),
            part("basketball-pole", "oxidized-steel", [0, 1.95, 5.2], [.18, 3.4, .18]),
            part("basketball-support-arm", "oxidized-steel", [0, 3.35, 4.35], [.16, .16, 1.8]),
            part("basketball-backboard-frame", "oxidized-steel", [0, 3.55, 3.55], [1.9, 1.25, .12]),
            part("basketball-backboard", "faded-cream", [0, 3.55, 3.62], [1.72, 1.08, .08]),
            part("basketball-board-inner-mark", "oxidized-steel", [0, 3.48, 3.56], [.72, .42, .05]),
            part("basketball-hoop-front", "oxidized-steel", [0, 2.92, 3.0], [1.05, .08, .08]),
            part("basketball-hoop-left", "oxidized-steel", [-.49, 2.92, 3.04], [.08, .08, .48]),
            part("basketball-hoop-right", "oxidized-steel", [.49, 2.92, 3.04], [.08, .08, .48]),
            *[part(f"basketball-net-drop-{i}", "oxidized-steel", [-.38+i*.19, 2.62, 3.0], [.035, .52, .035]) for i in range(5)],
            *[part(f"yard-fence-post-{i}", "oxidized-steel", [-8.8+i*2.2, 1.25, -7.0], [.12, 2.5, .12]) for i in range(9)],
            part("yard-fence-top-rail", "oxidized-steel", [0, 2.42, -7.0], [17.6, .10, .10]),
            part("yard-fence-bottom-rail", "oxidized-steel", [0, .20, -7.0], [17.6, .10, .10]),
            *[part(f"yard-fence-mesh-bar-{i}", "oxidized-steel", [-8.6+i*.44, 1.3, -7.0], [.035, 2.2, .035]) for i in range(40)],
            *[part(f"yard-fence-side-post-{side}-{i}", "oxidized-steel", [x, 1.25, -6.0+i*2.0], [.12, 2.5, .12])
              for side,x in enumerate((-8.9, 8.9)) for i in range(7)],
            *[part(f"yard-fence-side-rail-{side}-{height}", "oxidized-steel", [x, y, 0], [.10, .10, 13.8])
              for side,x in enumerate((-8.9, 8.9)) for height,y in enumerate((.20, 2.42))],
            *[part(f"yard-fence-side-mesh-{side}-{i}", "oxidized-steel", [x, 1.3, -6.5+i*.5], [.035, 2.2, .035])
              for side,x in enumerate((-8.9, 8.9)) for i in range(27)],
            *[part(f"yard-fence-entry-post-{i}", "oxidized-steel", [x, 1.25, 7.0], [.12, 2.5, .12])
              for i,x in enumerate((-8.9, -3.0, 3.0, 8.9))],
            *[part(f"yard-fence-entry-rail-{side}-{height}", "oxidized-steel", [x, y, 7.0], [5.9, .10, .10])
              for side,x in enumerate((-5.95, 5.95)) for height,y in enumerate((.20, 2.42))],
            *[part(f"yard-fence-entry-mesh-{side}-{i}", "oxidized-steel", [base+i*.44, 1.3, 7.0], [.035, 2.2, .035])
              for side,base in enumerate((-8.5, 3.22)) for i in range(13)],
            part("yard-bench-seat", "weathered-wood", [5.0, .58, -4.5], [2.4, .14, .52]),
            *[part(f"yard-bench-leg-{i}", "oxidized-steel", [4.1+i*1.8, .30, -4.5], [.12, .58, .12]) for i in range(2)],
            part("yard-bin-body", "oxidized-steel", [-6.4, .48, 4.8], [.62, .96, .62]),
            part("yard-bin-lid", "dirty-concrete", [-6.4, .99, 4.8], [.72, .10, .72]),
        ],
    },
    "school-number-one-courtyard-facade-pack": {
        "zone": "zone-estate", "target": "outer-estate-school",
        "description": "School No.1 courtyard facade detail pack with long window rhythm, concrete reveals, entrance canopy and damaged parapet sections; non-interior static architecture.",
        "parts": [
            *[part(f"classroom-window-{row}-{col}", "glass-dull", [-10.0+col*2.5, 2.0+row*2.4, .12], [1.55, 1.55, .10]) for row in range(2) for col in range(9)],
            *[part(f"window-reveal-{row}-{col}", "dirty-concrete", [-10.0+col*2.5, 2.0+row*2.4, .22], [1.82, 1.82, .18]) for row in range(2) for col in range(9)],
            *[part(f"facade-pier-{i}", "dirty-concrete", [-11.25+i*2.5, 2.6, .08], [.28, 5.2, .40]) for i in range(10)],
            part("entrance-canopy", "dirty-concrete", [0, 3.4, 1.1], [5.4, .28, 2.4]),
            *[part(f"canopy-post-{i}", "oxidized-steel", [-2.4+i*4.8, 1.65, 2.2], [.14, 3.3, .14]) for i in range(2)],
            *[part(f"parapet-fragment-{i}", "dirty-concrete", [-8.0+i*5.2, 5.35, 0], [3.6, .28, .52]) for i in range(4)],
        ],
    },
    "residential-nine-storey-corner-balcony-pack": {
        "zone": "zone-start", "target": "microdistrict-2-nine-storey-east",
        "description": "Large residential corner facade pack with repeated concrete balcony slabs, recessed balcony doors, vertical service risers and rooftop parapet.",
        "parts": [
            *[part(f"balcony-slab-{floor}-{bay}", "dirty-concrete", [-5.0+bay*2.5, .85+floor*2.45, .75], [2.2, .18, 1.35]) for floor in range(8) for bay in range(5)],
            *[part(f"balcony-sidewall-{floor}-{bay}-{side}", "faded-cream", [-5.0+bay*2.5+side*1.05, 1.35+floor*2.45, .18], [.12, 1.0, 1.2]) for floor in range(8) for bay in range(5) for side in (-1,1)],
            *[part(f"balcony-rail-{floor}-{bay}", "oxidized-steel", [-5.0+bay*2.5, 1.25+floor*2.45, 1.35], [2.1, .08, .08]) for floor in range(8) for bay in range(5)],
            *[part(f"vertical-service-riser-{i}", "oxidized-steel", [-5.8+i*3.0, 9.0, -.12], [.12, 18.0, .12]) for i in range(4)],
            part("roof-parapet", "dirty-concrete", [0, 25.01, 0], [13.2, .42, .65]),
        ],
    },
    "pripyat-central-square-street-furniture-pack": {
        "zone": "zone-start", "target": "cinema-prometheus",
        "description": "Central square large public-realm kit with raised concrete planters, broad paving strips, low bollards and long weathered bench modules.",
        "parts": [
            *[part(f"planter-{i}", "dirty-concrete", [-9.0+i*6.0, .38, 6.0], [4.2, .76, 1.4]) for i in range(4)],
            *[part(f"planter-soil-{i}", "weathered-wood", [-9.0+i*6.0, .79, 6.0], [3.8, .08, 1.05]) for i in range(4)],
            *[part(f"paving-strip-{i}", "concrete", [0, .04, -8.0+i*2.0], [26.0, .08, .18]) for i in range(9)],
            *[part(f"bollard-{i}", "dirty-concrete", [-11.0+i*2.2, .48, -2.0], [.32, .96, .32]) for i in range(11)],
            *[part(f"bench-seat-{i}", "weathered-wood", [-9.0+i*6.0, .62, 9.0], [4.0, .14, .52]) for i in range(4)],
            *[part(f"bench-leg-{i}", "oxidized-steel", [-10.4+i*6.0, .30, 9.0], [.14, .60, .42]) for i in range(8)],
        ],
    },
    "sixteen-storey-rooftop-star-frame": {
        "zone": "zone-start", "target": "sixteen-storey-tower",
        "description": "Low-poly five-point Soviet rooftop star silhouette frame for the Pripyat sixteen-storey residential tower; rotated structural bars and roof mounts.",
        "parts": [
            part("star-edge-top-to-lower-right", "signal-red", [.375, .50, 0], [3.10, .22, .18], -1.326),
            part("star-edge-lower-right-to-upper-left", "signal-red", [-.225, -.19, 0], [2.54, .22, .18], 2.448),
            part("star-edge-upper-left-to-upper-right", "signal-red", [0, .62, 0], [2.40, .22, .18], 0),
            part("star-edge-upper-right-to-lower-left", "signal-red", [.225, -.19, 0], [2.54, .22, .18], -2.448),
            part("star-edge-lower-left-to-top", "signal-red", [-.375, .50, 0], [3.10, .22, .18], 1.326),
            part("mounting-post-left", "oxidized-steel", [-1.0, -1.35, -.22], [.12, 1.4, .12]),
            part("mounting-post-right", "oxidized-steel", [1.0, -1.35, -.22], [.12, 1.4, .12]),
        ],
    },

    "village-yard-picket-fence-run": {
        "zone": "zone-village", "target": "village-yard-fence-line",
        "description": "Long weathered rural timber fence run with uneven pickets, capped posts and two rails; static village yard scenery.",
        "collider": {"type": "aabb", "min": [-8.1, 0.0, -0.10], "max": [8.1, 1.9, 0.12]},
        "parts": [
            *[part(f"fence-post-{i}", "weathered-wood", [-8.0+i*2.0, 0.95, 0], [.18, 1.9, .18]) for i in range(9)],
            *[part(f"fence-top-rail-{i}", "weathered-wood", [-7.0+i*2.0, 1.42, 0], [1.95, .13, .14]) for i in range(8)],
            *[part(f"fence-bottom-rail-{i}", "weathered-wood", [-7.0+i*2.0, .52, 0], [1.95, .12, .14]) for i in range(8)],
            *[part(f"fence-picket-{i}", "faded-cream" if i % 5 == 0 else "weathered-wood", [-7.5+i*.5, .96, .02], [.10, 1.22-(.10 if i%3==0 else 0), .10]) for i in range(31)],
        ],
    },
    "village-outdoor-masonry-stove": {
        "zone": "zone-village", "target": "village-yard-outdoor-stove",
        "description": "Small rural masonry cooking stove with firebox recess, broad top slab and weathered chimney stack; non-interactive scenery.",
        "collider": {"type": "aabb", "min": [-1.03, 0.0, -0.68], "max": [1.03, 2.87, 0.68]},
        "parts": [
            part("stove-foundation", "dirty-concrete", [0, .16, 0], [1.85, .32, 1.35]),
            part("masonry-body", "concrete", [0, .88, 0], [1.55, 1.35, 1.08]),
            part("firebox-shadow", "dark-rubber", [0, .63, .552], [.72, .52, .035]),
            part("firebox-lintel", "dirty-concrete", [0, .94, .59], [.94, .16, .16]),
            part("cooktop-slab", "dirty-concrete", [0, 1.62, 0], [1.82, .18, 1.32]),
            part("chimney-stack", "concrete", [.40, 2.20, -.18], [.42, 1.12, .42]),
            part("chimney-cap", "dirty-concrete", [.40, 2.80, -.18], [.62, .14, .62]),
            part("side-flue", "oxidized-steel", [.78, 1.98, -.18], [.48, .12, .12]),
        ],
    },
    "village-cellar-entry-hatch": {
        "zone": "zone-village", "target": "village-yard-cellar-entry",
        "description": "Low concrete cellar entrance with sloped retaining cheeks, timber double hatch doors, iron strap hinges and two worn access steps.",
        "collider": {"type": "aabb", "min": [-1.33, 0.0, -1.50], "max": [1.33, 1.85, 1.50]},
        "parts": [
            part("cellar-plinth", "dirty-concrete", [0, .18, 0], [2.65, .36, 2.15]),
            part("left-retaining-cheek", "concrete", [-1.0, .70, .12], [.34, 1.05, 1.82]),
            part("right-retaining-cheek", "concrete", [1.0, .70, .12], [.34, 1.05, 1.82]),
            part("rear-wall", "dirty-concrete", [0, .70, -.72], [2.2, 1.05, .24]),
            part("left-hatch-door", "weathered-wood", [-.52, 1.26, .12], [.96, .12, 1.40], -0.18),
            part("right-hatch-door", "weathered-wood", [.52, 1.26, .12], [.96, .12, 1.40], 0.18),
            *[part(f"hinge-{i}", "oxidized-steel", [-.90+i*.60, 1.34, .18], [.12, .08, .58]) for i in range(4)],
            part("front-step", "dirty-concrete", [0, .16, 1.28], [1.55, .28, .42]),
        ],
    },
    "village-garden-tool-rack": {
        "zone": "zone-village", "target": "village-yard-garden-tools",
        "description": "Outdoor timber tool rack holding long-handled shovel, rake and fork silhouettes against a village shed wall.",
        "collider": {"type": "aabb", "min": [-1.12, 0.0, -0.18], "max": [1.12, 2.0, 0.18]},
        "parts": [
            part("rack-left-post", "weathered-wood", [-1.05, 1.0, 0], [.12, 2.0, .12]),
            part("rack-right-post", "weathered-wood", [1.05, 1.0, 0], [.12, 2.0, .12]),
            part("rack-top-rail", "weathered-wood", [0, 1.82, 0], [2.2, .14, .16]),
            part("rack-bottom-rail", "weathered-wood", [0, .24, 0], [2.2, .14, .16]),
            *[part(f"tool-handle-{i}", "weathered-wood", [-.68+i*.68, 1.02, .13], [.065, 1.52, .065], (i-1)*.045) for i in range(3)],
            part("shovel-blade", "oxidized-steel", [-.68, .20, .13], [.32, .36, .08]),
            *[part(f"rake-tine-{i}", "oxidized-steel", [.68-.16+i*.08, .25, .13], [.045, .28, .06]) for i in range(5)],
            part("rake-head", "oxidized-steel", [.68, .40, .13], [.62, .08, .08]),
            part("fork-head", "oxidized-steel", [0, .25, .13], [.32, .28, .07]),
        ],
    },
    "village-roadside-route-board": {
        "zone": "zone-village", "target": "village-roadside-signpost",
        "description": "Weathered rural roadside information board on two timber posts with faded cream sign face and narrow metal rain cap; blank, no invented place names.",
        "collider": {"type": "aabb", "min": [-1.28, 0.0, -0.18], "max": [1.28, 3.10, 0.18]},
        "parts": [
            part("left-sign-post", "weathered-wood", [-1.0, 1.55, 0], [.16, 3.1, .16]),
            part("right-sign-post", "weathered-wood", [1.0, 1.55, 0], [.16, 3.1, .16]),
            part("sign-backboard", "faded-green-paint", [0, 2.25, 0], [2.35, 1.05, .16]),
            part("sign-face", "faded-cream", [0, 2.25, .095], [2.12, .82, .035]),
            part("rain-cap", "oxidized-steel", [0, 2.86, 0], [2.55, .12, .34]),
            part("lower-brace", "weathered-wood", [0, .62, -.02], [2.18, .12, .14]),
            part("left-post-foot", "dirty-concrete", [-1.0, .12, 0], [.34, .24, .34]),
            part("right-post-foot", "dirty-concrete", [1.0, .12, 0], [.34, .24, .34]),
        ],
    },
}

ZONE_LAYOUT = {
    "zone-start": ((0.0, 0.0), 230.0),
    "zone-woodland": ((-250.0, -245.0), 185.0),
    "zone-industrial": ((250.0, -245.0), 185.0),
    "zone-village": ((-250.0, 235.0), 185.0),
    "zone-railway": ((250.0, 235.0), 185.0),
    "zone-drainage": ((0.0, 335.0), 185.0),
    "zone-cargo-port": ((285.0, 335.0), 190.0),
    "zone-estate": ((0.0, -365.0), 185.0),
}

PLACEMENTS = {
"field-radio": {"position": [1.5, 0.72, -4.0]},
"bus-stop-prop-kit": {"position": [24.0, 0.0, -28.0]},
"pripyat-bench": {"position": [18.0, 0.0, -8.0]},
"pripyat-street-lamp": {"position": [11.0, 0.0, -18.0]},
"pripyat-electrical-cabinet": {"position": [-12.0, 0.0, -16.0]},
"railway-signal": {"position": [268.0, 0.0, 234.0]},
"railway-platform-shelter": {"position": [246.0, 0.0, 250.0]},
"pripyat-ferris-wheel-landmark-kit": {"position": [21.0, 0.0, -48.0]},
"concrete-road-barrier": {"position": [4.0, 0.0, -24.0]},
"soviet-road-sign": {"position": [-8.0, 0.0, -28.0]},
"industrial-pipe-rack": {"position": [263.0, 0.0, -249.0]},
"water-pump-unit": {"position": [-256.0, 0.0, -246.0]},
"electrical-transformer": {"position": [-238.0, 0.0, -256.0]},
"drainage-grate": {"position": [0.0, 0.0, 332.0]},
"wooden-pallet": {"position": [255.0, 0.0, -264.0]},
"park-trash-bin": {"position": [15.0, 0.0, -9.0]},
"school-desk": {"position": [8.0, 0.0, -362.0]},
"apartment-radiator": {"position": [4.0, 0.0, -11.0]},
"utility-pole": {"position": [-270.0, 0.0, -230.0]},
"broken-fence-panel": {"position": [240.0, 0.0, -268.0]},
"stair-handrail": {"position": [15.0, 0.0, -360.0]},
"apartment-door-frame": {"position": [-5.0, 0.0, -12.0]},
"apartment-mailboxes": {"position": [-15.0, 0.0, -12.0]},
"concrete-planter": {"position": [14.0, 0.0, -4.0]},
"stairwell-window-frame": {"position": [-12.0, 0.0, -362.0]},
"industrial-cable-reel": {"position": [264.0, 0.0, -260.0]},
"railway-platform-bench": {"position": [252.0, 0.0, 248.0]},
"school-locker": {"position": [14.0, 0.0, -368.0]},
"classroom-chair": {"position": [17.0, 0.0, -365.0]},
"street-bollard": {"position": [-15.0, 0.0, -20.0]},
"drainage-ladder": {"position": [18.0, 0.0, 337.0]},
"bus-stop-shelter": {"position": [22.0, 0.0, -28.0]},

"playground-slide": {"position": [-22.0, 0.0, -18.0]},
"playground-swing-frame": {"position": [-28.0, 0.0, -14.0]},
"park-fountain": {"position": [0.0, 0.0, -42.0]},
"village-yard-shed-kit": {"position": [-306.0, 0.0, 202.0]},
"village-well": {"position": [-270.0, 0.0, 250.0]},
"village-yard-gate": {"position": [-313.0, 0.0, 202.0], "rotation": [0.0, math.pi / 2.0, 0.0]},
"industrial-drum-stack": {"position": [274.0, 0.0, -258.0]},
"industrial-valve-assembly": {"position": [242.0, 0.0, -238.0]},
"railway-crossing-barrier": {"position": [232.0, 0.0, 264.0]},
"school-blackboard": {"position": [-8.0, 0.0, -370.0]},
"school-corridor-door": {"position": [5.0, 0.0, -372.0]},
"apartment-balcony-railing": {"position": [22.0, 0.0, -382.0]},
"drainage-concrete-steps": {"position": [-24.0, 0.0, 344.0]},
"village-fence-gate": {"position": [-259.0, 0.0, 202.0], "rotation": [0.0, math.pi / 2.0, 0.0]},
"village-woodpile": {"position": [-272.0, 0.0, 254.0]},
"village-wash-tub": {"position": [-235.0, 0.0, 250.0]},
"plastic_monobloc_chair_01": {"position": [-255.0, 0.0, 238.0], "scale": [1.02291, 1.02291, 1.02291]},
"plastic_crate_01": {"position": [-244.0, 0.0, 242.0], "scale": [1.47057, 1.47057, 1.47057]},
"woodland-utility-hut-facade-kit": {"position": [-278.0, 0.0, -232.0]},
"woodland-stump-cluster": {"position": [-272.0, 0.0, -250.0]},
"woodland-dead-shrub": {"position": [-232.0, 0.0, -258.0]},
"woodland-concrete-culvert": {"position": [-244.0, 0.0, -224.0]},
"industrial-damaged-cabinet": {"position": [256.0, 0.0, -254.0]},
"industrial-concrete-pipe": {"position": [278.0, 0.0, -246.0]},
"industrial-steel-drum": {"position": [260.0, 0.0, -270.0]},
"railway-trackside-cabinet": {"position": [258.0, 0.0, 242.0]},
"railway-platform-clock": {"position": [250.0, 0.0, 252.0]},
"school-wall-radiator": {"position": [-2.0, 0.0, -366.0]},
"school-coat-hooks": {"position": [10.0, 0.0, -374.0]},
"apartment-stairwell-mail-slot": {"position": [-16.0, 0.0, -364.0]},
"apartment-stairwell-bench": {"position": [-20.0, 0.0, -366.0]},
"playground-climbing-frame": {"position": [-34.0, 0.0, -20.0]},
"park-bench-broken": {"position": [5.0, 0.0, -32.0]},
"street-drain-cover": {"position": [-5.0, 0.0, -22.0]},
"street-utility-hatch": {"position": [8.0, 0.0, -26.0]},
"drainage-bank-ladder": {"position": [24.0, 0.0, 342.0]},
"hotel-polissya-window-bay": {"position": [55.0, 0.0, -17.85]},
"energetik-glazing-bay-kit": {"position": [26.0, 0.0, -21.42]},
"prometheus-mosaic-panel": {"position": [75.0, 0.0, -36.5]},
"hospital-126-entrance-kit": {"position": [74.0, 0.0, -51.9]},
"residential-balcony-stack-kit": {"position": [95.0, 0.0, -26.0]},
"hotel-polissya-rooftop-sign-frame": {"position": [55.0, 12.2, -21.82]},
"hotel-polissya-entry-canopy": {"position": [55.0, 0.0, -18.9]},
"energetik-colonnade-kit": {"position": [26.0, 0.0, -21.5]},
"prometheus-circular-mosaic": {"position": [75.0, 0.0, -36.5]},
"hospital-ward-window-grid": {"position": [74.0, 0.0, -52.0]},
"residential-nine-storey-balcony-grid": {"position": [28.0, 0.0, -55.0]},
"school-long-window-bays": {"position": [11.0, 0.0, -399.0]},
"school-entrance-facade-kit": {"position": [0.0, 0.0, -399.0]},
"sixteen-storey-tower-facade-grid": {"position": [-58.0, 0.0, -72.95]},
"energetik-rooftop-sign-letters": {"position": [26.0, 0.0, -21.32]},
"prometheus-cinema-sign-letters": {"position": [75.0, 5.0, -36.35]},
"school-number-one-sign-letters": {"position": [0.0, 4.8, -399.0]},
"five-storey-residential-entrance-kit": {"position": [-64.0, 0.0, -24.95]},
"city-administration-entrance-grid": {"position": [55.0, 0.0, -1.0]},
"shopping-centre-storefront-bays": {"position": [-25.0, 0.0, -23.5]},
"music-school-window-bands": {"position": [42.0, 0.0, -43.0]},
"avangard-stadium-terrace": {"position": [57.0, 0.0, -137.0]},
"avangard-stadium-entry-gate-kit": {"position": [57.0, 0.0, -145.0]},

"jupiter-factory-external-stair-kit": {"position": [-94.0, 0.0, -114.6]},
"riverport-terminal-facade-kit": {"position": [148.0, 0.0, 292.0]},
"cafe-pripyat-riverside-canopy": {"position": [120.0, 0.0, 300.0]},
"riverport-pier-mooring-kit": {"position": [102.0, 0.0, 337.0]},
"meteor-hydrofoil-static-display": {"position": [82.0, 0.0, 343.0]},
"yanivsky-zaton-four-cargo-cranes": {"position": [300.0, 0.0, 350.0]},
"yaniv-cargo-port-gatehouse-facade-kit": {"position": [349.5, 0.0, 291.5]},
"riverside-reed-cluster": {"position": [118.0, 0.0, 317.0]},
"sixteen-storey-rooftop-star-frame": {"position": [-58.0, 46.0, -80.0]},

"hotel-polissya-facade-detail-pack": {"position": [55.0, 0.0, -17.85]},
"energetik-long-facade-extension": {"position": [26.0, 0.0, -21.5]},
"prometheus-entrance-and-plaza-pack": {"position": [75.0, 0.0, -36.5]},
"hospital-126-courtyard-wing-pack": {"position": [74.0, 0.0, -52.0]},
"jupiter-factory-window-and-stairwell-pack": {"position": [-78.0, 0.0, -116.1]},
"school-number-one-courtyard-facade-pack": {"position": [0.0, 0.0, -399.0]},
"school-yard-sports-court-kit": {"position": [31.5, 0.0, -410.0]},
"residential-nine-storey-corner-balcony-pack": {"position": [49.1, 0.0, -61.0], "rotation": [0.0, math.pi / 2.0, 0.0]},
"pripyat-central-square-street-furniture-pack": {"position": [75.0, 0.0, -31.0]},
"village-yard-picket-fence-run": {"position": [-282.0, 0.0, 226.0]},
"village-outdoor-masonry-stove": {"position": [-311.0, 0.0, 197.0]},
"village-cellar-entry-hatch": {"position": [-268.0, 0.0, 202.0]},
"village-garden-tool-rack": {"position": [-306.0, 0.0, 204.9]},
"village-roadside-route-board": {"position": [-240.0, 0.0, 177.0], "rotation": [0.0, math.pi, 0.0]},
}

def cube_geometry():
    faces = [
        ((0,0,1), [(-.5,-.5,.5),(.5,-.5,.5),(.5,.5,.5),(-.5,.5,.5)]),
        ((0,0,-1), [(.5,-.5,-.5),(-.5,-.5,-.5),(-.5,.5,-.5),(.5,.5,-.5)]),
        ((1,0,0), [(.5,-.5,.5),(.5,-.5,-.5),(.5,.5,-.5),(.5,.5,.5)]),
        ((-1,0,0), [(-.5,-.5,-.5),(-.5,-.5,.5),(-.5,.5,.5),(-.5,.5,-.5)]),
        ((0,1,0), [(-.5,.5,.5),(.5,.5,.5),(.5,.5,-.5),(-.5,.5,-.5)]),
        ((0,-1,0), [(-.5,-.5,-.5),(.5,-.5,-.5),(.5,-.5,.5),(-.5,-.5,.5)]),
    ]
    positions, normals, indices = [], [], []
    for normal, corners in faces:
        base = len(positions) // 3
        for corner in corners:
            positions.extend(corner)
            normals.extend(normal)
        indices.extend([base, base+1, base+2, base, base+2, base+3])
    return positions, normals, indices

def write_gltf(asset_id, spec):
    """Write one draw-call per material by baking each part into a merged mesh."""
    parts = spec["parts"]
    materials = sorted({p["material"] for p in parts})
    material_index = {name: i for i, name in enumerate(materials)}
    cube_positions, cube_normals, cube_indices = cube_geometry()
    raw = bytearray()
    buffer_views = []
    accessors = []
    meshes = []
    nodes = []

    def add_view(payload, target):
        while len(raw) % 4:
            raw.append(0)
        offset = len(raw)
        raw.extend(payload)
        view_index = len(buffer_views)
        buffer_views.append({
            "buffer": 0, "byteOffset": offset, "byteLength": len(payload), "target": target
        })
        return view_index

    for material in materials:
        positions = []
        normals = []
        indices = []
        for item in parts:
            if item["material"] != material:
                continue
            tx, ty, tz = item["translation"]
            sx, sy, sz = item["scale"]
            base = len(positions) // 3
            for index in range(0, len(cube_positions), 3):
                rotation_z = float(item.get("rotationZ", 0.0))
                cosine_z, sine_z = math.cos(rotation_z), math.sin(rotation_z)
                rotation_y = float(item.get("rotationY", 0.0))
                cosine_y, sine_y = math.cos(rotation_y), math.sin(rotation_y)
                local_x = cube_positions[index] * sx
                local_y = cube_positions[index + 1] * sy
                local_z = cube_positions[index + 2] * sz
                rotated_x = local_x * cosine_z - local_y * sine_z
                rotated_y = local_x * sine_z + local_y * cosine_z
                rotated_z = local_z
                positions.extend((
                    rotated_x * cosine_y + rotated_z * sine_y + tx,
                    rotated_y + ty,
                    -rotated_x * sine_y + rotated_z * cosine_y + tz,
                ))
                normal_x, normal_y, normal_z = cube_normals[index:index + 3]
                rotated_normal_x = normal_x * cosine_z - normal_y * sine_z
                rotated_normal_y = normal_x * sine_z + normal_y * cosine_z
                normals.extend((
                    rotated_normal_x * cosine_y + normal_z * sine_y,
                    rotated_normal_y,
                    -rotated_normal_x * sine_y + normal_z * cosine_y,
                ))
            indices.extend(base + value for value in cube_indices)

        position_bytes = struct.pack("<" + "f" * len(positions), *positions)
        normal_bytes = struct.pack("<" + "f" * len(normals), *normals)
        index_bytes = struct.pack("<" + "I" * len(indices), *indices)
        position_view = add_view(position_bytes, 34962)
        normal_view = add_view(normal_bytes, 34962)
        index_view = add_view(index_bytes, 34963)

        position_accessor = len(accessors)
        accessors.append({
            "bufferView": position_view, "componentType": 5126,
            "count": len(positions) // 3, "type": "VEC3",
            "min": [min(positions[i::3]) for i in range(3)],
            "max": [max(positions[i::3]) for i in range(3)],
        })
        normal_accessor = len(accessors)
        accessors.append({
            "bufferView": normal_view, "componentType": 5126,
            "count": len(normals) // 3, "type": "VEC3",
        })
        index_accessor = len(accessors)
        accessors.append({
            "bufferView": index_view, "componentType": 5125,
            "count": len(indices), "type": "SCALAR",
            "min": [min(indices)], "max": [max(indices)],
        })
        meshes.append({
            "name": material,
            "primitives": [{
                "attributes": {"POSITION": position_accessor, "NORMAL": normal_accessor},
                "indices": index_accessor,
                "material": material_index[material],
            }],
        })
        nodes.append({"name": material, "mesh": len(meshes) - 1})

    scene_nodes = list(range(len(nodes)))
    collider = spec.get("collider")
    if collider:
        root_index = len(nodes)
        nodes.append({
            "name": f"{asset_id}-collision-root",
            "children": scene_nodes,
            "extras": {"collider": collider},
        })
        scene_nodes = [root_index]

    mats = []
    for name in materials:
        color, metallic, roughness = MATS[name]
        mats.append({
            "name": name,
            "pbrMetallicRoughness": {
                "baseColorFactor": color,
                "metallicFactor": metallic,
                "roughnessFactor": roughness,
            },
        })

    document = {
        "asset": {"version": "2.0", "generator": "CHERNOBYL_FP merged environment asset generator; CC0 1.0"},
        "scene": 0,
        "scenes": [{"nodes": scene_nodes}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": mats,
        "buffers": [{
            "byteLength": len(raw),
            "uri": "data:application/octet-stream;base64," + base64.b64encode(raw).decode("ascii"),
        }],
        "bufferViews": buffer_views,
        "accessors": accessors,
        "extras": {
            "description": spec["description"],
            "license": "CC0-1.0",
            "project": "CHERNOBYL_FP",
            "zone": spec["zone"],
            "target": spec["target"],
            "partCount": len(parts),
            "mergedMaterialMeshCount": len(materials),
        },
    }
    out = MODEL_DIR / f"{asset_id}.gltf"
    out.parent.mkdir(parents=True, exist_ok=True)
    content = json.dumps(document, separators=(",", ":"), ensure_ascii=False) + "\n"
    changed = not out.is_file() or out.read_text(encoding="utf-8") != content
    if changed:
        out.write_text(content, encoding="utf-8")
    return out, changed

def synthesize_wav(path, seconds, sample_rate, kind):
    rng = random.Random("chernobyl-fp-" + kind)
    count = int(seconds * sample_rate)
    frames = bytearray()
    low = 0.0
    low2 = 0.0
    for i in range(count):
        t = i / sample_rate
        noise = rng.uniform(-1.0, 1.0)
        low = low * .985 + noise * .015
        low2 = low2 * .997 + noise * .003
        if kind == "wind":
            gust = .42 + .20 * math.sin(2 * math.pi * .055 * t) + .12 * math.sin(2 * math.pi * .021 * t + 1.2)
            value = (low * .72 + low2 * .28) * gust
        elif kind == "transformer":
            value = .10 * math.sin(2*math.pi*50*t) + .055*math.sin(2*math.pi*100*t) + .035*low
            value *= .78 + .12 * math.sin(2*math.pi*.07*t)
        elif kind == "water":
            value = .018 * low
            for center in (0.7, 2.1, 3.8, 5.4, 7.0):
                phase = t % 8.0
                dt = phase - center
                if 0 <= dt < .28:
                    value += .28 * math.exp(-dt*18) * math.sin(2*math.pi*(620-900*dt)*dt)
        elif kind == "metal":
            value = .015 * low
            for center in (.35, 2.1, 3.5):
                dt = t - center
                if 0 <= dt < .65:
                    value += .18 * math.exp(-dt*5.5) * math.sin(2*math.pi*(150+45*math.sin(dt*7))*dt)
        elif kind == "leaves":
            value = low * (.12 + .10 * math.sin(2 * math.pi * .17 * t)) + .025 * low2
        elif kind == "birds":
            value = .008 * low
            for center, frequency in ((1.1, 2100), (3.4, 2450), (6.2, 1950), (9.0, 2300)):
                dt = (t % 12.0) - center
                if 0 <= dt < .22:
                    envelope = math.sin(math.pi * dt / .22) ** 2
                    value += .10 * envelope * math.sin(2 * math.pi * (frequency + 180 * math.sin(dt * 22)) * dt)
        elif kind == "room":
            value = .012 * low + .006 * math.sin(2 * math.pi * 60 * t)
        elif kind == "rail":
            value = .012 * low + .012 * math.sin(2 * math.pi * 32 * t) * (.5 + .5 * math.sin(2 * math.pi * .09 * t))
        else:
            value = .02 * low
        value = max(-.75, min(.75, value))
        frames.extend(struct.pack("<h", int(value * 32767)))
    samples = list(struct.unpack("<" + "h" * count, frames))
    fade = min(int(sample_rate * .35), count // 4)
    head, tail = samples[:fade], samples[-fade:]
    crossfade = []
    for i in range(fade):
        weight = i / max(1, fade - 1)
        crossfade.append(int(tail[i] * (1.0 - weight) + head[i] * weight))
    loop_samples = crossfade + samples[fade:-fade]
    pcm = bytearray(len(loop_samples) * 2)
    for i, sample in enumerate(loop_samples):
        struct.pack_into("<h", pcm, i * 2, sample)
    with wave.open(str(path), "wb") as stream:
        stream.setnchannels(1)
        stream.setsampwidth(2)
        stream.setframerate(sample_rate)
        stream.writeframes(pcm)

def build_audio():
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise SystemExit("ffmpeg is required to encode the generated ambience as OGG Vorbis.")
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    specs = [
        ("wind-gust-loop", 12, "wind", "Soft low-frequency outdoor wind bed with slow gust variation."),
        ("transformer-hum-loop", 8, "transformer", "Quiet distant electrical transformer hum for industrial/utility areas."),
        ("water-drips-loop", 8, "water", "Sparse soft water drips for drainage and abandoned interiors."),
        ("metal-creak-loop", 4, "metal", "Subtle short resonant metal structure creaks; environmental ambience only."),
        ("woodland-birds-loop", 12, "birds", "Sparse distant woodland bird calls in a quiet forest ambience."),
        ("dry-leaves-loop", 10, "leaves", "Soft wind moving through dry leaves and low vegetation."),
        ("abandoned-room-tone-loop", 10, "room", "Quiet low-level empty-room ambience for abandoned interiors."),
        ("railway-distant-hum-loop", 12, "rail", "Very distant low railway-area environmental hum without foreground machinery."),
    ]
    with tempfile.TemporaryDirectory(prefix="chernobyl-audio-") as temp:
        for asset_id, duration, kind, description in specs:
            wav_path = Path(temp) / (asset_id + ".wav")
            out = AUDIO_DIR / (asset_id + ".ogg")
            synthesize_wav(wav_path, duration, 22050, kind)
            subprocess.run([
                ffmpeg, "-y", "-loglevel", "error", "-i", str(wav_path),
                "-ac", "1", "-ar", "22050", "-c:a", "libvorbis", "-q:a", "3",
                str(out)
            ], check=True)
            if not out.is_file() or out.stat().st_size == 0:
                raise SystemExit(f"OGG encoding failed: {out}")
            print(f"{out.relative_to(ROOT)}: {out.stat().st_size} bytes SHA-256 {hashlib.sha256(out.read_bytes()).hexdigest()} — {description}")

def main():
    parser = argparse.ArgumentParser(description="Build original CHERNOBYL_FP environment assets.")
    parser.add_argument("--models-only", action="store_true", help="Refresh GLTF models and placement metadata without requiring ffmpeg or regenerating audio.")
    args = parser.parse_args()
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    runtime = json.loads(RUNTIME_FILE.read_text(encoding="utf-8"))
    local = runtime.setdefault("localAssets", {})
    missing_placements = sorted(set(ASSETS) - set(PLACEMENTS))
    if missing_placements:
        raise SystemExit("Original environment assets missing explicit placements: " + ", ".join(missing_placements))
    misplaced = []
    for asset_id, spec in ASSETS.items():
        zone = spec["zone"]
        if zone not in ZONE_LAYOUT:
            misplaced.append(f"{asset_id}: unknown streaming zone {zone}")
            continue
        position = PLACEMENTS[asset_id]["position"]
        (cx, cz), radius = ZONE_LAYOUT[zone]
        distance = math.hypot(float(position[0]) - cx, float(position[2]) - cz)
        if distance > radius:
            misplaced.append(f"{asset_id}: position is {distance:.1f}m from {zone} streaming centre (limit {radius:.1f}m)")
    if misplaced:
        raise SystemExit("Environment assets are outside their streaming zones:\n" + "\n".join(misplaced))
    changed = False
    generated = 0
    for asset_id, spec in ASSETS.items():
        out = MODEL_DIR / f"{asset_id}.gltf"
        relative = out.relative_to(ROOT / "app/src/main/assets").as_posix()
        out, model_changed = write_gltf(asset_id, spec)
        if model_changed:
            generated += 1
            changed = True
        metadata = dict(local.get(relative, {}))
        metadata.update({"required": False, "zone": spec["zone"], "target": spec["target"],
                         "license": "CC0-1.0", "author": "CHERNOBYL_FP project",
                         "source": "Original project-authored low-poly environment asset"})
        # The generator placement table is authoritative; discard stale transforms.
        for transform_key in ("position", "rotation", "scale"):
            metadata.pop(transform_key, None)
        metadata.update(PLACEMENTS.get(asset_id, {}))
        if metadata != local.get(relative, {}):
            changed = True
        local[relative] = metadata
        print(f"{relative}: {out.stat().st_size} bytes; {len(spec['parts'])} parts; {spec['zone']}")
    # The first-wave props live under models/props rather than models/environment.
    # Apply their placements too; otherwise they would remain piled at the world origin.
    for asset_id, transform in PLACEMENTS.items():
        candidates = [
            ROOT / "app/src/main/assets/models/props" / f"{asset_id}.gltf",
            MODEL_DIR / f"{asset_id}.gltf",
            ROOT / "app/src/main/assets/models/polyhaven" / f"{asset_id}.glb",
        ]
        for model_path in candidates:
            if not model_path.is_file():
                continue
            relative = model_path.relative_to(ROOT / "app/src/main/assets").as_posix()
            metadata = dict(local.get(relative, {}))
            for transform_key in ("position", "rotation", "scale"):
                metadata.pop(transform_key, None)
            metadata.update(transform)
            if metadata != local.get(relative, {}):
                changed = True
            local[relative] = metadata
            break

    if not args.models_only:
        audio_specs = [
            ("wind-gust-loop", "zone-start", "Soft outdoor wind bed with slow gust variation."),
            ("transformer-hum-loop", "zone-industrial", "Quiet distant electrical transformer hum."),
            ("water-drips-loop", "zone-drainage", "Sparse soft water drips for drainage and interiors."),
            ("metal-creak-loop", "zone-industrial", "Subtle resonant metal structure creaks."),
        ]
        build_audio()
        for asset_id, zone, description in audio_specs:
            relative = f"audio/ambience/{asset_id}.ogg"
            if relative not in local:
                local[relative] = {"required": False, "zone": zone, "license": "CC0-1.0",
                                   "author": "CHERNOBYL_FP project",
                                   "source": "Original project-synthesized environmental audio"}
                changed = True
            audio_file = ROOT / "app/src/main/assets" / relative
            print(f"{relative}: {audio_file.stat().st_size} bytes; {zone}; {description}")
    else:
        print("Models-only mode: retained the existing bundled OGG ambience files.")
    if changed:
        runtime["version"] = int(runtime.get("version", 1)) + 1
        RUNTIME_FILE.write_text(json.dumps(runtime, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Generated or refreshed {generated} embedded-glTF environment props; {len(ASSETS)} environment prop definitions and 4 original OGG ambience loops are managed by this script.")

if __name__ == "__main__":
    main()
