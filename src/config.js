'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const DEFAULT_CONFIG = {
  enabled: true,
  activeTheme: 'empryo-obsidian',
  shortcut: 'Alt+Shift+T',
  glassOverrides: {},
};

function getConfigDir() {
  if (process.env.AGY_THEMES_DIR) {
    return path.resolve(process.env.AGY_THEMES_DIR);
  }
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    return path.join(appData, 'antigravity-themes');
  }
  const xdg = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  return path.join(xdg, 'antigravity-themes');
}

function getThemesDir() {
  return path.join(getConfigDir(), 'themes');
}

function getConfigPath() {
  return path.join(getConfigDir(), 'config.json');
}

function ensureDirs() {
  fs.mkdirSync(getConfigDir(), { recursive: true });
  fs.mkdirSync(getThemesDir(), { recursive: true });
}

function readConfig() {
  const cfgPath = getConfigPath();
  try {
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_CONFIG, ...parsed };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function writeConfig(update) {
  ensureDirs();
  const next = { ...readConfig(), ...update };
  const cfgPath = getConfigPath();
  const tmpPath = `${cfgPath}.tmp.${process.pid}`;
  fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpPath, cfgPath);
  return next;
}

function isValidSlug(slug) {
  return typeof slug === 'string' && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(slug);
}

function listThemes() {
  const dir = getThemesDir();
  if (!fs.existsSync(dir)) {
    return [];
  }
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const themes = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || !isValidSlug(entry.name)) {
      continue;
    }
    const themeDir = path.join(dir, entry.name);
    const cssPath = path.join(themeDir, 'theme.css');
    if (!fs.existsSync(cssPath)) {
      continue;
    }
    let meta = {};
    const metaPath = path.join(themeDir, 'theme.json');
    try {
      meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    } catch {
      meta = {};
    }
    themes.push({
      id: entry.name,
      name: typeof meta.name === 'string' && meta.name.trim() ? meta.name.trim() : entry.name,
      author: typeof meta.author === 'string' ? meta.author : 'Custom',
      version: typeof meta.version === 'string' ? meta.version : '1.0.0',
      description: typeof meta.description === 'string' ? meta.description : '',
      mode: meta.mode === 'light' ? 'light' : 'dark',
      windowOpacity:
        typeof meta.windowOpacity === 'number' && meta.windowOpacity >= 0.4 && meta.windowOpacity <= 1
          ? meta.windowOpacity
          : 1,
      glass: {
        surfaceAlpha:
          typeof meta.glass?.surfaceAlpha === 'number' && meta.glass.surfaceAlpha >= 0.35 && meta.glass.surfaceAlpha <= 1
            ? meta.glass.surfaceAlpha
            : 1,
        blur:
          typeof meta.glass?.blur === 'number' && meta.glass.blur >= 0 && meta.glass.blur <= 64
            ? meta.glass.blur
            : 0,
        noise:
          typeof meta.glass?.noise === 'number' && meta.glass.noise >= 0 && meta.glass.noise <= 0.2
            ? meta.glass.noise
            : 0,
        vignette: Boolean(meta.glass?.vignette),
        wallpaperPath: typeof meta.glass?.wallpaperPath === 'string' ? meta.glass.wallpaperPath : '',
      },
      preview: {
        bg: meta.preview?.bg || '#141618',
        surface: meta.preview?.surface || '#1b1e22',
        border: meta.preview?.border || '#2a2e34',
        accent: meta.preview?.accent || '#8ab4f8',
        text: meta.preview?.text || '#e6e8eb',
      },
      cssPath,
      metaPath,
    });
  }
  themes.sort((a, b) => a.name.localeCompare(b.name));
  return themes;
}

function readThemeCss(slug) {
  if (!isValidSlug(slug)) {
    return null;
  }
  const cssPath = path.join(getThemesDir(), slug, 'theme.css');
  try {
    return fs.readFileSync(cssPath, 'utf8');
  } catch {
    return null;
  }
}

function detectAntigravityResourcesDir(explicitAppDir) {
  const candidates = [];

  if (explicitAppDir) {
    const resolved = path.resolve(explicitAppDir);
    candidates.push(resolved);
    candidates.push(path.join(resolved, 'resources'));
    candidates.push(path.join(resolved, 'Contents', 'Resources'));
  }

  if (process.platform === 'linux') {
    const home = os.homedir();
    // Parse .desktop file if present
    const desktopFiles = [
      path.join(home, '.local', 'share', 'applications', 'antigravity.desktop'),
      '/usr/share/applications/antigravity.desktop',
    ];
    for (const df of desktopFiles) {
      try {
        const content = fs.readFileSync(df, 'utf8');
        const match = content.match(/^Exec=(.+)$/m);
        if (match) {
          const execToken = match[1].trim().replace(/^["']/, '').split(/["']?\s+/)[0];
          const execDir = path.dirname(execToken);
          candidates.push(path.join(execDir, 'resources'));
        }
      } catch {
        // ignore missing desktop entry
      }
    }
    candidates.push(
      path.join(home, '.local', 'opt', 'Antigravity-x64', 'resources'),
      path.join(home, '.local', 'opt', 'Antigravity', 'resources'),
      '/opt/Antigravity/resources',
      '/usr/share/antigravity/resources',
      '/usr/lib/antigravity/resources'
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Antigravity.app/Contents/Resources',
      path.join(os.homedir(), 'Applications', 'Antigravity.app', 'Contents', 'Resources')
    );
  } else if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    candidates.push(path.join(localAppData, 'Programs', 'Antigravity', 'resources'));
  }

  for (const dir of candidates) {
    if (
      dir &&
      (fs.existsSync(path.join(dir, 'app.asar')) || fs.existsSync(path.join(dir, '_app.asar')))
    ) {
      return dir;
    }
  }
  return null;
}

module.exports = {
  DEFAULT_CONFIG,
  getConfigDir,
  getThemesDir,
  getConfigPath,
  ensureDirs,
  readConfig,
  writeConfig,
  isValidSlug,
  listThemes,
  readThemeCss,
  detectAntigravityResourcesDir,
};
