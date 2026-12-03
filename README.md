# Antigravity Themes

A zero-dependency, non-destructive custom theme mod for **Google Antigravity 2.0 Desktop**, featuring **Acrylic / Frosted Glassmorphism**, **instant hot-reload**, a **CLI**, an **in-app Themes modal** (with direct CSS/JSON paste import), and an **Agent Skill** for AI-assisted theme creation.

## How It Works

Electron loads `resources/app.asar` before `resources/app/`. `antigravity-themes` renames `app.asar` to `_app.asar` (zero bytes modified) and places a tiny wrapper in `resources/app/` that:

1. Boots the theme engine in the Electron main process, watching `~/.config/antigravity-themes/` with `fs.watch` for instant hot-reload (no restart required after initial install).
2. Injects active theme CSS atomically via a single `<style id="agy-themes-active-css">` element in Antigravity Hub windows only (ignoring external `<webview>` tabs) — zero leftover styles when switching or disabling themes.
3. Renders an optional GPU-accelerated **Acrylic / Frosted Glass** backdrop layer (desktop wallpaper or custom image + blur + film grain + vignette) behind semi-transparent surfaces while keeping text and icons 100% sharp.
4. Mounts a native **Themes** button right below **Customizations** in the left sidebar (plus `Alt+Shift+T`) to manage themes, tune blur/opacity/grain, or paste/import new themes directly inside Antigravity.
5. Hands off execution cleanly to `../_app.asar/dist/main.js`.

## Installation

```bash
node ./bin/agy-themes.js install
```

Optionally expose `agy-themes` globally:
- **Linux / macOS**: `ln -sf "$PWD/bin/agy-themes.js" ~/.local/bin/agy-themes`
- **Windows / npm**: `npm link`

After installing, **restart Antigravity once**. From then on, switching, toggling, importing, or editing themes updates live without restarting.

To uninstall and restore stock Antigravity:

```bash
agy-themes uninstall
```

> **Windows note**: Close Antigravity completely before running `install` or `uninstall` so `app.asar` is not locked.

## CLI Reference

| Command | Description |
| --- | --- |
| `agy-themes install [--app-dir <dir>] [--overwrite]` | Installs the loader (non-destructive) and syncs bundled themes |
| `agy-themes uninstall [--app-dir <dir>]` | Removes the loader and restores stock `app.asar` |
| `agy-themes status [--app-dir <dir>]` | Shows install status, detected app version, and active theme |
| `agy-themes enable` | Enables custom themes (live hot-reload) |
| `agy-themes disable` | Disables custom themes and restores stock UI (live hot-reload) |
| `agy-themes list` | Lists installed themes |
| `agy-themes use <slug>` | Switches to and activates a theme (live hot-reload) |
| `agy-themes new <slug> [--name "Name"]` | Scaffolds a new custom theme from template |
| `agy-themes sync [--overwrite]` | Copies/updates bundled repository themes into user themes dir |

## In-App Themes UI

Click **Themes** below **Customizations** in the sidebar, or press **`Alt+Shift+T`**:

- **My Themes**: switch active theme, view 2×2 color swatches, or delete custom themes.
- **Glass & Blur**: pick **Desktop** wallpaper or any **Image...**, and tune **Blur**, **Opacity**, **Grain**, **Window** opacity, and **Vignette** live.
- **Import Theme**: paste raw CSS or JSON (`{ name, mode, css }`) directly into Antigravity and click **Save & Apply**.
- **Footer**: **Reload**, **Folder** (opens `~/.config/antigravity-themes/themes`), and **Copy Vars** (copies live `:root` CSS variables).

## Bundled Themes

- **Empryo Obsidian** (`empryo-obsidian`) — Dark frosted glassmorphism with acrylic blur, subtle film grain, vignette, and 1px hairline borders.
- **Dracula** (`dracula`) — Classic Dracula palette on `#282A36`.
- **Debug Neon Green** (`debug-neon-green`) — High-contrast diagnostic theme for verifying full UI token coverage.

## Creating Themes with AI

See [HOW_TO_USE_FOR_AI.md](./HOW_TO_USE_FOR_AI.md) and the bundled Agent Skill in [.agents/skills/antigravity-themes/SKILL.md](./.agents/skills/antigravity-themes/SKILL.md).

## Tests

```bash
npm test
```
