'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { EventEmitter } = require('node:events');

function createMinimalAsar(destPath, pkgObj) {
  const pkgBytes = Buffer.from(JSON.stringify(pkgObj), 'utf8');
  const headerObj = {
    files: {
      'package.json': {
        size: pkgBytes.length,
        offset: '0',
      },
    },
  };
  const headerBytes = Buffer.from(JSON.stringify(headerObj), 'utf8');
  // Chromium Pickle framing for ASAR:
  // [0..4]: 4 (size of header_size pickle payload)
  // [4..8]: header_size_field = 4 + 4 + paddedHeaderLen
  // [8..12]: 4 + paddedHeaderLen
  // [12..16]: headerBytes.length
  const paddedLen = Math.ceil(headerBytes.length / 4) * 4;
  const headerPad = Buffer.alloc(paddedLen - headerBytes.length);
  const pre = Buffer.alloc(16);
  pre.writeUInt32LE(4, 0);
  pre.writeUInt32LE(8 + paddedLen, 4);
  pre.writeUInt32LE(4 + paddedLen, 8);
  pre.writeUInt32LE(headerBytes.length, 12);

  fs.writeFileSync(destPath, Buffer.concat([pre, headerBytes, headerPad, pkgBytes]));
}

function makeTempEnv() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'agy-themes-test-'));
  const configDir = path.join(root, 'config');
  const appDir = path.join(root, 'Antigravity-x64');
  const resourcesDir = path.join(appDir, 'resources');
  fs.mkdirSync(resourcesDir, { recursive: true });
  createMinimalAsar(path.join(resourcesDir, 'app.asar'), {
    name: 'antigravity',
    productName: 'Antigravity',
    version: '2.35.0',
    main: 'dist/main.js',
  });
  return { root, configDir, appDir, resourcesDir };
}

test('installMod, status, safety guard, and uninstallMod work cleanly', () => {
  const env = makeTempEnv();
  const prevEnv = process.env.AGY_THEMES_DIR;
  process.env.AGY_THEMES_DIR = env.configDir;
  try {
    const { installMod, uninstallMod, getInstallStatus, isLoaderInstalled } = require('../src/installer');
    const asarBefore = fs.readFileSync(path.join(env.resourcesDir, 'app.asar'));

    const res = installMod({ appDir: env.appDir });
    assert.equal(res.appVersion, '2.35.0');
    assert.equal(isLoaderInstalled(env.resourcesDir), true);
    assert.ok(fs.existsSync(path.join(env.resourcesDir, 'app', 'package.json')));
    assert.ok(fs.existsSync(path.join(env.resourcesDir, 'app', 'index.js')));
    assert.ok(fs.existsSync(path.join(env.configDir, 'runtime', 'mainHook.js')));
    assert.ok(fs.existsSync(path.join(env.configDir, 'runtime', 'themePreload.js')));
    assert.ok(fs.existsSync(path.join(env.configDir, 'themes', 'empryo-obsidian', 'theme.css')));

    // Verify app.asar was renamed to _app.asar with zero byte modifications
    assert.equal(fs.existsSync(path.join(env.resourcesDir, 'app.asar')), false);
    const asarAfter = fs.readFileSync(path.join(env.resourcesDir, '_app.asar'));
    assert.deepEqual(asarAfter, asarBefore);

    const status = getInstallStatus({ appDir: env.appDir });
    assert.equal(status.installed, true);
    assert.equal(status.config.enabled, true);
    assert.equal(status.config.activeTheme, 'empryo-obsidian');
    assert.ok(status.themes.length >= 2);

    const un = uninstallMod({ appDir: env.appDir });
    assert.equal(un.removed, true);
    assert.equal(fs.existsSync(path.join(env.resourcesDir, 'app')), false);
    assert.equal(fs.existsSync(path.join(env.resourcesDir, '_app.asar')), false);
    assert.deepEqual(fs.readFileSync(path.join(env.resourcesDir, 'app.asar')), asarBefore);

    // Safety guard: refuse to clobber unknown resources/app folder
    fs.mkdirSync(path.join(env.resourcesDir, 'app'), { recursive: true });
    fs.writeFileSync(path.join(env.resourcesDir, 'app', 'package.json'), '{"name":"other"}');
    assert.throws(() => installMod({ appDir: env.appDir }), /was not created by antigravity-themes/);
    assert.throws(() => uninstallMod({ appDir: env.appDir }), /does not belong to antigravity-themes/);
  } finally {
    if (prevEnv === undefined) delete process.env.AGY_THEMES_DIR;
    else process.env.AGY_THEMES_DIR = prevEnv;
    fs.rmSync(env.root, { recursive: true, force: true });
  }
});

