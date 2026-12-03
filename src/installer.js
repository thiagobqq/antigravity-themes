'use strict';

const fs = require('fs');
const path = require('path');
const {
  getConfigDir,
  getThemesDir,
  getConfigPath,
  ensureDirs,
  readConfig,
  writeConfig,
  listThemes,
  isValidSlug,
  detectAntigravityResourcesDir,
} = require('./config');
const {
  LOADER_MARKER,
  readAsarPackageJson,
  buildLoaderPackageJson,
  buildLoaderIndexJs,
} = require('./runtime/loaderTemplate');

const REPO_ROOT = path.resolve(__dirname, '..');
const BUNDLED_THEMES_DIR = path.join(REPO_ROOT, 'themes');

function getRuntimeDir() {
  return path.join(getConfigDir(), 'runtime');
}

function copyRuntimeFiles() {
  const runtimeDir = getRuntimeDir();
  fs.mkdirSync(runtimeDir, { recursive: true });
  const files = [
    [path.join(REPO_ROOT, 'src', 'config.js'), path.join(runtimeDir, 'config.js')],
    [path.join(REPO_ROOT, 'src', 'runtime', 'mainHook.js'), path.join(runtimeDir, 'mainHook.js')],
    [path.join(REPO_ROOT, 'src', 'runtime', 'themePreload.js'), path.join(runtimeDir, 'themePreload.js')],
  ];
  for (const [src, dest] of files) {
    fs.copyFileSync(src, dest);
  }
  return runtimeDir;
}

function syncBundledThemes({ overwrite = false } = {}) {
  ensureDirs();
  const copied = [];
  if (!fs.existsSync(BUNDLED_THEMES_DIR)) {
    return copied;
  }
  const entries = fs.readdirSync(BUNDLED_THEMES_DIR, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || !isValidSlug(entry.name)) {
      continue;
    }
    const srcDir = path.join(BUNDLED_THEMES_DIR, entry.name);
    const destDir = path.join(getThemesDir(), entry.name);
    fs.mkdirSync(destDir, { recursive: true });
    for (const file of ['theme.json', 'theme.css']) {
      const srcFile = path.join(srcDir, file);
      const destFile = path.join(destDir, file);
      if (fs.existsSync(srcFile) && (overwrite || !fs.existsSync(destFile))) {
        fs.copyFileSync(srcFile, destFile);
      }
    }
    copied.push(entry.name);
  }
  return copied;
}

function resolveActiveAsarPath(resourcesDir) {
  const renamed = path.join(resourcesDir, '_app.asar');
  if (fs.existsSync(renamed)) {
    return renamed;
  }
  return path.join(resourcesDir, 'app.asar');
}

function isLoaderInstalled(resourcesDir) {
  if (!resourcesDir) return false;
  const pkgPath = path.join(resourcesDir, 'app', 'package.json');
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return Boolean(pkg && pkg[LOADER_MARKER] && fs.existsSync(path.join(resourcesDir, '_app.asar')));
  } catch {
    return false;
  }
}

