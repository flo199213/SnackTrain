#!/usr/bin/env bash
# Stellt die GitHub-Pages-Seite im Ordner $1 zusammen (Standard: _site).
# Firmware-Abbild und manifest.json ergänzt der Release-Workflow.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT=${1:-_site}
mkdir -p "$OUT/fonts" "$OUT/anleitung"
cp "$ROOT"/site/*.html "$ROOT"/site/*.css "$ROOT"/site/*.js "$ROOT"/site/*.jpg "$OUT/"
cp "$ROOT"/docs/anleitung-quelle/fonts/* "$OUT/fonts/"
cp "$ROOT"/docs/anleitung-quelle/app_fahrt.png "$ROOT"/docs/anleitung-quelle/app_settings.png \
   "$ROOT"/docs/anleitung-quelle/lok_seite.jpg "$ROOT"/docs/anleitung-quelle/qr_wlan.svg "$OUT/anleitung/"
cp "$ROOT"/docs/SnackTrain-Anleitung.pdf "$OUT/"
