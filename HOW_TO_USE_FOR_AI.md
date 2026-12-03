# Using Antigravity Themes with AI Agents

This repository is structured so any AI coding agent (Antigravity, Claude Code, Cursor, Codex, Gemini CLI) can manage themes and author new, non-breaking themes for **Google Antigravity 2.0 Desktop**.

---

## 1. Agent Skill (Antigravity & Compatible Agents)

The full skill lives in [.agents/skills/antigravity-themes/SKILL.md](./.agents/skills/antigravity-themes/SKILL.md) with the complete CSS token catalog in [references/css-tokens.md](./.agents/skills/antigravity-themes/references/css-tokens.md).

- **Inside this repository**: auto-discovered via `.agents/skills/`.
- **Globally (available from any workspace in Antigravity)**:
  ```bash
  mkdir -p ~/.gemini/config/skills
  ln -sfn /path/to/antigravity-themes/.agents/skills/antigravity-themes \
          ~/.gemini/config/skills/antigravity-themes
  ```

---

## 2. Project Rules (`AGENTS.md`)

[AGENTS.md](./AGENTS.md) at the repository root provides a concise overview of paths, rules, and verification commands for agents opening this repo directly.

---

## 3. Theme Contract (`theme.json` + `theme.css`)

Each theme lives in `~/.config/antigravity-themes/themes/<slug>/` (or `themes/<slug>/` in this repo) with two files:

### `theme.json`
```json
{
  "name": "Nord",
  "author": "antigravity-themes",
  "version": "1.0.0",
  "description": "Arctic, north-bluish dark palette with calm contrast.",
  "mode": "dark",
  "windowOpacity": 1,
  "glass": {
    "surfaceAlpha": 1,
    "blur": 0,
    "noise": 0,
    "vignette": false
  },
  "preview": {
    "bg": "#2e3440",
    "surface": "#3b4252",
    "border": "#4c566a",
    "accent": "#88c0d0",
    "text": "#eceff4"
  }
}
```

### `theme.css`
1. Target `body[data-agy-theme]` and `.agy-inset-shell` alongside `:root` so overrides beat Antigravity's built-in theme specificity:
   ```css
   :root, :root.dark, html, html.dark, body,
   body[data-agy-theme], body[data-agy-theme].dark,
   body[data-agy-theme] .agy-inset-shell, .dark .agy-inset-shell {
     /* tokens here with !important */
   }
   ```
2. Override all semantic tokens listed in [css-tokens.md](./.agents/skills/antigravity-themes/references/css-tokens.md):
   - Shell & surfaces: `--shell`, `--shell-canvas`, `--background`, `--content`, `--sidebar`, `--sidebar-muted`, `--sidebar-secondary`, `--card`, `--popover`, `--secondary`, `--muted`, `--input`, `--accent`
   - Onyx & glass: `--onyx-frame`, `--onyx-well`, `--onyx-raised`, `--onyx-selected`, `--onyx-key`, `--glass`, `--glass-border`, `--glass-highlight`, `--glass-shadow`
   - Typography & status: `--foreground`, `--secondary-foreground`, `--muted-foreground`, `--placeholder`, `--code-foreground`, `--primary`, `--primary-foreground`, `--cta`, `--cta-foreground`, `--link`, `--success`, `--warning`, `--error`
   - Auxiliary pane & charts: `--sw-*` and `--chart-1`..`--chart-6`
3. Never set global layout rules (`display`, `position`, `width`, `height`, `font-size`) on generic elements.
4. Keep WCAG AA contrast (>= 4.5:1) between text and surfaces.

### Pasting a Theme Directly in the App

You can also have an AI output either raw `theme.css` or a single JSON object:
```json
{
  "name": "Nord",
  "mode": "dark",
  "css": ":root, body[data-agy-theme] { ... }"
}
```
Then open **Themes → Import Theme** inside Antigravity, paste it, and click **Save & Apply**.

---

## 4. Example Prompts

- **Classic palette**:
  > "Create a Catppuccin Mocha theme for Antigravity using antigravity-themes and activate it."
- **From a screenshot**:
  > *(attach image)* "Create an Antigravity theme matching this screenshot's surface hierarchy, borders, and accents, then activate it."
- **Light theme**:
  > "Create a Solarized Light theme for Antigravity with comfortable reading contrast."
- **Live refinement**:
  > "Make the current theme's sidebar slightly darker and soften card borders."
