#!/usr/bin/env bash
# GuessrHero Linux installer helper.
# Loads the extension unpacked (dev mode) or prints the right instructions
# for Chrome, Chromium, Brave, Edge or Firefox.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXT="$HERE/extension"

if [[ ! -f "$EXT/manifest.json" ]]; then
  echo "error: extension/manifest.json not found next to this script." >&2
  exit 1
fi

detect() {
  for cmd in google-chrome google-chrome-stable chromium chromium-browser brave microsoft-edge; do
    command -v "$cmd" >/dev/null 2>&1 && { echo "$cmd"; return; }
  done
  command -v firefox >/dev/null 2>&1 && { echo "firefox"; return; }
  echo ""
}

BROWSER="${1:-$(detect)}"

case "$BROWSER" in
  google-chrome|google-chrome-stable|chromium|chromium-browser|brave|microsoft-edge)
    echo "Launching $BROWSER with GuessrHero loaded (unpackable dev mode)…"
    echo "Keep this terminal open, or install permanently via the browser's"
    echo "'Load unpacked' button pointing at: $EXT"
    "$BROWSER" --load-extension="$EXT" "https://www.geoguessr.com/" &
    ;;
  firefox)
    cat <<EOF
Firefox: temporary add-on install (resets on restart)
  1. Open firefox and go to: about:debugging#/runtime/this-firefox
  2. Click "Load Temporary Add-on…"
  3. Pick: $EXT/manifest.json

Permanent install (Firefox Developer Edition / Nightly / ESR only,
unsigned extensions require signing otherwise):
  - Set xpinstall.signatures.required=false in about:config, then install
    $HERE/guessrhero-*.xpi via about:addons → Install Add-on From File.
EOF
    ;;
  *)
    echo "No supported browser found. Load it manually:"
    echo "  Chrome/Chromium/Brave: chrome://extensions → enable Developer mode"
    echo "                         → 'Load unpacked' → select: $EXT"
    echo "  Firefox: about:debugging#/runtime/this-firefox → Load Temporary Add-on"
    echo "                         → select: $EXT/manifest.json"
    ;;
esac