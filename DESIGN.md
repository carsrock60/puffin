# Puffin Design System & Redesign Rules

> **Authoritative Source of Truth** for all UI/UX design and build work across Puffin in this workspace root (`/Users/aarav/Desktop/Puffin`).
> Every AI agent and contributor making UI changes **must** follow these rules. The app is recreated **from scratch at the workspace root** (`web/`, `desktop/`), while the copied backend services (`discover-service/`, `groq-service/`, `pi-service/`) keep their behavior, tests, and APIs unchanged.

## Workspace Root Rule (Mandatory)

- **Active app root:** `/Users/aarav/Desktop/Puffin` (`web/` for the new frontend, `desktop/` for Electron, backend service folders at root).
- **`project/` is a read-only legacy archive.** Never edit anything inside `project/`.
- **Frontend quarantine:** Never open, read, inspect, copy, screenshot, run, or otherwise use any frontend file from `project/` — specifically nothing under `project/web/`, `project/discover-service/Puffin/web/`, or old UI assets. Rebuild the entire UI from scratch using this document and `UI_REDESIGN_PLAN.md`.
- **Backend only:** The only permitted use of `project/` was viewing/copying the backend service files into the workspace root during setup. They are already copied. Do not take any other file from `project/`.
- **Brand mark exception:** `Puffin_Favicon.svg` at the workspace root is the preserved master brand asset for the Brand Icon Rule. No other pre-redesign frontend asset may be copied or referenced.
- **Final cleanup:** `project/` is deleted only at the end of Phase 8 after the root app passes all tests, build, interaction, and visual/a11y checks.

---

## 1. Product Character & Aesthetic Direction

Puffin is a **local-first music and video player** for macOS, iOS, and desktop web.
It should feel like a **calm, studio-grade personal instrument**—trustworthy, crisp, tactile, and private.

### Guiding Principles
1. **Media first, chrome second.** Artwork, titles, lyrics, and video frames carry the emotion. Surfaces stay quiet and neutral so album covers and thumbnails look vivid without competing UI color.
2. **DaisyUI-inspired discipline, unique Puffin identity.** Borrow DaisyUI v5's best structural ideas—semantic token naming, consistent sizing tiers (`xs/sm/md/lg`), clear surface hierarchy (`base-100/200/300`), and accessible state contrast—without cloning DaisyUI's default look, purple/neon themes, chunky pill spam, or generic template cards.
3. **Calm precision over decorative flash.** Use hairline borders (`1px`), subtle tonal surface shifts, and disciplined spacing instead of heavy drop shadows, glowing gradients, glassmorphic soup, or floating badges everywhere. **Liquid glass is reserved for the app shell chrome**—the floating sidebar slab, topbar island, and active-nav lens—where it gives the instrument a physical reflective frame; content surfaces, cards, and wells remain flat token surfaces.
4. **Honest, trustworthy feedback.** Every playback action, download step, capacity warning, offline state, and Smart Fill match uses plain language and clear visual state. Never fake artwork, never invent recommendations, never hide errors.
5. **Tactile & keyboard-ready.** Controls feel physical with crisp hover/active transitions (gated for pointer devices) and unmistakable `:focus-visible` outlines. Touch targets stay generous on mobile (`>= 44px`).
6. **Consistency without sacrificing individual functionality.** The player, download form, library, tag editor, and stats dashboard should **not** look identical or feel like 13 copies of the same generic dashboard. They share typography, color tokens, spacing, interaction behavior, component conventions, and visual hierarchy—while each keeps its own purpose-built layout.

### Visual Reference Boundary (Mandatory)

- **The pre-redesign Puffin UI is completely off-limits.** Do not open, inspect, copy, sample, screenshot, run, or draw inspiration from any old frontend file, markup, CSS, script, asset, or screen under `project/`.
- Behavior, state, storage, and compatibility contracts come only from this `DESIGN.md`, `README.md`, the active phase in `UI_REDESIGN_PLAN.md`, and documented backend service code—not from old frontend implementation.
- Derive all new UI visuals and architecture from `DESIGN.md`, the active phase, and completed phases built from scratch under this plan.
- **Sole exception:** keep the existing Puffin SVG icon identity (root `Puffin_Favicon.svg`) and refresh its colors and shapes according to the Brand Icon Rule in `UI_REDESIGN_PLAN.md`.

---

## 2. Anti-AI-Slop & Anti-Vibe-Coded Rules

Every UI change MUST pass these checks before shipping:

| Never Do (AI Slop / Vibe-Coded) | Always Do (Puffin Standard) |
| --- | --- |
| Purple/indigo/cyan neon gradients or glowing orbs | Refined charcoal + lime (dark) / warm paper + olive-lime (light) neutrals + single active accent (`--accent`) |
| Thick cards nested inside cards inside cards | Flat tonal surfaces separated by `1px` borders and generous whitespace |
| Wrapping every section in a card or box ("card soup") | Let sections sit directly on the canvas, separated by space, type scale, and hairlines; reserve cards for discrete media items, dialogs, and form wells |
| Spreading the accent color across neutral controls and decoration | Reserve `--accent` for meaningful signals: active playback, selected/current state, progress fill, primary actions, and focus rings |
| Uniform headings and flat hierarchy where every section looks equally loud | Editorial scale contrast: oversized hero statements, distinct feature titles, quiet metadata, and deliberate spacing |
| Default Tailwind/DaisyUI unstyled button colors (`btn-primary` purple) | Semantic Puffin tokens mapped cleanly to DaisyUI theme variables |
| Arbitrary one-off padding, radius, or font sizes | Tokens from the defined spacing, radius, and type scales below |
| Fake placeholder photos or generic stock icons | Conservative designed monograms / placeholders when artwork is missing |
| Decorative eyebrows above view headings ("BROWSE", "COLLECTION", "AUDIO") | None on view headers — every view opens with a centered, type-only `h1`; rely on type scale and spacing for hierarchy |
| Explaining the UI with multi-sentence helper paragraphs | Specific verbs, crisp labels, icons, and short scannable hints |
| Missing empty, loading, error, disabled, or focus states | Explicit styled states for every interactive view and control |
| Heavy `box-shadow` blobs on flat UI | Hairline borders in light mode; tonal elevation + subtle edge border in dark mode |
| Hardcoded hex colors scattered inside view CSS | Semantic CSS custom properties (`var(--surface)`, `var(--muted)`, etc.) |

