#!/usr/bin/env python3
"""Build app/src/main/assets/manifest.js from the Part 2 source list and packaged runtime files.

Run at repository root: python3 scripts/build-asset-manifest.py
SHA-256 values are calculated from real local files; never guessed.
"""
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[1]
APP_ASSETS = ROOT / "app/src/main/assets"
SOURCE_LIST = ROOT / "assets/manifest/asset-sources.json"
RUNTIME_LIST = ROOT / "assets/manifest/runtime-assets.json"
OUTPUTS = [ROOT / "assets/manifest.js", APP_ASSETS / "manifest.js"]
RUNTIME_DIRS = {
    "textures": "texture",
    "models": "model",
    "audio": "audio",
}
MAX_RUNTIME_BYTES = 1024 * 1024 * 1024


def digest(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> None:
    source_data = json.loads(SOURCE_LIST.read_text(encoding="utf-8"))
    assets = list(source_data.get("assets", []))
    checksum_file = ROOT / "assets/manifest/source-checksums.sha256"
    source_hashes = {}
    if checksum_file.exists():
        for line in checksum_file.read_text(encoding="utf-8").splitlines():
            parts = line.strip().split(None, 1)
            if len(parts) == 2:
                source_hashes[Path(parts[1].lstrip("*")).name] = parts[0]
    source_dir = ROOT / "assets/source-textures"
    for item in assets:
        filename = item["url"].split("file=")[-1]
        local_file = source_dir / filename
        if local_file.is_file():
            actual_hash = digest(local_file)
            recorded_hash = source_hashes.get(filename)
            if recorded_hash and recorded_hash.lower() != actual_hash:
                raise SystemExit(f"Source archive SHA-256 mismatch: {filename}")
            item["size"] = local_file.stat().st_size
            item["checksum"] = actual_hash
            item["sourceDownloaded"] = True
            item["sizeEstimated"] = False
            item["note"] = "Source archive downloaded and verified; runtime conversion is tracked separately."
            item.pop("sizeNote", None)
    if any(item.get("sourceDownloaded") for item in assets):
        SOURCE_LIST.write_text(json.dumps(source_data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    runtime_data = json.loads(RUNTIME_LIST.read_text(encoding="utf-8")) if RUNTIME_LIST.exists() else {"assets": []}

    # Keep the exact upstream download URL beside every converted ambientCG map.
    # Poly Haven model URLs are already attached by the pinned model downloader.
    ambientcg_urls = {}
    for source_item in assets:
        source_id = str(source_item.get("id", "")).removeprefix("source-").lower()
        source_url = source_item.get("url")
        if source_id and isinstance(source_url, str) and source_url.startswith("https://"):
            ambientcg_urls[source_id] = source_url

    def ambientcg_file_url(source_page):
        if not isinstance(source_page, str):
            return None
        parsed = urlsplit(source_page)
        if parsed.netloc.lower() not in ("ambientcg.com", "www.ambientcg.com"):
            return None
        source_id = parse_qs(parsed.query).get("id", [""])[0].lower()
        return ambientcg_urls.get(source_id)

    for runtime_item in runtime_data.get("assets", []):
        direct_url = ambientcg_file_url(runtime_item.get("source"))
        if direct_url and not runtime_item.get("sourceFileURL"):
            runtime_item["sourceFileURL"] = direct_url

    local_asset_metadata = runtime_data.get("localAssets", {})
    for metadata in local_asset_metadata.values():
        direct_url = ambientcg_file_url(metadata.get("source"))
        if direct_url and not metadata.get("sourceFileURL"):
            metadata["sourceFileURL"] = direct_url
    seen = {item["id"] for item in assets}
    runtime_paths = set()
    for item in runtime_data.get("assets", []):
        if item.get("enabled") is False:
            continue
        required_fields = ("id", "url", "type", "format", "size", "checksum", "required")
        missing = [field for field in required_fields if field not in item]
        if missing:
            raise SystemExit(f"Runtime asset {item.get('id', '<unnamed>')} missing: {', '.join(missing)}")
        if item["id"] in seen:
            raise SystemExit(f"Duplicate runtime asset id: {item['id']}")
        if item["type"] not in ("texture", "model", "audio"):
            raise SystemExit(f"Invalid asset type for {item['id']}")
        relative = Path(item["url"])
        if relative.is_absolute() or ".." in relative.parts or not relative.parts or relative.parts[0] not in RUNTIME_DIRS:
            raise SystemExit(f"Runtime asset {item['id']} must use a local textures/models/audio path")
        local_file = APP_ASSETS / relative
        if not local_file.is_file():
            raise SystemExit(f"Runtime asset {item['id']} is missing from APK assets: {relative}")
        actual_size = local_file.stat().st_size
        actual_hash = digest(local_file)
        if item["size"] != actual_size or item["checksum"].lower() != actual_hash:
            raise SystemExit(f"Runtime asset {item['id']} size/SHA-256 does not match local file")
        if item["type"] != RUNTIME_DIRS[relative.parts[0]]:
            raise SystemExit(f"Runtime asset {item['id']} type does not match its local folder")
        item["enabled"] = True
        item["bundled"] = True
        item.setdefault("zone", "global")
        assets.append(item)
        seen.add(item["id"])
        runtime_paths.add(relative.as_posix())

    for folder, kind in RUNTIME_DIRS.items():
        base = APP_ASSETS / folder
        if not base.exists():
            continue
        for path in sorted(base.rglob("*")):
            if not path.is_file() or path.name == ".gitkeep" or path.name.startswith(".") or "source" in path.parts:
                continue
            relative = path.relative_to(APP_ASSETS).as_posix()
            asset_id = relative.replace("/", "_").replace(".", "_").lower()
            if relative in runtime_paths:
                continue
            if asset_id in seen:
                raise SystemExit(f"Duplicate asset id: {asset_id}")
            suffix = path.suffix.lower().lstrip(".") or "bin"
            metadata = local_asset_metadata.get(relative, {})
            assets.append({
                "id": asset_id,
                "url": relative,
                "type": kind,
                "format": suffix,
                "size": path.stat().st_size,
                "checksum": digest(path),
                "required": bool(metadata.get("required", False)),
                "enabled": True,
                "zone": metadata.get("zone", "global"),
                "bundled": True,
                "license": metadata.get("license", "CC0-1.0"),
                "author": metadata.get("author", "CHERNOBYL_FP project"),
                "source": metadata.get("source", "Original project-authored asset"),
                **{key: metadata[key] for key in ("target", "slot", "variants", "position", "rotation", "scale", "instances", "sourceRevision", "sourceFileMD5", "sourceVariantPath", "sourceFileURL", "sourceDimensionsCm", "scaledDimensionsMeters", "intendedMaxDimensionMeters") if key in metadata},
            })
            seen.add(asset_id)

    runtime_bytes = sum(
        int(item.get("size", 0)) for item in assets
        if item.get("bundled") and item.get("enabled", True)
    )
    if runtime_bytes > MAX_RUNTIME_BYTES:
        raise SystemExit(
            f"Runtime asset payload is {runtime_bytes / 1048576:.1f} MiB; "
            f"the hard limit is {MAX_RUNTIME_BYTES / 1048576:.0f} MiB"
        )
    zone_assets = {}
    for item in assets:
        if item.get("enabled") is False or not item.get("bundled"):
            continue
        memberships = item.get("zones") or [item.get("zone", "global")]
        for zone_id in memberships:
            zone_assets.setdefault(zone_id, []).append(item["id"])
    zone_metadata = {
        item["id"]: item for item in runtime_data.get("zones", [])
        if isinstance(item, dict) and item.get("id")
    }
    zone_definitions = []
    for zone_id, ids in sorted(zone_assets.items()):
        metadata = dict(zone_metadata.get(zone_id, {}))
        metadata["id"] = zone_id
        metadata["assets"] = sorted(ids)
        zone_definitions.append(metadata)
    manifest = {
        "version": max(int(source_data.get("version", 1)), int(runtime_data.get("version", 1))),
        "generatedAt": "build-time",
        "assets": assets,
        "zones": zone_definitions,
    }
    payload = "/* Generated by scripts/build-asset-manifest.py; do not edit by hand. */\n"
    payload += "window.ASSET_MANIFEST = " + json.dumps(
        manifest, ensure_ascii=False, separators=(",", ":")
    ) + ";\n"
    for output in OUTPUTS:
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(payload, encoding="utf-8")
        print(f"Wrote {output.relative_to(ROOT)}: {len(assets)} records")
    print(f"Verified local runtime files: {sum(1 for a in assets if a.get('bundled'))}")
    print(f"Packaged runtime payload: {runtime_bytes / 1048576:.2f} MiB / 1024 MiB (1 GiB)")
    print("Source-only archives remain disabled as runtime assets; their hashes are filled after download.")
    print("Runtime assets are local-only; every packaged file is verified by exact size and SHA-256.")


if __name__ == "__main__":
    main()
