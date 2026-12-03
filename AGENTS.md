# AGENTS.md — Antigravity Themes

Guidance for AI coding agents working in or using `antigravity-themes`.

## What This Project Is

A zero-dependency, non-destructive theme mod for **Google Antigravity 2.0 Desktop**:
- Renames `<Antigravity>/resources/app.asar` to `_app.asar` (untouched) and installs a lightweight wrapper in `resources/app/`.
- Injects active theme CSS atomically into Antigravity Hub `WebContents` (`https://127.0.0.1:...`) via a single `<style id="agy-themes-active-css">` element (zero leftover rules on switch or disable).
- Supports Dark Frosted Glassmorphism + Acrylic Blur, Film Grain, Vignette, custom/desktop wallpaper backdrop, and live window opacity.
- Watches `~/.config/antigravity-themes/` for live hot-reload (no restart required after initial install).
- Exposes a CLI (`agy-themes`), a native sidebar **Themes** button + Shadow DOM modal (`Alt+Shift+T`) with CSS/JSON paste import, and an Agent Skill (`.agents/skills/antigravity-themes/SKILL.md`).

## Key Paths

- `src/config.js` — Config/theme directory discovery and JSON/CSS IO (`AGY_THEMES_DIR` env var overrides `~/.config/antigravity-themes`).
- `src/installer.js` — Non-destructive `install`, `uninstall`, `status`, `sync`, `scaffoldTheme`.
- `src/runtime/mainHook.js` — Electron main-process hook, IPC handlers, wallpaper loader, `fs.watch` hot-reload.
- `src/runtime/themePreload.js` — Preload `contextBridge` (`window.__agyThemes`), Acrylic backdrop layer, native sidebar button, and Shadow DOM modal UI.
- `src/runtime/loaderTemplate.js` — Generates `resources/app/package.json` and `resources/app/index.js`.
- `bin/agy-themes.js` — CLI entrypoint.
- `themes/<slug>/` — Bundled themes (`theme.json` + `theme.css`).
- `.agents/skills/antigravity-themes/SKILL.md` — Full agent skill + CSS token catalog in `references/css-tokens.md`.

## Rules for Creating Themes

1. Always read `.agents/skills/antigravity-themes/references/css-tokens.md` so every semantic CSS variable (`body[data-agy-theme]`, `--shell`, `--background`, `--sidebar`, `--card`, `--onyx-*`, `--glass*`, `--sw-*`, `--chart-1..6`) is defined.
2. Valid slug regex: `^[a-z0-9][a-z0-9_-]{0,63}$`.
3. Every theme folder MUST contain `theme.json` (with `name`, `mode`, `description`, `preview: { bg, surface, border, accent, text }`) and `theme.css`.
4. Always use `!important` on custom property overrides and target `body[data-agy-theme]` + `.agy-inset-shell` (not just `:root`). Never break layout with global `display`, `position`, `width`, `height`, or `font-size` rules on generic elements.
5. Maintain WCAG AA contrast (>= 4.5:1) between `--foreground` and `--background`/`--card`, and between `--primary-foreground` and `--primary`.
6. After creating a theme in `themes/<slug>/`, sync and activate with `agy-themes sync --overwrite && agy-themes use <slug>`.

## Verification

Run `npm test` after any code change.