function installMod({ appDir, overwriteThemes = false } = {}) {
  const resourcesDir = detectAntigravityResourcesDir(appDir);
  if (!resourcesDir) {
    throw new Error(
      'Antigravity installation not found. Pass --app-dir <path> (e.g. ~/.local/opt/Antigravity-x64).'
    );
  }

  const stockAsarPath = path.join(resourcesDir, 'app.asar');
  const renamedAsarPath = path.join(resourcesDir, '_app.asar');
  const stockUnpackedPath = path.join(resourcesDir, 'app.asar.unpacked');
  const renamedUnpackedPath = path.join(resourcesDir, '_app.asar.unpacked');
  const loaderDir = path.join(resourcesDir, 'app');

  if (fs.existsSync(loaderDir)) {
    const pkgPath = path.join(loaderDir, 'package.json');
    let ownedByMod = false;
    try {
      ownedByMod = Boolean(JSON.parse(fs.readFileSync(pkgPath, 'utf8'))?.[LOADER_MARKER]);
    } catch {
      ownedByMod = false;
    }
    if (!ownedByMod) {
      throw new Error(
        `Directory ${loaderDir} already exists and was not created by antigravity-themes. Remove or rename it first.`
      );
    }
  }

  ensureDirs();
  const runtimeDir = copyRuntimeFiles();
  const syncedThemes = syncBundledThemes({ overwrite: overwriteThemes });

  if (!fs.existsSync(getConfigPath())) {
    writeConfig({ enabled: true, activeTheme: 'empryo-obsidian' });
  }

  // Electron loads app.asar before app/, so rename app.asar -> _app.asar (zero bytes modified)
  if (fs.existsSync(stockAsarPath) && !fs.existsSync(renamedAsarPath)) {
    try {
      fs.renameSync(stockAsarPath, renamedAsarPath);
    } catch (err) {
      if (err && (err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES')) {
        throw new Error(
          `Could not rename ${stockAsarPath} (${err.code}). Close Antigravity completely and try again.`
        );
      }
      throw err;
    }
  }
  if (fs.existsSync(stockUnpackedPath) && !fs.existsSync(renamedUnpackedPath)) {
    try {
      // Windows junctions require an absolute target path; POSIX symlinks can stay relative.
      const linkTarget = process.platform === 'win32' ? path.resolve(stockUnpackedPath) : 'app.asar.unpacked';
      fs.symlinkSync(linkTarget, renamedUnpackedPath, 'junction');
    } catch {
      // ignore if symlink/junction creation fails on restricted filesystems
    }
  }

  const asarPkg = readAsarPackageJson(resolveActiveAsarPath(resourcesDir));
  fs.mkdirSync(loaderDir, { recursive: true });
  fs.writeFileSync(
    path.join(loaderDir, 'package.json'),
    JSON.stringify(buildLoaderPackageJson(asarPkg), null, 2) + '\n',
    'utf8'
  );
  fs.writeFileSync(path.join(loaderDir, 'index.js'), buildLoaderIndexJs(runtimeDir), 'utf8');

  return {
    resourcesDir,
    loaderDir,
    runtimeDir,
    syncedThemes,
    appVersion: asarPkg?.version || 'unknown',
  };
}

function uninstallMod({ appDir } = {}) {
  const resourcesDir = detectAntigravityResourcesDir(appDir);
  if (!resourcesDir) {
    throw new Error('Antigravity installation not found. Pass --app-dir <path>.');
  }
  const loaderDir = path.join(resourcesDir, 'app');
  const stockAsarPath = path.join(resourcesDir, 'app.asar');
  const renamedAsarPath = path.join(resourcesDir, '_app.asar');
  const renamedUnpackedPath = path.join(resourcesDir, '_app.asar.unpacked');

  if (!fs.existsSync(loaderDir) && !fs.existsSync(renamedAsarPath)) {
    return { resourcesDir, removed: false };
  }
  if (fs.existsSync(loaderDir)) {
    let ownedByMod = false;
    try {
      ownedByMod = Boolean(
        JSON.parse(fs.readFileSync(path.join(loaderDir, 'package.json'), 'utf8'))?.[LOADER_MARKER]
      );
    } catch {
      ownedByMod = false;
    }
    if (!ownedByMod) {
      throw new Error(
        `Directory ${loaderDir} does not belong to antigravity-themes. Aborting to avoid deleting unknown files.`
      );
    }
    fs.rmSync(loaderDir, { recursive: true, force: true });
  }
  if (fs.existsSync(renamedAsarPath) && !fs.existsSync(stockAsarPath)) {
    try {
      fs.renameSync(renamedAsarPath, stockAsarPath);
    } catch (err) {
      if (err && (err.code === 'EBUSY' || err.code === 'EPERM' || err.code === 'EACCES')) {
        throw new Error(
          `Could not restore ${stockAsarPath} (${err.code}). Close Antigravity completely and try again.`
        );
      }
      throw err;
    }
  }
  try {
    const stat = fs.lstatSync(renamedUnpackedPath);
    if (stat.isSymbolicLink()) {
      fs.unlinkSync(renamedUnpackedPath);
    }
  } catch {
    // ignore if absent
  }
  return { resourcesDir, removed: true };
}

function getInstallStatus({ appDir } = {}) {
  const resourcesDir = detectAntigravityResourcesDir(appDir);
  const installed = isLoaderInstalled(resourcesDir);
  let appVersion = null;
  if (resourcesDir) {
    try {
      appVersion = readAsarPackageJson(resolveActiveAsarPath(resourcesDir))?.version || null;
    } catch {
      appVersion = null;
    }
  }
  return {
    resourcesDir,
    installed,
    appVersion,
    configDir: getConfigDir(),
    themesDir: getThemesDir(),
    runtimeDir: getRuntimeDir(),
    config: readConfig(),
    themes: listThemes(),
  };
}

function scaffoldTheme(slug, displayName) {
  if (!isValidSlug(slug)) {
    throw new Error(`Invalid theme slug "${slug}". Use only letters, numbers, "-" or "_".`);
  }
  ensureDirs();
  const dir = path.join(getThemesDir(), slug);
  if (fs.existsSync(dir)) {
    throw new Error(`Theme "${slug}" already exists at ${dir}`);
  }
  fs.mkdirSync(dir, { recursive: true });
  const name = displayName || slug;
  const meta = {
    name,
    author: 'Custom',
    version: '1.0.0',
    description: 'Custom theme for Antigravity 2.0',
    mode: 'dark',
    preview: {
      bg: '#141618',
      surface: '#1b1e22',
      border: '#2a2e35',
      accent: '#8ab4f8',
      text: '#e6e8eb',
    },
  };
  const css = `/* ${name} — Antigravity 2.0 Custom Theme
 * Tip: open Themes (Alt+Shift+T) and click "Copy Vars" to inspect live CSS variables.
 * Save this file to apply immediately via hot-reload.
 */

:root,
:root.dark,
html,
body,
body[data-agy-theme],
body[data-agy-theme].dark,
body[data-agy-theme] .agy-inset-shell {
  --shell: #121416 !important;
  --background: #141618 !important;
  --content: #17191c !important;
  --sidebar: #121416 !important;
  --card: #1b1e22 !important;
  --popover: #1c1f24 !important;
  --secondary: #22262c !important;
  --muted: #1e2126 !important;

  --foreground: #e6e8eb !important;
  --secondary-foreground: #c4c9d1 !important;
  --muted-foreground: #858d98 !important;
  --placeholder: #626a75 !important;

  --border: rgba(255, 255, 255, 0.08) !important;
  --card-border: rgba(255, 255, 255, 0.09) !important;
  --primary: #8ab4f8 !important;
  --primary-foreground: #0f1114 !important;
}
`;
  fs.writeFileSync(path.join(dir, 'theme.json'), JSON.stringify(meta, null, 2) + '\n', 'utf8');
  fs.writeFileSync(path.join(dir, 'theme.css'), css, 'utf8');
  return { slug, dir };
}

module.exports = {
  getRuntimeDir,
  copyRuntimeFiles,
  syncBundledThemes,
  isLoaderInstalled,
  installMod,
  uninstallMod,
  getInstallStatus,
  scaffoldTheme,
};
