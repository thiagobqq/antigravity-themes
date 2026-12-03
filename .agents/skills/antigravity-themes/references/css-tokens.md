# Antigravity 2.0 CSS Custom Properties Reference

All Antigravity 2.0 surfaces, sidebars, cards, auxiliary panes, and embedded artifact views read from these semantic CSS tokens.

> **CRITICAL SELECTOR RULE:** Antigravity's built-in theme defines tokens on `body[data-agy-theme]` and `.dark .agy-inset-shell` (higher specificity than `:root`). Every custom theme **MUST** apply its token block to:
> ```css
> :root, :root.dark, html, html.dark, body,
> body[data-agy-theme], body[data-agy-theme].dark,
> body[data-agy-theme] .agy-inset-shell, .dark .agy-inset-shell { ... }
> ```
> (or `.light` / `[data-theme="light"]` for light themes). Also mirror Tailwind v4 `--color-*` aliases (`--color-background`, `--color-sidebar`, `--color-sidebar-muted`, `--color-sidebar-secondary`, `--color-card`, `--color-card-border`, `--color-border`, `--color-muted`, `--color-secondary`, `--color-primary`, `--color-foreground`, etc.).

## 0. Shell, Onyx & Glass Tokens (Required for Full Coverage)

| Variable | Role |
| --- | --- |
| `--body-background`, `--shell`, `--shell-canvas` | Outer inset window shell behind `.agy-inset-shell` |
| `--sidebar-muted`, `--color-sidebar-muted` | Sidebar hover rows & expanded group backgrounds |
| `--sidebar-secondary`, `--color-sidebar-secondary` | Sidebar active chips & overflow pills |
| `--onyx-frame`, `--onyx-well` | Recessed frame & well surfaces |
| `--onyx-raised` | Composer card (`.surface-composer > .surface-composer-card`) |
| `--onyx-selected` | Selected sidebar row (`.agy-sidebar-row[data-selected="true"]`) & `.agy-sidebar-raised` |
| `--onyx-key` | Keyboard shortcut / keycap badges |
| `--glass`, `--glass-border`, `--glass-highlight`, `--glass-shadow` | Frosted glass panels (`.surface-glass`, `.agy-fastpick`, `.surface-composer`) |
| `--cta`, `--cta-foreground` | Primary CTA & send button |
| `--scrim`, `--card-edge`, `--sash-line`, `--sash-glow`, `--nux-focus-ring` | Backdrops, inset card 0.5px rim, split-pane sash & focus ring |

## 1. Core Surface Tokens

| Variable | Role |
| --- | --- |
| `--background` | Main application background |
| `--content` | Center chat canvas background |
| `--sidebar` | Left navigation / projects sidebar |
| `--card` | Elevated cards, message boxes, right-pane tiles |
| `--popover` | Dropdowns, tooltips, context menus |
| `--secondary` | Secondary button fills, active pill tabs |
| `--muted` | Subtle recessed containers, inactive tabs |
| `--input` | Text inputs, search fields, composer box |
| `--accent` | Hover/focus highlight surface |

## 2. Typography Tokens

| Variable | Role |
| --- | --- |
| `--foreground` | Primary body text |
| `--card-foreground` | Primary text inside cards |
| `--popover-foreground` | Primary text inside popovers |
| `--secondary-foreground` | Secondary readable text |
| `--muted-foreground` | Metadata, timestamps, secondary labels |
| `--accent-foreground` | Text over `--accent` surfaces |
| `--placeholder` | Input placeholders and faint hints |
| `--code-foreground` | Monospace code text |

## 3. Borders & Focus Rings

| Variable | Role |
| --- | --- |
| `--border` | General 1px dividers and separators |
| `--card-border` | Card and panel outlines |
| `--ring` | Keyboard focus ring color |

## 4. Accents & Semantic Status

| Variable | Role |
| --- | --- |
| `--primary` | Primary CTA buttons and active indicators |
| `--primary-foreground` | Text/icon color on `--primary` |
| `--link` | Hyperlinks and clickable file references |
| `--success` | Success badges, passing checks |
| `--warning` | Warnings, attention badges |
| `--error` | Error states and failure indicators |
| `--destructive` | Destructive action buttons (delete/kill) |
| `--destructive-foreground` | Text on `--destructive` |

## 5. Auxiliary / Swarm Pane Tokens (`--sw-*`)

| Variable | Role |
| --- | --- |
| `--sw-bg` | Auxiliary pane background |
| `--sw-card` | Auxiliary pane card surface |
| `--sw-secondary` | Secondary surface in auxiliary pane |
| `--sw-muted` | Muted surface in auxiliary pane |
| `--sw-fg` | Primary text |
| `--sw-fg-2` | Secondary text |
| `--sw-fg-muted` | Muted metadata text |
| `--sw-fg-faint` | Faint/placeholder text |
| `--sw-border` | Panel divider border |
| `--sw-card-border` | Card border |
| `--sw-primary` | Primary accent |
| `--sw-primary-fg` | Foreground on primary accent |
| `--sw-success` | Success color |
| `--sw-warning` | Warning color |
| `--sw-hover` | Hover fill (typically low-alpha overlay) |
| `--sw-press` | Active/pressed fill |
| `--sw-fill` | Subtle badge/chip fill |
| `--sw-field` | Form field fill |

## 6. Chart / Telemetry Series

`--chart-1`, `--chart-2`, `--chart-3`, `--chart-4`, `--chart-5`, `--chart-6`

## 7. Safe Structural Selectors

Use only color, border, radius, and scrollbar properties on these selectors:
- `html, body` (`background-color`, `color`, `-webkit-font-smoothing`)
- `::selection` (`background`, `color`)
- `[class*="bg-card"], [class*="bg-[var(--card)]"]`
- `[class*="bg-sidebar"], [class*="bg-[var(--sidebar)]"], aside, nav`
- `textarea, input[type="text"], input[type="search"], [contenteditable="true"]` (`caret-color`)
- `pre` and `:not(pre) > code`
- `::-webkit-scrollbar`, `::-webkit-scrollbar-track`, `::-webkit-scrollbar-thumb`
- `:focus-visible`

## 8. Live Inspection

Inside Antigravity, press `Alt+Shift+T` and click **Copiar vars CSS** to export every computed `--*` custom property from the live DOM.
