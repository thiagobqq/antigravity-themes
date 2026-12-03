---
name: antigravity-themes
description: >-
  Create, edit, activate, disable, and manage custom UI themes for Google
  Antigravity 2.0 Desktop using the antigravity-themes mod (CLI, hot-reload CSS,
  theme.json schema, and Antigravity semantic CSS tokens). Use whenever the user
  asks to create a new Antigravity theme, port an existing palette (e.g. Dracula,
  Catppuccin, Nord, Gruvbox, Tokyo Night), match a UI screenshot, or toggle/switch
  themes.
---

# Antigravity Themes — Agent Skill

This skill teaches you how to operate the `antigravity-themes` mod and author high-quality, non-breaking custom themes for **Google Antigravity 2.0 Desktop**.

## 1. System Architecture (Quick Mental Model)

- **Install location**: `<Antigravity>/resources/app/` (non-destructive Electron wrapper; original `app.asar` is renamed to `_app.asar` with zero byte changes).
- **User config & live themes dir**: `~/.config/antigravity-themes/` (overridable via `AGY_THEMES_DIR`):
  - `config.json`: `{ "enabled": true, "activeTheme": "<slug>", "showFloatingButton": true, "shortcut": "Alt+Shift+T" }`
  - `themes/<slug>/theme.json`: Theme metadata + 5-color preview swatches
  - `themes/<slug>/theme.css`: Stylesheet injected into Antigravity Hub `WebContents` via `wc.insertCSS(css, { cssOrigin: 'user' })`
  - `mod.log`: Startup and injection diagnostic log
- **Hot-reload**: Any edit to `config.json` or `themes/<slug>/theme.css` is picked up automatically via `fs.watch` (~120ms debounce) — **no app restart needed** once the mod is installed.
- **In-app switcher**: `Alt+Shift+T` (or bottom-right **Themes** button) opens a Shadow DOM modal with toggle, theme picker, reload, open folder, and **Copiar vars CSS** (dumps live `:root` custom properties).

## 2. CLI Reference (`agy-themes`)

```bash
agy-themes status                         # Check install status, active theme, enabled flag
agy-themes list                           # List installed themes (* marks active)
agy-themes enable                         # Enable custom theme (hot-reload)
agy-themes disable                        # Disable custom theme, restore stock UI (hot-reload)
agy-themes use <slug>                     # Switch to <slug> and enable (hot-reload)
agy-themes new <slug> --name "Name"       # Scaffold a new theme in ~/.config/antigravity-themes/themes/<slug>
agy-themes sync [--overwrite]             # Copy bundled repo themes into user themes dir
agy-themes install [--app-dir <path>]     # Install loader into Antigravity resources/app/
agy-themes uninstall [--app-dir <path>]   # Remove loader and restore stock app.asar
```

## 3. Creating a New Custom Theme (Step-by-Step)

When the user asks for a new theme (from a name like "Catppuccin Mocha", a color palette, or a screenshot):

1. **Choose a valid slug**: lowercase alphanumeric with `-` or `_` (regex: `^[a-z0-9][a-z0-9_-]{0,63}$`), e.g. `catppuccin-mocha`, `nord`, `solarized-light`.
2. **Read the token reference** before writing CSS: [references/css-tokens.md](./references/css-tokens.md).
3. **Design a coherent 4-tier surface hierarchy**:
   - `--sidebar` / `--sw-bg`: deepest/outer chrome
   - `--background` / `--content`: main chat canvas
   - `--card` / `--popover` / `--sw-card`: elevated panels, message cards, composer container
   - `--secondary` / `--muted` / `--accent`: interactive chips, tabs, hover pills
4. **Create `theme.json`** with accurate preview swatches:
   ```json
   {
     "name": "Display Name",
     "author": "antigravity-themes",
     "version": "1.0.0",
     "description": "Short description of palette and vibe.",
     "mode": "dark",
     "preview": {
       "bg": "#141618",
       "surface": "#1d2024",
       "border": "#2d3138",
       "accent": "#8ab4f8",
       "text": "#e6e8eb"
     }
   }
   ```
   - `mode` MUST be `"dark"` or `"light"`.
   - `preview` colors are rendered in the in-app switcher's 2x2 swatch grid.
5. **Create `theme.css`**:
   - Target root selectors matching the theme mode:
     - Dark themes: `:root, :root.dark, :root[data-theme="dark"], html.dark, html[data-theme="dark"]` with `color-scheme: dark !important;`
     - Light themes: `:root, :root.light, :root[data-theme="light"], html.light, html[data-theme="light"]` with `color-scheme: light !important;`
   - Always use `!important` on CSS custom properties (`--*`) so user-origin stylesheet overrides app defaults reliably.
   - Define **all** core semantic variables (`--background`, `--content`, `--sidebar`, `--card`, `--popover`, `--secondary`, `--muted`, `--input`, `--accent`, `--foreground`, `--secondary-foreground`, `--muted-foreground`, `--placeholder`, `--code-foreground`, `--border`, `--card-border`, `--ring`, `--primary`, `--primary-foreground`, `--link`, `--success`, `--warning`, `--error`, `--destructive`, `--destructive-foreground`), **all** `--sw-*` auxiliary pane tokens, and `--chart-1`..`--chart-6`.
   - Include subtle polish: `html, body` background/color, `::selection`, `pre` / inline `code`, `::-webkit-scrollbar`, and `:focus-visible`.
   - **Never** break layout: do NOT set `display`, `position`, `width`, `height`, `overflow`, or `font-size` globally on generic tags (`div`, `span`, `button`, `p`).
6. **Save & activate**:
   - If working inside the `antigravity-themes` repo, save to `themes/<slug>/` AND run `agy-themes sync --overwrite && agy-themes use <slug>`.
   - If working outside the repo, write directly to `~/.config/antigravity-themes/themes/<slug>/` and run `agy-themes use <slug>`.
7. **Verify**:
   - Confirm contrast: `--foreground` vs `--background` and `--card` should meet WCAG AA (>= 4.5:1), and `--primary-foreground` must contrast cleanly against `--primary`.
   - Confirm `agy-themes list` shows `* <slug>`.
