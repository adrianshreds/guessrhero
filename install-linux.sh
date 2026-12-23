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
Firefox NOTE: stable Firefox silently rejects unsigned .xpi files.

A) Temporary install (any Firefox, resets on restart):
     about:debugging#/runtime/this-firefox
     → "Load Temporary Add-on…" → pick: $EXT/manifest.json

B) Permanent install on stable Firefox:
     about:config → set xpinstall.signatures.required = false
     about:addons → ⚙ → "Install Add-on From File…" → pick the .xpi

C) Firefox Dev Edition / Nightly: install the .xpi directly from
   about:addons (no flag needed).
EOF
    if command -v firefox >/dev/null 2>&1 && [[ -n "${2:-}" ]]; then
      firefox "about:debugging#/runtime/this-firefox" &
    fi
    ;;
  *)
    echo "No supported browser found. Load it manually:"
    echo "  Chrome/Chromium/Brave: chrome://extensions → enable Developer mode"
    echo "                         → 'Load unpacked' → select: $EXT"
    echo "  Firefox: about:debugging#/runtime/this-firefox → Load Temporary Add-on"
    echo "                         → select: $EXT/manifest.json"
    ;;
esac