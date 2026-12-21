#!/usr/bin/env python3
"""Cross-check every packaged third-party asset's direct URL against its source registry."""
import json
import re
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[1]
source_data = json.loads((ROOT / "assets/manifest/asset-sources.json").read_text(encoding="utf-8"))
source_urls = {}
for source in source_data.get("assets", []):
    source_id = str(source.get("id", "")).removeprefix("source-").lower()
    url = source.get("url")
    if source_id and isinstance(url, str) and url.startswith("https://"):
        previous = source_urls.setdefault(source_id, url)
        if previous != url:
            raise SystemExit(f"Conflicting source archive URL for {source_id}")

manifest_source = (ROOT / "assets/manifest.js").read_text(encoding="utf-8")
match = re.search(r"window\.ASSET_MANIFEST\s*=\s*(\{.*\});\s*$", manifest_source, re.S)
if not match:
    raise SystemExit("Generated ASSET_MANIFEST assignment was not found.")
manifest = json.loads(match.group(1))
checked_ambientcg = set()
checked_polyhaven = set()
errors = []

for item in manifest.get("assets", []):
    if not item.get("bundled") or not item.get("enabled", True):
        continue
    source_page = item.get("source", "")
    direct_url = item.get("sourceFileURL", "")
    if not isinstance(source_page, str):
        continue
    if source_page.startswith("https://ambientcg.com/view?id="):
        parsed = urlsplit(source_page)
        source_id = parse_qs(parsed.query).get("id", [""])[0].lower()
        expected = source_urls.get(source_id)
        if not expected:
            errors.append(f"{item.get('id')}: no archive URL registered for ambientCG ID {source_id!r}")
        elif direct_url != expected:
            errors.append(f"{item.get('id')}: direct URL {direct_url!r} != registered URL {expected!r}")
        else:
            checked_ambientcg.add(source_id)
    elif source_page.startswith("Poly Haven CC0 model: https://polyhaven.com/a/"):
        if not isinstance(direct_url, str) or not direct_url.startswith("https://"):
            errors.append(f"{item.get('id')}: missing direct HTTPS Poly Haven file URL")
        elif not re.fullmatch(r"[a-f0-9]{40}", str(item.get("sourceRevision", "")).lower()):
            errors.append(f"{item.get('id')}: missing immutable Poly Haven source revision")
        elif not re.fullmatch(r"[a-f0-9]{32}", str(item.get("sourceFileMD5", "")).lower()):
            errors.append(f"{item.get('id')}: missing upstream file MD5")
        else:
            checked_polyhaven.add(item.get("id"))

if errors:
    raise SystemExit("Third-party source URL audit failed:\n- " + "\n- ".join(errors))
if len(checked_ambientcg) != 22 or len(checked_polyhaven) != 21:
    raise SystemExit(
        f"Third-party source audit incomplete: expected 22 ambientCG source IDs and "
        f"21 Poly Haven models, got {len(checked_ambientcg)} and {len(checked_polyhaven)}"
    )
print(
    f"Third-party source URL audit: PASS — "
    f"{len(checked_ambientcg)} ambientCG source IDs and {len(checked_polyhaven)} Poly Haven models."
)
