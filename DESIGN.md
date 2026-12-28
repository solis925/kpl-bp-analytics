# DESIGN.md — KPL BP Analytics Design System

> Visual direction: **Editorial Esports War-Room** — restrained graphite surfaces, hairline borders, and a single championship-gold primary accent (`#e5a93c`), reserving Blue/Red strictly for in-draft side semantics. Inspired by Linear's calm chrome, U.GG's data density, and KPL broadcast clarity.

## Tokens

### Surfaces & Borders (Dark — Default)
- `--bg`: `#090b0f` (canvas base)
- `--bg-soft`: `#0e1218` (sidebar, secondary surfaces, table headers)
- `--bg-card`: `#131820` (primary cards, inputs, panels)
- `--bg-hover`: `#1a212c` (hover & active neutral surfaces)
- `--bd`: `rgba(226, 232, 240, 0.08)` (hairline divider)
- `--bd-strong`: `rgba(226, 232, 240, 0.16)` (interactive control border)

### Surfaces & Borders (Light)
- `--bg`: `#f5f6f8`
- `--bg-soft`: `#eef0f3`
- `--bg-card`: `#ffffff`
- `--bg-hover`: `#f1f3f6`
- `--bd`: `#e2e6ec`
- `--bd-strong`: `#cbd3de`

### Text (WCAG AA >= 4.5:1 verified)
- Dark: `--tx`: `#edf1f7`, `--tx-dim`: `#a6b2c2`, `--tx-mute`: `#8694a8` (CR >= 5.5:1 on `#131820`)
- Light: `--tx`: `#121821`, `--tx-dim`: `#435063`, `--tx-mute`: `#56657a` (CR >= 5.8:1 on `#ffffff`)

### Color Accent & Semantics
- Primary Accent (Dark): `--accent`: `#e5a93c`, `--accent-hover`: `#f0b94f`, `--accent-ink`: `#111318`
- Primary Accent (Light): `--accent`: `#966000`, `--accent-hover`: `#7c4f00`, `--accent-ink`: `#ffffff`
- Side Semantics (draft/matchup only): `--blue`: `#3b82f6`, `--red`: `#f04e64`
- Data Semantics: `--green`: `#22b573`, `--amber`: `#e5a93c`

### Typography, Radius & Elevation
- Font stack: `"Inter", "Segoe UI", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif`
- Tabular numerals: `font-variant-numeric: tabular-nums` on all KPI values, tables, and counters
- Radius: `--radius`: `10px` (cards), `8px` (buttons/inputs), `6px` (tier badges)
- Shadows: minimal (`--shadow-sm: none` on dark default; hairline borders create hierarchy)

## Guardrails
- No blue-to-purple gradients, ambient background radial blobs, or glowing buttons outside the active turn indicator in `KplDraftBoard`.
- Use monochrome `lucide-react` stroke icons (`strokeWidth={1.75}`); avoid decorative color emojis in UI chrome and navigation.
- Never use `transition: all`; transition explicit GPU properties (`transform`, `opacity`, `background-color`, `border-color`, `color`).
- Respect `@media (prefers-reduced-motion: reduce)`.
