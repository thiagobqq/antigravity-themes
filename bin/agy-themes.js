#!/usr/bin/env node
'use strict';

const {
  readConfig,
  writeConfig,
  listThemes,
  isValidSlug,
} = require('../src/config');
const {
  installMod,
  uninstallMod,
  getInstallStatus,
  syncBundledThemes,
  scaffoldTheme,
} = require('../src/installer');

function parseArgs(argv) {
  const args = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--app-dir' && argv[i + 1]) {
      flags.appDir = argv[++i];
    } else if (token.startsWith('--app-dir=')) {
      flags.appDir = token.slice('--app-dir='.length);
    } else if (token === '--force' || token === '--overwrite') {
      flags.force = true;
    } else if (token === '--name' && argv[i + 1]) {
      flags.name = argv[++i];
    } else if (token === '-h' || token === '--help') {
      flags.help = true;
    } else {
      args.push(token);
    }
  }
  return { cmd: args[0] || 'help', rest: args.slice(1), flags };
}

function printHelp() {
  console.log(`
antigravity-themes — Custom theme mod for Google Antigravity 2.0 Desktop

Usage:
  agy-themes install [--app-dir <dir>] [--overwrite]  Install loader (non-destructive) and bundled themes
  agy-themes uninstall [--app-dir <dir>]              Remove loader and restore stock Antigravity
  agy-themes status [--app-dir <dir>]                 Show installation status and active theme
  agy-themes enable                                   Enable custom themes (hot-reload)
  agy-themes disable                                  Disable custom themes (hot-reload)
  agy-themes list                                     List all installed themes
  agy-themes use <slug>                               Switch to and enable the given theme (hot-reload)
  agy-themes new <slug> [--name "Name"]               Scaffold a new custom theme from template
  agy-themes sync [--overwrite]                       Copy/update bundled themes into user themes dir

In-app shortcut: Alt+Shift+T (or click "Themes" in the left sidebar)
`);
}

function main() {
  const { cmd, rest, flags } = parseArgs(process.argv.slice(2));
  if (flags.help || cmd === 'help') {
    printHelp();
    return;
  }

  switch (cmd) {
    case 'install': {
      const res = installMod({ appDir: flags.appDir, overwriteThemes: Boolean(flags.force) });
      console.log(`✓ Mod installed at: ${res.loaderDir}`);
      console.log(`  Antigravity: v${res.appVersion} (app.asar untouched)`);
      console.log(`  Runtime:     ${res.runtimeDir}`);
      console.log(`  Themes:      ${res.syncedThemes.join(', ') || '(none)'}`);
      console.log('\nRestart Antigravity once to load the mod.');
      console.log('After that, use "Themes" in the sidebar, Alt+Shift+T, or this CLI for live hot-reload.');
      break;
    }

    case 'uninstall': {
      const res = uninstallMod({ appDir: flags.appDir });
      if (res.removed) {
        console.log(`✓ Mod removed from ${res.resourcesDir}/app. Stock Antigravity restored.`);
      } else {
        console.log(`Mod is not installed in ${res.resourcesDir}.`);
      }
      break;
    }

    case 'status': {
      const st = getInstallStatus({ appDir: flags.appDir });
      console.log('Antigravity Themes — Status');
      console.log(`  Install dir: ${st.resourcesDir || 'not found'}`);
      console.log(`  App version: ${st.appVersion || 'unknown'}`);
      console.log(`  Mod:         ${st.installed ? 'INSTALLED' : 'NOT INSTALLED'}`);
      console.log(`  State:       ${st.config.enabled ? 'ENABLED' : 'DISABLED'}`);
      console.log(`  Active:      ${st.config.activeTheme || '(none)'}`);
      console.log(`  Themes dir:  ${st.themesDir}`);
      console.log(`  Themes (${st.themes.length}):  ${st.themes.map((t) => t.id).join(', ') || '(none)'}`);
      break;
    }

    case 'enable': {
      const next = writeConfig({ enabled: true });
      console.log(`✓ Themes ENABLED (active: ${next.activeTheme}).`);
      break;
    }

    case 'disable': {
      writeConfig({ enabled: false });
      console.log('✓ Themes DISABLED (stock UI restored via hot-reload).');
      break;
    }

    case 'list': {
      const cfg = readConfig();
      const themes = listThemes();
      if (themes.length === 0) {
        console.log('No themes found. Run "agy-themes sync" or "agy-themes new <slug>".');
        return;
      }
      for (const t of themes) {
        const mark = cfg.enabled && cfg.activeTheme === t.id ? '*' : ' ';
        console.log(` ${mark} ${t.id.padEnd(20)} ${t.name} [${t.mode}]${t.description ? ' — ' + t.description : ''}`);
      }
      break;
    }

    case 'use': {
      const slug = rest[0];
      if (!slug || !isValidSlug(slug)) {
        console.error('Error: provide a valid theme slug. Example: agy-themes use empryo-obsidian');
        process.exit(1);
      }
      const themes = listThemes();
      const found = themes.find((t) => t.id === slug);
      if (!found) {
        console.error(`Error: theme "${slug}" not found. Run "agy-themes list" to see available themes.`);
        process.exit(1);
      }
      writeConfig({ activeTheme: slug, enabled: true });
      console.log(`✓ Active theme set to "${found.name}" (${slug}).`);
      break;
    }

    case 'new': {
      const slug = rest[0];
      if (!slug) {
        console.error('Error: provide a theme slug. Example: agy-themes new my-theme');
        process.exit(1);
      }
      const created = scaffoldTheme(slug, flags.name);
      console.log(`✓ Created new theme at: ${created.dir}`);
      console.log(`  Edit theme.css and run: agy-themes use ${created.slug}`);
      break;
    }

    case 'sync': {
      const synced = syncBundledThemes({ overwrite: Boolean(flags.force) });
      console.log(`✓ Synced themes: ${synced.join(', ') || '(none)'}`);
      break;
    }

    default:
      console.error(`Unknown command: "${cmd}"`);
      printHelp();
      process.exit(1);
  }
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
