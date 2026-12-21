#!/usr/bin/env python3
"""Validate the generated Markdown catalog against the exact offline manifest."""
import json
import re
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "assets/manifest/ASSET_CATALOG.md"
MANIFEST = ROOT / "assets/manifest.js"
SOURCE_LIST = ROOT / "assets/manifest/asset-sources.json"
EXPECTED_HEADER = [
    "Exact filename", "Format", "Exact bytes", "SHA-256", "Zone(s)",
    "Placements", "License", "Creator", "Source revision",
    "Source file MD5", "Source variant", "Source file URL", "Purpose / source",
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
source_data = json.loads(SOURCE_LIST.read_text(encoding="utf-8"))
ambientcg_urls = {}
for source_item in source_data.get("assets", []):
    source_id = str(source_item.get("id", "")).removeprefix("source-").lower()
    source_file_url = source_item.get("url")
    if not source_id or not isinstance(source_file_url, str) or not source_file_url.startswith("https://"):
        continue
    previous = ambientcg_urls.setdefault(source_id, source_file_url)
    if previous != source_file_url:
        raise SystemExit(f"Conflicting ambientCG source archive URLs for {source_id}")
expected = {
    item.get("url")
    for item in manifest.get("assets", [])
    if item.get("bundled") and item.get("enabled", True)
}
lines = CATALOG.read_text(encoding="utf-8").splitlines()
table = [split_row(line) for line in lines if line.lstrip().startswith("|")]
table = [row for row in table if row]
if len(table) < 2 or table[0] != EXPECTED_HEADER:
    raise SystemExit("Asset catalog header does not match the 13-column provenance schema.")
separator = table[1]
if len(separator) != len(EXPECTED_HEADER) or any(
    not re.fullmatch(r":?-{3,}:?", cell) for cell in separator
):
    raise SystemExit("Asset catalog Markdown separator must define all 13 columns.")
rows = table[2:]  # Header followed by Markdown separator.
errors = []
seen = set()
expected_by_url = {
    item.get("url"): item
    for item in manifest.get("assets", [])
    if item.get("bundled") and item.get("enabled", True)
}
for index, row in enumerate(rows, start=1):
    if len(row) != len(EXPECTED_HEADER):
        errors.append(f"row {index}: expected 13 columns, got {len(row)}")
        continue
    filename, fmt, size, digest, zones, placements, license_name, creator, revision, source_md5, variant, source_file_url, purpose = row
    if not filename or filename in seen:
        errors.append(f"row {index}: empty or duplicate filename {filename!r}")
    seen.add(filename)
    item = expected_by_url.get(filename)
    if item is None:
        continue
    source_page = item.get("source", "")
    if isinstance(source_page, str) and (
        source_page.startswith("https://polyhaven.com/a/")
        or source_page.startswith("https://ambientcg.com/view?id=")
    ):
        direct_url = item.get("sourceFileURL", "")
        if not isinstance(direct_url, str) or not direct_url.startswith("https://"):
            errors.append(f"{filename}: sourced third-party asset is missing its exact HTTPS source-file URL")
        elif source_page.startswith("https://ambientcg.com/view?id="):
            parsed = urlsplit(source_page)
            source_id = parse_qs(parsed.query).get("id", [""])[0].lower()
            expected_direct_url = ambientcg_urls.get(source_id)
            if not expected_direct_url:
                errors.append(f"{filename}: ambientCG source page ID {source_id!r} has no exact archive URL in asset-sources.json")
            elif direct_url != expected_direct_url:
                errors.append(
                    f"{filename}: direct source URL does not match asset-sources.json "
                    f"(catalog={direct_url!r}, expected={expected_direct_url!r})"
                )
    expected_zones = ", ".join(
        str(zone) for zone in (item.get("zones") or [item.get("zone", "global")])
    )
    expected_purpose = item.get("target") or item.get("source") or "—"
    source_url = item.get("source", "")
    if isinstance(source_url, str) and source_url.startswith("http"):
        expected_purpose = f"{expected_purpose} ([source]({source_url}))"
    expected_row = [
        filename,
        f"{item.get('type', '—')} / {item.get('format', '—')}",
        str(item.get("size", 0)),
        item.get("checksum", "—"),
        expected_zones,
        str(len(item.get("instances", [])) or 1),
        item.get("license", "—"),
        item.get("author", "—"),
        item.get("sourceRevision", "—"),
        item.get("sourceFileMD5", "—"),
        item.get("sourceVariantPath", "—"),
        item.get("sourceFileURL", "—"),
        expected_purpose,
    ]
    for column, (actual, wanted) in enumerate(zip(row, expected_row), start=1):
        if actual != str(wanted):
            errors.append(
                f"{filename}: column {column} differs from manifest "
                f"(catalog={actual!r}, manifest={str(wanted)!r})"
            )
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
print(f"Asset catalog audit: PASS — {len(rows)} unique bundled files, 13 provenance columns, exact source URLs, sizes and SHA-256 values.")
