# Puffin From-Scratch UI Build Plan (Staged Execution)

> **Do NOT one-shot the rebuild.** Work through **one phase at a time**, verify it thoroughly, record a completion note below, and wait for sign-off before moving to the next phase.
>
> **Companion Docs:**
> - [`DESIGN.md`](DESIGN.md) — Authoritative design rules, master tokens, accessibility, responsive, and performance contracts.
> - `.agents/skills/puffin-design-system/SKILL.md` — Puffin design system skill + `references/tokens.css`.
> - [`README.md`](README.md) — Product behavior/features reference.

---

## Root Workspace & Legacy Archive Rules (Mandatory)

- **Active app root:** `/Users/aarav/Desktop/Puffin`. All new work happens at this root: new frontend in `web/`, Electron backend integration in `desktop/`, and the copied backend services in `discover-service/`, `groq-service/`, and `pi-service/`.
- **`project/` is a read-only legacy archive.** Never edit, move, or delete anything inside `project/` during Phases 0–7.
- **Frontend is completely off-limits.** Do NOT open, read, inspect, list contents for styling, copy, screenshot, run, or otherwise use any legacy frontend file under `project/web/`, `project/discover-service/Puffin/web/`, or old UI assets. Rebuild the UI 100% from scratch from `DESIGN.md`, `README.md`, and this plan.
- **Backend only from legacy source.** The only permitted legacy use was viewing/copying the backend service files into the workspace root. They are already copied to root `discover-service/`, `groq-service/`, `pi-service/`, and Electron backend files to root `desktop/`. Do not copy any other file from `project/`.
- **Sole preserved non-backend asset:** root `Puffin_Favicon.svg` is the master brand mark used by the **Brand Icon Rule** below. No other legacy frontend asset may be copied or referenced.
- **Final cleanup:** `project/` is deleted in **Phase 8** only after the new root app passes all automated, build, interaction, and visual/a11y checks.

### Current Root Layout

```text
/Users/aarav/Desktop/Puffin/
  AGENTS.md, DESIGN.md, UI_REDESIGN_PLAN.md, README.md, vercel.json
  Puffin_Favicon.svg          # preserved master brand mark
  discover-service/           # copied FastAPI backend (unchanged)
  groq-service/               # copied FastAPI backend (unchanged)
  pi-service/                 # copied FastAPI backend (unchanged)
  desktop/                    # copied Electron backend (src, package files, backend tests)
  web/                        # NEW frontend, created from scratch in Phase 0
  .agents/skills/puffin-design-system/
  project/                    # legacy archive — DO NOT EDIT OR READ FRONTEND; delete in Phase 8
```

---

## Agent Handoff & Completion Note Rules (Mandatory)

Whenever you work on or finish a phase:
1. Read this file and check the **Phase Status Table** below to see what is already completed.
2. Work **only** on the requested phase. Do not silently jump ahead into later phases.
3. Create/edit files only at the workspace root (`web/`, `desktop/` when applicable) and this plan. Never touch `project/`.
4. Run the phase’s **Exit Criteria** checks (automated tests, build, interaction checks, and visual/a11y checks).
5. **Update this file before finishing:**
   - Change the phase’s status in the Status Table (`Pending` → `In Progress` → `Completed`).
   - Fill out that phase’s **Completion Note** block with: date, exact files touched, what changed, checks run + pass/fail results, and anything left unchecked (e.g., manual visual checks) for the next agent or owner.
6. Never alter backend behavior in root `discover-service/`, `groq-service/`, `pi-service/`, `desktop/src/`, or `vercel.json`; never alter documented storage schemas or `appearance.js` hooks.
7. Never use the legacy frontend as a visual, structural, or code reference. Visual truth is `DESIGN.md`, the active phase below, and completed phases of the new root app.

---

## Visual Source of Truth (Mandatory)

- **Use:** `DESIGN.md`, `README.md`, the active phase specification, and already-built surfaces from completed phases of the new root app.
- **Never use:** any pre-redesign legacy UI (markup, styles, scripts, assets, screenshots, running app, layout patterns).
- **Brand mark exception:** root `Puffin_Favicon.svg` may be refined in colors/shapes per the **Brand Icon Rule**.

---

## Brand Icon Rule (Keep Identity, Refresh Shape & Colors)

- **Start from root `Puffin_Favicon.svg`** (the preserved Puffin mark). **Do not** replace it with a generic music note or unrelated bird icon.
- **Refine its colors and shapes** to match `DESIGN.md`:
  - Keep the silhouette crisp and legible at `16px–34px` in the sidebar/favicon and at `192px–512px` for PWA icons; use simplified geometry without blur/heavy filter noise.
  - Use restrained, trustworthy Puffin colors: charcoal tile with lime/olive beak and soft-white note, harmonious with the charcoal + muted-lime dark and warm-paper + deep olive-lime light `--accent` scheme.
  - Keep clean legibility on dark `#0d0e10` and light `#fafafa` surfaces.
- Output derived assets into the new root app (`web/public/Puffin_Favicon.svg`, `web/public/favicon.svg`, `web/public/icons/*`). Never use or copy old files from `project/web/`.

---

## Phase Status Table

| Phase | Name | Status | Depends On | Notes |
| --- | --- | --- | --- | --- |
| 0 | From-Scratch Web Scaffold, Brand Mark & Token Foundation | Completed | — | Fresh `web/` project, tokens, DaisyUI v5 mapping, SVG refresh |
| 1 | App Shell, Navigation & Topbar | Completed | Phase 0 | Floating liquid-glass shell, sliding nav lens, mobile drawer, topbar island, focus & `aria-current`; 2026-12-29 UX/security/perf hardening pass (see addendum) |
| 2 | Player Dock & Full-Screen Music Player | Completed | Phase 1 | Frosted dock aligned to sidebar, full-screen lyrics/queue/embedded EQ, visualizer, live regions; seeded Preview queue simulated until Phase 4 |
| 3 | Discover & Home Views | Completed | Phase 1 | Cards, skeletons, carousels, Artist Profile dialog; 2026-12-29 completion (see note) |
| 4 | Library, Playlists, Listen & Watch | Pending | Phase 1, 2 | Two-pane library, media rows, hero cards, zero CLS |
| 5 | Download, Edit & Smart Fill Tools | Pending | Phase 1 | Forms, quality slider, batch edit, Smart Fill diff dialog |
| 6 | Equalizer, Video Theater & Utility Dialogs | Pending | Phase 2 | 10-band EQ, theater overlays, focus trapping |
| 7 | Stats Dashboard & Settings (8 Panels) | Pending | Phase 0, 1 | Responsive KPI strip, ApexCharts, Settings dialog |
| 8 | Electron Integration, Final Audit & Legacy Cleanup | Pending | Phases 0–7 | Root `desktop/` integration, full audit, delete `project/` |

---

## Phase 0 — From-Scratch Web Scaffold, Brand Mark & Token Foundation

- **Scope:** New root `web/` (fresh `package.json`, `vite.config.js`, `index.html`, `src/`, `public/`, tests), root `Puffin_Favicon.svg` → new `web/public/` icons, root `UI_REDESIGN_PLAN.md`.
- **What to do:**
  1. Create the **entire `web/` frontend from scratch** (do not copy any file from `project/`). Use Vanilla JS + Vite 8 + Tailwind CSS v4 (`@tailwindcss/vite`) + DaisyUI v5 (`@plugin "daisyui"`), with a clean module layout you define for the new app. Add the test runner and baseline tests (including `appearance.test.js` for the documented appearance contract).
  2. Refresh the preserved root `Puffin_Favicon.svg` shapes/colors per the **Brand Icon Rule**; write matching `web/public/Puffin_Favicon.svg`, `web/public/favicon.svg`, and generated `web/public/icons/*` PNGs.
  3. Build `web/src/styles.css` on the authoritative tokens from `DESIGN.md` and `.agents/skills/puffin-design-system/references/tokens.css`: light/dark neutrals, all 5 accents (`lime`, `violet`, `emerald`, `rose`, `amber`), typography, spacing, radii, motion, disabled tokens, `--z-*` layers.
  4. Disable DaisyUI default themes and map DaisyUI semantic variables (`--color-base-*`, `--color-primary*`, `--color-success/warning/error/info`) to Puffin tokens so DaisyUI never injects default purple/neon colors.
  5. Add baseline pointer-gated hover conventions, `:focus-visible` ring (`2.5px solid var(--accent)`), and reduced-motion handling (including skeleton shimmer `animation: none`) for both `prefers-reduced-motion: reduce` and `html[data-reduce-motion="true"]`.
  6. Add `web/public/manifest.webmanifest` and `<meta name="theme-color">` synced to `--page` (`#fafafa` light / `#0d0e10` dark), plus Vite proxy config matching `vercel.json` (`/api/discover` → `127.0.0.1:8001`, `/api/smart-fill` as documented) without changing backend behavior.
