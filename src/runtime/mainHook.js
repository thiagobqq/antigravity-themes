'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const configMod = fs.existsSync(path.join(__dirname, 'config.js'))
  ? require('./config')
  : require('../config');
const {
  ensureDirs,
  getConfigDir,
  getThemesDir,
  readConfig,
  writeConfig,
  listThemes,
  readThemeCss,
  isValidSlug,
} = configMod;

const HUB_URL_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i;
const MAX_WALLPAPER_BYTES = 18 * 1024 * 1024;

let cachedWallpaperPath = '';
let cachedWallpaperMtime = 0;
let cachedWallpaperDataUrl = '';

function isHubUrl(url) {
  return typeof url === 'string' && HUB_URL_RE.test(url);
}

function loadImageAsDataUrl(filePath) {
  if (!filePath || typeof filePath !== 'string') return '';
  const cleaned = filePath.replace(/^file:\/\//i, '').trim();
  const decoded = (() => {
    try {
      return decodeURIComponent(cleaned);
    } catch {
      return cleaned;
    }
  })();
  try {
    const stat = fs.statSync(decoded);
    if (!stat.isFile() || stat.size > MAX_WALLPAPER_BYTES) return '';
    if (decoded === cachedWallpaperPath && stat.mtimeMs === cachedWallpaperMtime && cachedWallpaperDataUrl) {
      return cachedWallpaperDataUrl;
    }
    const ext = path.extname(decoded).toLowerCase();
    const mimeMap = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.avif': 'image/avif',
      '.gif': 'image/gif',
      '.bmp': 'image/bmp',
    };
    const mime = mimeMap[ext] || 'image/jpeg';
    const b64 = fs.readFileSync(decoded).toString('base64');
    cachedWallpaperPath = decoded;
    cachedWallpaperMtime = stat.mtimeMs;
    cachedWallpaperDataUrl = `data:${mime};base64,${b64}`;
    return cachedWallpaperDataUrl;
  } catch {
    return '';
  }
}

