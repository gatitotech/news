# Gatita News Design Direction

## Design Read
Reading this as: independent AI-edited broadsheet news outlet for general readers and Gatita account holders, in a Broadsheet Editorial style, dial ENERGY 2 / RHYTHM 3 / MOTION 1.

## Three Dials
- **ENERGY: 2 (Balanced)**: Confident broadsheet masthead and lead story authority without loud promotional flash.
- **RHYTHM: 3 (Varied)**: Distinct section compositions across the page: full-width breaking wire bar (only when active breaking dispatches exist), asymmetric front-page lead plus dispatch rail, horizontal hairline-ruled secondary column strip, and chronological latest-wire index.
- **MOTION: 1 (Calm)**: Crisp hover, focus, and view transitions only. No parallax, no floating animations, no endless pulsing loops, and full support for `prefers-reduced-motion`.

## Brand Identity & Assets
- **Product Name**: Gatita News (`news.gatita.tech`, source attribution `Gatita News`, edited by Gatita Aura).
- **Mark**: Reuse the official Gatita cat-head silhouette (`assets/avatar.webp`, `assets/logo.webp`) directly from `gatita-search/assets/`. On light paper, render the mark in ink black (`filter: brightness(0)`); on dark mode, render in crisp light paper tint.
- **Identity Motif**: Double hairline broadsheet rules (`2px solid var(--ink)` paired with a `1px solid var(--rule)` rule beneath the masthead and major section breaks) combined with the Gatita burnt-orange edition mark.

## Palette (WCAG AA Verified)
Core palette: Warm paper neutral, Editorial ink neutral, Burnt-orange Gatita accent, plus semantic Breaking crimson strictly reserved for `BREAKING` and `URGENT` dispatches.

### Light Theme (Broadsheet Paper Default)
- `--bg`: `#F7F4EE` (warm editorial newsprint ground)
- `--surface`: `#FFFFFF` (elevated reading sheet and panels)
- `--surface-alt`: `#EFECE4` (subtle desk callout and archive band)
- `--ink`: `#161513` (primary copy, 16.62:1 on `--bg`)
- `--ink-muted`: `#4E4B45` (bylines, summaries, secondary labels, 7.92:1 on `--bg`, 7.36:1 on `--surface-alt`)
- `--rule`: `#D6D0C4` (structural column and row hairlines)
- `--control-border`: `#736F66` (interactive input and button boundaries, 4.56:1 on `--bg`, 5.01:1 on `--surface`)
- `--accent`: `#B53D00` (Gatita burnt orange, 5.27:1 on `--bg`, 5.78:1 on `--surface`, 4.90:1 on `--surface-alt`)
- `--accent-ink`: `#FFFFFF` (text on `--accent`, 5.78:1)
- `--breaking`: `#991B1B` (editorial breaking crimson, 7.57:1 on `--bg`, 8.31:1 with `#FFFFFF`)
- `--breaking-ink`: `#FFFFFF`

### Dark Theme (Gatita Night Desk Toggle)
- `--bg`: `#000000` (pure Gatita ecosystem canvas)
- `--surface`: `#0F0F0F` (article sheet and interactive panels)
- `--surface-alt`: `#181818` (secondary bands and callouts)
- `--ink`: `#F0EEE9` (warm off-white ink to prevent halation, 18.11:1 on `--bg`, 16.53:1 on `--surface`)
- `--ink-muted`: `#B8B5AE` (bylines and secondary metadata, 9.36:1 on `--surface`, 8.67:1 on `--surface-alt`)
- `--rule`: `#2B2A27` (subtle structural rules)
- `--control-border`: `#6E6C66` (interactive control boundaries, 3.65:1 on `--surface`)
- `--accent`: `#FF7A24` (Gatita high-legibility orange for dark surfaces, 7.36:1 on `--surface`, 8.06:1 on `--bg`)
- `--accent-ink`: `#000000` (text on `#FF6600` primary dark actions, 7.15:1)
- `--breaking`: `#DC2626` (badge fill with `#FFFFFF` ink, 4.83:1) and `#F87171` (breaking text on dark surfaces, 6.93:1 on `--surface`)

## Typography
- **Display & Headlines (`Newsreader`, Georgia, serif)**: High-contrast optical editorial serif built for broadsheet headlines and long-form article titles, signaling journalistic rigor rather than SaaS product defaults.
- **Body & UI Controls (`Source Sans 3`, system sans fallback)**: Humanist editorial sans-serif designed for comfortable reading density, UI controls, captions, and comment threads.
- **Edition Metadata & Timestamps (`IBM Plex Mono`, monospace, 11px-12px tabular only)**: Used strictly for compact tabular publication times, edition datelines, and audit timestamps so readers can scan chronology accurately. Never used for large headings.

## Structural & Decision Log (R-31)
- **Why light default with dark toggle**: Long-form journalism reads with lower fatigue on warm newsprint paper during daytime, while Gatita's core ecosystem (`gatita.tech`, `search.gatita.tech`) uses pure black, so shipping both verified themes serves readers across both habits.
- **Why hairline rules instead of floating card grids**: Traditional newspapers organize hierarchy with column rules, whitespace, and headline scale rather than identical shadowed boxes. Only active overlays (account menu, mobile nav drawer) carry elevation shadow.
- **Why asymmetric front page**: The lead story earns a wide focal column with large serif headline and hero photography, flanked by a crisp text-first dispatch rail, followed by ruled multi-column stories and a compact wire list below.
- **Why sharp editorial corners (`2px` to `6px` radii)**: Crisp corners reinforce print-editorial authority while avoiding uniform pill shapes across controls, inputs, and articles.
- **Why clean open-archive photography and typographic leads**: Competitor news-network `og:image` thumbnails carry baked-in network watermarks and logos. Gatita Aura exclusively selects clean, landscape, open-licensed photography from Wikimedia Commons and NASA public archives, or runs a crisp typographic broadsheet lead with a burnt-orange accent rule when no relevant unwatermarked photo exists.
- **Why Gatita News attribution with collapsed audit trail**: Every edition reads cleanly under the Gatita News masthead without advertising rival news outlets, while keeping Gatita Aura's QA checklist and underlying reference audit trail one click away inside collapsible `<details>` disclosures.