---

## 3. Typography

Use the native system sans-serif stack for instant load, crisp rendering on macOS/iOS, zero layout shift, and zero external font tracking (matching Puffin's privacy-first values).

### Font Stacks
```css
--font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif;
--font-display: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", system-ui, sans-serif;
--font-mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Monaco, Consolas, monospace;
```

### Type Scale
Use `tabular-nums` (`font-variant-numeric: tabular-nums`) on **all** timestamps, durations, storage totals, play counts, percentages, and EQ dB readouts so numbers never jitter.

| Token | Size | Weight | Line Height | Tracking | Usage |
| --- | --- | --- | --- | --- | --- |
| `--type-hero` | `clamp(2.9rem, 6.4vw, 5.25rem)` | `700` | `0.94` | `-0.055em` | One editorial statement per major media view (e.g. Listen/Discover hero; never every section) |
| `--type-feature` | `clamp(1.6rem, 2.6vw, 2.15rem)` | `700` | `1.05` | `-0.035em` | Now-playing title, feature headline, type specimen |
| `--type-page` | `clamp(1.85rem, 3.2vw, 2.5rem)` | `700` | `1.12` | `-0.035em` | Page `<h1>` titles (`Discover`, `Home`, `Watch`, etc.) |
| `--type-section` | `clamp(1.15rem, 1.8vw, 1.4rem)` | `650` | `1.25` | `-0.025em` | Section `<h2>` headings |
| `--type-card-title` | `0.95rem` (`15.2px`) | `600` | `1.35` | `-0.01em` | Track, album, video, and card titles |
| `--type-body` | `0.9375rem` (`15px`) | `400` | `1.5` | `0` | Body copy, descriptions, settings text |
| `--type-secondary` | `0.8125rem` (`13px`) | `450` | `1.4` | `0` | Artist names, subtitles, helper hints, metadata |
| `--type-caption` | `0.75rem` (`12px`) | `500` | `1.35` | `0.01em` | Timestamps, counts, table headers, badges |
| `--type-eyebrow` | `0.6875rem` (`11px`) | `650` | `1.2` | `0.09em` | Uppercase utility labels only (never above view headers) |
| `--type-kpi` | `clamp(1.5rem, 2.4vw, 2rem)` | `700` | `1.1` | `-0.03em` | Stats overview numbers (`tabular-nums`) |
| `--type-lyrics-active` | `clamp(1.35rem, 2.8vw, 1.9rem)` | `700` | `1.35` | `-0.02em` | Current synchronized lyric line |
| `--type-lyrics` | `clamp(1.15rem, 2.2vw, 1.55rem)` | `500` | `1.45` | `-0.01em` | Inactive synchronized lyric lines |

### Typography Rules
- Never go below `11px` (`0.6875rem`) for any visible UI text, and avoid `11px` for interactive labels.
- Truncate long titles cleanly: 1 line with `text-overflow: ellipsis` in dense rows; max 2 lines (`-webkit-line-clamp: 2`) on cards.
- Preserve `overflow-wrap: anywhere` on user-imported filenames and track titles so narrow mobile viewports never overflow horizontally.
- Keep prose line length comfortable (`max-width: 65ch`) in Settings, Privacy, and About panels; keep hero lead paragraphs around `34–36ch`.
- Build hierarchy from scale and weight contrast, not uniform card headings: oversized editorial headlines, clear section titles (`1.45–1.9rem` for major lists, `1.06rem` for quiet utility sections), and quiet metadata.
- Use `text-wrap: balance` on display headlines and `tabular-nums` for all numeric metadata.

---

## 4. Color System, Themes & DaisyUI Alignment

Puffin uses a **refined charcoal + muted-lime dark palette** (`#0d0e10` canvas, `#15171a` surfaces, `#a3e635` accent) and a **warm-paper + deep olive-lime light palette** (`#fafafa` canvas, `#ffffff` surfaces, `#4d7c0f` accent). The default persisted accent is `lime` (Puffin Lime). The brand favicon (`Puffin_Favicon.svg`) shares this identity—charcoal tile, lime/olive beak, soft-white note—never sprayed across chrome.

### Base Tokens — Light & Dark
### Master Token Reference Table
All UI rules MUST consume tokens from this section (mirrored in `references/tokens.css`). Do not invent one-off values outside these tokens.

| Token | Light Value | Dark Value | Role |
| --- | --- | --- | --- |
| `--page` | `#fafafa` | `#0d0e10` | App canvas background |
| `--surface` | `#ffffff` | `#15171a` | Sidebar, cards, dialogs, inputs |
| `--surface-elevated` | `#ffffff` | `#1c2024` | Popovers, menus, floating player dock |
| `--surface-sunken` | `#f7f7f6` | `#090a0c` | Segmented control tracks, wells |
| `--text` | `#141414` | `#f2f3f5` | Primary readable text |
| `--muted` | `#5f5f68` | `#8b929e` | Secondary text, labels, icons (WCAG 2.2 AA, including tinted glass surfaces) |
| `--text-subtle` | `#7c7c85` | `#6f7783` | Decorative separators, subtle captions |
| `--border` | `#eaeaea` | `#23262b` | Hairline dividers and card outlines |
| `--border-strong` | `#d4d4d8` | `#343941` | Focused/hovered borders |
| `--disabled-bg` | `#f1f1f2` | `#181b1f` | Disabled control surface |
| `--disabled-text` | `#6b6b73` | `#757d89` | Disabled control label (readable, not washed out) |
| `--disabled-border` | `#dcdce0` | `#2b3037` | Disabled control outline |
| `--accent` (default `lime`) | `#4d7c0f` | `#a3e635` | Primary action / selection accent |
| `--accent-hover` (default `lime`) | `#3f6212` | `#bef264` | Hover/pressed primary accent |
| `--accent-soft` (default `lime`) | `#f0f6e6` | `#1f2a12` | Selected/active soft fill |
| `--accent-contrast` (default `lime`) | `#ffffff` | `#0d0e10` | Text/icon on accent fill |
| `--shadow-resting` | `0 1px 2px rgb(20 20 20 / 0.04)` | `none` | Resting Tier 1 surface |
| `--shadow-hover` | `0 8px 20px rgb(0 0 0 / 0.12)` | `0 8px 20px rgb(0 0 0 / 0.35)` | Tier 2 hover lift |
| `--shadow-floating` | `0 18px 44px rgb(0 0 0 / 0.16)` | `0 20px 50px rgb(0 0 0 / 0.5)` | Tier 3 floating chrome |
| `--backdrop-bg` | `rgb(13 14 16 / 0.48)` | `rgb(0 0 0 / 0.62)` | Modal backdrop scrim |

### Semantic Status Tokens
| State | Light Value | Light Soft | Dark Value | Dark Soft |
| --- | --- | --- | --- | --- |
| `--success` | `#1f7a4d` | `#e6f4ec` | `#6fd09b` | `#1a3426` |
| `--warning` | `#9a5b04` | `#fdf1dc` | `#f0be6a` | `#3a2d15` |
| `--danger` | `#b52d36` | `#fcebec` | `#f28b92` | `#422124` |
| `--info` | `#256384` | `#e7f2f8` | `#8bc4e0` | `#1c323f` |

### All 5 Persisted Accent Palettes (`appearance.js` compatible)
Exact `data-accent` values stored in `puffin.appearance.v1`: `lime`, `violet`, `emerald`, `rose`, `amber`. Every accent defines its own `--accent-hover` alongside `--accent`, `--accent-soft`, and `--accent-contrast`.

| `data-accent` | Light `--accent` | Light `--accent-hover` | Light `--accent-soft` | Light `--accent-contrast` | Dark `--accent` | Dark `--accent-hover` | Dark `--accent-soft` | Dark `--accent-contrast` |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `lime` (default: Puffin Lime) | `#4d7c0f` | `#3f6212` | `#f0f6e6` | `#ffffff` | `#a3e635` | `#bef264` | `#1f2a12` | `#0d0e10` |
| `violet` | `#633f91` | `#4f3175` | `#efeaf6` | `#ffffff` | `#ceb2f8` | `#dcc9fb` | `#342842` | `#21132d` |
| `emerald` | `#1e664b` | `#17523c` | `#e4f2eb` | `#ffffff` | `#8cd4af` | `#a5e0c2` | `#1f362b` | `#0f261b` |
| `rose` | `#9c324e` | `#7e283f` | `#f9e9ee` | `#ffffff` | `#f0aec0` | `#f7c7d4` | `#42262f` | `#2d121b` |
| `amber` | `#7d4d05` | `#643d04` | `#f8edd9` | `#ffffff` | `#ecc172` | `#f3d493` | `#3f331f` | `#281a06` |

> **Contrast Rule:** Every primary button (`--accent-contrast` on `--accent`) and active nav label (`--accent` on `--accent-soft`) MUST maintain at least **4.5:1** contrast in both light and dark modes.

### Ambient Hover Glow (Desktop/Laptop Only)
A full-screen, fixed, `pointer-events: none` layer (`.ambient-glow`, behind content) very subtly washes the screen in the dominant color of the hovered source. It is **desktop/laptop only**: hidden by default and enabled only inside `@media (min-width: 1024px) and (hover: hover) and (pointer: fine)`, with JS gating on the same matchMedia query and ignoring `pointerType === 'touch'`.

- **Allowed sources only:** artwork images (`[data-ambient-source][data-ambient-tone]`) and theme/accent option labels (`.accent-option[data-ambient-source][data-accent-value]`). **Never** trigger on buttons, material chips, status dots, progress bars, or other colored objects.
- **One main color per source:** each picture resolves to a curated dominant tone token (`--glow-<tone>`); each accent swatch resolves to `--accent-<value>`. Do not average multiple colors at runtime.
- **Shape & motion:** a faint radial wash anchored at the top plus a vertical linear fade down the page. Hovering transitions opacity (`900ms var(--ease-out)`) and transform from `translateY(-16px) scale(1.015)` to identity (`1100ms var(--ease-out)`), so the gradient settles into place. Layer opacity is subtle: `0.34` light / `0.42` dark; stops are 48%/20% radial and 18%/6% linear via `color-mix()` (no hardcoded preview hex).
- **Reduced motion:** both `prefers-reduced-motion: reduce` and `html[data-reduce-motion="true"]` set `transition: none` and `transform: none` on `.ambient-glow` (color/opacity switch instantly).
- **Deactivation:** a short pointer-leave delay (60ms) avoids flicker between adjacent sources; leaving the document or crossing below 1024px clears the glow.

### Ambient Glow Tone Tokens (curated dominant color per sample cover)
| Token | Value | Source artwork |
| --- | --- | --- |
| `--glow-harbor-lights` | `#2a5e6b` | `harbor-lights.svg` (lighthouse, dark harbor) |
| `--glow-low-tide` | `#6f9d93` | `low-tide.svg` (sea-glass water) |
| `--glow-copper-sky` | `#d97852` | `copper-sky.svg` (amber/copper dusk sun) |

New artwork should add one curated dominant `--glow-<tone>` token rather than sampling pixels at hover time.

### DaisyUI v5 Integration Rule
`web/src/styles.css` loads `@import "tailwindcss"; @plugin "daisyui";`.
- Map DaisyUI semantic variables (`--color-base-100`, `--color-base-200`, `--color-base-300`, `--color-base-content`, `--color-primary`, `--color-primary-content`, `--color-error`, `--color-success`, `--color-warning`, `--color-info`) directly to Puffin's custom properties so DaisyUI utilities never inject clashing default colors.
- **Do not** copy raw DaisyUI example markup verbatim; customize spacing, radii, and borders to Puffin's design tokens.
- Keep custom semantic class names (`.nav-button`, `.primary-button`, `.secondary-button`, `.danger-button`, `.watch-video-card`, `.player-bar`, etc.) working cleanly so JS modules and smoke tests never break.

---

## 5. Spacing, Layout & Density

### Base Spacing Scale (4px unit)
```css
--space-1: 0.25rem;  /* 4px  — tight inline icon gap */
--space-2: 0.5rem;   /* 8px  — button groups, compact stack */
--space-3: 0.75rem;  /* 12px — control padding, card inner gap */
--space-4: 1rem;     /* 16px — default grid gutter, form stack */
--space-5: 1.25rem;  /* 20px — card padding */
--space-6: 1.5rem;   /* 24px — section sub-blocks, dialogs */
--space-8: 2rem;     /* 32px — major section spacing */
--space-10: 2.5rem;  /* 40px — page top/section breaks */
```

### App Shell Geometry
- **Desktop Sidebar Expanded:** `--sidebar-width: 248px`
- **Desktop Sidebar Collapsed:** `--sidebar-width: 72px`
- **Topbar Height:** `64px` (Electron desktop shell `[data-desktop-shell]`: `52px`)
- **Main Content Padding:** `clamp(20px, 4vh, 36px)` top, `clamp(18px, 3.5vw, 56px)` inline, `calc(48px + var(--player-dock-space, 0px))` bottom.
- **Max Content Width & Centering (all 9 views):** Every `.view-panel` uses `max-width: 1440px; margin-inline: auto` and the same top padding (Watch is the reference geometry). `.view-header`, `.view-heading`, and `.empty-state` are centered, with no left accent bar and no eyebrow label above the `h1`.
- **Player Dock Space:** `--player-bar-height: 102px` desktop (single row; 140px two-row tablet, 216px three-row mobile), `--player-dock-inset: 14px` (8px mobile), so `--player-dock-space` reserves the dock plus a 20px gap above content.

### Liquid Glass Shell Material (Phase 1+)
The app shell is a **floating glass instrument**: a full-bleed `.app-stage` carries the flat `--page` surface and the hover-only `.ambient-glow`; the sidebar slab and topbar island float above it in liquid glass. Content surfaces stay flat—glass never spreads to cards, wells, or panels. There is **no persistent gradient, aurora, or accent wash** behind content; the stage base is a solid `--page` fill.

- **Geometry:** sidebar slab inset `14px` from the viewport edge (`248px` expanded / `72px` collapsed via `--active-sidebar-width`, radius `30px`); topbar island centered over the content area, `54px` tall, `min-width 340px`, `max-width 560px` desktop / `620px` tablet, full-width minus `10px` insets on mobile, radius `27px`; active-nav pill tracks the current item with `.nav-lens` (`--lens-x/y/w/h`) sliding with `--ease-spring` (`520ms`).
- **Renderer:** `web/src/glass.js` (`initLiquidGlass`) mounts `@daniluk/liquid-glass` with `bgElement: .app-stage` and a `bgRenderer` that fills flat `--page` only (no accent radial). Registered elements (max `16`): `.topbar` (layer 0, locked, frost `0.6`), `#app-sidebar` (layer 0, locked, frost `0.68`, desktop `>= 1024px` only), `.nav-lens` (layer 1, locked, frost `0.2`, desktop only). Shared params: `blend 0, refr 2.8, bezelWidth 26, dispStr 0.016, aberr 0, edgeBlur 0.72, frostBlur 18, glassBlur 1.5, frost 0.42, specularOpacity 0.24, specularAngle π/4, mergeOnOverlap true, bgCaptureInterval 140`.
- **Layers & fallback:** the WebGL canvas sits at `z-index: 10`; `.app-shell` creates no stacking context so `.topbar-track` (`11`) and `#app-sidebar` (`20`, scrim `19`) stay above the canvas while stage content stays below. Under `html.glass-ready`, `.topbar` and (on `>= 1024px`) `#app-sidebar` go transparent so the shader shows through; the mobile drawer keeps the CSS glass material above the scrim. `::before` adds a readable translucent veil + hairline inset ring; `::after` adds a pointer-reactive sheen on fine pointers only (`--sheen-x/y/opacity`). `data-glass` records `webgl`, `fallback`, or `reduced`. If WebGL fails or motion is reduced (`prefers-reduced-motion` or `data-reduce-motion="true"`), no canvas is mounted, the CSS glass (`--glass-veil` + `backdrop-filter`) renders instead, and the sheen is disabled. The library's injected focus-ring variables are overridden to `2.5px solid var(--accent)`.
- **Recapture:** snapshots refresh on `puffin:tab-changed`, sidebar/drawer attribute changes, breakpoint changes, appearance mutations (captures at `140/440/820ms` so theme/accent/density transitions settle), and the library's `140ms` background capture interval.
- **Shell motion:** view panels enter with `puffin-view-enter` (`620ms`), `.view-heading` rises `640ms`, and `.empty-state` rises `640ms` with a `110ms` delay; `.empty-state-mark` breathes `5.5s`; sidebar width `480ms`, drawer `420ms` (`--ease-drawer`), topbar track `480ms`, theme sun/moon stack `480ms`. All of these are explicitly disabled under reduced motion.
- **Editorial empty states:** no card wells—a short hairline rule, breathing accent mark, `--type-section` headline, quiet centered body copy, and centered action buttons; no eyebrows, no orbit numerals, and no accent wash. All 9 views share the same centered position and spacing.

### Responsive Design Contract & Breakpoints
These breakpoints are starting points for layout behavior, not rigid device categories:

| Tier | Range | Layout Behavior |
| --- | --- | --- |
| **Desktop** | `>= 1024px` | Full desktop shell; collapsible sidebar (`248px` ↔ `72px`); 4-column media grids where space permits; **4-column Stats KPI strip**; side-by-side playlist sidebar + media list. |
| **Tablet** | `640px – 1023px` | Collapsible/drawer navigation depending on available width; 3-column media grids; **2-column Stats KPI strip**; tighter inline gutters; comfortable touch targets. |
| **Mobile** | `< 640px` | Mobile drawer navigation + scrim; topbar shows `#mobile-menu-open`; 2-column compact media grids (1-column featured cards); **2x2 or 1-column Stats KPI strip**; stacked toolbars; full-width primary CTAs in forms/dialogs; `>= 44px` touch targets; player dock spans full width minus `8px` side inset in three rows (controls stay `>= 44px`, volume hidden, `216px` height reserved above content). |

### Interface Density (`html[data-density="comfortable" | "compact"]`)
- **Comfortable (default):** `.nav-button` min-height `44px`, card padding `20px`, section gap `32px`, list row height `56px`.
- **Compact:** `.nav-button` min-height `38px` (`44px` on mobile `<= 720px` for touch safety), card padding `14px`, section gap `22px`, list row height `46px`, tighter sidebar gaps and settings padding.

---

## 6. Shape, Borders & Elevation

### Border Radius Scale
```css
--radius-xs: 6px;     /* small tags, keyboard hints, micro swatches */
--radius-sm: 10px;    /* inputs, selects, inline icon buttons, rows */
--radius-md: 12px;    /* nav buttons, primary/secondary buttons, thumbnails */
--radius-lg: 16px;    /* media cards, stat cards, batch edit card */
--radius-xl: 20px;    /* modals, dialogs, floating player dock */
--radius-pill: 999px; /* range tracks, status chips, active indicators */
```

### Elevation Tiers
Prefer `1px solid var(--border)` over shadows. Reserve shadows for floating layers only:
- **Flat (Tier 0):** Page canvas (`--page`). No border, no shadow.
- **Resting Surface (Tier 1):** Cards, sidebar, form wells (`--surface` + `1px solid var(--border)`). Shadow: `none` in dark mode; `0 1px 2px rgb(16 24 40 / 0.04)` in light mode.
- **Interactive Hover (Tier 2):** Artwork hover lift or active menu (`translateY(-2px)` on artwork cards only). Shadow: `0 8px 20px rgb(0 0 0 / 0.12)` light / `0 8px 20px rgb(0 0 0 / 0.35)` dark.
- **Floating Chrome (Tier 3):** Player dock, popovers, `.topbar-menu`, dialogs (`backdrop-filter: blur(14px)` with translucent `--surface-elevated` at `86–92%` opacity + `1px solid var(--border)`). Shadow: `0 18px 44px rgb(0 0 0 / 0.16)` light / `0 20px 50px rgb(0 0 0 / 0.5)` dark.

### Z-Index Layers
Use named layer tokens instead of arbitrary `z-index: 9999`:
```css
--z-base: 0;      /* page content & cards */
--z-sticky: 10;   /* sticky toolbars, column headings */
--z-sidebar: 20;  /* desktop/mobile sidebar & scrim */
--z-player: 30;   /* floating player dock & reveal zone */
--z-popover: 50;  /* dropdowns, .topbar-menu */
--z-dialog: 60;   /* native <dialog> modals */
--z-theater: 70;  /* fullscreen music/video theater */
```

---

## 7. Iconography, Artwork & Media Rules

- **Stroke Icons:** Uniform `20–22px` box, `fill: none`, `stroke: currentColor`, `stroke-width: 1.75`, `stroke-linecap: round`, `stroke-linejoin: round`.
- **Brand Mark:** Always use `/Puffin_Favicon.svg` at `32–34px` in the sidebar and `56px` in About Puffin. Do not recolor or distort it.
- **Artwork Aspect Ratios:**
  - Music tracks, albums, playlists: `aspect-ratio: 1 / 1`, `object-fit: cover`, `--radius-md`.
  - Videos: `aspect-ratio: 16 / 9`, `object-fit: cover`, `--radius-md`.
  - Missing artwork: Clean designed monogram or subtle tinted surface with centered minimalist glyph—never broken `<img>` icons or stock photos.
- **Artwork-First:** Real `1:1` cover art is the primary visual anchor on listening surfaces; never replace available artwork with cards, gradients, or filler. The now-playing sleeve and track rows must use the same artwork source.
- **Play Affordance:** Circular floating play/pause badge (`56–58px`) anchored to the artwork's bottom-right uses `--accent` fill with an `--accent-contrast` glyph, `--shadow-hover`, and a pointer-gated hover lift. It reflects state through `aria-pressed` and swaps play/pause icons.

---

## 8. Motion & Interaction States

### Timing & Easing
```css
--ease-out: cubic-bezier(0.22, 1, 0.36, 1);
--ease-standard: cubic-bezier(0.4, 0, 0.2, 1);
--dur-fast: 120ms;   /* hover color, press scale */
--dur-base: 200ms;   /* sidebar collapse, reveal, fades */
--dur-slow: 320ms;   /* artwork zoom, dialog entry */
```

### Reduced Motion
Always honor BOTH `@media (prefers-reduced-motion: reduce)` AND `html[data-reduce-motion="true"]`.
- Disable **nonessential** transitions and animations consistently across the entire app (not just reveal sections).
- **Explicitly disable skeleton shimmer animations** (`animation: none; background: var(--surface-sunken);`) instead of merely shrinking duration to `0.001ms`.
- Stop equalizer/playing-bar animations as well (`animation: none` or paused static bars). When playback is paused, bars become static muted indicators rather than accent-colored motion.
- Disable scroll-behavior smoothing (`scroll-behavior: auto`) and keep loading/working states readable with static indicators (e.g., subtle dotted outline or status text).

### Mandatory Interactive States (Every Control)
1. **Default:** Clean, balanced contrast.
2. **Hover (pointer devices only):** Subtle tonal background shift (`--surface-sunken`) or border strengthen (`--border-strong`). Gate hover-only visual shifts behind `@media (hover: hover) and (pointer: fine)` so touchscreens do not get sticky hover states.
3. **Focus-visible:** `outline: 2.5px solid var(--accent); outline-offset: 2px;` — **never** `outline: none` without a replacement.
4. **Active / Pressed:** Slight tactile press (`scale(0.985)` on cards/buttons, `dur-fast`).
5. **Selected / Current:** Styled with `--accent-soft` fill and `--accent` foreground (`font-weight: 600`), using the **semantically correct ARIA attribute** (see below).
6. **Disabled:** Use explicit readable tokens (`background: var(--disabled-bg); color: var(--disabled-text); border-color: var(--disabled-border); cursor: not-allowed;`) rather than relying on low `opacity: 0.45` alone, which can drop text below readable contrast.
7. **Loading:** Calm tonal skeleton placeholders matching final aspect ratios (no CLS). Subtle shimmer only when motion is allowed; static `--surface-sunken` block when reduced motion is enabled.
8. **Empty:** Calm bordered well with clear 1-line headline + optional primary next step action.
9. **Error:** `--danger-soft` background, `--danger` border/text, and clear recovery action.

### Accessibility Requirements (WCAG 2.2 AA)
- **Contrast:** Maintain at least **4.5:1** contrast for normal text, **3:1** for large text (`>= 18pt` / `24px`, or bold `>= 14pt` / `18.67px`), and **3:1** for UI component boundaries and focus indicators in both light and dark modes (including disabled states remaining legible).
- **Semantic ARIA distinction (do NOT mix these up):**
  - `aria-current="page"`: active navigation destination (sidebar links/buttons, active settings section).
  - `aria-pressed="true" | "false"`: binary toggle buttons (Shuffle, Repeat, theme toggle, CC toggle, segmented filter toggles acting as buttons).
  - `aria-selected="true" | "false"`: selected item inside a `role="tablist"` / `role="listbox"` widget (only when those roles are actually present).
- **Carousels & Menus (keyboard navigation):**
  - Horizontal carousels (`Recently played`, `Explore artists`, `Continue watching`) must support keyboard scrolling/navigation (`ArrowLeft` / `ArrowRight`, `Home` / `End`) and clearly reachable scroll buttons.
  - Popover menus (`.topbar-menu`, context actions) must support `ArrowUp` / `ArrowDown`, `Home` / `End`, `Enter`/`Space`, and `Escape` to close and restore focus.
- **Dialogs (focus management):**
  - Every `<dialog>` modal must trap keyboard focus inside the dialog while open, close on `Escape` (unless a destructive confirmation explicitly requires a button choice), and **restore focus** to the triggering element on close.
- **Screen-reader announcements:**
  - Use polite live regions (`role="status" aria-live="polite"`) for playback state changes (playing/paused/track changed), download progress milestones/completion/cancellation, metadata save confirmations, and offline/online status changes. Use `role="alert"` sparingly for critical blocking errors.

### Performance Requirements
- **Lazy-loaded artwork:** Apply `loading="lazy"` and `decoding="async"` to offscreen album/artist/video images (keep the primary above-the-fold hero eager when appropriate).
- **Zero layout shift (CLS):** Reserve explicit `aspect-ratio` (`1 / 1` music, `16 / 9` video) and fixed dimensions for artwork, thumbnails, player dock, skeletons, and chart containers across the **entire app**—not just Discover.
- **Minimize DOM churn:** Update only changed text/attributes/classes where practical instead of rebuilding large list DOM trees unnecessarily on every playback tick.
- **Smooth scrolling:** Use native CSS overflow scrolling and `scroll-snap-type` rather than heavy JavaScript scroll listeners. Gate any scroll-driven effects behind `IntersectionObserver` or `requestAnimationFrame`.
- **Resource cleanup:** Clean up event listeners, `ResizeObserver`/`IntersectionObserver` instances, `requestAnimationFrame` loops, timers, and revoked `URL.createObjectURL` handles when views change or media tracks are replaced.

---

## 9. Core Component Specs

- **Buttons:**
  - `.primary-button`: `--accent` background, `--accent-contrast` text, `--radius-md`, min-height `40px` (`44px` on mobile), `font-weight: 600`.
  - `.secondary-button`: `--surface` background, `--text` foreground, `1px solid var(--border)`, hover fills `--surface-sunken`.
  - `.danger-button`: `--danger` background, `#fff` text (or `--danger-soft` + `--danger` border for inline destructive row actions).
  - `.round-button` / `.icon-button`: `36px–44px` square/circle, transparent resting, `--surface-sunken` hover.
- **Inputs, Selects & Search:**
  - Height `40px–42px` (`44px` on mobile), `--radius-sm`, `--surface` background, `1px solid var(--border)`, focus ring `--accent`.
  - Always pair inputs with visible `<label>` or explicit `.visually-hidden` label + meaningful placeholder.
- **Range Sliders (Seek, Volume, Quality, EQ):**
  - Rounded pill track (`4–6px` height) using `--border` unfilled and `--accent` filled progress where supported.
  - Tactile circular thumb (`14–16px`), crisp border. Target a **`44px` hit area on touch devices** (`pointer: coarse` / mobile) and at least `28px` on desktop.
- **Segmented Controls (Download source, Stats range, Theme/Density):**
  - Outer track `--surface-sunken`, `padding: 3px`, `--radius-md`, `1px solid var(--border)`.
  - Active segment `--surface` with subtle border/shadow and `--text` `font-weight: 600`.
- **Dialogs (`<dialog>`):**
  - `--surface` background, `1px solid var(--border)`, `--radius-xl`, Tier 3 shadow.
  - `::backdrop`: `rgb(12 16 20 / 0.48)` with subtle `backdrop-filter: blur(5px)`.
  - Consistent header/body/footer padding (`24px`), right-aligned action buttons, keyboard `Escape` support, **focus trapping while open**, and **focus restoration** to the trigger on close.
- **Cards (Media, Artist, Stats):**
  - Keep internal structure flat: artwork -> title -> 1 metadata line -> optional compact action row.
  - Never put more than 2 action buttons directly on a compact card.
  - Use cards for discrete media items, dialogs, and form wells — not as the default wrapper for whole sections.
- **Track & Media Rows:**
  - Rows live directly on the canvas with hairline dividers: square `1:1` artwork thumbnail (`48px` comfortable / `34px` compact), title + one quieter metadata line, trailing `tabular-nums` duration.
  - Minimum row height follows density: `56px` comfortable / `46px` compact.
  - Selected/current row uses `--accent-soft` fill, a `3px` `--accent` left bar, and bold duration. Use `aria-current="true"` for the current track; never wrap the row in a card.
- **Appearance Controls:**
  - One flat, hairline-bounded section — no card wrappers. Accent options are two-tone paint-chip swatches (`64×38`) with the selected ring in `--accent`; density uses the segmented control; motion uses a checkbox and neutral pill reset.
  - Native radios may be visually overlaid but must keep keyboard arrow navigation and a visible focus ring on the label via `:has(input:focus-visible)`.

---

## 10. View-by-View Blueprint (Every Surface)

1. **App Shell (`#app-sidebar`, `.topbar`, `#sidebar-scrim`):**
   - Floating glass sidebar slab (`14px` inset, `30px` radius) over the full-bleed `.app-stage`; grouped nav (`Browse`, `Your Library`, `Tools`), pinned playlists list, bottom `Settings` button.
   - Smooth collapse (`248px` ↔ `72px`) with the sliding `.nav-lens` + `.nav-active-indicator` accent pill bar; mobile drawer uses the CSS glass fallback above `#sidebar-scrim`.
   - Centered floating topbar island holds `#mobile-menu-open` (mobile only), view dot/label, `#connection-status` (green online / red offline dot/icon), `#theme-toggle`; `.app-stage` is a flat `--page` surface with the hover-only `.ambient-glow` and centered editorial empty states (`.empty-state-mark`) — no aurora blobs, eyebrows, or orbit discs.
   - **Electron Desktop Shell (`discover-service/Puffin/`):** Preserve `[data-desktop-shell]` drag regions, `no-drag` on all interactive controls, `body[data-desktop-platform="darwin"]` macOS traffic-light clearance (`padding-top: 50px`, `padding-left: 70px`), `.window-controls` (win32/linux), `.topbar-menu`, `.desktop-install-button`, and `.update-dot`.
2. **Discover (`#discover-panel`):**
   - Calm editorial header with Refresh button (`#discover-refresh`).
   - Clear status banner (`#discover-status`) for unconfigured, rate-limited, or offline states.
   - Shimmer skeletons (`#discover-skeleton`) matching exact card aspect ratios (zero CLS).
   - Recommended artists grid, horizontal Explore row, Albums grid.
   - Artist profile `<dialog>` (`#discover-artist-dialog`) with hero image/monogram, bio, tags, albums, popular tracks, and `Find music` / `Open library` / `Search Puffin` actions.
3. **Home (`#home-panel`):**
   - Horizontal scroll carousels for Recently Played (`#recently-played-list`) with chevron scroll controls (`#recent-scroll-left/right`) and Quick Play playlists (`#quick-play-list`).
   - Clean bordered empty states when new.
4. **Listen (`#listen-panel`) & Watch (`#watch-panel`):**
   - Consistent editorial rhythm: Featured hero card -> horizontal Continue/Recent row -> searchable/filterable library grid.
   - Video cards use `16:9` thumbnails with crisp progress bars; audio cards use `1:1` artwork.
5. **Library & Playlists (`#play-panel`):**
   - Two-pane layout: quiet playlist sidebar (`#playlist-browser`) + fluid media content area (`#library-content`).
   - Crisp table/row styling for imported media with clear hover state, active playing highlight, and uncluttered row actions.
6. **Download (`#download-panel`):**
   - Segmented source switch (`Enter a link or search` / `Browse YouTube`).
   - Clean stacked form with clear Format select, resolution range slider (`240p`–`4K`), YouTube search result list with thumbnails/duration, prominent `#download-progress` bar, transfer details, cancel button, and live status.
7. **Edit (`#edit-panel`):**
   - Sticky-ready action toolbar (`Select all`, selection count, `Smart Fill`).
   - Unified Batch Metadata & Filename↔Tag mask panel (`#edit-batch-card`) using clean grid alignment.
   - Structured editable track rows (aligned under `.edit-column-headings`) with clear per-row enrichment status.
   - **Smart Fill Preview Dialog (`#smart-fill-preview`):** Diff-style before/after metadata comparison, confidence cues, and explicit confirmation buttons (`No, cancel` / `Review selected recordings`).
8. **Stats (`#stats-panel`):**
   - Header with range switcher (`All time`, `30 days`, `7 days`).
   - 4-column KPI overview strip (`Tracks`, `Videos`, `Listening time`, `Library storage`) with `tabular-nums`.
   - Listening Activity chart container (`#stats-chart`, ApexCharts styled to match `--accent`, `--border`, `--muted`, and dark mode cleanly).
   - Highlights strip + 2/3-column ranked list cards (`Most played`, `Top artists`, `Common genres`, `Favorite albums`, `Recently added`).
   - Puffin Activity counts + Recent errors list + honest privacy footnote.
9. **Player Dock (`#player-dock`, `#media-player`) & Full-Screen Player (`#player-fullscreen`):**
   - Floating frosted dock aligned to the right of the sidebar (`left: calc(inset + active-sidebar + gap)`, right/bottom inset `14px`; `8px` mobile) with hide/reveal control (`#player-reveal`) and polite live status (`#player-status`).
   - Clear 3-zone grid: Track info (monogram, title, artist, preview badge, visualizer) | Play/Pause + seek scrub + `tabular-nums` timestamps | Shuffle, Repeat/Repeat-one, disabled video expand, Speed, Queue, EQ, Close, plus mute + volume. Desktop single row `102px`; tablet two-row `140px`; mobile three-row `216px` with `>= 44px` hit areas and hidden volume.
   - Full-screen player (`#player-fullscreen`, manual `role="dialog"` with focus trap, `Escape`, focus restoration, `inert` + `aria-hidden` on `.app-shell`, and scroll lock) with generous readable Lyrics pane (active line highlighted cleanly and scrolled into view; instant under reduced motion), Queue pane, and embedded Equalizer pane. Pane buttons use `aria-pressed` and `aria-controls`.
   - Player preferences persist under `puffin.player.v1`; embedded 10-band EQ persists under `puffin.equalizer`. The seeded Preview queue is simulated until real library playback lands in Phase 4.
10. **Video Theater (`#video-theater`):**
    - Full-bleed dark `<dialog>` theater with auto-hiding top/bottom gradient overlays on 3s inactivity.
    - High-contrast subtitle overlay (`#video-subtitle-overlay`) with crisp dark backing scrim.
    - Accessible Play/Pause, seek bar, volume, speed, CC toggle (with clear disabled state when unavailable), and fullscreen button.
11. **Equalizer (`#equalizer-form`):**
    - Clean toolbar (Enable toggle + Preset select).
    - Scroll-safe 10-band fader rack (`31 Hz`–`16 kHz`) with `tabular-nums` dB readouts.
    - Preamp slider with headroom hint + custom preset save/delete row.
12. **Settings Dialog (`#settings-dialog`):**
    - Two-pane layout: left section rail (Home, Account, Appearance, Playback, Files & Storage, Downloads, Privacy, About Puffin) + scrollable content pane.
    - Appearance section renders live segmented controls for Theme, color swatches for all 5 accents, Density toggle, Reduce Motion checkbox, and Reset button.
    - Files & Storage shows clear capacity progress meter and warning banner.
    - Privacy presents scannable structured dataflow lists.
13. **Utility Dialogs (`#playlist-dialog`, `#media-details-dialog`, `#artwork-preview`):**
    - Consistent dialog shell, clear titles, clean button alignment.

---

## 11. Backend, Storage & DOM Compatibility Boundaries

**CRITICAL:** Visual redesigns must NOT alter backend behavior, break existing tests, or drop user data.

### Tech Stack (Do Not Change)
- Frontend: **Vanilla JavaScript + Vite 8 + Tailwind CSS v4 (`@tailwindcss/vite`) + DaisyUI v5 (`@plugin "daisyui"`)**. Do **not** migrate to React, Vue, Svelte, or TypeScript.
- Backends at the workspace root (copied unchanged from the original source; preserve behavior and tests):
  - `discover-service/` — FastAPI (`/api/discover`), Last.fm, Fanart.tv, MusicBrainz, Cover Art Archive, iTunes.
  - `groq-service/` — FastAPI (`/api/smart-fill`), Groq `openai/gpt-oss-20b` with Pydantic validation.
  - `pi-service/` — FastAPI Raspberry Pi downloader (`yt-dlp`, Tailscale Serve, deletes temporary copy after local save confirmation).
- Routing: root `vercel.json` defines `web`, `smart_fill`, and `discover` services and rewrites.

### Exact Persistence Contracts (Preserve Verbatim)
- **IndexedDB:** `puffin-library` (version `4`) with stores: `tracks`, `files`, `playlists`, `playHistory`, `analytics` (plus `video-progress` key).
- **`localStorage` Keys:**
  - `puffin.appearance.v1` (`{ theme, accent, density, reduceMotion }`)
  - `puffin.mediaStorageLimitBytes` (default 10 GB)
  - `puffin.equalizer`
  - `puffin.homePreferences`
  - `puffin.downloadPreferences` (legacy fallback: `puffin-pi-address`)
  - `puffin.sidebarCollapsed`
  - `puffin.discover.cache.v1`
  - `puffin.discover.seen.v1`
  - `puffin.player.v1` (`PLAYER_STATE_KEY` in `web/src/main.js` and `web/src/player.js`: `{ volume, muted, speed, shuffle, repeat }`)
- **Custom DOM Events:** `puffin:tab-changed` (dispatched by `main.js`, consumed by `stats.js`, `watch.js`, `listen.js`, `edit.js`, `discover.js`).

### Appearance Script Contract (`public/appearance.js`)
Tested by `web/test/appearance.test.js` (create from scratch in Phase 0). Must preserve:
- `html.dark` class toggle
- `html[data-accent="lime" | "violet" | "emerald" | "rose" | "amber"]`
- `html[data-density="comfortable" | "compact"]`
- `html[data-reduce-motion="true" | "false"]`
- IDs: `#theme-toggle`, `#appearance-reduce-motion`, `#appearance-motion-hint`, `#appearance-status`, `#appearance-reset`, and `[data-appearance-option]` radios.

### Root App & Electron Relationship (`web/` + `desktop/`)
- `web/` at the workspace root is the single new web app, built from scratch.
- `desktop/` at the workspace root contains the copied Electron backend (`src/main.js`, `preload.js`, download/update managers) and builds/packages the same `web/dist` output (`npm --prefix ../web run build`, `extraResources: ../web/dist`).
- Electron-only UI integrations (desktop shell/install/updater/Pi downloader hooks) are authored fresh inside the new `web/` frontend in Phase 8 from the documented behavior—never copied from the legacy frontend.
- Do not recreate the old duplicate `discover-service/Puffin/web/` frontend.

---

## 12. Verification Gates (Run After Every UI Change)

Keep **automated checks** and **manual visual checks** distinct—passing unit tests alone does not prove the app looks or behaves right in a real browser.

### A. Automated Checks
1. **Unit tests:** `cd web && npm test` (must pass all new tests).
2. **Production build:** `cd web && npm run build` (must succeed cleanly with no CSS/Vite errors).

### B. Real Interaction Tests (End-to-End / Smoke)
When changing interactive flows or shell layout, verify:
- Starting and pausing playback (audio and video).
- Switching playlists and filtering library views.
- Editing track metadata (single and batch) and cancelling/confirming Smart Fill.
- Cancelling an active download and verifying clean state reset.
- Changing appearance preferences (theme, accent, density, reduced motion).
- Reloading the page and confirming persisted state (plus testing with existing library data so migrations/layouts don't break).

### C. Manual Visual & Accessibility Checks
- Inspect across **Desktop** (`1280px+`), **Tablet** (`~768px`), and **Mobile** (`390px`) viewports.
- Check **Light & Dark modes**, at least 2 accent themes (`lime` + one alternate), and **Comfortable & Compact** density.
- Verify keyboard focus rings (`Tab` through sidebar, carousels, menus, player, dialogs), dialog focus trap/restoration, WCAG 2.2 AA contrast on muted & disabled controls, reduced-motion shimmer disable, and correct `aria-current` / `aria-pressed` / `aria-selected` usage.