test('mainHook injects CSS only into Hub WebContents and toggles via IPC', async () => {
  const env = makeTempEnv();
  const prevEnv = process.env.AGY_THEMES_DIR;
  process.env.AGY_THEMES_DIR = env.configDir;
  try {
    const { syncBundledThemes } = require('../src/installer');
    syncBundledThemes({ overwrite: true });

    const { initAntigravityThemes } = require('../src/runtime/mainHook');

    const app = new EventEmitter();
    let readyResolve;
    app.whenReady = () => new Promise((r) => { readyResolve = r; });

    const handlers = new Map();
    const ipcMain = {
      handle(channel, fn) {
        handlers.set(channel, fn);
      },
    };

    const registeredPreloads = [];
    const session = {
      defaultSession: {
        registerPreloadScript(opts) {
          registeredPreloads.push(opts);
        },
      },
    };
    const shell = { openPath: async () => '' };

    initAntigravityThemes({ app, ipcMain, session, shell });
    readyResolve();
    await new Promise((r) => setImmediate(r));

    assert.equal(registeredPreloads.length, 1);
    assert.ok(registeredPreloads[0].filePath.endsWith('themePreload.js'));

    // Mock Hub WebContents
    const hubWc = new EventEmitter();
    hubWc.getType = () => 'browserView';
    hubWc.getURL = () => 'https://127.0.0.1:45678/';
    hubWc.isDestroyed = () => false;
    hubWc.sent = [];
    hubWc.send = (ch, payload) => {
      hubWc.sent.push({ ch, payload });
    };

    // Mock external <webview> — must be ignored
    const webviewWc = new EventEmitter();
    webviewWc.getType = () => 'webview';
    webviewWc.getURL = () => 'https://example.com/';
    webviewWc.isDestroyed = () => false;
    webviewWc.send = () => {
      throw new Error('Should never send theme state to webview!');
    };

    app.emit('web-contents-created', {}, webviewWc);
    webviewWc.emit('dom-ready');

    app.emit('web-contents-created', {}, hubWc);
    hubWc.emit('dom-ready');
    hubWc.emit('did-finish-load');
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(hubWc.sent.length, 2);
    assert.match(hubWc.sent[1].payload.css, /Empryo Obsidian/);

    // Disable via IPC -> pushes empty css string so renderer removes <style> atomically
    const disabledState = await handlers.get('agy-themes:set-enabled')({}, false);
    assert.equal(disabledState.enabled, false);
    assert.equal(disabledState.css, '');
    assert.equal(hubWc.sent[hubWc.sent.length - 1].payload.css, '');

    // Switch to dracula via IPC -> pushes full dracula css with zero remnants
    const draculaState = await handlers.get('agy-themes:set-theme')({}, 'dracula');
    assert.equal(draculaState.enabled, true);
    assert.equal(draculaState.activeTheme, 'dracula');
    assert.match(draculaState.css, /Dracula/);
    assert.doesNotMatch(draculaState.css, /Empryo Obsidian/);

    // Import pasted theme via IPC -> creates, activates, and auto-extracts preview
    const imported = await handlers.get('agy-themes:import-theme')({}, {
      name: 'Pasted Nord',
      mode: 'dark',
      css: ':root { --background: #2e3440 !important; --primary: #88c0d0 !important; }',
      activate: true,
    });
    assert.equal(imported.slug, 'pasted-nord');
    assert.equal(imported.state.activeTheme, 'pasted-nord');
    assert.match(imported.state.css, /#2e3440/);

    // Delete imported theme via IPC -> cleanly removed
    const afterDel = await handlers.get('agy-themes:delete-theme')({}, 'pasted-nord');
    assert.equal(afterDel.themes.some((t) => t.id === 'pasted-nord'), false);

    // Clean up watchers
    app.emit('will-quit');
  } finally {
    if (prevEnv === undefined) delete process.env.AGY_THEMES_DIR;
    else process.env.AGY_THEMES_DIR = prevEnv;
    fs.rmSync(env.root, { recursive: true, force: true });
  }
});

test('CLI commands enable, disable, new, list, use, install, uninstall', () => {
  const env = makeTempEnv();
  const cli = path.resolve(__dirname, '..', 'bin', 'agy-themes.js');
  const run = (args) =>
    execFileSync(process.execPath, [cli, ...args], {
      env: { ...process.env, AGY_THEMES_DIR: env.configDir },
      encoding: 'utf8',
    });

  try {
    const outInstall = run(['install', '--app-dir', env.appDir]);
    assert.match(outInstall, /Mod installed/);

    const outList = run(['list']);
    assert.match(outList, /empryo-obsidian/);

    const outDisable = run(['disable']);
    assert.match(outDisable, /DISABLED/);

    const outEnable = run(['enable']);
    assert.match(outEnable, /ENABLED/);

    const outNew = run(['new', 'midnight-slate', '--name', 'Midnight Slate']);
    assert.match(outNew, /Created new theme/);

    const outUse = run(['use', 'midnight-slate']);
    assert.match(outUse, /Midnight Slate/);

    const outStatus = run(['status', '--app-dir', env.appDir]);
    assert.match(outStatus, /INSTALLED/);
    assert.match(outStatus, /midnight-slate/);

    const outUninstall = run(['uninstall', '--app-dir', env.appDir]);
    assert.match(outUninstall, /Mod removed/);
  } finally {
    fs.rmSync(env.root, { recursive: true, force: true });
  }
});
