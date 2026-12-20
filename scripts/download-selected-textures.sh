#!/usr/bin/env bash
# Download selected ambientCG source packs for the playable districts.
# Source ZIPs stay outside app/src/main/assets and are deleted after conversion.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TEX="$ROOT/assets/source-textures"
mkdir -p "$TEX"
PACKS=(Concrete043B Asphalt001 Plaster001 Rust001 Wood001 Metal001 Bricks100 Ground111 Metal010 Ground012 PaintedMetal001 Concrete041B Wood078 Concrete038 Concrete049 Grass001 Moss002 RoofingTiles001 Tiles001 Concrete034 Bricks097 Plaster007)
printf '%s\n' "${PACKS[@]}" | xargs -r -P 4 -I '{}' bash -euo pipefail -c '
  root="$1"
  tex="$2"
  id="$3"
  file="${id}_1K-JPG.zip"
  if [[ -s "$tex/$file" ]] && unzip -t "$tex/$file" >/dev/null 2>&1; then
    echo "==> Reusing cached ${file}"
  else
    rm -f "$tex/$file"
    echo "==> Downloading ${file}"
    curl -fL --connect-timeout 15 --max-time 120 --retry 3 --retry-delay 2 --retry-max-time 360 --retry-all-errors "https://ambientcg.com/get?file=${file}" -o "$tex/$file"
    test -s "$tex/$file"
    unzip -t "$tex/$file" >/dev/null
  fi
' _ "$ROOT" "$TEX" '{}'
CHECKSUMS="$ROOT/assets/manifest/source-checksums.sha256"
: > "$CHECKSUMS"
for id in "${PACKS[@]}"; do sha256sum "$TEX/${id}_1K-JPG.zip" >> "$CHECKSUMS"; done
echo "${#PACKS[@]} source archives downloaded, ZIP-validated and checksummed."
