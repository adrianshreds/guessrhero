// Isolated-world bootstrap: injects the main-world payload + HUD stylesheet.
// Works on Chrome 111+ and Firefox 109+ without relying on manifest "world".
(() => {
  const root = document.documentElement || document.head;
  if (!root) return;

  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = chrome.runtime.getURL("hud.css");
  root.appendChild(css);

  const script = document.createElement("script");
  script.src = chrome.runtime.getURL("payload.js");
  script.dataset.guessrhero = "payload";
  (document.head || root).appendChild(script);
  script.addEventListener("load", () => script.remove(), { once: true });
})();