<img src="assets/icon.svg" width="64" height="64" alt="">

# GuessrHero — exact-pin cheat for GeoGuessr

A Linux-friendly browser extension that:

1. **Leaks your exact coordinates** from GeoGuessr's own map traffic —
   static-map `center=lat,lng` params, slippy-tile `x/y/z` URLs
   (inverse Web Mercator), and JSON API bodies (`"latitude"/"longitude"`).
2. **Drops the pin exactly** on the true location, using the game's own
   maplibre projection (`map.project`) — so the marker lands pixel-perfect,
   not estimated.
3. **Auto-pins**: when you click anywhere on the map to place your guess,
   the click is transparently re-dispatched at the exact projected pixel of
   the true coordinate.
4. Shows a draggable **HUD** with live lat/lng, the leak source, copy button,
   and Auto-pin / Pin toggles.

## How the location brain works

| Source | Accuracy | Notes |
|---|---|---|
| `center=`, `ll=`, `@lat,lng` URL params | exact | static map / minimap thumbnails |
| JSON response bodies | exact | round/reveal APIs with lat/lng fields |
| Tile `x/y/z` → lat/lng | exact at z ≥ 15, else estimated | tile center, ~10 m at z18 |

If the game's maplibre instance isn't exposed, the pin falls back to a
viewport reconstruction from the highest-zoom tiles seen (labelled est).

## Install on Linux

### From a GitHub release (recommended)
Download `guessrhero-vX.Y.Z-chrome.zip` (or `-firefox.xpi`) from the
[Releases](../../releases) page.

**Chrome / Chromium / Brave**
```
chrome://extensions  →  enable "Developer mode"  →  "Load unpacked"
→ select the unzipped folder
```

**Firefox** — note: Firefox *stable* silently rejects unsigned `.xpi` files.
Pick ONE of these:

*Temporary (any Firefox, gone after restart):*
```
about:debugging#/runtime/this-firefox  →  "Load Temporary Add-on…"
→ select extension/manifest.json  (or the .xpi itself)
```

*Permanent on stable Firefox:*
```
about:config  →  xpinstall.signatures.required = false
about:addons  →  ⚙  →  "Install Add-on From File…"  →  guessrhero-*.xpi
```

*Firefox Developer Edition / Nightly:* install the `.xpi` directly from
`about:addons` → ⚙ → Install Add-on From File (no config flag needed).

### From source
```bash
git clone https://github.com/<you>/guessrhero && cd guessrhero
./install-linux.sh            # auto-detects chrome/chromium/brave/firefox
# or: ./install-linux.sh chromium
```

Then open [geoguessr.com](https://www.geoguessr.com) — the HUD appears in
the top-right corner. Green dot = exact location locked.

## Cutting a release

```bash
git tag v0.1.0 && git push origin v0.1.0
```

The GitHub Actions workflow zips `extension/` and attaches both a Chrome zip
and a Firefox `.xpi` to the release automatically.

## Project layout

```
extension/
  manifest.json    MV3 manifest (Chrome 111+ / Firefox 109+)
  bootstrap.js     isolated-world loader → injects payload into page context
  payload.js       the brain: fetch/XHR sniffer, tile decoder, maplibre
                   capture, projection, auto-pin, HUD
  hud.css          HUD + pin styling
  icons/           16–128 px icons
install-linux.sh   Linux launcher/installer helper
.github/workflows/release.yml   tag → zip → GitHub Release
```

## Roadmap

- [ ] Vision fallback (SigLIP country classifier + pano-retrieval model) for
      rounds where no request leaks coordinates
- [ ] Distance-to-own-pin readout + "safe guess" ring
- [ ] Multi-round session memory (remembers revealed answers)