#!/data/data/com.termux/files/usr/bin/bash
# Backward-compatible entry point for the current selected ambientCG pipeline.
# Keep one source-of-truth pack list and one ZIP validation/checksum implementation.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
exec bash "$ROOT/scripts/download-selected-textures.sh"
