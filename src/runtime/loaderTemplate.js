'use strict';

const fs = require('fs');
const path = require('path');

const LOADER_MARKER = 'antigravity-themes-mod';

/**
 * Reads productName / name / version from app.asar's package.json header
 * without requiring the `asar` npm package.
 */
function readAsarPackageJson(asarPath) {
  const fd = fs.openSync(asarPath, 'r');
  try {
    const pre = Buffer.alloc(16);
    fs.readSync(fd, pre, 0, 16, 0);
    const headerSizeField = pre.readUInt32LE(4);
    const headerLen = pre.readUInt32LE(12);
    const baseOffset = 8 + headerSizeField;

    const headerBuf = Buffer.alloc(headerLen);
    fs.readSync(fd, headerBuf, 0, headerLen, 16);
    const header = JSON.parse(headerBuf.toString('utf8'));
    const pkgNode = header?.files?.['package.json'];
    if (!pkgNode) {
      return null;
    }
    const offset = baseOffset + Number(pkgNode.offset);
    const size = Number(pkgNode.size);
    const pkgBuf = Buffer.alloc(size);
    fs.readSync(fd, pkgBuf, 0, size, offset);
    return JSON.parse(pkgBuf.toString('utf8'));
  } finally {
    fs.closeSync(fd);
  }
}

function buildLoaderPackageJson(asarPkg) {
  return {
    name: asarPkg?.name || 'antigravity',
    productName: asarPkg?.productName || 'Antigravity',
    version: asarPkg?.version || '2.0.0',
    description: 'Antigravity Themes Mod Loader (non-destructive app.asar wrapper)',
    main: 'index.js',
    [LOADER_MARKER]: true,
  };
}

function buildLoaderIndexJs(runtimeDir) {
  const escapedRuntime = JSON.stringify(runtimeDir);
  return `'use strict';
// Managed by antigravity-themes (${LOADER_MARKER})
// Non-destructive wrapper: delegates straight to ../_app.asar/dist/main.js.
const path = require('path');
const fs = require('fs');
const electron = require('electron');

const ORIGINAL_ASAR = path.join(process.resourcesPath, '_app.asar');
const FALLBACK_ASAR = path.join(process.resourcesPath, 'app.asar');
const ASAR_PATH = fs.existsSync(ORIGINAL_ASAR) ? ORIGINAL_ASAR : FALLBACK_ASAR;
const RUNTIME_DIR = ${escapedRuntime};

// Preserve stock app.getAppPath() so internal relative lookups stay identical to app.asar
try {
  const origGetAppPath = electron.app.getAppPath.bind(electron.app);
  electron.app.getAppPath = function patchedGetAppPath() {
    return fs.existsSync(ASAR_PATH) ? ASAR_PATH : origGetAppPath();
  };
} catch (err) {
  console.error('[agy-themes] Failed to wrap app.getAppPath:', err);
}

// Boot the theme engine (wrapped in try/catch so Antigravity always starts even if a file is missing)
try {
  const hookPath = path.join(RUNTIME_DIR, 'mainHook.js');
  if (fs.existsSync(hookPath)) {
    const { initAntigravityThemes } = require(hookPath);
    initAntigravityThemes(electron);
  }
} catch (err) {
  console.error('[agy-themes] Failed to initialize theme mod:', err);
}

// Hand off to stock Antigravity main process
require(path.join(ASAR_PATH, 'dist', 'main.js'));
`;
}

module.exports = {
  LOADER_MARKER,
  readAsarPackageJson,
  buildLoaderPackageJson,
  buildLoaderIndexJs,
};
