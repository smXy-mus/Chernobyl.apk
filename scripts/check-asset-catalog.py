#!/usr/bin/env python3
"""Validate the generated Markdown catalog against the exact offline manifest."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "assets/manifest/ASSET_CATALOG.md"
MANIFEST = ROOT / "assets/manifest.js"
EXPECTED_HEADER = [
    "Exact filename", "Format", "Exact bytes", "SHA-256", "Zone(s)",
    "Placements", "License", "Creator", "Source revision",
    "Source file MD5", "Source variant", "Purpose / source",
]


def split_row(line):
    """Split a Markdown pipe row while respecting escaped literal pipes."""
    value = line.strip()
    if not value.startswith("|") or not value.endswith("|"):
        return []
    cells, current = [], []
    escaped = False
    for char in value[1:-1]:
        if escaped:
            current.append(char)
            escaped = False
        elif char == "\\":
            escaped = True
        elif char == "|":
            cells.append("".join(current).strip())
            current = []
        else:
            current.append(char)
    if escaped:
        current.append("\\")
    cells.append("".join(current).strip())
    return cells


source = MANIFEST.read_text(encoding="utf-8")
match = re.search(r"window\.ASSET_MANIFEST\s*=\s*(\{.*\});\s*$", source, re.S)
if not match:
    raise SystemExit("Generated ASSET_MANIFEST assignment was not found.")
manifest = json.loads(match.group(1))
expected = {
    item.get("url")
    for item in manifest.get("assets", [])
    if item.get("bundled") and item.get("enabled", True)
}
lines = CATALOG.read_text(encoding="utf-8").splitlines()
table = [split_row(line) for line in lines if line.lstrip().startswith("|")]
table = [row for row in table if row]
if len(table) < 2 or table[0] != EXPECTED_HEADER:
    raise SystemExit("Asset catalog header does not match the 12-column provenance schema.")
separator = table[1]
if len(separator) != len(EXPECTED_HEADER) or any(
    not re.fullmatch(r":?-{3,}:?", cell) for cell in separator
):
    raise SystemExit("Asset catalog Markdown separator must define all 12 columns.")
rows = table[2:]  # Header followed by Markdown separator.
errors = []
seen = set()
for index, row in enumerate(rows, start=1):
    if len(row) != len(EXPECTED_HEADER):
        errors.append(f"row {index}: expected 12 columns, got {len(row)}")
        continue
    filename, fmt, size, digest, zones, placements, license_name, creator = row[:8]
    if not filename or filename in seen:
        errors.append(f"row {index}: empty or duplicate filename {filename!r}")
    seen.add(filename)
    if not re.fullmatch(r"[0-9]+", size):
        errors.append(f"{filename}: exact byte size is missing or invalid")
    if not re.fullmatch(r"[a-fA-F0-9]{64}", digest):
        errors.append(f"{filename}: SHA-256 is missing or invalid")
    if not fmt or not zones or not license_name or not creator:
        errors.append(f"{filename}: format, zone, license or creator is missing")
if seen != expected:
    missing = sorted(expected - seen)
    extra = sorted(seen - expected)
    if missing:
        errors.append("catalog is missing manifest assets: " + ", ".join(missing[:12]))
    if extra:
        errors.append("catalog contains assets absent from manifest: " + ", ".join(extra[:12]))
if len(rows) != len(expected):
    errors.append(f"catalog row count {len(rows)} does not match bundled manifest count {len(expected)}")
if errors:
    raise SystemExit("Asset catalog audit failed:\n- " + "\n- ".join(errors))
print(f"Asset catalog audit: PASS — {len(rows)} unique bundled files, 12 provenance columns, exact sizes and SHA-256 values.")
