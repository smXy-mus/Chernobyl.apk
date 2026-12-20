#!/data/data/com.termux/files/usr/bin/bash
# CHERNOBYL_FP asset staging. Run from repository root.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TEX="$ROOT/assets/source-textures"
mkdir -p "$TEX"

# Verified ambientCG 1K JPG PBR archives. Source ZIPs are staging only.
IDS=(
  Concrete043B Concrete041B Concrete034 Concrete036 Concrete035
  Plaster001 Plaster002 Rust001 Rust004 PaintedMetal001
  Asphalt001 Asphalt019 Grass001 Wood001 Wood078 Fabric001
  Fabric086 Ground111 Bricks100 Metal001 Metal010 Metal012 Metal021 Metal028 MetalPlates001 Ground002 Ground010 Ground012 Tiles001 Tiles101 Tiles141 Tiles139 Tiles110 Tiles106 Tiles010 RoofingTiles001 Moss002
)

for id in "${IDS[@]}"; do
  file="${id}_1K-JPG.zip"
  url="https://ambientcg.com/get?file=${file}"
  echo "==> $file"
  curl -fL --retry 3 --retry-delay 2 "$url" -o "$TEX/$file"
  test -s "$TEX/$file"
done

echo
echo "Downloaded source archives:"
du -h "$TEX"/*.zip
CHECKSUMS="$ROOT/assets/manifest/source-checksums.sha256"
: > "$CHECKSUMS"
for archive in "$TEX"/*.zip; do
  sha256sum "$archive" >> "$CHECKSUMS"
done
echo "SHA-256 list written to assets/manifest/source-checksums.sha256"
echo
echo "Next: inspect ZIP contents, convert maps to KTX2, and move only optimized runtime files"
echo "into app/src/main/assets/textures/. Source archives stay outside app/src/main/assets and are never packaged."
