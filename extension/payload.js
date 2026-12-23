// GuessrHero main-world payload.
// Runs in the page context (injected by bootstrap.js) so it can hook the
// game's fetch/XHR traffic and its maplibregl Map instance.
(() => {
  if (window.__GUESSRHERO__) return;
  window.__GUESSRHERO__ = true;

  const TILE_PX = 256;

  const state = {
    exact: null, // { lat, lng, source, z?, ts }
    tile: null, // { z, minX, maxX, minY, maxY }
    maps: [], // captured maplibregl Map instances
    autoPin: true,
    showPin: true,
  };
  window.__guessrhero = state;

  // ---------------------------------------------------------------- geometry

  const plausible = (lat, lng) =>
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180;

  function tileToLatLng(x, y, z) {
    const n = Math.pow(2, z);
    const lng = (x / n) * 360 - 180;
    const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
    return { lat: (latRad * 180) / Math.PI, lng };
  }

  // ---------------------------------------------------------- URL sniffing

  const PAIR_RES = [
    // ?center=lat,lng / &ll= / &q= / &coords= ...
    /[?&](?:center|ll|q|coords|coordinates|loc|location|position)=(-?\d{1,2}(?:\.\d+)?)[,%2C\s]+(-?\d{1,3}(?:\.\d+)?)/i,
    // Google-style @lat,lng,zoom
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/,
    // /lat,lng/ path segments
    /\/(-?\d{1,2}\.\d{4,}),(-?\d{1,3}\.\d{4,})(?:[\/?&#]|$)/,
  ];

  function scanUrl(raw) {
    let url = raw;
    try {
      url = decodeURIComponent(raw);
    } catch (_) {
      /* keep raw */
    }

    for (const re of PAIR_RES) {
      const m = url.match(re);
      if (m) {
        const lat = parseFloat(m[1]);
        const lng = parseFloat(m[2]);
        if (plausible(lat, lng)) return { lat, lng, source: "url", exact: true };
      }
    }

    // ?x=..&y=..&z=..  (query params, any order)
    const xm = url.match(/[?&]x=(-?\d{1,8})\b/);
    const ym = url.match(/[?&]y=(-?\d{1,8})\b/);
    const zm = url.match(/[?&]z=(\d{1,2})\b/);
    if (xm && ym && zm) {
      const x = +xm[1];
      const y = +ym[1];
      const z = +zm[1];
      if (z >= 1 && z <= 22 && x >= 0 && y >= 0 && x < 2 ** z && y < 2 ** z) {
        const { lat, lng } = tileToLatLng(x, y, z);
        noteTile(x, y, z);
        return { lat, lng, source: "tile", z, exact: z >= 15 };
      }
    }

    // path tiles: /z/x/y(.png|.jpg)  e.g. /18/123456/78901.png
    const pm = url.match(
      /(?:^|[\/?&=])(\d{1,2})\/(\d{1,8})\/(\d{1,8})(?:\.(?:png|jpe?g|webp|avif))?(?:[?&\/#]|$)/,
    );
    if (pm) {
      const z = +pm[1];
      const x = +pm[2];
      const y = +pm[3];
      if (z >= 5 && z <= 22 && x >= 0 && y >= 0 && x < 2 ** z && y < 2 ** z) {
        const { lat, lng } = tileToLatLng(x, y, z);
        noteTile(x, y, z);
        return { lat, lng, source: "tile", z, exact: z >= 15 };
      }
    }
    return null;
  }

  function noteTile(x, y, z) {
    if (!state.tile || z > state.tile.z) {
      state.tile = { z, minX: x, maxX: x, minY: y, maxY: y };
    } else if (z === state.tile.z) {
      const t = state.tile;
      t.minX = Math.min(t.minX, x);
      t.maxX = Math.max(t.maxX, x);
      t.minY = Math.min(t.minY, y);
      t.maxY = Math.max(t.maxY, y);
    }
  }

  // ------------------------------------------------------- response sniffing

  const BODY_RES = [
    /"latitude"\s*:\s*(-?\d{1,2}(?:\.\d+)?)[^{}]{0,120}?"longitude"\s*:\s*(-?\d{1,3}(?:\.\d+)?)/i,
    /"lat(?:itude)?"\s*:\s*(-?\d{1,2}(?:\.\d+)?)[^{}]{0,120}?"l(?:ongitude|n[gk])"\s*:\s*(-?\d{1,3}(?:\.\d+)?)/i,
  ];

  function scanBody(text) {
    for (const re of BODY_RES) {
      const m = text.match(re);
      if (m) {
        const lat = parseFloat(m[1]);
        const lng = parseFloat(m[2]);
        if (plausible(lat, lng)) return { lat, lng, source: "api", exact: true };
      }
    }
    return null;
  }

  // ------------------------------------------------------------ reporting

  function report(hit) {
    if (!hit) return;
    // Exact sources always win; tiles only update when nothing exact seen.
    if (!state.exact || hit.exact || hit.source === state.exact.source) {
      const better =
        hit.exact ||
        !state.exact.exact ||
        (hit.z || 0) >= (state.exact.z || 0);
      if (better) {
        state.exact = hit;
        hudUpdate();
        pinUpdate();
      }
    }
  }

  function reportUrl(url) {
    if (!url) return;
    report(scanUrl(url));
  }

  function reportText(text) {
    if (!text || text.length > 400000) return;
    report(scanBody(text));
  }

  // ---------------------------------------------------------- network hooks

  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    try {
      reportUrl(typeof input === "string" ? input : input && input.url);
    } catch (_) {}
    const p = origFetch.apply(this, arguments);
    try {
      p.then((res) => {
        try {
          const ct = (res.headers && res.headers.get("content-type")) || "";
          if (/json|text|geojson/i.test(ct)) {
            res.clone().text().then(reportText).catch(() => {});
          }
        } catch (_) {}
      }).catch(() => {});
    } catch (_) {}
    return p;
  };

  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url) {
    this.__ghUrl = url;
    return origOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function () {
    try {
      reportUrl(this.__ghUrl);
      this.addEventListener("load", () => {
        try {
          const rt = this.responseType;
          if ((rt === "" || rt === "text") && typeof this.responseText === "string") {
            reportText(this.responseText);
          }
        } catch (_) {}
      });
    } catch (_) {}
    return origSend.apply(this, arguments);
  };

  // ------------------------------------------------------- maplibre capture

  function patchMaplibre(M) {
    if (!M || M.__ghPatched || typeof M.Map !== "function") return false;
    const Orig = M.Map;
    try {
      M.Map = class extends Orig {
        constructor(...args) {
          super(...args);
          try {
            state.maps.push(this);
          } catch (_) {}
        }
      };
      M.__ghPatched = true;
      return true;
    } catch (_) {
      return false;
    }
  }

  (function hookMaplibre() {
    let current = window.maplibregl;
    if (patchMaplibre(current)) return;

    let tries = 0;
    const iv = setInterval(() => {
      if (patchMaplibre(window.maplibregl) || ++tries > 800) clearInterval(iv);
    }, 250);

    try {
      Object.defineProperty(window, "maplibregl", {
        configurable: true,
        get() {
          return current;
        },
        set(v) {
          current = v;
          patchMaplibre(v);
        },
      });
    } catch (_) {}
  })();

  // ------------------------------------------------------------- projection

  function mapContainerOf(el) {
    while (el && el !== document) {
      if (
        el.classList &&
        (el.classList.contains("maplibregl-map") ||
          el.classList.contains("mapboxgl-map"))
      ) {
        return el;
      }
      el = el.parentElement;
    }
    return null;
  }

  // Exact projection via a captured maplibre instance.
  function projectExact(lat, lng) {
    for (const map of state.maps) {
      try {
        const p = map.project([lng, lat]); // {x, y} px, container-relative
        const c = map.getContainer();
        const r = c.getBoundingClientRect();
        return { x: r.left + p.x, y: r.top + p.y, el: c };
      } catch (_) {}
    }
    return null;
  }

  // Fallback: reconstruct the viewport from the highest-zoom tiles seen.
  function projectEstimated(lat, lng) {
    const t = state.tile;
    if (!t) return null;
    const canvas =
      document.querySelector(".maplibregl-map canvas") ||
      document.querySelector("canvas");
    if (!canvas) return null;
    const r = canvas.getBoundingClientRect();
    const worldPx = TILE_PX * 2 ** t.z;
    // Assume the leftmost/topmost requested tile starts at the viewport's
    // top-left corner — good enough for a pin, labelled "estimated".
    const x = ((lng + 180) / 360) * worldPx - t.minX * TILE_PX;
    const y =
      ((1 -
        Math.log(
          Math.tan((lat * Math.PI) / 180) +
            Math.sin((lat * Math.PI) / 180),
        ) /
          Math.PI) /
        2) *
        worldPx -
      t.minY * TILE_PX;
    return { x: r.left + x, y: r.top + y, el: canvas };
  }

  function project(lat, lng) {
    return projectExact(lat, lng) || projectEstimated(lat, lng);
  }

  // --------------------------------------------------------------- pin DOM

  let pinEl = null;
  function ensurePin() {
    if (pinEl) return pinEl;
    pinEl = document.createElement("div");
    pinEl.id = "gh-pin";
    pinEl.innerHTML = "<div class='gh-pin-dot'></div><div class='gh-pin-label'></div>";
    document.documentElement.appendChild(pinEl);
    return pinEl;
  }

  function pinUpdate() {
    if (!pinEl) return;
    if (!state.showPin || !state.exact) {
      pinEl.style.display = "none";
      return;
    }
    const p = project(state.exact.lat, state.exact.lng);
    if (!p) {
      pinEl.style.display = "none";
      return;
    }
    pinEl.style.display = "block";
    pinEl.style.left = p.x + "px";
    pinEl.style.top = p.y + "px";
    pinEl
      .querySelector(".gh-pin-label")
      .textContent =
        state.exact.lat.toFixed(5) + ", " + state.exact.lng.toFixed(5);
  }
  setInterval(pinUpdate, 200);

  // -------------------------------------------------------------- auto-pin

  window.addEventListener(
    "pointerdown",
    (e) => {
      if (!state.autoPin || !state.exact) return;
      const target = e.target;
      if (!target || (target.closest && target.closest("#gh-hud, #gh-pin"))) return;
      const container = mapContainerOf(target) || target.closest("canvas");
      if (!container) return;
      const p = projectExact(state.exact.lat, state.exact.lng);
      if (!p) return; // no exact projection → let the click pass through

      e.stopPropagation();
      if (e.preventDefault) e.preventDefault();

      const over = document.elementFromPoint(p.x, p.y) || container;
      for (const type of ["pointerdown", "mousedown", "mouseup", "click"]) {
        const isPointer = type.startsWith("pointer");
        const EvCtor = isPointer ? PointerEvent : MouseEvent;
        over.dispatchEvent(
          new EvCtor(type, {
            clientX: p.x,
            clientY: p.y,
            bubbles: true,
            cancelable: true,
            composed: true,
            button: 0,
            ...(isPointer
              ? { pointerId: e.pointerId, pointerType: "mouse", isPrimary: true }
              : {}),
          }),
        );
      }
    },
    true,
  );

  // -------------------------------------------------------------------- HUD

  const hud = {
    root: null,
    status: null,
    coords: null,
    build() {
      const root = document.createElement("div");
      root.id = "gh-hud";
      root.innerHTML = `
        <div class="gh-head">
          <span class="gh-dot"></span><span class="gh-title">GuessrHero</span>
          <span class="gh-grip">⠿</span>
        </div>
        <div class="gh-body">
          <div class="gh-coords">—</div>
          <div class="gh-status">listening for map requests…</div>
          <div class="gh-buttons">
            <button class="gh-btn gh-copy">Copy</button>
            <button class="gh-btn gh-autopin">Auto-pin: on</button>
            <button class="gh-btn gh-showpin">Pin: on</button>
          </div>
        </div>`;
      document.documentElement.appendChild(root);
      this.root = root;
      this.status = root.querySelector(".gh-status");
      this.coords = root.querySelector(".gh-coords");

      root.querySelector(".gh-copy").addEventListener("click", () => {
        if (state.exact) {
          navigator.clipboard
            .writeText(state.exact.lat + "," + state.exact.lng)
            .catch(() => {});
        }
      });
      root.querySelector(".gh-autopin").addEventListener("click", (e) => {
        state.autoPin = !state.autoPin;
        e.target.textContent = "Auto-pin: " + (state.autoPin ? "on" : "off");
      });
      root.querySelector(".gh-showpin").addEventListener("click", (e) => {
        state.showPin = !state.showPin;
        e.target.textContent = "Pin: " + (state.showPin ? "on" : "off");
        pinUpdate();
      });

      // Dragging
      const head = root.querySelector(".gh-head");
      let sx = 0,
        sy = 0,
        ox = 0,
        oy = 0,
        dragging = false;
      head.addEventListener("pointerdown", (e) => {
        dragging = true;
        sx = e.clientX;
        sy = e.clientY;
        const r = root.getBoundingClientRect();
        ox = r.left;
        oy = r.top;
        head.setPointerCapture(e.pointerId);
      });
      head.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        root.style.left = ox + e.clientX - sx + "px";
        root.style.top = oy + e.clientY - sy + "px";
        root.style.right = "auto";
        root.style.bottom = "auto";
      });
      head.addEventListener("pointerup", () => (dragging = false));
    },
  };

  function hudUpdate() {
    if (!hud.root) return;
    if (state.exact) {
      const { lat, lng, source, z } = state.exact;
      hud.coords.textContent = lat.toFixed(5) + ", " + lng.toFixed(5);
      const acc =
        source === "tile" && z ? "tile z" + z + (z >= 15 ? " (exact)" : " (est)") : source;
      hud.status.textContent = "📍 exact location · via " + acc;
      hud.root.classList.add("gh-locked");
    } else {
      hud.coords.textContent = "—";
      hud.status.textContent = "listening for map requests…";
      hud.root.classList.remove("gh-locked");
    }
  }

  function initHud() {
    if (hud.root) return;
    hud.build();
    hudUpdate();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initHud);
  } else {
    initHud();
  }
})();