- **Libraries & Skills to Use:**
  - **Libraries:** Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), DaisyUI v5 (`@plugin "daisyui"`).
  - **Skills:** `puffin-design-system`, `antislop-ui`, `frontend-design`.
- **Exit Criteria:**
  - `cd web && npm test` passes.
  - `cd web && npm run build` succeeds cleanly.
  - Light, Dark, and all 5 accents render valid tokens with WCAG 2.2 AA contrast.
  - New Puffin SVG is crisp at `16px`, `32px`, and `192px+`; no legacy frontend file was read or copied.
- **Completion Note:**
  - _Status:_ Completed
  - _Date / Agent:_ Sat Dec 26 2026 / Freecode coding agent
  - _Files Changed:_
    - `UI_REDESIGN_PLAN.md` (Phase 0 status + completion note)
    - `Puffin_Favicon.svg` (refreshed master brand mark)
    - `web/package.json`, `web/package-lock.json`, `web/.gitignore`
    - `web/vite.config.js`, `web/vitest.config.js`, `web/index.html`, `web/src/main.js`, `web/src/styles.css`
    - `web/public/appearance.js`, `web/public/manifest.webmanifest`, `web/public/Puffin_Favicon.svg`, `web/public/favicon.svg`, `web/public/icons/icon-{16,32,180,192,512,maskable-512}.png`
    - `web/public/artwork/harbor-lights.svg`, `web/public/artwork/low-tide.svg`, `web/public/artwork/copper-sky.svg` (original sample covers for the foundation preview)
    - `web/index.html`, `web/src/styles.css`, `web/src/main.js` (desktop-only ambient hover glow wired to artwork and accent swatches, with curated `--glow-*` dominant tone tokens)
    - `artifacts/puffin-glow-theme-violet.png`, `artifacts/puffin-glow-artwork-copper.png` (ambient gradient captures)
    - `web/scripts/generate-icons.mjs`
    - `web/test/appearance.test.js`, `web/test/tokens.test.js`, `web/test/assets.test.js`, `web/test/config.test.js`
    - `DESIGN.md`, `.agents/skills/puffin-design-system/SKILL.md`, `.agents/skills/puffin-design-system/references/tokens.css` (synced type tokens, artwork-first, accent-restraint rules)
    - `artifacts/puffin-*.png` (fresh foundation preview screenshots)
  - _Summary:_ Created a fresh root `web/` scaffold on Vanilla JS + Vite 8 + Tailwind CSS v4 (`@tailwindcss/vite`) + DaisyUI v5 with no framework or legacy imports. `styles.css` carries the authoritative refined charcoal + muted-lime dark / warm-paper + deep olive-lime light neutrals, 5 accents (`lime` default, `violet`, `emerald`, `rose`, `amber`) with `--accent-hover`, status tokens, typography, spacing, radii, elevation, motion, and `--z-*` layers; DaisyUI default themes are disabled (`themes: false`) and its semantic variables map to Puffin tokens. Added pointer-gated hover, `:focus-visible` ring (`2.5px solid var(--accent)`), and reduced-motion handling (including skeleton `animation: none`) for both the media query and `html[data-reduce-motion="true"]`. Implemented the classic head script `public/appearance.js` (exposes `window.PuffinAppearance`, persists/sanitizes `puffin.appearance.v1`, sets `html.dark`, `data-accent`, `data-density`, `data-reduce-motion`, syncs `theme-color` to `#fafafa`/`#0d0e10`) wired into the Phase 0 foundation preview page. Refreshed `Puffin_Favicon.svg` keeping its tile/beak/note identity with a charcoal tile, lime/olive beak, and soft-white note, copied public SVGs, and regenerated PNG icons via `web/scripts/generate-icons.mjs`. Added manifest, Vite proxy for `/api/discover` (`127.0.0.1:8001`) and `/api/smart-fill` (`127.0.0.1:8002`, overridable via `PUFFIN_SMART_FILL_ORIGIN`). Added baseline tests for the appearance contract, tokens/contrast/DaisyUI mapping/reduced motion, assets/manifest/stack constraints, and build config. `index.html` is a Phase 0 foundation verification page, not the Phase 1 app shell. After a design critique, the foundation preview was rebuilt as an editorial “listening room”: slim topbar, oversized `--type-hero` headline, large square original artwork with now-playing progress and accent play/pause control, a flat artwork-led track list on the canvas (three sample tracks + quiet skeleton row), a single hairline-bounded “Make it yours” appearance strip with paint-chip accent swatches, and open Material/Voice specimen columns — no card wrappers around sections. Lime is reserved for active playback, selected/current track, progress fill, selected swatch ring, and focus. Track selection/play-pause in the preview is simulated, audio-free state for verifying selected/paused/playing treatments; `initPreview()` in `web/src/main.js` only switches the hero artwork, title, artist, duration, progress, and state attributes. Pressing Tab shows the focus ring on controls; visually hidden radio inputs hand keyboard focus to their visible labels via `:has(input:focus-visible)` while preserving Arrow-key group navigation. Track rows measure 56px comfortable / 46px compact with 48px / 34px artwork thumbnails, and paused equalizer bars stop animating and turn muted.
  - _Checks Run:_
    - `cd web && npm test` — PASS (4 test files, 27 tests), including the charcoal/lime token set, the desktop-only ambient glow markup/media-query/reduced-motion contract, all 5 accents with `--accent-hover` contrast, legacy stored accent `blue` sanitizing to `lime`, refreshed brand-mark colors, and `#fafafa` theme-color/manifest values. Preview CSS uses no hardcoded hex colors and never uses `outline: none` for focus handling.
    - `cd web && npm run build` — PASS (Vite 8 build; `appearance.js`, manifest, icons, and sample artwork copied to `dist/`; built CSS contains no DaisyUI default purple tokens).
    - Headless Chrome 159 against `vite preview` (1280/768/390 widths), 0 console errors, all 5 artwork images loaded: defaults light/lime/comfortable with `--page #fafafa`, `--accent #4d7c0f`, `--accent-hover #3f6212`; dark toggle updates tokens to `--page #0d0e10`, `--accent #a3e635`, `--accent-hover #bef264`, syncs `meta[name="theme-color"]` from `#fafafa` to `#0d0e10`, and toggles `aria-pressed`; track row measures 56px comfortable / 46px compact with 48px / 34px artwork; selecting “Low Tide” switches hero artwork, title, artist, duration, progress, and `aria-current`; play/pause toggles `aria-pressed`, “Now playing”/“Paused”, and `data-preview-state`; violet + compact updates accent/hover (`#ceb2f8` / `#dcc9fb`) and persists across reload; the reduce-motion control and `prefers-reduced-motion` emulation both stop skeleton shimmer and equalizer bars (`animation: none`); reset restores light/lime defaults; keyboard Tab shows the lime accent focus ring on `#theme-toggle`; ArrowRight on the accent radio group moves lime → violet and shows the violet label focus ring; no horizontal overflow (scrollWidth − innerWidth = 0) at 1280, 768, 390; mobile controls are 44px tall.
    - Screenshots inspected at desktop (light lime, dark lime, paused Low Tide, dark violet compact, dark emerald), tablet, mobile (top fold + full page), a focus-ring crop, plus an icon contact sheet (16/32/192/maskable); the refreshed charcoal/lime SVG and derived PNGs are crisp at 16px, 32px, and 192px+.
    - `project/` was not read or copied; backend files under `discover-service/`, `groq-service/`, `pi-service/`, `desktop/src/`, and `vercel.json` were not modified.
  - _Remaining / Manual Checks:_
    - Real-device Safari/Firefox and physical mobile/touch verification remain manual; only headless Chrome 159 (light/dark, 1280/768/390) was checked here.
    - The `/api/smart-fill` proxy target defaults to `http://127.0.0.1:8002` (no documented port was found); override with `PUFFIN_SMART_FILL_ORIGIN` when the local Smart Fill service uses another origin.
    - Requested skill `antislop-ui` was not available; `anti-slop-design` and `frontend-design` were used alongside `puffin-design-system`.
    - Ambient hover glow re-verified in headless Chrome 159 at 1280×900, 0 console errors: visible layer only on `(min-width: 1024px) and (hover: hover) and (pointer: fine)`, hidden at 390px mobile; hovering hero art / sample art / accent swatches activates the glow with `#2a5e6b` / `#6f9d93` / `#d97852` / accent color, transitions from `translateY(-16px) scale(1.015)` to identity and `opacity 0.34` light / `0.42` dark; play button, track-row text, reset button, material chip, and status dot stay inactive; reduce-motion sets `transitionDuration: 0s` and `transform: none`; no horizontal overflow.
    - Backend services were not started or run in Phase 0; integration against live local services begins in Phase 3+.
    - The foundation preview's track selection, now-playing metadata, progress, and play/pause state are simulated, audio-free demo interactions labeled “Preview” — real playback and library data arrive in later phases.
    - Disabled text token contrast is 4.68 (light) / 4.16 (dark); the dark value sits below 4.5 but is kept as the authoritative `DESIGN.md` value (WCAG exempts inactive controls), and the tokens test enforces a ≥4.0 floor for disabled only.

