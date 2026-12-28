---
name: puffin-design-system
description: Authoritative UI/UX redesign and anti-slop skill for Puffin (local-first music & video player). Use whenever building from scratch, redesigning, styling, polishing, or auditing any Puffin web view, dialog, player control, stylesheet, or Electron desktop shell surface in workspace-root `web/` or `desktop/`. Enforces Puffin's clean, trustworthy, DaisyUI-inspired-but-unique design system (`DESIGN.md`), typography, spacing, themes, accessibility, and strict backend/storage compatibility.
---

# Puffin Design System Skill

Apply this skill whenever making **any** UI or UX change in Puffin. Read workspace-root `DESIGN.md` first as the full source of truth. All UI work happens in workspace-root `web/` and `desktop/`; `project/` is a read-only legacy archive whose frontend must never be opened or used.

## Core Identity
Puffin is a **calm, studio-grade, local-first music and video player**.
- **Inspired by DaisyUI v5** for semantic token naming, sizing consistency, and clean utility discipline.
- **Unique to Puffin**: refined charcoal + muted-lime dark neutrals / warm-paper + deep olive-lime light neutrals, `lime` default accent (`#4d7c0f` light / `#a3e635` dark), hairline borders, real `1:1` artwork as the visual anchor, editorial scale contrast (`--type-hero` / `--type-feature`), generous media framing, zero generic DaisyUI template cloning.
- **Zero AI slop / zero vibe-coding**: no neon/purple gradients, no glassmorphic soup, no thick nested cards or wrapping every section in a box (“card soup”), no giant shadow blobs, no decorative eyebrows on every subheading, no explanatory filler paragraphs.
- **One signal**: reserve `--accent` for meaningful interaction — active playback, selected/current state, progress fill, primary actions, and focus rings. Neutral controls stay neutral.
- **Ambient hover glow (desktop/laptop only)**: a full-screen fixed layer behind content quietly washes the screen with the hovered source's one main color — a faint top radial + vertical fade that settles in. Only artwork (`data-ambient-tone` → `--glow-<tone>`) and accent swatches (`data-accent-value` → `--accent-<value>`) trigger it; buttons, chips, dots, and other colored objects never do. Gate behind `@media (min-width: 1024px) and (hover: hover) and (pointer: fine)` plus the same JS matchMedia query; disable transition/transform under reduced motion.

## Workflow (Follow in Order)

1. **Read the Contract First**
   - Load workspace-root `DESIGN.md` for tokens, typography, spacing, view rules, and compatibility boundaries.
   - Load `references/tokens.css` from this skill before editing CSS tokens or DaisyUI theme mappings.
   - Work only in workspace-root `web/` and `desktop/`. Build the UI from scratch; never open, read, inspect, copy, screenshot, run, or use any frontend file under `project/` (`project/web/`, `project/discover-service/Puffin/web/`, or old UI assets). Do not edit anything inside `project/`.
   - Use only the copied root backend (`discover-service/`, `groq-service/`, `pi-service/`, `desktop/src/`) plus `DESIGN.md` and `UI_REDESIGN_PLAN.md` as behavior/contract sources. Keep Electron backend modules (`desktop/src/*`) intact; author fresh Electron UI hooks inside root `web/`.
   - Derive all visuals solely from `DESIGN.md`, the active phase in `UI_REDESIGN_PLAN.md`, and completed phases of the new root app. Sole exception for an existing asset: keep and refresh the Puffin SVG brand mark (root `Puffin_Favicon.svg`) per the plan’s Brand Icon Rule.

2. **Preserve Backend & Behavior (Hard Boundary)**
   - Stay on **Vanilla JS + Vite 8 + Tailwind CSS v4 + DaisyUI v5**. Do **not** introduce React, Vue, Svelte, or TypeScript.
   - Leave `discover-service/`, `groq-service/`, `pi-service/`, and `vercel.json` behavior unchanged.
   - Preserve all `localStorage` keys (`puffin.appearance.v1`, `puffin.mediaStorageLimitBytes`, `puffin.equalizer`, `puffin.homePreferences`, `puffin.downloadPreferences`, `puffin.sidebarCollapsed`, `puffin.discover.cache.v1`, `puffin.discover.seen.v1`), IndexedDB `puffin-library` v4 stores, and the `puffin:tab-changed` custom event.
   - Keep every DOM ID, `data-*` attribute, and ARIA hook wired by JS modules and `appearance.js` (`html.dark`, `data-accent`, `data-density`, `data-reduce-motion`).