function detectDesktopWallpaperPath() {
  if (process.platform === 'linux') {
    // 1. Pop!_OS COSMIC config
    const cosmicFiles = [
      path.join(os.homedir(), '.config', 'cosmic', 'com.system76.CosmicBackground', 'v1', 'all'),
      path.join(os.homedir(), '.config', 'cosmic', 'com.system76.CosmicBackground', 'v1', 'backgrounds'),
    ];
    for (const f of cosmicFiles) {
      try {
        const text = fs.readFileSync(f, 'utf8');
        const m = text.match(/Path\(\s*"([^"]+)"\s*\)/);
        if (m && m[1] && fs.existsSync(m[1])) {
          return m[1];
        }
      } catch {
        // ignore
      }
    }
    // 2. GNOME / Pop!_OS gsettings
    for (const key of ['picture-uri-dark', 'picture-uri']) {
      try {
        const out = execFileSync('gsettings', ['get', 'org.gnome.desktop.background', key], {
          encoding: 'utf8',
          timeout: 1500,
        }).trim();
        const unquoted = out.replace(/^'|'$/g, '').replace(/^file:\/\//i, '');
        const decoded = decodeURIComponent(unquoted);
        if (decoded && fs.existsSync(decoded)) {
          return decoded;
        }
      } catch {
        // ignore
      }
    }
  }
  return '';
}

function getActiveThemeBundle(config) {
  if (!config.enabled || !config.activeTheme) {
    return {
      css: '',
      windowOpacity: 1,
      glass: { surfaceAlpha: 1, blur: 0, noise: 0, vignette: false, wallpaperPath: '', wallpaperDataUrl: '' },
    };
  }
  const css = readThemeCss(config.activeTheme) || '';
  const meta = listThemes().find((t) => t.id === config.activeTheme);
  const ov = (config.glassOverrides && config.glassOverrides[config.activeTheme]) || {};

  const windowOpacity =
    typeof ov.windowOpacity === 'number' && ov.windowOpacity >= 0.5 && ov.windowOpacity <= 1
      ? ov.windowOpacity
      : meta && typeof meta.windowOpacity === 'number'
        ? meta.windowOpacity
        : 1;

  const surfaceAlpha =
    typeof ov.surfaceAlpha === 'number' && ov.surfaceAlpha >= 0.35 && ov.surfaceAlpha <= 1
      ? ov.surfaceAlpha
      : meta && typeof meta.glass?.surfaceAlpha === 'number'
        ? meta.glass.surfaceAlpha
        : 1;

  const blur =
    typeof ov.blur === 'number' && ov.blur >= 0 && ov.blur <= 64
      ? ov.blur
      : meta && typeof meta.glass?.blur === 'number'
        ? meta.glass.blur
        : 0;

  const noise =
    typeof ov.noise === 'number' && ov.noise >= 0 && ov.noise <= 0.2
      ? ov.noise
      : meta && typeof meta.glass?.noise === 'number'
        ? meta.glass.noise
        : 0;

  const vignette =
    typeof ov.vignette === 'boolean' ? ov.vignette : Boolean(meta && meta.glass?.vignette);

  const wallpaperPath =
    typeof ov.wallpaperPath === 'string'
      ? ov.wallpaperPath
      : meta && typeof meta.glass?.wallpaperPath === 'string'
        ? meta.glass.wallpaperPath
        : '';

  const wallpaperDataUrl = wallpaperPath ? loadImageAsDataUrl(wallpaperPath) : '';

  return {
    css,
    windowOpacity,
    glass: { surfaceAlpha, blur, noise, vignette, wallpaperPath, wallpaperDataUrl },
  };
}

function buildState() {
  const config = readConfig();
  const themes = listThemes();
  const { css, windowOpacity, glass } = getActiveThemeBundle(config);
  return {
    enabled: Boolean(config.enabled),
    activeTheme: config.activeTheme,
    shortcut: config.shortcut || 'Alt+Shift+T',
    themesDir: getThemesDir(),
    css,
    windowOpacity,
    glass,
    themes: themes.map(({ cssPath, metaPath, ...pub }) => pub),
  };
}

function initAntigravityThemes(electron) {
  const { app, ipcMain, session, shell, dialog, BaseWindow, BrowserWindow } = electron;

  ensureDirs();

  const logPath = path.join(getConfigDir(), 'mod.log');
  try {
    fs.writeFileSync(logPath, `[${new Date().toISOString()}] initAntigravityThemes started\n`, 'utf8');
  } catch {
    // ignore
  }
  const log = (msg) => {
    try {
      fs.appendFileSync(logPath, `[${new Date().toISOString()}] ${msg}\n`, 'utf8');
    } catch {
      // ignore
    }
  };

  /** @type {Set<import('electron').WebContents>} */
  const trackedContents = new Set();
  let watchers = [];
  let reloadTimer = null;

  function applyWindowOpacity(opacity) {
    const clamped = typeof opacity === 'number' ? Math.max(0.5, Math.min(1, opacity)) : 1;
    const winSets = [];
    if (BaseWindow && typeof BaseWindow.getAllWindows === 'function') {
      winSets.push(...BaseWindow.getAllWindows());
    } else if (BrowserWindow && typeof BrowserWindow.getAllWindows === 'function') {
      winSets.push(...BrowserWindow.getAllWindows());
    }
    for (const win of new Set(winSets)) {
      try {
        if (!win.isDestroyed?.() && typeof win.setOpacity === 'function') {
          win.setOpacity(clamped);
        }
      } catch {
        // ignore
      }
    }
  }

  async function syncAllWindows(reason = 'sync') {
    const state = buildState();
    log(
      `syncAllWindows(${reason}): enabled=${state.enabled} theme=${state.activeTheme} cssLen=${state.css.length} opacity=${state.windowOpacity} blur=${state.glass.blur} alpha=${state.glass.surfaceAlpha} wall=${Boolean(state.glass.wallpaperDataUrl)}`
    );
    applyWindowOpacity(state.windowOpacity);

    for (const wc of Array.from(trackedContents)) {
      if (wc.isDestroyed()) {
        trackedContents.delete(wc);
        continue;
      }
      if (!isHubUrl(wc.getURL())) {
        continue;
      }
      try {
        wc.send('agy-themes:state-changed', state);
      } catch {
        // ignore
      }
    }
    return state;
  }

  function scheduleReload(source) {
    if (reloadTimer) {
      clearTimeout(reloadTimer);
    }
    reloadTimer = setTimeout(() => {
      reloadTimer = null;
      void syncAllWindows(`watch:${source}`);
    }, 100);
  }

  function startWatchers() {
    for (const w of watchers) {
      try {
        w.close();
      } catch {
        // ignore
      }
    }
    watchers = [];

    const watchDir = (dirPath, label) => {
      try {
        const watcher = fs.watch(dirPath, { recursive: true }, (_evt, filename) => {
          if (filename && filename.endsWith('mod.log')) {
            return;
          }
          scheduleReload(label);
        });
        watcher.on('error', () => {});
        watchers.push(watcher);
      } catch {
        try {
          const watcher = fs.watch(dirPath, (_evt, filename) => {
            if (filename && filename.endsWith('mod.log')) return;
            scheduleReload(label);
          });
          watcher.on('error', () => {});
          watchers.push(watcher);
        } catch {
          // ignore
        }
      }
    };

    watchDir(getConfigDir(), 'config');
    watchDir(getThemesDir(), 'themes');
  }

  function registerPreload() {
    const preloadPath = path.join(__dirname, 'themePreload.js');
    if (!fs.existsSync(preloadPath)) {
      log(`preload missing: ${preloadPath}`);
      return;
    }
    const defaultSession = session.defaultSession;
    if (!defaultSession) {
      return;
    }
    try {
      if (typeof defaultSession.registerPreloadScript === 'function') {
        defaultSession.registerPreloadScript({
          id: 'agy-themes-preload',
          type: 'frame',
          filePath: preloadPath,
        });
        log(`registered preload via registerPreloadScript: ${preloadPath}`);
        return;
      }
    } catch (err) {
      log(`registerPreloadScript failed: ${err?.message || err}`);
    }

    try {
      const existing = typeof defaultSession.getPreloads === 'function' ? defaultSession.getPreloads() : [];
      if (!existing.includes(preloadPath)) {
        defaultSession.setPreloads([...existing, preloadPath]);
        log(`registered preload via setPreloads: ${preloadPath}`);
      }
    } catch (err) {
      log(`setPreloads failed: ${err?.message || err}`);
    }
  }

  function updateActiveGlass(patch) {
    const cfg = readConfig();
    const overrides = { ...(cfg.glassOverrides || {}) };
    if (cfg.activeTheme) {
      const cur = { ...(overrides[cfg.activeTheme] || {}) };
      if (typeof patch.windowOpacity === 'number') {
        cur.windowOpacity = Number(Math.max(0.8, Math.min(1, patch.windowOpacity)).toFixed(2));
      }
      if (typeof patch.surfaceAlpha === 'number') {
        cur.surfaceAlpha = Number(Math.max(0.35, Math.min(1, patch.surfaceAlpha)).toFixed(2));
      }
      if (typeof patch.blur === 'number') {
        cur.blur = Math.round(Math.max(0, Math.min(64, patch.blur)));
      }
      if (typeof patch.noise === 'number') {
        cur.noise = Number(Math.max(0, Math.min(0.2, patch.noise)).toFixed(3));
      }
      if (typeof patch.vignette === 'boolean') {
        cur.vignette = patch.vignette;
      }
      if (typeof patch.wallpaperPath === 'string') {
        cur.wallpaperPath = patch.wallpaperPath;
      }
      overrides[cfg.activeTheme] = cur;
    }
    writeConfig({ glassOverrides: overrides });
  }

  function registerIpc() {
    ipcMain.handle('agy-themes:get-state', () => buildState());

    ipcMain.handle('agy-themes:set-enabled', async (_event, enabled) => {
      writeConfig({ enabled: Boolean(enabled) });
      return syncAllWindows('ipc:set-enabled');
    });

    ipcMain.handle('agy-themes:set-theme', async (_event, themeId) => {
      if (!isValidSlug(themeId)) {
        throw new Error(`Invalid theme id: ${themeId}`);
      }
      writeConfig({ activeTheme: themeId, enabled: true });
      return syncAllWindows('ipc:set-theme');
    });

    ipcMain.handle('agy-themes:set-glass', async (_event, patch = {}) => {
      updateActiveGlass(patch);
      return syncAllWindows('ipc:set-glass');
    });

    ipcMain.handle('agy-themes:pick-wallpaper', async () => {
      if (!dialog || typeof dialog.showOpenDialog !== 'function') {
        return { canceled: true, state: buildState() };
      }
      const res = await dialog.showOpenDialog({
        title: 'Choose Background Image',
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp', 'avif'] }],
      });
      if (res.canceled || !res.filePaths || !res.filePaths[0]) {
        return { canceled: true, state: buildState() };
      }
      updateActiveGlass({ wallpaperPath: res.filePaths[0] });
      const state = await syncAllWindows('ipc:pick-wallpaper');
      return { canceled: false, path: res.filePaths[0], state };
    });

    ipcMain.handle('agy-themes:use-desktop-wallpaper', async () => {
      const detected = detectDesktopWallpaperPath();
      if (!detected) {
        return { found: false, state: buildState() };
      }
      updateActiveGlass({ wallpaperPath: detected });
      const state = await syncAllWindows('ipc:use-desktop-wallpaper');
      return { found: true, path: detected, state };
    });

    ipcMain.handle('agy-themes:reload', async () => {
      return syncAllWindows('ipc:reload');
    });

    ipcMain.handle('agy-themes:open-dir', async () => {
      ensureDirs();
      await shell.openPath(getThemesDir());
      return true;
    });

    ipcMain.handle('agy-themes:import-theme', async (_event, payload = {}) => {
      const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
      const rawCss = typeof payload.css === 'string' ? payload.css.trim() : '';
      if (!rawCss) {
        throw new Error('Paste CSS before saving.');
      }

      const toSlug = (str) =>
        String(str || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9_-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 60);

      const slug = isValidSlug(payload.slug) ? payload.slug : toSlug(rawName) || `custom-${Date.now().toString(36)}`;
      if (!isValidSlug(slug)) {
        throw new Error(`Invalid slug: ${slug}`);
      }

      const name = rawName || slug;
      const mode = payload.mode === 'light' ? 'light' : 'dark';
      const p = payload.preview || {};

      // Auto-extract preview colors from CSS if not explicitly provided
      const extractVar = (varName, fallback) => {
        const m = rawCss.match(new RegExp(`${varName}\\s*:\\s*([^;!\\n]+)`));
        return m ? m[1].trim() : fallback;
      };

      const meta = {
        name,
        author: typeof payload.author === 'string' && payload.author.trim() ? payload.author.trim() : 'Imported',
        version: '1.0.0',
        description:
          typeof payload.description === 'string' && payload.description.trim()
            ? payload.description.trim()
            : 'Custom imported theme',
        mode,
        windowOpacity: typeof payload.windowOpacity === 'number' ? payload.windowOpacity : 1,
        preview: {
          bg: p.bg || extractVar('--sidebar', extractVar('--background', mode === 'light' ? '#f5f6f8' : '#141618')),
          surface: p.surface || extractVar('--card', mode === 'light' ? '#ffffff' : '#1d2024'),
          border: p.border || extractVar('--border', '#2d3138'),
          accent: p.accent || extractVar('--primary', '#8ab4f8'),
          text: p.text || extractVar('--foreground', mode === 'light' ? '#1a1d21' : '#e6e8eb'),
        },
      };

      ensureDirs();
      const dir = path.join(getThemesDir(), slug);
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'theme.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');
      fs.writeFileSync(path.join(dir, 'theme.css'), rawCss + '\n', 'utf8');

      if (payload.activate !== false) {
        writeConfig({ activeTheme: slug, enabled: true });
      }
      const state = await syncAllWindows('ipc:import-theme');
      return { slug, name, state };
    });

    ipcMain.handle('agy-themes:delete-theme', async (_event, slug) => {
      if (!isValidSlug(slug)) {
        throw new Error(`Invalid theme id: ${slug}`);
      }
      const dir = path.join(getThemesDir(), slug);
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
      const cfg = readConfig();
      if (cfg.activeTheme === slug) {
        writeConfig({ enabled: false, activeTheme: '' });
      }
      return syncAllWindows('ipc:delete-theme');
    });
  }

  app.on('web-contents-created', (_event, wc) => {
    try {
      if (wc.getType && wc.getType() === 'webview') {
        return;
      }
    } catch {
      return;
    }

    const pushState = (evtName) => {
      if (wc.isDestroyed()) {
        return;
      }
      const url = wc.getURL();
      if (!isHubUrl(url)) {
        return;
      }
      if (!trackedContents.has(wc)) {
        trackedContents.add(wc);
        log(`tracking Hub webContents: ${url}`);
      }
      const state = buildState();
      applyWindowOpacity(state.windowOpacity);
      log(`pushState(${evtName}): enabled=${state.enabled} theme=${state.activeTheme} cssLen=${state.css.length}`);
      try {
        wc.send('agy-themes:state-changed', state);
      } catch {
        // ignore
      }
    };

    wc.on('dom-ready', () => pushState('dom-ready'));
    wc.on('did-finish-load', () => pushState('did-finish-load'));
    wc.once('destroyed', () => {
      trackedContents.delete(wc);
    });
  });

  app.whenReady().then(() => {
    registerPreload();
    registerIpc();
    startWatchers();
  });

  app.on('will-quit', () => {
    for (const w of watchers) {
      try {
        w.close();
      } catch {
        // ignore
      }
    }
    watchers = [];
  });
}

module.exports = {
  initAntigravityThemes,
  isHubUrl,
  buildState,
  detectDesktopWallpaperPath,
};
