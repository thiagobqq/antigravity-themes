'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const HUB_URL_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i;

const NOISE_SVG_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='1'/%3E%3C/svg%3E\")";

function isHubMainFrame() {
  try {
    if (window.top !== window) {
      return false;
    }
    return HUB_URL_RE.test(window.location.href);
  } catch {
    return false;
  }
}

if (isHubMainFrame()) {
  const listeners = new Set();
  const STYLE_ID = 'agy-themes-active-css';
  const BACKDROP_ID = 'agy-themes-acrylic-backdrop';

  function ensureAcrylicLayer() {
    if (!document.body) return null;
    let layer = document.getElementById(BACKDROP_ID);
    if (!layer) {
      layer = document.createElement('div');
      layer.id = BACKDROP_ID;
      layer.setAttribute('aria-hidden', 'true');
      layer.style.cssText =
        'position:fixed;inset:0;pointer-events:none;z-index:0;overflow:hidden;display:none;';
      layer.innerHTML = `
        <div data-acrylic-img style="position:absolute;inset:-48px;background-size:cover;background-position:center;transform:scale(1.06);will-change:filter;"></div>
        <div data-acrylic-noise style="position:absolute;inset:0;background-repeat:repeat;background-size:180px 180px;mix-blend-mode:overlay;pointer-events:none;"></div>
        <div data-acrylic-vignette style="position:absolute;inset:0;background:radial-gradient(ellipse 80% 75% at 50% 50%, transparent 42%, rgba(0,0,0,0.52) 100%);pointer-events:none;"></div>
      `;
      const noiseEl = layer.querySelector('[data-acrylic-noise]');
      if (noiseEl) noiseEl.style.backgroundImage = NOISE_SVG_DATA_URI;
      document.body.insertBefore(layer, document.body.firstChild);
    }
    return layer;
  }

  function updateAcrylicVisuals(glass, enabled) {
    const layer = ensureAcrylicLayer();
    const docEl = document.documentElement;
    if (!enabled || !glass) {
      if (layer) layer.style.display = 'none';
      docEl.removeAttribute('data-agy-acrylic');
      docEl.style.removeProperty('--agy-glass-alpha');
      docEl.style.removeProperty('--agy-glass-blur');
      docEl.style.removeProperty('--agy-glass-noise');
      return;
    }

    const alpha = typeof glass.surfaceAlpha === 'number' ? glass.surfaceAlpha : 1;
    const blur = typeof glass.blur === 'number' ? glass.blur : 0;
    const noise = typeof glass.noise === 'number' ? glass.noise : 0;
    const vignette = Boolean(glass.vignette);
    const hasWallpaper = Boolean(glass.wallpaperDataUrl);
    const hasAcrylic = hasWallpaper || noise > 0 || vignette || (blur > 0 && alpha < 0.99);

    docEl.style.setProperty('--agy-glass-alpha', String(alpha));
    docEl.style.setProperty('--agy-glass-blur', `${blur}px`);
    docEl.style.setProperty('--agy-glass-noise', String(noise));

    if (hasAcrylic) {
      docEl.setAttribute('data-agy-acrylic', 'true');
    } else {
      docEl.removeAttribute('data-agy-acrylic');
    }

    if (!layer) return;
    if (!hasAcrylic) {
      layer.style.display = 'none';
      return;
    }

    layer.style.display = 'block';
    const imgEl = layer.querySelector('[data-acrylic-img]');
    const noiseEl = layer.querySelector('[data-acrylic-noise]');
    const vigEl = layer.querySelector('[data-acrylic-vignette]');

    if (imgEl) {
      if (hasWallpaper) {
        imgEl.style.backgroundImage = `url("${glass.wallpaperDataUrl}")`;
      } else {
        imgEl.style.backgroundImage =
          'radial-gradient(ellipse 60% 50% at 15% 15%, #3d626e 0%, transparent 62%),' +
          'radial-gradient(ellipse 52% 48% at 86% 20%, #2f4d59 0%, transparent 58%),' +
          'radial-gradient(ellipse 55% 45% at 52% 55%, #2a3e47 0%, transparent 60%),' +
          'radial-gradient(ellipse 58% 50% at 84% 88%, #355863 0%, transparent 60%),' +
          'linear-gradient(135deg, #1b2830 0%, #111519 48%, #1d2c33 100%)';
      }
      imgEl.style.filter = `blur(${blur}px) saturate(1.28)`;
    }
    if (noiseEl) {
      noiseEl.style.opacity = String(noise);
    }
    if (vigEl) {
      vigEl.style.display = vignette ? 'block' : 'none';
    }
  }

  function applyThemeState(state) {
    const root = document.head || document.documentElement;
    if (!root) return;
    const enabled = Boolean(state && state.enabled);
    const text = enabled && typeof state.css === 'string' ? state.css : '';

    let styleEl = document.getElementById(STYLE_ID);
    if (!text) {
      if (styleEl) styleEl.remove();
      updateAcrylicVisuals(null, false);
      return;
    }

    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = STYLE_ID;
    }
    styleEl.textContent = text;
    if (styleEl.parentNode !== root || root.lastElementChild !== styleEl) {
      root.appendChild(styleEl);
    }
    updateAcrylicVisuals(state.glass, true);
  }

  ipcRenderer.on('agy-themes:state-changed', (_event, state) => {
    if (state) {
      applyThemeState(state);
    }
    for (const cb of listeners) {
      try {
        cb(state);
      } catch {
        // ignore
      }
    }
  });

  const api = {
    getState: () => ipcRenderer.invoke('agy-themes:get-state'),
    setEnabled: (enabled) => ipcRenderer.invoke('agy-themes:set-enabled', Boolean(enabled)),
    setTheme: (themeId) => ipcRenderer.invoke('agy-themes:set-theme', String(themeId)),
    setGlass: (patch) => ipcRenderer.invoke('agy-themes:set-glass', patch),
    pickWallpaper: () => ipcRenderer.invoke('agy-themes:pick-wallpaper'),
    useDesktopWallpaper: () => ipcRenderer.invoke('agy-themes:use-desktop-wallpaper'),
    importTheme: (payload) => ipcRenderer.invoke('agy-themes:import-theme', payload),
    deleteTheme: (slug) => ipcRenderer.invoke('agy-themes:delete-theme', String(slug)),
    reload: () => ipcRenderer.invoke('agy-themes:reload'),
    openThemesDir: () => ipcRenderer.invoke('agy-themes:open-dir'),
    onStateChanged: (cb) => {
      if (typeof cb !== 'function') return () => {};
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
  };

  try {
    contextBridge.exposeInMainWorld('__agyThemes', api);
  } catch {
    // ignore
  }

  function collectCssVariables() {
    const vars = new Map();
    const rootStyle = getComputedStyle(document.documentElement);
    for (let i = 0; i < rootStyle.length; i++) {
      const prop = rootStyle[i];
      if (prop && prop.startsWith('--')) {
        const val = rootStyle.getPropertyValue(prop).trim();
        if (val) vars.set(prop, val);
      }
    }
    const sorted = Array.from(vars.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    return `:root {\n${sorted.map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}\n`;
  }

  function mountThemeSwitcher() {
    if (document.getElementById('agy-themes-host')) {
      return;
    }

    const host = document.createElement('div');
    host.id = 'agy-themes-host';
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483640;';
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host {
        all: initial;
        font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
        color: #e6e8eb;
      }
      * { box-sizing: border-box; }

      .backdrop {
        position: fixed;
        inset: 0;
        background: rgba(8, 10, 12, 0.56);
        backdrop-filter: blur(6px);
        pointer-events: auto;
        display: none;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }
      .backdrop.open { display: flex; }

      .modal {
        width: 100%;
        max-width: 480px;
        max-height: 86vh;
        display: flex;
        flex-direction: column;
        background: rgba(20, 23, 27, 0.97);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 14px;
        box-shadow: 0 28px 70px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.07);
        overflow: hidden;
        color: #e6e8eb;
      }

      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 13px 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.07);
        background: #131619;
      }
      .header-left { display: flex; align-items: center; gap: 9px; }
      .header-right { display: flex; align-items: center; gap: 10px; }
      .title { font-size: 13.5px; font-weight: 600; letter-spacing: -0.01em; }
      .pill {
        font-size: 10.5px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        padding: 2px 8px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(255, 255, 255, 0.04);
        color: #9ba3ae;
      }
      .pill.on {
        color: #86efac;
        border-color: rgba(134, 239, 172, 0.28);
        background: rgba(134, 239, 172, 0.08);
      }
      .close-btn {
        background: transparent;
        border: 1px solid transparent;
        color: #8b919a;
        width: 26px;
        height: 26px;
        border-radius: 7px;
        cursor: pointer;
        font-size: 16px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .close-btn:hover { color: #e6e8eb; background: rgba(255, 255, 255, 0.07); }

      .switch {
        position: relative;
        width: 36px;
        height: 20px;
        border-radius: 999px;
        background: #2b2f36;
        border: 1px solid rgba(255, 255, 255, 0.1);
        cursor: pointer;
        transition: background 0.15s ease;
        flex-shrink: 0;
      }
      .switch.on { background: #3b82f6; border-color: rgba(147, 197, 253, 0.45); }
      .switch::after {
        content: "";
        position: absolute;
        top: 2px;
        left: 2px;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: #f3f4f6;
        transition: transform 0.15s ease;
      }
      .switch.on::after { transform: translateX(16px); }

      .scroll-body {
        padding: 12px 14px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }

      details.dd {
        border: 1px solid rgba(255, 255, 255, 0.075);
        border-radius: 10px;
        background: #171a1f;
        overflow: hidden;
      }
      details.dd[open] { border-color: rgba(255, 255, 255, 0.12); }
      details.dd > summary {
        list-style: none;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 10px 13px;
        cursor: pointer;
        user-select: none;
        background: #1a1d23;
        transition: background 0.12s ease;
      }
      details.dd > summary::-webkit-details-marker { display: none; }
      details.dd > summary:hover { background: #1f232a; }
      .dd-title-wrap { display: flex; align-items: center; gap: 8px; min-width: 0; }
      .dd-title { font-size: 12.5px; font-weight: 600; color: #eceff3; }
      .dd-meta {
        font-size: 11px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        color: #858e99;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .dd-chevron {
        color: #858e99;
        font-size: 11px;
        transition: transform 0.16s ease;
        flex-shrink: 0;
      }
      details.dd[open] > summary .dd-chevron { transform: rotate(180deg); }
      .dd-content {
        padding: 11px 13px 13px;
        border-top: 1px solid rgba(255, 255, 255, 0.06);
        display: flex;
        flex-direction: column;
        gap: 9px;
      }

      .theme-list { display: flex; flex-direction: column; gap: 7px; }
      .theme-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        padding: 9px 11px;
        border-radius: 9px;
        border: 1px solid rgba(255, 255, 255, 0.07);
        background: #1d2127;
        cursor: pointer;
        transition: border-color 0.14s ease, background 0.14s ease;
        text-align: left;
        width: 100%;
        color: inherit;
      }
      .theme-card:hover { border-color: rgba(255, 255, 255, 0.16); background: #22272e; }
      .theme-card.active { border-color: rgba(147, 197, 253, 0.45); background: #202630; }

      .theme-left { display: flex; align-items: center; gap: 10px; min-width: 0; flex: 1; }
      .swatches {
        display: grid;
        grid-template-columns: 1fr 1fr;
        width: 28px;
        height: 28px;
        border-radius: 7px;
        overflow: hidden;
        border: 1px solid rgba(255, 255, 255, 0.12);
        flex-shrink: 0;
      }
      .theme-info { min-width: 0; flex: 1; }
      .theme-name {
        font-size: 12.5px;
        font-weight: 600;
        color: #eceff3;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .theme-desc {
        font-size: 11px;
        color: #858d98;
        margin-top: 2px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .theme-right { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
      .theme-badge {
        font-size: 10.5px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.08);
        color: #9ba3ae;
      }
      .theme-card.active .theme-badge {
        color: #93c5fd;
        border-color: rgba(147, 197, 253, 0.32);
        background: rgba(59, 130, 246, 0.14);
      }
      .del-btn {
        background: transparent;
        border: 1px solid transparent;
        color: #7c8590;
        width: 24px;
        height: 24px;
        border-radius: 6px;
        cursor: pointer;
        font-size: 13px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        opacity: 0.45;
        transition: opacity 0.12s ease, background 0.12s ease, color 0.12s ease;
      }
      .theme-card:hover .del-btn { opacity: 1; }
      .del-btn:hover { background: rgba(239, 68, 68, 0.15); color: #fca5a5; border-color: rgba(239, 68, 68, 0.28); }

      .row { display: flex; align-items: center; gap: 8px; }
      .row-wrap { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
      .field-label { font-size: 11.5px; color: #9ba3ae; min-width: 72px; }
      .select, .input, .textarea {
        background: #121519;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 7px;
        color: #e6e8eb;
        font-family: inherit;
        font-size: 12px;
        outline: none;
        transition: border-color 0.12s ease;
      }
      .select:focus, .input:focus, .textarea:focus { border-color: rgba(147, 197, 253, 0.5); }
      .select, .input { height: 30px; padding: 0 9px; }
      .select { cursor: pointer; }
      .input { flex: 1; }
      .textarea {
        width: 100%;
        min-height: 110px;
        padding: 9px 10px;
        resize: vertical;
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11px;
        line-height: 1.45;
      }

      .slider { flex: 1; accent-color: #93c5fd; cursor: pointer; height: 4px; }
      .slider-val {
        font-size: 11px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        color: #d4d8de;
        min-width: 36px;
        text-align: right;
      }
      .wall-name {
        font-size: 10.5px;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        color: #858e99;
        margin-left: auto;
        max-width: 150px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .check-inline {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 11.5px;
        color: #9ba3ae;
        cursor: pointer;
        user-select: none;
      }

      .btn {
        height: 28px;
        padding: 0 10px;
        border-radius: 7px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        background: #20242b;
        color: #d4d9e0;
        font-size: 11.5px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.12s ease, border-color 0.12s ease;
      }
      .btn:hover { background: #282d36; border-color: rgba(255, 255, 255, 0.2); }
      .btn-primary {
        background: #3b82f6;
        border-color: rgba(147, 197, 253, 0.45);
        color: #ffffff;
      }
      .btn-primary:hover { background: #2563eb; border-color: rgba(147, 197, 253, 0.7); }

      .empty { font-size: 12px; color: #858d98; padding: 14px 8px; text-align: center; }

      .footer {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 10px 14px;
        border-top: 1px solid rgba(255, 255, 255, 0.07);
        background: #131619;
      }
      .actions { display: flex; flex-wrap: wrap; gap: 6px; }
      .toast { font-size: 11px; color: #86efac; margin-left: auto; }
      .toast.err { color: #fca5a5; }
    `;

    const backdrop = document.createElement('div');
    backdrop.className = 'backdrop';
    backdrop.innerHTML = `
      <div class="modal" role="dialog" aria-label="Themes">
        <div class="header">
          <div class="header-left">
            <span class="title">Themes</span>
            <span class="pill" data-status-pill>On</span>
          </div>
          <div class="header-right">
            <button class="switch" data-master-toggle role="switch" aria-checked="true" title="Toggle themes"></button>
            <button class="close-btn" data-close title="Close (Esc)">&times;</button>
          </div>
        </div>

        <div class="scroll-body">
          <details class="dd" open data-dd-themes>
            <summary>
              <div class="dd-title-wrap">
                <span class="dd-title">My Themes</span>
                <span class="dd-meta" data-themes-meta></span>
              </div>
              <span class="dd-chevron">&#9662;</span>
            </summary>
            <div class="dd-content">
              <div class="theme-list" data-theme-list></div>
            </div>
          </details>

          <details class="dd" data-dd-glass>
            <summary>
              <div class="dd-title-wrap">
                <span class="dd-title">Glass & Blur</span>
                <span class="dd-meta" data-glass-meta></span>
              </div>
              <span class="dd-chevron">&#9662;</span>
            </summary>
            <div class="dd-content">
              <div class="row-wrap">
                <button class="btn" data-wall-desktop>Desktop</button>
                <button class="btn" data-wall-pick>Image...</button>
                <button class="btn" data-wall-clear>Clear</button>
                <span class="wall-name" data-wall-name>Default</span>
              </div>
              <div class="row">
                <span class="field-label">Blur</span>
                <input class="slider" type="range" min="0" max="64" step="1" value="28" data-glass-blur />
                <span class="slider-val" data-glass-blur-val>28px</span>
              </div>
              <div class="row">
                <span class="field-label">Opacity</span>
                <input class="slider" type="range" min="35" max="100" step="1" value="78" data-surface-alpha />
                <span class="slider-val" data-surface-alpha-val>78%</span>
              </div>
              <div class="row">
                <span class="field-label">Grain</span>
                <input class="slider" type="range" min="0" max="18" step="1" value="5" data-glass-noise />
                <span class="slider-val" data-glass-noise-val>5%</span>
              </div>
              <div class="row">
                <span class="field-label">Window</span>
                <input class="slider" type="range" min="85" max="100" step="1" value="100" data-win-opacity />
                <span class="slider-val" data-win-opacity-val>100%</span>
              </div>
              <label class="check-inline">
                <input type="checkbox" data-vignette />
                <span>Vignette</span>
              </label>
            </div>
          </details>

          <details class="dd" data-dd-import>
            <summary>
              <div class="dd-title-wrap">
                <span class="dd-title">Import Theme</span>
                <span class="dd-meta">CSS / JSON</span>
              </div>
              <span class="dd-chevron">&#9662;</span>
            </summary>
            <div class="dd-content">
              <div class="row">
                <input class="input" type="text" placeholder="Theme name" data-import-name />
                <select class="select" style="flex:0 0 84px;" data-import-mode>
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                </select>
              </div>
              <textarea class="textarea" placeholder="Paste CSS or JSON..." data-import-css></textarea>
              <div class="row-wrap">
                <button class="btn" data-import-paste>Paste</button>
                <button class="btn btn-primary" style="margin-left:auto;" data-import-save>Save & Apply</button>
              </div>
            </div>
          </details>
        </div>

        <div class="footer">
          <div class="actions">
            <button class="btn" data-reload>Reload</button>
            <button class="btn" data-open-dir>Folder</button>
            <button class="btn" data-copy-vars>Copy Vars</button>
          </div>
          <span class="toast" data-toast></span>
        </div>
      </div>
    `;

    shadow.appendChild(style);
    shadow.appendChild(backdrop);
    document.documentElement.appendChild(host);

    const statusPill = shadow.querySelector('[data-status-pill]');
    const masterToggle = shadow.querySelector('[data-master-toggle]');
    const themesMetaEl = shadow.querySelector('[data-themes-meta]');
    const glassMetaEl = shadow.querySelector('[data-glass-meta]');
    const vignetteCheck = shadow.querySelector('[data-vignette]');
    const wallNameEl = shadow.querySelector('[data-wall-name]');
    const glassBlurSlider = shadow.querySelector('[data-glass-blur]');
    const glassBlurVal = shadow.querySelector('[data-glass-blur-val]');
    const surfaceAlphaSlider = shadow.querySelector('[data-surface-alpha]');
    const surfaceAlphaVal = shadow.querySelector('[data-surface-alpha-val]');
    const glassNoiseSlider = shadow.querySelector('[data-glass-noise]');
    const glassNoiseVal = shadow.querySelector('[data-glass-noise-val]');
    const winOpacitySlider = shadow.querySelector('[data-win-opacity]');
    const winOpacityVal = shadow.querySelector('[data-win-opacity-val]');
    const themeListEl = shadow.querySelector('[data-theme-list]');
    const importNameInput = shadow.querySelector('[data-import-name]');
    const importModeSel = shadow.querySelector('[data-import-mode]');
    const importCssArea = shadow.querySelector('[data-import-css]');
    const toastEl = shadow.querySelector('[data-toast]');

    let currentState = null;
    let toastTimer = null;

    function showToast(msg, isError = false) {
      toastEl.textContent = msg;
      toastEl.classList.toggle('err', isError);
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toastEl.textContent = '';
        toastEl.classList.remove('err');
      }, 2400);
    }

    function render(state) {
      currentState = state;
      applyThemeState(state);
      const enabled = Boolean(state.enabled);
      const g = state.glass || {};
      const themes = state.themes || [];

      statusPill.textContent = enabled ? 'On' : 'Off';
      statusPill.classList.toggle('on', enabled);
      masterToggle.classList.toggle('on', enabled);
      masterToggle.setAttribute('aria-checked', String(enabled));

      const activeObj = themes.find((t) => t.id === state.activeTheme);
      themesMetaEl.textContent = activeObj ? `${themes.length} · ${activeObj.name}` : `${themes.length}`;

      const blurPx = Math.round(typeof g.blur === 'number' ? g.blur : 0);
      const alphaPct = Math.round((typeof g.surfaceAlpha === 'number' ? g.surfaceAlpha : 1) * 100);
      const noisePct = Math.round((typeof g.noise === 'number' ? g.noise : 0) * 100);
      const winPct = Math.round((typeof state.windowOpacity === 'number' ? state.windowOpacity : 1) * 100);

      glassMetaEl.textContent = blurPx > 0 ? `${blurPx}px · ${alphaPct}%` : 'Off';

      glassBlurSlider.value = String(Math.max(0, Math.min(64, blurPx)));
      glassBlurVal.textContent = `${blurPx}px`;
      glassBlurSlider.disabled = !enabled;

      surfaceAlphaSlider.value = String(Math.max(35, Math.min(100, alphaPct)));
      surfaceAlphaVal.textContent = `${alphaPct}%`;
      surfaceAlphaSlider.disabled = !enabled;

      glassNoiseSlider.value = String(Math.max(0, Math.min(18, noisePct)));
      glassNoiseVal.textContent = `${noisePct}%`;
      glassNoiseSlider.disabled = !enabled;

      winOpacitySlider.value = String(Math.max(85, Math.min(100, winPct)));
      winOpacityVal.textContent = `${winPct}%`;
      winOpacitySlider.disabled = !enabled;

      vignetteCheck.checked = Boolean(g.vignette);
      vignetteCheck.disabled = !enabled;

      if (g.wallpaperPath) {
        const base = g.wallpaperPath.split(/[/\\]/).pop() || g.wallpaperPath;
        wallNameEl.textContent = base;
        wallNameEl.title = g.wallpaperPath;
      } else {
        wallNameEl.textContent = 'Default';
        wallNameEl.title = '';
      }

      themeListEl.innerHTML = '';
      if (themes.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = 'No themes yet. Import one below.';
        themeListEl.appendChild(empty);
        return;
      }

      for (const theme of themes) {
        const isActive = enabled && state.activeTheme === theme.id;
        const card = document.createElement('div');
        card.className = 'theme-card' + (isActive ? ' active' : '');
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');
        const p = theme.preview || {};
        card.innerHTML = `
          <div class="theme-left">
            <div class="swatches">
              <div style="background:${p.bg || '#141618'}"></div>
              <div style="background:${p.surface || '#1b1e22'}"></div>
              <div style="background:${p.border || '#2b3038'}"></div>
              <div style="background:${p.accent || '#8ab4f8'}"></div>
            </div>
            <div class="theme-info">
              <div class="theme-name"></div>
              <div class="theme-desc"></div>
            </div>
          </div>
          <div class="theme-right">
            <span class="theme-badge">${isActive ? 'Active' : theme.mode}</span>
            <button class="del-btn" data-del title="Delete theme">&times;</button>
          </div>
        `;
        card.querySelector('.theme-name').textContent = theme.name;
        card.querySelector('.theme-desc').textContent = theme.description || theme.id;

        card.addEventListener('click', async () => {
          const next = await api.setTheme(theme.id);
          render(next);
          showToast(`${theme.name} active`);
        });

        card.querySelector('[data-del]').addEventListener('click', async (e) => {
          e.stopPropagation();
          const next = await api.deleteTheme(theme.id);
          render(next);
          showToast(`Removed ${theme.name}`);
        });

        themeListEl.appendChild(card);
      }
    }

    function setOpen(open) {
      backdrop.classList.toggle('open', open);
      if (open) {
        api.getState().then(render).catch(() => {});
      }
    }

    shadow.querySelector('[data-close]').addEventListener('click', () => setOpen(false));
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) setOpen(false);
    });

    masterToggle.addEventListener('click', async () => {
      const nextEnabled = !(currentState && currentState.enabled);
      const next = await api.setEnabled(nextEnabled);
      render(next);
      showToast(nextEnabled ? 'Themes on' : 'Themes off');
    });

    let glassTimer = null;
    function commitGlass(patch) {
      if (currentState && currentState.glass) {
        currentState.glass = { ...currentState.glass, ...patch };
        if (typeof patch.windowOpacity === 'number') {
          currentState.windowOpacity = patch.windowOpacity;
        }
        updateAcrylicVisuals(currentState.glass, currentState.enabled);
        const b = Math.round(currentState.glass.blur || 0);
        const a = Math.round((currentState.glass.surfaceAlpha ?? 1) * 100);
        glassMetaEl.textContent = b > 0 ? `${b}px · ${a}%` : 'Off';
      }
      if (glassTimer) clearTimeout(glassTimer);
      glassTimer = setTimeout(() => {
        glassTimer = null;
        void api.setGlass(patch);
      }, 45);
    }

    glassBlurSlider.addEventListener('input', () => {
      const px = Number(glassBlurSlider.value);
      glassBlurVal.textContent = `${px}px`;
      commitGlass({ blur: px });
    });

    surfaceAlphaSlider.addEventListener('input', () => {
      const pct = Number(surfaceAlphaSlider.value);
      surfaceAlphaVal.textContent = `${pct}%`;
      commitGlass({ surfaceAlpha: pct / 100 });
    });

    glassNoiseSlider.addEventListener('input', () => {
      const pct = Number(glassNoiseSlider.value);
      glassNoiseVal.textContent = `${pct}%`;
      commitGlass({ noise: pct / 100 });
    });

    winOpacitySlider.addEventListener('input', () => {
      const pct = Number(winOpacitySlider.value);
      winOpacityVal.textContent = `${pct}%`;
      commitGlass({ windowOpacity: pct / 100 });
    });

    vignetteCheck.addEventListener('change', () => {
      commitGlass({ vignette: vignetteCheck.checked });
    });

    shadow.querySelector('[data-wall-desktop]').addEventListener('click', async () => {
      const res = await api.useDesktopWallpaper();
      if (res && res.found) {
        render(res.state);
        showToast('Wallpaper applied');
      } else {
        showToast('Not detected — use Image...', true);
      }
    });

    shadow.querySelector('[data-wall-pick]').addEventListener('click', async () => {
      const res = await api.pickWallpaper();
      if (res && !res.canceled && res.state) {
        render(res.state);
        showToast('Image applied');
      }
    });

    shadow.querySelector('[data-wall-clear]').addEventListener('click', async () => {
      const next = await api.setGlass({ wallpaperPath: '' });
      render(next);
      showToast('Wallpaper cleared');
    });

    function tryHydrateJsonInput(text) {
      const trimmed = (text || '').trim();
      if (!trimmed.startsWith('{')) return null;
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed.css === 'string') {
          if (parsed.name && !importNameInput.value.trim()) {
            importNameInput.value = parsed.name;
          }
          if (parsed.mode === 'light' || parsed.mode === 'dark') {
            importModeSel.value = parsed.mode;
          }
          return parsed;
        }
      } catch {
        // treat as raw CSS
      }
      return null;
    }

    shadow.querySelector('[data-import-paste]').addEventListener('click', async () => {
      try {
        const text = await navigator.clipboard.readText();
        if (!text) {
          showToast('Clipboard is empty', true);
          return;
        }
        importCssArea.value = text;
        tryHydrateJsonInput(text);
        showToast('Pasted');
      } catch {
        showToast('Use Ctrl+V to paste', true);
      }
    });

    shadow.querySelector('[data-import-save]').addEventListener('click', async () => {
      const raw = importCssArea.value.trim();
      if (!raw) {
        showToast('Paste CSS or JSON first', true);
        return;
      }
      const parsedJson = tryHydrateJsonInput(raw);
      const payload = parsedJson
        ? {
            ...parsedJson,
            name: importNameInput.value.trim() || parsedJson.name || 'Custom Theme',
            mode: importModeSel.value || parsedJson.mode || 'dark',
            activate: true,
          }
        : {
            name: importNameInput.value.trim() || 'Custom Theme',
            mode: importModeSel.value || 'dark',
            css: raw,
            activate: true,
          };

      try {
        const res = await api.importTheme(payload);
        render(res.state);
        importNameInput.value = '';
        importCssArea.value = '';
        shadow.querySelector('[data-dd-import]').open = false;
        shadow.querySelector('[data-dd-themes]').open = true;
        showToast(`Saved ${res.name}`);
      } catch (err) {
        showToast(err?.message || 'Import failed', true);
      }
    });

    // Inject native-looking "Themes" item right below "Customizations" in the left sidebar
    const SIDEBAR_BTN_ID = 'agy-themes-sidebar-btn';
    const PALETTE_SVG_INNER =
      '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>';

    function ensureSidebarThemesButton() {
      if (document.getElementById(SIDEBAR_BTN_ID)) {
        return;
      }
      const candidates = document.querySelectorAll('button, a, [role="button"]');
      let anchor = null;
      for (const el of candidates) {
        if (el.closest('#agy-themes-host')) continue;
        const txt = (el.textContent || '').trim();
        if (/^(customizations|personaliza[cç][oõ]es)$/i.test(txt)) {
          anchor = el;
          break;
        }
      }
      if (!anchor || !anchor.parentNode) {
        return;
      }

      const clone = anchor.cloneNode(true);
      clone.id = SIDEBAR_BTN_ID;
      clone.removeAttribute('data-selected');
      clone.removeAttribute('aria-current');
      clone.removeAttribute('href');
      clone.setAttribute('title', 'Themes (Alt+Shift+T)');

      const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (/customizations|personaliza[cç][oõ]es/i.test(node.nodeValue || '')) {
          node.nodeValue = 'Themes';
          break;
        }
      }

      const existingSvg = clone.querySelector('svg');
      if (existingSvg) {
        existingSvg.setAttribute('viewBox', '0 0 24 24');
        existingSvg.setAttribute('fill', 'none');
        existingSvg.setAttribute('stroke', 'currentColor');
        existingSvg.setAttribute('stroke-width', '1.8');
        existingSvg.setAttribute('stroke-linecap', 'round');
        existingSvg.setAttribute('stroke-linejoin', 'round');
        existingSvg.innerHTML = PALETTE_SVG_INNER;
      }

      clone.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        setOpen(true);
      });

      const parent = anchor.parentElement;
      if (parent && parent.children.length === 1 && parent.parentElement && parent.tagName !== 'NAV' && parent.tagName !== 'ASIDE') {
        const wrapper = parent.cloneNode(false);
        wrapper.appendChild(clone);
        parent.parentElement.insertBefore(wrapper, parent.nextSibling);
      } else {
        anchor.parentNode.insertBefore(clone, anchor.nextSibling);
      }
    }

    let sidebarTimer = null;
    const scheduleSidebarCheck = () => {
      if (sidebarTimer) return;
      sidebarTimer = setTimeout(() => {
        sidebarTimer = null;
        ensureSidebarThemesButton();
      }, 250);
    };

    ensureSidebarThemesButton();
    if (document.body) {
      const obs = new MutationObserver(scheduleSidebarCheck);
      obs.observe(document.body, { childList: true, subtree: true });
    }

    shadow.querySelector('[data-reload]').addEventListener('click', async () => {
      const next = await api.reload();
      render(next);
      showToast('Reloaded');
    });

    shadow.querySelector('[data-open-dir]').addEventListener('click', async () => {
      await api.openThemesDir();
    });

    shadow.querySelector('[data-copy-vars]').addEventListener('click', async () => {
      try {
        const dump = collectCssVariables();
        await navigator.clipboard.writeText(dump);
        showToast('CSS vars copied');
      } catch {
        showToast('Copy failed', true);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.altKey && e.shiftKey && (e.key === 'T' || e.key === 't')) {
        e.preventDefault();
        setOpen(!backdrop.classList.contains('open'));
      } else if (e.key === 'Escape' && backdrop.classList.contains('open')) {
        setOpen(false);
      }
    });

    api.onStateChanged((state) => render(state));
    api.getState().then(render).catch(() => {});
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', mountThemeSwitcher, { once: true });
  } else {
    mountThemeSwitcher();
  }
}