3. **Apply Design Tokens & Component Discipline**
   - Replace hardcoded colors with semantic variables (`--page`, `--surface`, `--surface-elevated`, `--surface-sunken`, `--text`, `--muted`, `--border`, `--accent`, `--accent-hover`, `--accent-soft`, `--accent-contrast`, `--success`, `--warning`, `--danger`, `--info`).
   - Enforce the 4px spacing scale, hairline borders (`1px solid var(--border)`), restrained radius scale (`6/10/12/16/20/999px`), and native system typography with `tabular-nums` on all times, counts, storage stats, and EQ readouts.
   - **Artwork-first, not card-first:** pull sections directly onto the canvas and separate them with space, type scale, and hairlines; reserve cards for discrete media items, dialogs, and form wells. Anchor listening surfaces with real square album artwork (`--radius-md` or larger for the hero sleeve) and give selected/hover states distinctive treatment.
   - **Editorial hierarchy:** use oversized `--type-hero` statements sparingly (one per major media view), `--type-feature` for now-playing/feature titles, and deliberately quieter metadata instead of uniform headings.
   - **Accent restraint:** `--accent` is for active playback, selected/current state, progress fills, primary actions, and focus rings — never for broad decoration, secondary buttons, or neutral chrome.
   - Map DaisyUI v5 semantic CSS variables (`--color-base-*`, `--color-primary*`, etc.) to Puffin tokens so DaisyUI classes match light/dark and all 5 accents (`lime`, `violet`, `emerald`, `rose`, `amber`).
   - Keep all 9 interactive states crisp: default, hover, `:focus-visible` (2.5px `--accent` ring), active press, selected/current, disabled, loading, empty, error.

4. **Check Responsive, Accessibility & Performance Contracts**
   - **Consistency without sacrificing function:** Share typography, tokens, spacing, and interaction grammar across views—do NOT force Player, Download, Library, and Stats into identical layouts.
   - **Breakpoints:** Desktop (`>= 1024px`, 4-col KPI strip), Tablet (`640–1023px`, 2-col KPI strip), Mobile (`< 640px`, 2x2 or 1-col KPI strip, `>= 44px` touch targets & slider hit area).
   - **WCAG 2.2 AA & ARIA:** Use `aria-current="page"` for nav, `aria-pressed` for toggle buttons, `aria-selected` only inside `tablist`/`listbox`. Support keyboard nav in carousels/menus, focus trapping & restoration in `<dialog>`, and `aria-live="polite"` announcements for playback/download status.
   - **Hover & disabled & motion:** Gate hover shifts with `@media (hover: hover) and (pointer: fine)`; use explicit `--disabled-*` tokens instead of blind `opacity: 0.45`; disable skeleton shimmer and equalizer/playing-bar animations (`animation: none`) under reduced motion; keep paused bars static and muted. Gate the ambient glow layer to `min-width: 1024px` fine-pointer desktops/laptops, never let it react to buttons/colored objects, use one curated main color per source, and zero out its transition/transform under reduced motion.
   - **Performance:** Lazy-load offscreen artwork (`loading="lazy" decoding="async"`), preserve aspect ratios (zero CLS), avoid unnecessary DOM churn, and clean up listeners/observers/object URLs.

5. **Run Mandatory Verification Gates (Automated + Manual)**
   - **Automated:** `cd web && npm test` and `cd web && npm run build` (run from workspace root `/Users/aarav/Desktop/Puffin`).
   - **Real interactions:** Test play/pause, playlist switching, metadata editing, download cancellation, appearance changes, and reload persistence (including existing library data).
   - **Manual visual & a11y:** Inspect Light & Dark modes, 2+ accents, Comfortable & Compact density, and Desktop/Tablet/Mobile viewports.

## Quick Anti-Slop Checklist
- [ ] Uses Master Token Table & named `--z-*` layers (no hardcoded colors or arbitrary z-index)
- [ ] No purple/neon default DaisyUI buttons, random gradients, or card soup (sections live on the canvas; artwork leads)
- [ ] `--accent` appears only on active playback, selected/current state, progress, primary actions, and focus rings
- [ ] Hero/feature type scale provides real hierarchy contrast; metadata stays quiet and tabular
- [ ] All numbers (duration, timestamps, counts, dB, storage) use `tabular-nums`
- [ ] Visible `:focus-visible` ring, readable `--disabled-*` contrast, and correct `aria-current`/`aria-pressed`/`aria-selected`
- [ ] Skeleton shimmer disabled (`animation: none`) under reduced motion
- [ ] Hover effects gated to `@media (hover: hover) and (pointer: fine)`
- [ ] Offscreen artwork lazy-loaded with explicit aspect ratio (zero CLS)
- [ ] Automated tests, build, interaction flows, and manual visual checks verified