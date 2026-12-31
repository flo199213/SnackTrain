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
# Versionskennung an CSS/JS hängen, damit Browser nach einem Update nie alte Dateien
# mit neuen Seiten mischen (GitHub Pages lässt Dateien 10 Minuten im Cache)
for f in site.css fuehrerschein.js fonts/local.css; do
  h=$(sha1sum "$OUT/$f" | cut -c1-10)
  sed -i "s#\(href\|src\)=\"$f\"#\1=\"$f?v=$h\"#g" "$OUT"/*.html
done
