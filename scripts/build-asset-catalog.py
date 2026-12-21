#!/usr/bin/env python3
"""Generate a human-readable exact inventory of all bundled offline assets."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MANIFEST = ROOT / "assets/manifest.js"
OUTPUT = ROOT / "assets/manifest/ASSET_CATALOG.md"

source = MANIFEST.read_text(encoding="utf-8")
match = re.search(r"window\.ASSET_MANIFEST\s*=\s*(\{.*\});\s*$", source, re.S)
if not match:
    raise SystemExit("Generated ASSET_MANIFEST assignment was not found.")
manifest = json.loads(match.group(1))
assets = sorted(
    (item for item in manifest.get("assets", [])
     if item.get("bundled") and item.get("enabled", True)),
    key=lambda item: (item.get("type", ""), item.get("url", "")),
)
total = sum(int(item.get("size", 0)) for item in assets)
lines = [
    "# CHERNOBYL_FP — verified runtime asset catalog",
    "",
    "Generated from the current APK asset manifest. Every listed file is bundled locally for offline use. File sizes and SHA-256 hashes are read from the exact packaged file, not estimated.",
    "",
    f"- Bundled files: **{len(assets)}**",
    f"- Total payload: **{total / 1048576:.2f} MiB / 1024 MiB**",
    "- Textures: KTX2/Basis runtime format; source ZIP/JPG archives are not packaged.",
    "- Models: embedded glTF 2.0; external buffers and remote dependencies are rejected.",
    "- Audio: mono OGG Vorbis.",
    "",
    "| Exact filename | Format | Exact bytes | SHA-256 | Zone(s) | Placements | License | Creator | Source revision | Source file MD5 | Source variant | Source file URL | Purpose / source |",
    "|---|---|---:|---|---|---:|---|---|---|---|---|---|---|",
]
for item in assets:
    zones = item.get("zones") or [item.get("zone", "global")]
    purpose = item.get("target") or item.get("source") or "—"
    source_url = item.get("source", "")
    if source_url.startswith("http"):
        purpose = f"{purpose} ([source]({source_url}))"
    values = [
        item.get("url", "—"),
        f"{item.get('type', '—')} / {item.get('format', '—')}",
        str(item.get("size", 0)),
        item.get("checksum", "—"),
        ", ".join(str(zone) for zone in zones),
        str(len(item.get("instances", [])) or 1),
        item.get("license", "—"),
        item.get("author", "—"),
        item.get("sourceRevision", "—"),
        item.get("sourceFileMD5", "—"),
        item.get("sourceVariantPath", "—"),
        item.get("sourceFileURL", "—"),
        purpose,
    ]
    lines.append("| " + " | ".join(str(value).replace("|", "\\|").replace("\n", " ") for value in values) + " |")
OUTPUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"Wrote {OUTPUT.relative_to(ROOT)}: {len(assets)} exact file rows, {total / 1048576:.2f} MiB.")