---

## Phase 1 — App Shell, Navigation & Topbar

- **Scope:** New `web/src` shell: `#app-sidebar`, collapsed state (`72px`), mobile drawer + scrim (`#sidebar-scrim`), pinned playlists, `.topbar`, `#connection-status`, `#theme-toggle`, base button/input/focus primitives.
- **What to do:**
  1. Author the app shell markup and styles fresh from `DESIGN.md`: sidebar geometry (`248px` expanded / `72px` collapsed), hairline borders, `.nav-active-indicator`, pinned playlists, logical navigation for Discover, Home, Listen, Watch, Library/Play, Download, Edit, Stats, Settings.
  2. Build base primitives: `.primary-button`, `.secondary-button`, `.danger-button`, `.icon-button`, `.round-button`, form inputs/selects, focus ring, disabled tokens, and pointer-only hover states.
  3. Ensure `aria-current="page"` on active nav links, `aria-pressed` on toggle buttons, visible `:focus-visible` (`2.5px solid var(--accent)`), skip link + `<main id="main-content">`, and `>= 44px` touch targets on mobile (`< 640px`).
  4. Implement sidebar collapse persistence (`puffin.sidebarCollapsed`), mobile drawer with scrim, `Escape` close, focus management/trap, and focus restoration to `#mobile-menu-open`; respect reduced motion.
  5. Implement the documented `appearance.js` contract (`html.dark`, `data-accent`, `data-density`, `data-reduce-motion`) and `#theme-toggle` with `puffin.appearance.v1` persistence.
- **Libraries & Skills to Use:**
  - **Libraries:** Tailwind CSS v4, DaisyUI v5 (themed to Puffin tokens), optional `motion` only if pure CSS cannot achieve a subtle indicator transition.
  - **Skills:** `puffin-design-system`, `impeccable`, `web-design-guidelines`, `antislop-layoutmobile`.
- **Exit Criteria:**
  - `cd web && npm test` + `cd web && npm run build` pass.
  - Sidebar expands/collapses cleanly and remembers `puffin.sidebarCollapsed` across reload.
  - Mobile drawer opens/closes with scrim, `Escape`, focus trap, and restores focus to `#mobile-menu-open`.
  - Topbar stays uncluttered at Desktop (`>= 1024px`), Tablet (`640–1023px`), and Mobile (`< 640px`); zero horizontal overflow at `390px`.
