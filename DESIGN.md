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
- Never animate wildcard CSS properties at once; transition explicit GPU properties (`transform`, `opacity`, `background-color`, `border-color`, `color`).
- Respect `@media (prefers-reduced-motion: reduce)`.

## Brand Emblem (J1 Jade-Gold Lockup)
- Defined in `frontend/src/components/BrandLogo.tsx` with tightly cropped `public/brand_logo.webp` (`256x182` aspect ratio, zero-text emerald jade and silver-gold emblem).
- Paired directly underneath with an independent gilded `KPL` wordmark (`font-size: max(10px, round(size * 0.25))`), falling back to an inline geometric SVG shield if the image fails to load.
- Paired with cache-busted `favicon.png?v=j1` and `apple-touch-icon.png?v=j1` across desktop and mobile shells.

## Broadcast-Grade BP Stage (`bpBroadcast.css`)
- Root container `.kpl-broadcast` uses sharp angular esports geometry (`border-radius: 6px`), subtle `-45deg` diagonal micro-stripes (`--bp-pattern`), and a 3px top axis gradient spanning Blue → Gold → Red.
- **Dual Stage Themes (`data-bp-palette` + `data-bp-theme`)**:
  - **Obsidian (`obsidian` / `dark`, default)**: obsidian-navy to crimson gradient (`#0b1322 → #0d111a → #1e0e15`), blue `#38bdf8` / edge `#2563eb`, red `#fb7185` / edge `#e11d48`, gold `#dfba73`, double-gold center divider, and crisp dark slate cards (`#121722`).
  - **Jade (`jade` / `light`)**: celadon-jade to ivory-blush gradient (`#cce7df → #f7f3e8 → #ebd5dc`), blue `#0e6378` / edge `#158096`, red `#a82442` / edge `#c43050`, gold `#8d6312`, warm porcelain panels (`#fcfbf7`), and gold-rimmed borders (`rgba(182, 136, 46, 0.62)`).
- **Dual Layouts & Clash Showcase**:
  - **Wings (`wings`, default)**: symmetric left/right 5-slot splash columns (`232x86px` desktop) framing the central hero pool, 4-phase ruler, and mini dual focus bar.
  - **Strip (`strip`, top-pinned Bans)**: `.bp-dock` pinned at the top with team crests, 2+3 Ban groups, trapezoidal central score plate, and full-width horizontal pick portraits underneath.
  - **5v5 Clash Poster (`BpShowcaseClash`)**: full-art matchup poster with central gold 5-lane spine and bottom Ban strip; lock-in uses three-part broadcast motion (`bp-lock-recoil`, diagonal light sweep `bp-lock-sweep-l/r`, and `bp-meta-in`), disabled under `prefers-reduced-motion`.
- **Series Hero-Pool Tri-State Badges & Game-7 Finale Banner**:
  - Legend bar (`.bp-series-legend`) and corner badges (`.bp-pc-series`) distinguish prior series usage in BO5/BO7: **Self / Blue** (`mine`: `#2563eb` swatch, `#1d4ed8` badge), **Opponent / Red** (`opp`: `#e11d48` swatch, `#be123c` badge), and **Both** (`both`: `#d97706` swatch, `#b45309` badge), with accessible dark/light surface tinting.
  - Game-7 Finale mode displays `.bp-peak-unlock-note` in championship gold (`--bp-gold` border and `--bp-gold-soft` fill) to indicate all heroes are unlocked for blind pick.
