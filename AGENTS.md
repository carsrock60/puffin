# Puffin Agent Rules

The active Puffin app lives at this workspace root (`/Users/aarav/Desktop/Puffin`). Whenever making **any** UI, CSS, HTML, layout, or UX change (`web/`, `desktop/`):

1. **Read and follow [`DESIGN.md`](DESIGN.md)** as the single source of truth for typography, spacing, colors, DaisyUI v5 token alignment, component specs, view blueprints, and anti-AI-slop rules.
2. **Load and apply the `puffin-design-system` skill** (`.agents/skills/puffin-design-system/SKILL.md` and `references/tokens.css`).
3. **Build the UI from scratch at the workspace root and follow [`UI_REDESIGN_PLAN.md`](UI_REDESIGN_PLAN.md):**
   - Work one phase at a time and **always update the phase status and fill out its Completion Note** when a phase finishes.
   - **`project/` is a read-only legacy archive.** Do not edit anything inside `project/`.
   - **Never open, read, inspect, copy, screenshot, run, or use the legacy frontend UI at all** — nothing under `project/web/`, `project/discover-service/Puffin/web/`, or old UI assets/screenshots. The UI is rebuilt from scratch from `DESIGN.md`, `README.md`, and the active phase.
   - Only the backend service files were permitted to be viewed/copied from `project/`; they are already copied to the workspace root (`discover-service/`, `groq-service/`, `pi-service/`, `desktop/src/`). Do not copy anything else from `project/`.
   - Sole frontend asset exception: the preserved master brand mark `Puffin_Favicon.svg` at the workspace root may be refined (colors/shapes) per the Brand Icon Rule.
   - `project/` is deleted at the end of Phase 8, only after the root app passes all verification gates.
4. **Preserve all backend, storage, and compatibility contracts:**
   - Keep **Vanilla JS + Vite 8 + Tailwind CSS v4 + DaisyUI v5**. Do not add React, Vue, Svelte, or TypeScript.
   - Do not modify backend behavior in root `discover-service/`, `groq-service/`, `pi-service/`, `desktop/src/`, or `vercel.json`.
   - Preserve the documented `localStorage` keys, IndexedDB `puffin-library` v4 stores, `puffin:tab-changed` event, and appearance hooks (`html.dark`, `data-accent`, `data-density`, `data-reduce-motion`).
5. **Verify before finishing:** From the workspace root run `cd web && npm test` and `cd web && npm run build`, and check light/dark modes, accents, density, focus rings, and mobile (`<= 720px`) layout.