- **Completion Note:**
  - _Status:_ Completed
  - _Date / Agent:_ Sun Dec 27 2026 / Freecode coding agent
  - _Files Changed:_
    - `web/index.html` (floating-glass shell markup: `.app-stage` wraps `.ambient-glow`, `.stage-atmosphere`, and `.app-main`; `.topbar-track` > `.topbar` island with `.topbar-view-dot`, `#topbar-view-label`, `#connection-status`, `.theme-icon-stack` + `#theme-toggle`; inset `#app-sidebar` with `.nav-lens`, brand, collapse/close, nav groups, `#pinned-playlists`, footer Settings; each `.view-panel` has `.view-header` + `.view-orbit` numeral/disc and an editorial `.empty-state` with `.empty-state-mark`; all existing IDs, ARIA hooks, and the exact `.ambient-glow` markup preserved)
    - `web/src/styles.css` (Phase 1 shell section after the marker rebuilt as floating glass chrome: 14px-inset 30px-radius sidebar slab, centered topbar island, aurora `.stage-blob` + grain atmosphere, sliding `.nav-lens` + active indicator, view-orbit/empty-state primitives, `html.glass-ready` transparency (desktop sidebar scoped to `>= 1024px` so the mobile drawer keeps CSS glass), CSS glass fallback, pointer-gated sheen, view-enter motion, tablet 620px topbar cap, reduced-motion disables for both the media query and `html[data-reduce-motion="true"]`; tokens/base untouched, still no hex after the marker)
    - `web/src/glass.js` (new: `initLiquidGlass` for `@daniluk/liquid-glass/browser` — `.app-stage` base capture + `bgRenderer`, topbar/sidebar/nav-lens registration, visual/lens params, appearance/shell/tab/breakpoint recapture, pointer sheen, reduced-motion skip/teardown, CSS fallback on init failure, observer/listener cleanup)
    - `web/src/shell.js` (sliding nav-lens engine with rAF/timeout/ResizeObserver/resize/transitionend updates + `updateLens()` API; drawer `inert` + `aria-hidden` now applies to both `.app-main` and `.topbar` and clears before focus restoration; destroy cleanup)
    - `web/src/main.js` (bootstraps `initLiquidGlass(document, window)` after shell)
    - `web/package.json` (adds the single runtime dependency `@daniluk/liquid-glass@0.0.1`)
    - `web/test/glass.test.js` (new: mocked liquid-glass module tests for landmark guard, element registration + params, stage base renderer, `puffin:tab-changed` recapture, `prefers-reduced-motion` / `data-reduce-motion` skip + toggle back, fallback on init failure, desktop-only sidebar/lens sync, destroy)
    - `web/test/assets.test.js` (dependency assertion now permits only `@daniluk/liquid-glass`; added liquid-glass markup/module contract; `src/glass.js` added to the legacy-reference scan)
    - `web/test/shell.test.js` (asserts drawer inert/`aria-hidden` on `.topbar` and cleanup)
    - `DESIGN.md` (principle 3 clarifies glass is reserved for shell chrome; new "Liquid Glass Shell Material" section; App Shell blueprint updated)
    - `artifacts/phase1-desktop-1280-light.png`, `artifacts/phase1-desktop-1280-collapsed.png`, `artifacts/phase1-desktop-1280-dark-lime.png`, `artifacts/phase1-desktop-1280-dark-violet-compact.png`, `artifacts/phase1-desktop-1280-rose-compact.png`, `artifacts/phase1-desktop-1280-focus.png`, `artifacts/phase1-desktop-1280-reduced-motion.png`, `artifacts/phase1-tablet-768-light.png`, `artifacts/phase1-tablet-768-drawer-open.png`, `artifacts/phase1-mobile-390-light.png`, `artifacts/phase1-mobile-390-drawer-open.png`, `artifacts/phase1-mobile-390-download.png`, `artifacts/phase1-mobile-390-dark-rose-compact.png` (fresh headless Chrome captures)
    - `web/public/appearance.js`, backend services, `vercel.json` unchanged
  - _Summary:_ Rebuilt the Phase 1 shell as a **floating glass instrument** that shares no layout with the superseded design. **Structure:** a full-bleed `.app-stage` holds the preserved `.ambient-glow`, a subtle aurora/grain `.stage-atmosphere`, and `.app-main`; the sidebar is a 14px-inset glass slab (248px expanded / 72px collapsed, 30px radius) and the topbar is a centered floating glass island (54px tall, 560px desktop / 620px tablet / full-width mobile, 27px radius) centered over the content column. **Liquid glass:** `web/src/glass.js` mounts `@daniluk/liquid-glass` on `.app-stage` (canvas z-index 10; `.app-shell` has no stacking context so topbar-track z 11 and sidebar z 20 sit above it) and registers `.topbar`, `#app-sidebar` (desktop only), and `.nav-lens` (desktop only) at layer 0/0/1 with locked params `blend:0, refr:2.8, bezelWidth:26, dispStr:0.016, edgeBlur:0.72, frostBlur:18, glassBlur:1.5, frost:0.42, specularOpacity:0.24, bgCaptureInterval:140`; `bgRenderer` paints `--page` + a faint `--accent` radial. Under `html.glass-ready[data-glass="webgl"]`, topbar and desktop sidebar go transparent so the shader shows through, with a `::before` readable veil + hairline ring and a fine-pointer `::after` sheen (`--sheen-x/y/opacity`); the mobile drawer keeps the CSS glass fallback above the scrim. Reduced motion (system or `data-reduce-motion="true"`) or WebGL failure mounts no canvas and records `data-glass="reduced|fallback"`; the library's injected focus-ring vars are overridden to `2.5px solid var(--accent)`. Captures refresh on `puffin:tab-changed`, shell attribute changes, breakpoint changes, appearance mutations (140/440/820ms), and the 140ms interval. **Navigation:** the active pill is now the sliding `.nav-lens` (`--lens-x/y/w/h` from real rects, `--ease-spring` 520ms, ResizeObserver/resize/transitionend aware, graceful JSDOM no-op) plus an accent bar; all 9 destination panels keep their IDs, headings, and routes, and each gets an editorial empty state (hairline gradient rule, accent mark, oversized `--type-feature` headline) and a decorative `.view-orbit` numeral/record disc. **Motion:** `0/60/110ms` view-enter stagger, 46s orbit spin, 5.5s empty-mark breathe, 26/34/40s aurora drift, 480ms sidebar width, 420ms drawer (`--ease-drawer`), 480ms topbar track + theme sun/moon stack; every animation/transition is explicitly disabled under both reduced-motion paths and the sheen pseudo-element is hidden. **Contracts:** `puffin.sidebarCollapsed`, `puffin.appearance.v1`, `puffin:tab-changed`, appearance hooks, `#app-sidebar`/`#sidebar-collapse`/`#sidebar-scrim`/`#mobile-menu-open`/`#pinned-playlists`/`#connection-status`/`#theme-toggle`/`#shell-status`/`#appearance-status`/`#main-content`, ARIA hooks, and all primitive classes are preserved; stack remains Vanilla JS + Vite 8 + Tailwind CSS v4 + DaisyUI v5.
  - _Checks Run:_
    - `cd web && npm test` — PASS (6 test files, 44 tests), including the new glass tests (mocked `@daniluk/liquid-glass/browser`): mount/register topbar + desktop sidebar + lens with `bgElement: .app-stage`, stage base renderer fills, `puffin:tab-changed` recapture, reduced-motion skip and live attribute toggle back to WebGL, constructor failure → `fallback`, below-1024px desktop layer sync + removal, destroy cleanup; plus shell drawer `.topbar` inert/restore and the updated dependency allowlist (`['@daniluk/liquid-glass']`, no React/Vue/Svelte/TypeScript).
    - `cd web && npm run build` — PASS (Vite 8.4.6, 9 modules; `dist/assets/index-*.js` 306.62 kB / 100.00 kB gzip including the bundled liquid-glass module; CSS 81.95 kB / 15.65 kB gzip; no warnings).
    - Headless Chrome 159 (CDP) against `vite preview`, 0 console errors (one benign SnapDOM text-wrap warning on some captures): 1280×860 → `data-glass="webgl"`, 1 canvas at z-index 10, `.app-shell` z auto, sidebar rect `14,14 248×832` radius 30, topbar island 560×54 centered over the content column, lens rect matches the active button exactly (incl. after collapse to 72px, `lensX 12` with active `x 27 w 46`, and after navigating to Library/Listen), zero horizontal overflow; dark/lime, dark/violet/compact, light/rose/compact all resolve correct tokens, lens height drops 44→38 in compact, and recapture settles (no stale snapshot after 140/440/820ms); reduced motion → `data-glass="reduced"`, 0 canvases, `glass-ready` removed, disc/blob/panel animations `none`, transitions `0s`, sheen hidden, CSS glass fallback visible, and toggling back restores WebGL + 46s orbit spin; 768×1024 → centered 620px island, zero overflow, drawer opens with CSS glass (backdrop blur) above scrim, `inert` on main + topbar, focus on `#mobile-menu-close`, Escape closes and restores focus/inert; 390×844 → topbar 10..380, view label/dot hidden, drawer 300px glass, no overflow on `#watch`/`#download`; Tab shows the accent `2.5px` focus ring on skip link/brand/collapse (Chrome reports 2px snapped width).
    - Screenshots visually inspected from `artifacts/phase1-*.png`: desktop light, collapsed, dark lime, dark violet compact, rose compact Listen, focus ring, reduced-motion fallback, tablet light, tablet drawer, mobile light, mobile drawer, mobile Download, mobile dark rose compact.
    - `project/` was not read, opened, copied, or captured; backend files under `discover-service/`, `groq-service/`, `pi-service/`, `desktop/src/`, and `vercel.json` were not modified.
  - _Remaining / Manual Checks:_
    - Real-device Safari/Firefox and physical touch verification remain manual; only headless Chrome 159 (WebGL/software GL) was exercised here. Safari's handling of `backdrop-filter` + WebGL / `.nav-lens` and the reduced-motion CSS fallback should be spot-checked on real hardware.
    - The glass shader triggers a benign `[SnapDOM] Some text may wrap differently in the capture` console warning from the library on some text captures; it does not affect rendering. If it becomes noisy, pass `reconcile` or silence the library in a later phase.
    - Actual GPU frame-rate of the WebGL shader (base capture every 140ms + sheen) was only observed via headless Chrome screenshots, not profiled on low-end hardware; drop `bgCaptureInterval` or disable the sheen if needed in Phase 8.
    - Appearance accents/density/reduced-motion were driven through the `window.PuffinAppearance` contract via CDP (the shell page intentionally has no accent/density radio controls until Phase 7 Settings); browser back/forward across hash changes and `puffin:tab-changed` recapture in a live browser were exercised in JSDOM/unit tests and partially via `#listen`/`#watch`/`#download` hash loads rather than full history traversal.
    - Electron desktop-shell integration (`[data-desktop-shell]`, drag regions, window controls) is deferred to Phase 8 as planned.
  - _Review Hardening Addendum — Tue Dec 29 2026 / Freecode coding agent:_
    - _Files Changed:_ `web/index.html`, `web/src/shell.js`, `web/src/styles.css`, `web/vite.config.js`, `vercel.json`, `pi-service/app.py`, `pi-service/test_app.py`, `web/test/config.test.js`, `web/test/shell.test.js`, `web/test/tokens.test.js`, `web/package.json`, `web/package-lock.json`, `desktop/package-lock.json`, `DESIGN.md`, `.agents/skills/puffin-design-system/references/tokens.css`, regenerated `web/public/icons/*.png`, and this plan. `project/` was not read or modified.
    - _Summary:_ Removed the decorative numbered orbit from markup, CSS, and tests. Converted all sidebar navigation (brand, 9 destinations, and Settings) to real `<a href="#view" data-view="…">` links with normal `pushState` history on view changes (`replaceState` for the initial entry), `popstate`/`hashchange` listeners, and unmodified-click handling that leaves Ctrl/Meta/Shift/Alt and `target` clicks to the browser. Hardened the drawer focus trap to ignore `hidden`, `aria-hidden`, disabled, and computed `display:none`/`visibility:hidden|collapse` controls (on the element or ancestors), with focus restoration for Escape, close button, scrim, and nav selection; resizing an open drawer to desktop closes it and moves focus to the active nav link, never a hidden mobile control. Fixed the mobile drawer showing the desktop-only collapse button by raising the `.sidebar-head .sidebar-collapse` rule above `.icon-button`, and added a regression test. Made reduced motion explicitly `animation: none !important` for both `prefers-reduced-motion: reduce` and `html[data-reduce-motion="true"]`. Hardened the sidebar for 25 pinned playlists with long names: pinned list and nav scroll independently with overscroll containment, ellipsis names, empty-state CTA, 216px sidebar on 1024–1279px laptops with tighter nav rhythm, and a real next action in every one of the 9 empty states. Darkened light `--muted` from `#71717a` to `#5f5f68` so 11–13px muted text clears 4.5:1 over tinted glass/sidebar surfaces, mirrored in `DESIGN.md` and the skill reference tokens. Added security headers (CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`) to `vercel.json` and mirrored them for Vite dev/preview; added them to all `pi-service` responses. Guarded `/api/search` with env-configurable per-client sliding-window rate limit, atomic per-client cooldown, bounded TTL cache (copy-isolated), concurrency semaphore with queue timeout, subprocess timeout, and `Retry-After`/`429`/`503`/`504` responses; cache hits return `cached: true`. Upgraded `web` `sharp` to `^0.35.6` (resolves the high libvips/libheif/librsvg advisory; `npm audit` now 0) and ran non-force `npm audit fix` in `desktop` (removed the critical `cross-spawn` advisory; 12 toolchain advisories remain and are listed below).
    - _Checks Run:_ `cd web && npm test` — PASS (6 files, 56 tests); `cd web && npm run build` — PASS (Vite 8.4.6, CSS 93.09 kB / 16.82 kB gzip, JS 307.78 kB / 100.38 kB gzip); `cd pi-service && python3 -m unittest test_app -q` — PASS (36 tests, including new `SearchGuardTests`); `cd desktop && npm test` — PASS (9/9); `cd web && npm audit` — 0 vulnerabilities. Headless Chrome 159 (CDP) against the preview build with 25 long-named pinned playlists, 0 console/network/CSP errors: 1440×900, 1280×800, 1100×800, 1024×768 desktop and 390×844 @2x mobile, zero horizontal overflow everywhere; pinned list scrolls internally at all sizes (169px / 69px / 112px / 81px tall at 900 / 800 / 800 / 768 viewport heights), 25/25 long names truncate with ellipsis and never overflow the sidebar, footer stays visible; 1024×768 sidebar is 216px; all 9 views expose a visible empty-state action link; history length grows on navigation and Back/Forward restore the expected panel and hash; mobile drawer opens from the keyboard, focuses `#mobile-menu-close`, makes `.app-main` inert, only shows the close control (collapse button computed `display:none`), traps Tab/Shift+Tab between the brand and Settings, scrolls the pinned list, and restores focus to `#mobile-menu-open` on Escape and close-button dismissal; resizing the open drawer to desktop closes it with focus on the active nav link; computed animations are active at baseline and `animationName: none` under both reduced-motion paths. Contrast was sampled from real screenshot pixels behind every visible ≤13px text element in light/dark, comfortable/compact, desktop and mobile-drawer states: 0 failures, light minimum 4.74:1, dark minimum 4.77:1 (tokens: 11px eyebrow, 12px caption, 13px secondary; 11px uppercase eyebrows remain readable at real size and were not enlarged). Screenshots visually checked for desktop light pinned, 1024px pinned, mobile open drawer, and dark/narrow captures.
    - _Remaining / Manual Checks:_ `pi-service/app.py` and `vercel.json` were changed intentionally at the user's explicit request (search resource guards and security headers) despite the standing "do not modify backend/vercel.json" rule; CORS, services, and rewrites were left intact. `/api/search` guards are covered by hermetic helper/handler unit tests, not a live yt-dlp/YouTube load test. `desktop` still reports 12 advisories (7 moderate, 5 high) from Electron 39 and the electron-builder/tar/minimatch toolchain because the only fix is a breaking Electron/build-tool major upgrade, which was not applied. Phase 1 still renders only static empty states, so untrusted media metadata/filename rendering does not exist yet; the frontend scan confirms no `innerHTML`/HTML sinks and only CSSOM style writes, and later phases must keep using `textContent`/attribute APIs. The Download empty-state action routes to Discover/Library because the download form is not due until Phase 5. Real Safari/Firefox and physical-device checks remain manual. All addendum changes are uncommitted and unpushed.
  - _View Geometry & Flat Stage Follow-up — Tue Dec 29 2026 / Freecode coding agent:_
    - _Files Changed:_ `web/index.html`, `web/src/styles.css`, `web/src/glass.js`, `web/test/glass.test.js`, `web/test/config.test.js`, `DESIGN.md`, and this plan. `project/` was not opened, read, or modified.
    - _Summary:_ Centered every view on the Watch reference geometry: all 9 `.view-panel` views share `max-width: 1440px; margin-inline: auto` and `padding: clamp(20px, 4vh, 36px) var(--content-pad-inline) var(--content-pad-bottom)`; `.view-header`, `.view-heading`, and `.empty-state` are centered (removed per-view max-width overrides and the empty-state left accent bar) and content sits slightly lower than the old Watch baseline. Removed the "BROWSE / YOUR LIBRARY / COLLECTION / AUDIO" eyebrows above view headers (sidebar group labels remain as navigation structure). Removed the green/accent stage wash completely: deleted `.stage-atmosphere`, `.stage-blob*` markup/CSS/keyframes and reduced-motion references; `glass.js` `drawStageBase` now fills flat `--page` only (no accent radial), while the hover-only `.ambient-glow` stays.
    - _Checks Run:_ `cd web && npm test` — PASS (7 files, 71 tests, including updated flat-stage renderer expectation and new centering/no-eyebrow/no-blob contracts); `cd web && npm run build` — PASS. Headless Chrome 159 confirmed all 9 views render identically centered with 0 eyebrows and 0 stage blobs, background samples neutral (max channel delta 0 light / 3 dark), and no horizontal overflow at 1440×900, 1280×800, 1024×768, 768×1024, and 390×844.
    - _Remaining / Manual Checks:_ Real-device visual pass remains manual; all changes are uncommitted and unpushed.
---

## Phase 2 — Player Dock & Full-Screen Music Player

- **Scope:** `#player-dock`, `#player-reveal`, `#media-player` (`.player-bar`), `#player-visualizer`, `#player-fullscreen` (Lyrics, Queue, embedded Equalizer panes).
- **What to do:**
  1. Design the floating player dock aligned to `--sidebar-width` (`left: 248px` / `72px` / `8px` mobile) using `--z-player` and Tier 3 elevation, frosted/tonal surface per `DESIGN.md`.
  2. Build 3 balanced zones: track info/artwork | Play/Pause + timeline scrub | secondary actions (Video expand, Shuffle, Repeat, Queue, EQ, Speed, Close), with `tabular-nums` timestamps.
  3. Implement timeline/volume/speed controls with `>= 44px` touch hit area on coarse pointers/mobile and `>= 28px` on desktop; ensure keyboard operation.
  4. Build `#player-fullscreen` from scratch: calm high-contrast synchronized lyrics (clear active line, generous line height), crisp queue rows, clean pane switching (`aria-pressed` for toggle buttons, `aria-selected` only in tabs/listbox semantics).
  5. Add `role="status" aria-live="polite"` announcements for play/pause/track changes; respect reduced motion for visualizer/transitions.
- **Libraries & Skills to Use:**
  - **Libraries:** Tailwind CSS v4, DaisyUI v5, optional `@formkit/auto-animate` for subtle queue transitions (disabled under reduced motion), CSS transitions.
  - **Skills:** `puffin-design-system`, `motion`, `web-design-guidelines`.
- **Exit Criteria:**
  - `cd web && npm test` + `cd web && npm run build` pass.
  - Interaction check: play/pause, seek, speed change, shuffle/repeat toggles, open/close queue & full-screen player.
  - Player dock never overlaps page content or clips on `< 640px` mobile.
- **Completion Note:**
  - _Status:_ Completed
  - _Date / Agent:_ Tue Dec 29 2026 / Freecode coding agent
  - _Files Changed:_
    - `web/index.html` (added `#player-dock` / `#player-reveal` / `#media-player` with track/transport/actions zones, visualizer, monogram, Preview badge, seek/volume ranges, shuffle/repeat/repeat-one, disabled video expand, speed, queue, EQ, expand, close, and `#player-status` live region; added `#player-fullscreen` manual `role="dialog"` with Lyrics/Queue/Equalizer pane buttons and embedded 10-band EQ form)
    - `web/src/styles.css` (Phase 2 player CSS after `Phase 1 app shell`: flat `--page` stage, frosted dock aligned to active sidebar with Tier 3 elevation and `--z-player`, range progress fill, visualizer animation gated on playback, fullscreen overlay/lyrics/queue/EQ styling, responsive dock heights `102px` desktop / `140px` tablet (`<= 1099px`) / off-canvas below `1023px` / `216px` three-row mobile with `44px` controls, reserved `--player-dock-space`, pointer-gated hovers, reduced-motion disables; token-driven, no hex after the marker)
    - `web/src/player.js` (new: `initPlayer` with exported `PLAYER_STATE_KEY` / `PLAYER_STORAGE_KEY` / `EQUALIZER_STORAGE_KEY`, `PREVIEW_TRACKS`, EQ presets/labels; simulated interval playback with play/pause, seek, volume/mute, speed, shuffle, repeat off/all/one, queue/track switching, lyrics sync + reduced-motion-aware scroll, dock hide/reveal, fullscreen focus trap / `Escape` / focus restoration / `.app-shell` `inert` + `aria-hidden` / scroll lock, pane sync with `aria-pressed`, 10-band EQ presets/custom persistence, polite announcements, `destroy`)
    - `web/src/main.js` (imports and calls `initPlayer(document, window, { storageKey: PLAYER_STATE_KEY })`; exports `PLAYER_STATE_KEY = 'puffin.player.v1'`)
    - `web/test/player.test.js` (new: 13 tests covering markup/preview queue, play/pause + timeline, seek/lyrics/status, track/queue switching, speed/shuffle/repeat/mute/volume + persistence, persisted prefs restore, auto-advance/stop, dock hide/reveal, fullscreen trap/pane/Escape, dock Queue/EQ direct open/close, EQ render/preset/custom/persist, EQ restore, reduced-motion scroll + destroy)
    - `web/test/config.test.js`, `web/test/glass.test.js`, `web/test/assets.test.js` (centered geometry / no eyebrows / no stage blobs / player contract tests; flat stage renderer expectation; `src/player.js` added to legacy-reference scan)
    - `DESIGN.md` (flat stage + centered view geometry + player dock/fullscreen/EQ specs and `puffin.player.v1` key)
  - _Summary:_ Built the Phase 2 player dock and full-screen player from scratch against the Puffin tokens. The dock floats above the flat `--page` stage, aligned to the sidebar and reserved `--player-dock-space` so content never sits under it; controls include play/pause, track switching, seek, mute/volume, speed, shuffle, repeat (off/all/one), queue, embedded EQ, expand, hide/reveal, and a disabled video-expand placeholder until video playback lands in Phase 4. The full-screen player is a manual `role="dialog"` overlay (works without native `showModal`) with focus trapping, `Escape`, opener focus restoration, background `inert`/`aria-hidden`, scroll lock, and Lyrics / Queue / Equalizer panes switched with `aria-pressed`; dock Queue/EQ buttons open the matching pane directly. The 10-band equalizer uses vertical ranges with `tabular-nums` dB readouts and presets (Flat, Rock, etc.) persisted under `puffin.equalizer`. Player preferences persist under `puffin.player.v1`. A seeded three-track Preview queue (monogram artwork, lyrics, no fake artwork) provides working UI until Phase 4 wires real library playback; its timeline is simulated and disclosed in the UI with a Preview badge.
  - _Checks Run:_
    - `cd web && npm test` — PASS (7 files, 71 tests), including 13 new Phase 2 player tests and updated centering/flat-stage/player contract tests in `config.test.js`.
    - `cd web && npm run build` — PASS (Vite 8.4.6, 10 modules; CSS 117.22 kB / 20.16 kB gzip; JS 327.33 kB / 106.08 kB gzip).
    - Headless Chrome 159 (CDP) against `vite preview`, 0 console/network/CSP errors: all 9 views share identical centered geometry (panel `x 280 w 1160` at 1440×900, h1 and empty-state center offset `0px`, same top positions after entrance motion, `36px` top padding, 0 eyebrow labels, 0 stage blobs); background pixel sampling is neutral (max channel delta `0` light / `3` dark); desktop dock `102px` single row with left gap `18px` to sidebar, right/bottom inset `14px`, zero horizontal overflow at 1440×900, 1280×800, 1024×768, 768×1024, 390×844 @2x; tablet dock two-row `140px`, mobile dock `216px` three-row with all controls `>= 44px`, hidden volume, and no clipping; content clears the dock at max scroll on every viewport; interactions verified: play/pause + timeline advance, pause freeze, seek `1:51 / 3:42` with `aria-valuetext` and active lyric, speed cycle, shuffle, repeat off/all/one, queue open from dock, equalizer 10 bands + Rock preset + custom edit persisted, lyrics pane, Escape close with focus restored to Queue button and `inert`/`aria-hidden` removed, dock hide/reveal; reduced motion disables visualizer animation; dark theme + accent/density changes resolve tokens. Screenshot-pixel contrast for all visible `<= 13px` text: 0 failures, light minimum `4.53:1`, dark minimum `5.34:1`. Screenshots inspected for desktop light/dark, fullscreen light/dark, fullscreen queue pane, tablet, mobile, and mobile fullscreen.
  - _Remaining / Manual Checks:_
    - Playback is simulated with the seeded Preview queue; real audio, library tracks, and video playback arrive in Phase 4. The dock video-expand control is deliberately disabled until then.
    - Equalizer DSP is UI/state only until real audio is wired; presets and custom bands persist under `puffin.equalizer`.
    - Real-device Safari/Firefox, touch gesture feel, and GPU performance of the visualizer/backdrop blur remain manual; verified in headless Chrome 159 only.
    - Queue drag/reorder, explicit track-change live-region announcements from real media events, and cross-session queue persistence belong to Phase 4.

---

## Phase 3 — Discover & Home Views

- **Scope:** `#discover-panel`, `#discover-skeleton`, `#discover-status`, `#discover-artist-dialog`, `#home-panel` (Recently Played & Quick Play carousels).
- **What to do:**
  1. Build `Discover` from scratch against the existing backend `/api/discover` contract: restrained editorial hierarchy, `1:1` album/artist cards, conservative designed monogram fallbacks, calm status banners (unconfigured / rate-limited / offline / error), Refresh (`#discover-refresh`).
  2. Build skeletons matching final card aspect ratios (zero CLS) with shimmer explicitly stopped (`animation: none`) under reduced motion; match cached recommendation behavior keys (`puffin.discover.cache.v1`, `puffin.discover.seen.v1`).
  3. Add keyboard carousel navigation (`ArrowLeft`/`ArrowRight`, `Home`/`End`) to Explore artists and Home Recently Played carousels with accessible scroll buttons; use native CSS scroll snap.
  4. Lazy-load offscreen artwork (`loading="lazy" decoding="async"`) with explicit aspect ratios; never fake artwork.
  5. Build `#discover-artist-dialog` with hero image/monogram, bio, tags, albums, popular tracks, and working `Find music` / `Open library` / `Search Puffin` actions; focus trap, `Escape`, focus restoration.
- **Libraries & Skills to Use:**
  - **Libraries:** Tailwind CSS v4, DaisyUI v5, native CSS scroll snap (avoid heavy JS scroll listeners; no `lenis` for snap carousels).
  - **Skills:** `puffin-design-system`, `design-taste-frontend`, `frontend-design`, `antislop-ui`.
- **Exit Criteria:**
  - `cd web && npm test` + `cd web && npm run build` pass.
  - Zero layout shift when skeletons swap to loaded cards.
  - Empty, offline, unconfigured, error, and loaded states all look calm and trustworthy.
  - Works against root `discover-service/` with Vite proxy; backend untouched.
- **Completion Note:**
  - _Status:_ Completed
  - _Date / Agent:_ Tue Dec 29 2026 / Freecode coding agent
  - _Files Changed:_
    - `web/index.html` (built `#discover-panel` with centered header + `#discover-refresh`, `#discover-status` live banner, `#discover-skeleton`, `#discover-recommended-grid`, Explore carousel, Albums grid, `#discover-empty`, and native `#discover-artist-dialog` with hero, name, reason, tags, actions, bio, albums, top tracks, loading/error states; built `#home-panel` with Recently Played and Quick Play scroll-snap carousels, scroll buttons, `#home-content`, and `#home-empty`; Home panel starts `aria-busy="true"` with empty state hidden until the IndexedDB snapshot resolves)
    - `web/src/library-data.js` (new: read-only IndexedDB `puffin-library` snapshot reader that aborts `onupgradeneeded` and times out safely, deterministic Discover profile builder with up to 8 seeds, max 2 sample tracks per seed and max 40 known artists, stable profile fingerprint, initials and safe image URL helpers, recent/playlist/album builders)
    - `web/src/discover.js` (new: Discover controller — profile-driven `POST /api/discover/recommendations` with `limit: 12` and refresh flag, cache read/write under `puffin.discover.cache.v1` `{fingerprint, savedAt, payload}` with 45-minute TTL, seen-artist list capped at 120 under `puffin.discover.seen.v1`, stale-mix retention on failures, calm status banner only when cached picks remain, single-message empty states for fresh unconfigured/offline/rate-limited/error/empty, skeleton swap with matching card geometry, lazy artwork with conservative monogram fallbacks, Explore/album rendering, Refresh, artist dialog with detail fetch, focus trap, `Escape`, focus restoration, shell `inert`, and `Find music` / `Open library` / `Search Puffin` actions dispatching `puffin:search`)
    - `web/src/home.js` (new: Home controller reading the library snapshot, rendering up to 6 Recently Played cards and 4 Quick Play playlist cards with lazy artwork/monograms, empty-library state, keyboard/button carousels, and `puffin:play` / `puffin:open-playlist` events)
    - `web/src/carousel.js` (new: shared native scroll-snap carousel with measured card-step Prev/Next buttons, edge disabled states, keyboard ArrowLeft/ArrowRight/Home/End focus movement, focusable trigger selection, and reduced-motion-aware scrolling)
    - `web/src/main.js` (bootstraps `initDiscover` / `initHome`, forwards `puffin:play` to `player.setQueue`)
    - `web/src/shell.js` (ignore clicks on panel-level `.view-panel[data-view]` so nested navigation such as Home empty-playlist → Library is not reverted by the shell)
    - `web/src/styles.css` (Phase 3 CSS after the `Phase 1 app shell` marker: Discover header actions/refresh spinner, status banner tones, skeleton grid/cards + shimmer gated by reduced motion, artist/album cards, monogram fallbacks, tag chips, Explore and Home scroll-snap carousels, Home cards/play overlays, artist dialog layout incl. mobile internal scrolling, and responsive 3-col tablet / 2-col mobile grids; token-only, no hex after the marker)
    - `web/test/library-data.test.js`, `web/test/carousel.test.js`, `web/test/discover.test.js`, `web/test/home.test.js` (new: snapshot/profile/cache/seen/discover rendering & states/artist dialog focus & actions/Home cards/events/empty states/carousel stepping & keyboard tests)
    - `web/test/shell.test.js`, `web/test/assets.test.js` (regression test for nested view-panel navigation; new Phase 3 source files included in legacy-reference scans)
  - _Summary:_ Built Discover and Home from scratch on Vanilla JS + Vite 8 + Tailwind CSS v4 + DaisyUI v5 against the existing `/api/discover` contract, without touching backends or legacy frontend. Discover derives a profile from the existing IndexedDB `puffin-library` v4 snapshot, caches the saved mix under `puffin.discover.cache.v1` (45-minute TTL keyed by a fingerprint that excludes seen artists) and remembers seen artists under `puffin.discover.seen.v1` (capped at 120). Loaded layouts use restrained editorial headers, 1:1 artwork cards with lazy images and designed monogram fallbacks, an Explore scroll-snap carousel, an Albums grid, and shimmer skeletons matching final card geometry. Fresh failure states (unconfigured, offline, rate-limited, error, empty) render one calm centered empty-state message with actions, while cached mixes stay visible behind a status banner explaining the stale state (with Try again where retryable). The native artist dialog fetches `/api/discover/artist`, traps focus, closes on `Escape` with focus restored, makes the shell inert, and wires `Find music` (Last.fm HTTPS URL when present, otherwise `#download`), `Open library`, and `Search Puffin` (navigates to Library and dispatches `puffin:search`). Home renders Recently Played and Quick Play scroll-snap carousels with scroll buttons and keyboard navigation, dispatches `puffin:play` into the Phase 2 Preview player, and navigates empty playlists to Library. Browser QA fixes included the skeleton rendering as a single full-width card, the Home empty-playlist navigation reverting through panel-level `data-view`, carousel Next centering instead of advancing, an initial Home empty-state flash, and duplicated status text in fresh failure states. The `antislop-ui` skill is unavailable in this workspace; `puffin-design-system`, `design-taste-frontend`, and `frontend-design` were applied alongside `DESIGN.md`.
  - _Checks Run:_
    - `cd web && npm test -- --run` — PASS (11 files, 95 tests), including new Phase 3 suites plus shell nested-navigation and Home empty-state regressions.
    - `cd web && npm run build` — PASS (Vite 8.4.6, 14 modules; `dist/index.html` 42.03 kB / 6.55 kB gzip, CSS 144.00 kB / 24.03 kB gzip, JS 366.98 kB / 117.64 kB gzip).
    - `python3 -m unittest discover -s discover-service -p 'test_*.py'` — PASS (34 tests); `python3 -m unittest discover -s pi-service -p 'test_*.py'` — PASS (36 tests); `cd desktop && npm test -- --run` — PASS (9/9). Backends and `desktop/src/` untouched.
    - Headless Chrome 159 (CDP) at `http://localhost:5173` with mocked `/api/discover/recommendations` and `/api/discover/artist` through the Vite proxy (`127.0.0.1:8001`), 0 console errors (only benign SnapDOM warnings): loaded Discover rendered 8 recommended, 10 explore, 4 album cards, 16 artwork images all with `loading="lazy" decoding="async" width="640" height="640"`, 22 monogram fallbacks, zero horizontal overflow; skeleton (8 cards) → loaded swap measured 0 CLS after shell settle and matching card geometry; states verified for skeleton, partial, error+stale, rate-limit+stale, recovery, offline+stale (`You are offline` danger banner with cached cards and Try again), fresh unconfigured, fresh error, fresh rate-limited, fresh empty, and fresh unconfigured refresh recovery; artist dialog verified for focus on close button, shell `inert`, bio/tags/albums/tracks, Tab/Shift+Tab trap wrap, Escape + focus restoration to trigger, `Find music` Last.fm vs `#download` fallback, `Search Puffin` navigating Library + `puffin:search`, and mobile fit within 390×844 with internal scrolling.
    - Home browser checks: 6 Recently Played / 4 Quick Play cards with lazy artwork and monograms, measured carousel Prev/Next steps (1280px recent: 222px → 404px, Next disables at end, Prev returns; 390px Quick Play: 168px) plus keyboard Arrow/Home/End navigation, card click updates player dock/queue/status, empty playlist navigates to `#library` with `play-panel` active, and empty IndexedDB library renders `#home-empty` with `aria-busy="false"` and zero overflow.
    - Responsive/layout checks: 1280×900, 768×1024 (Discover 3 columns, drawer opens/navigates to Home, 0 overflow), 390×844 @2x (Discover 2 columns, drawer, Home, 0 overflow); mobile artist dialog shell 372×776 at x9/y35 inside 390×844; reduced motion (`data-reduce-motion="true"`) sets skeleton `animationName: none` and card transition `0s`; light/dark screenshots inspected plus violet/emerald/rose/amber/lime accents updating `--accent`, `--accent-hover`, `--accent-soft`, `--accent-contrast` with 0 overflow, and compact density updating card padding 20→14px, nav height 44→38px, section gap 32→22px with 0 overflow; DOM a11y audit found 49 visible controls, 0 missing accessible names, 0 sub-24px targets, 0 image attribute issues, H1→H2→H3 hierarchy, dialog `aria-modal`/labelledby, and polite live regions.
  - _Remaining / Manual Checks:_
    - Browser verification used mocked `/api/discover` contract responses through the Vite proxy because a live discovery API key was not configured; the real live-provider response path and real Last.fm/ListenBrainz artwork URLs remain manual. Backend contract tests pass.
    - Home playback currently routes `puffin:play` to the Phase 2 simulated Preview player; real audio/library playback arrives in Phase 4.
    - Real-device Safari/Firefox, screen-reader announcement timing, and touch gesture feel remain manual; verified in headless Chrome 159 only.
    - `antislop-ui` skill was unavailable; design review used `puffin-design-system`, `design-taste-frontend`, and `frontend-design` with `DESIGN.md`.

---

## Phase 4 — Library, Playlists, Listen & Watch

- **Scope:** `#play-panel` (playlist sidebar + `#media-list`), `#listen-panel`, `#watch-panel`, IndexedDB media/playlist data layer.
- **What to do:**
  1. Establish the IndexedDB `puffin-library` v4 data layer (`tracks`, `files`, `playlists`, `playHistory`, `analytics`, `video-progress`) and import/playback state from scratch per `DESIGN.md` and `README.md`.
  2. Build the two-pane Library & Playlists view: quiet playlist sidebar (`#playlist-browser`), pinned items, search, clean hairline-divided media rows (`#media-list`) without heavy nested cards, clear playing highlight, uncluttered row actions.
  3. Build `Listen` (`1:1` artwork) and `Watch` (`16:9` thumbnails/progress, featured hero, Continue Watching, Recently Watched, search/filter) with shared editorial rhythm but purpose-built layouts.
  4. Ensure grids respond: Desktop (`>= 1024px`) 4-col, Tablet (`640–1023px`) 3-col, Mobile (`< 640px`) 2-col (1-col heroes); lazy-load images with explicit aspect ratio.
  5. Polish empty states (empty library, empty playlist, zero search matches) with plain, single-action guidance.
- **Libraries & Skills to Use:**
  - **Libraries:** Tailwind CSS v4, DaisyUI v5, optional `@formkit/auto-animate` for subtle list add/remove respecting reduced motion.
  - **Skills:** `puffin-design-system`, `impeccable`, `antislop-layoutmobile`, `web-design-guidelines`.
- **Exit Criteria:**
  - `cd web && npm test` + `cd web && npm run build` pass.
  - Interaction check: create/rename/delete/pin playlist, switch playlist, search/filter media, play audio & video from library, reload and confirm IndexedDB persistence.
- **Completion Note:**
  - _Status:_ Pending
  - _Date / Agent:_
  - _Files Changed:_
  - _Summary:_
  - _Checks Run:_
  - _Remaining / Manual Checks:_

---

## Phase 5 — Download, Edit & Smart Fill Tools

- **Scope:** `#download-panel` (source switcher, link/search, format, YouTube browse, quality slider, progress/cancel), `#edit-panel` (toolbar, batch metadata card, filename↔tag mask row, editable track list), `#smart-fill-preview` `<dialog>`.
- **What to do:**
  1. Build `#download-panel` as a calm focused utility workspace integrated with the Pi service contract and `puffin.downloadPreferences` (legacy `puffin-pi-address`): segmented source switch, Format select, accessible resolution slider (`240p`–`4K`, `44px` touch hit area), structured YouTube results, progress bar (`#download-progress`), transfer details (`tabular-nums`), Cancel.
  2. Build `#edit-panel` for speed/trust: aligned toolbar (`Select all`, selection count, `Smart Fill`), clean Batch Metadata grid (`#edit-batch-card`), Filename↔Tag conversion panel, crisp tabular track rows stacking on mobile.
  3. Integrate Smart Fill with backend `/api/smart-fill` (root `groq-service/`) and MusicBrainz lookup; build `#smart-fill-preview` as a clear before → after diff review with honest confidence cues, explicit confirmation (`No, cancel` / `Review selected recordings`), focus trap, `Escape`, focus restoration.
  4. Add polite live-region announcements for download stages, cancellation, and metadata save confirmations.
- **Libraries & Skills to Use:**
  - **Libraries:** Tailwind CSS v4, DaisyUI v5 (form controls, progress, table/row discipline themed to Puffin tokens).
  - **Skills:** `puffin-design-system`, `antislop-copywriting`, `web-design-guidelines`, `impeccable`.
- **Exit Criteria:**
  - `cd web && npm test` + `cd web && npm run build` pass.
  - Interaction check: switch Download source, adjust resolution slider, cancel UI state, single & batch edit metadata, filename/tag conversion, open/cancel Smart Fill preview.
  - Backend services remain untouched.
- **Completion Note:**
  - _Status:_ Pending
  - _Date / Agent:_
  - _Files Changed:_
  - _Summary:_
  - _Checks Run:_
  - _Remaining / Manual Checks:_

---

## Phase 6 — Equalizer, Video Theater & Utility Dialogs

- **Scope:** `#equalizer-form`, `#video-theater` `<dialog>` (+ subtitle overlay), `#playlist-dialog`, `#media-details-dialog`, `#artwork-preview`.
- **What to do:**
  1. Build the 10-band Equalizer rack (`31 Hz`–`16 kHz`) with crisp vertical faders, `tabular-nums` dB readouts, clear headroom hint on Preamp, horizontal scroll safety on narrow screens, and custom preset save/delete with readable `--disabled-*` states. Persist under `puffin.equalizer`.
  2. Build `#video-theater` dark full-bleed stage (`--z-theater`): auto-fading controls on inactivity, crisp CC subtitle overlay scrim (`#video-subtitle-overlay`), accessible disabled state when subtitles are unavailable, `44px` touch slider hit areas, keyboard shortcuts.
  3. Build `#playlist-dialog`, `#media-details-dialog`, and `#artwork-preview` with uniform Tier 3 modal chrome, `--z-dialog`, focus trapping, `Escape`, and focus restoration.
- **Libraries & Skills to Use:**
  - **Libraries:** Tailwind CSS v4, DaisyUI v5, CSS transitions (respecting reduced motion).
  - **Skills:** `puffin-design-system`, `web-design-guidelines`, `impeccable`.
- **Exit Criteria:**
  - `cd web && npm test` + `cd web && npm run build` pass.
  - Interaction check: toggle EQ, switch presets, adjust bands/preamp, save/delete custom preset, open/close Video Theater and all utility dialogs with keyboard only; verify reload persistence.
- **Completion Note:**
  - _Status:_ Pending
  - _Date / Agent:_
  - _Files Changed:_
  - _Summary:_
  - _Checks Run:_
  - _Remaining / Manual Checks:_

---

## Phase 7 — Stats Dashboard & Settings (All 8 Panels)

- **Scope:** `#stats-panel` (overview KPI strip, ApexCharts chart, highlights, ranked lists, Puffin activity, errors), `#settings-dialog` (Home, Account, Appearance, Playback, Files & Storage, Downloads, Privacy, About Puffin).
- **What to do:**
  1. Build a crisp, trustworthy `Stats` dashboard:
     - Responsive KPI strip: **4-col Desktop (`>= 1024px`) → 2-col Tablet (`640–1023px`) → 2x2 or 1-col Mobile (`< 640px`)**.
     - `tabular-nums` on every figure; time-range switcher (`All time`, `30 days`, `7 days`); reset statistics flow.
     - Style **ApexCharts** (`#stats-chart`) cleanly from Puffin CSS tokens (`--accent`, `--border`, `--muted`, `--surface`) in Light and Dark modes; no default blue/purple chart themes.
     - Clean ranked lists (`Most played`, `Top artists`, `Common genres`, `Favorite albums`, `Recently added`), honest empty states, styled error list, privacy footnote.
  2. Build `#settings-dialog` two-pane layout (mobile section nav on `< 640px`) across all 8 panels:
     - Live `Appearance` segmented controls, 5 accent swatches, density toggle, reduce-motion checkbox, reset button (`puffin.appearance.v1`, documented appearance hooks/IDs).
     - Clear `Files & Storage` capacity meter + warning banner (`puffin.mediaStorageLimitBytes`, default 10 GB).
     - Scannable honest `Privacy` dataflow lists (`max-width: 65ch`).
     - `About Puffin` featuring the refreshed root brand mark.
  3. Preserve `puffin.homePreferences` behavior and `puffin:tab-changed` event semantics used by views.
- **Libraries & Skills to Use:**
  - **Libraries:** Tailwind CSS v4, DaisyUI v5, **`apexcharts`**.
  - **Skills:** `puffin-design-system`, `ui-ux-pro-max`, `antislop-copywriting`, `web-design-guidelines`.
- **Exit Criteria:**
  - `cd web && npm test` + `cd web && npm run build` pass.
  - Interaction check: switch Stats time ranges, change Theme/Accent/Density/Reduce Motion in Settings, reload and verify persistence; verify dialogs keyboard-accessible with focus trap/restoration.
- **Completion Note:**
  - _Status:_ Pending
  - _Date / Agent:_
  - _Files Changed:_
  - _Summary:_
  - _Checks Run:_
  - _Remaining / Manual Checks:_

---

## Phase 8 — Electron Integration, Final Audit & Legacy Cleanup

- **Scope:** Root `web/` (final Electron UI integrations), root `desktop/` (`src/` preserved, scripts/tests verified), final audit, deletion of legacy `project/`.
- **What to do:**
  1. Verify root `desktop/` resolves the new root `web/dist` correctly for dev/start and packaging (`package.json` scripts/paths and `src/main.js`). Keep Electron backend logic unchanged; fix only new-layout path wiring if required.
  2. Author fresh Electron-only UI integrations inside root `web/` from documented behavior in `DESIGN.md`/`README.md` and the root `desktop/src/preload.js` bridge: desktop chrome, install action, Pi downloader bridge, update indicator/controls, `[data-desktop-shell]` drag/no-drag regions, `body[data-desktop-platform="darwin"]` traffic-light clearance, `.window-controls`, `.topbar-menu`, `.update-dot`. Never copy legacy frontend modules or styles.
  3. Run a final anti-slop, accessibility, responsive, performance, and security audit across every view; remove unused CSS, hardcoded colors, arbitrary `z-index` values, and console noise.
  4. Verify no root file imports/references `project/` and that all root services (`discover-service/`, `groq-service/`, `pi-service/`) and copied Electron backend tests still pass unchanged.
  5. **Only after all checks pass:** delete `/Users/aarav/Desktop/Puffin/project` completely. Record the deletion in the Completion Note.
- **Libraries & Skills to Use:**
  - **Libraries:** Tailwind CSS v4, DaisyUI v5, Vite 8, Electron 39 (root `desktop/`), ApexCharts.
  - **Skills:** `puffin-design-system`, `impeccable` (critique), `antislop` (audit), `antislop-pixel`, `web-design-guidelines`, `critique-review`, `verification-before-completion`.
- **Exit Criteria:**
  - Automated: `cd web && npm test` + `cd web && npm run build` pass; root `discover-service`, `groq-service`, `pi-service` tests pass; root `desktop` backend tests pass (`npm test` in `desktop/` after dependencies are installed as needed).
  - Real interactions: playback, playlists, metadata edit, download cancel, appearance settings, reload persistence with existing library data; Electron dev/start smoke works with root `web/dist`.
  - Manual visual/a11y: Light & Dark modes, 2+ accents, Comfortable & Compact density, Desktop (`1280px+`), Tablet (`768px`), Mobile (`390px`), reduced-motion shimmer disable, focus rings & dialog focus restoration.
  - `project/` no longer exists; root app remains fully functional without it.
- **Completion Note:**
  - _Status:_ Pending
  - _Date / Agent:_
  - _Files Changed:_
  - _Summary:_
  - _Checks Run:_
  - _Remaining / Manual Checks:_
