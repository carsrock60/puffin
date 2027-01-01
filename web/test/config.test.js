import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const webRoot = process.cwd();
const read = (file) => readFileSync(path.join(webRoot, file), 'utf8');

describe('Vite configuration', () => {
  it('uses the Tailwind CSS v4 plugin and proxies API routes', () => {
    const config = read('vite.config.js');
    expect(config).toContain("import tailwindcss from '@tailwindcss/vite'");
    expect(config).toContain('tailwindcss()');

    expect(config).toMatch(/'\/api\/discover'/);
    expect(config).toContain('http://127.0.0.1:8001');
    expect(config).toMatch(/'\/api\/smart-fill'/);
    expect(config).toContain('http://127.0.0.1:8002');
    expect(config).toContain('changeOrigin: true');
  });

  it('ships CSP, nosniff, Referrer-Policy, and Permissions-Policy for dev and production', () => {
    const config = read('vite.config.js');
    expect(config).toContain('Content-Security-Policy');
    expect(config).toContain("frame-ancestors 'none'");
    expect(config).toContain('X-Content-Type-Options');
    expect(config).toContain('Referrer-Policy');
    expect(config).toContain('Permissions-Policy');
    expect(config).toContain('preview: {');
    expect(config).toContain('headers: SECURITY_HEADERS');

    const vercel = JSON.parse(readFileSync(path.join(webRoot, '..', 'vercel.json'), 'utf8'));
    const headers = Object.fromEntries((vercel.headers?.[0]?.headers || []).map((entry) => [entry.key, entry.value]));
    expect(headers['Content-Security-Policy']).toContain("default-src 'self'");
    expect(headers['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    expect(headers['Content-Security-Policy']).toContain("object-src 'none'");
    expect(headers['X-Content-Type-Options']).toBe('nosniff');
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['Permissions-Policy']).toContain('camera=()');
    expect(vercel.services.web.root).toBe('web');
    expect(vercel.rewrites).toHaveLength(3);
  });

  it('configures vitest with jsdom and the test glob', () => {
    const config = read('vitest.config.js');
    expect(config).toContain("environment: 'jsdom'");
    expect(config).toContain("'test/**/*.test.js'");
  });

  it('removes the decorative numbered orbit and gives every empty state a next action', () => {
    const html = read('index.html');
    expect(html).not.toContain('view-orbit');
    expect(html).not.toMatch(/data-index=/);
    const emptyStates = html.match(/class="empty-state"/g) || [];
    const actions = html.match(/class="empty-state-actions"/g) || [];
    expect(emptyStates.length).toBe(6);
    expect(actions.length).toBe(emptyStates.length);
    const blocks = html.split('<div class="empty-state">').slice(1);
    for (const block of blocks) {
      const actionBlock = block.slice(0, block.indexOf('</section>'));
      expect(actionBlock).toMatch(/class="empty-state-actions"[\s\S]*?<a [^>]*href="#/);
    }
  });

  it('uses styles.css with Tailwind, DaisyUI themes disabled, and Puffin tokens', () => {
    const css = read('src/styles.css');
    expect(css).toMatch(/^@import "tailwindcss";/);
    expect(css).toMatch(/@plugin "daisyui"/);
    expect(css).toContain('themes: false');
    expect(css).toContain('--color-base-100: var(--surface)');
    expect(css).toContain('--z-theater: 70');
  });

  it('centers every view on the Watch geometry and removes eyebrow labels and the stage wash', () => {
    const html = read('index.html');
    const css = read('src/styles.css');

    // View eyebrow labels (BROWSE, COLLECTION, etc.) are gone from the page.
    expect(html).not.toContain('class="type-eyebrow"');

    // Decorative aurora blobs are removed from markup and CSS.
    expect(html).not.toContain('stage-atmosphere');
    expect(html).not.toContain('stage-blob');
    expect(css).not.toContain('.stage-atmosphere');
    expect(css).not.toContain('.stage-blob');
    expect(css).not.toContain('puffin-blob');

    // Every view shares the 1440px max-width and the same centered geometry.
    expect(css).toMatch(/\.view-panel \{[^}]*max-width: 1440px;[^}]*margin-inline: auto;/);
    expect(css).toMatch(/\.view-panel \{[^}]*padding: clamp\(20px, 4vh, 36px\) var\(--content-pad-inline\) var\(--content-pad-bottom\);/);
    expect(css).not.toMatch(/\.view-panel\[data-view="(home|download|edit|stats|library)"\]/);
    expect(css).not.toMatch(/\.view-header \.type-eyebrow/);
    expect(css).toMatch(/\.view-header \{[^}]*align-items: center;[^}]*text-align: center;/);
    expect(css).toMatch(/\.view-heading \{[^}]*align-items: center;[^}]*text-align: center;/);
    expect(css).toMatch(/\.empty-state \{[^}]*align-items: center;[^}]*margin-inline: auto;[^}]*text-align: center;/);
    expect(css).not.toContain('.empty-state::before');

    const headers = html.match(/class="view-header"/g) || [];
    const emptyStates = html.match(/class="empty-state"/g) || [];
    expect(headers).toHaveLength(9);
    expect(emptyStates).toHaveLength(6);
  });

  it('keeps the player dock and full-screen player CSS token-driven with no hardcoded hex', () => {
    const css = read('src/styles.css');
    const html = read('index.html');
    expect(html).toContain('id="player-dock"');
    expect(html).toContain('id="media-player"');
    expect(html).toContain('id="player-fullscreen"');
    expect(css).toContain('.player-dock');
    expect(css).toContain('.player-bar');
    expect(css).toContain('--player-bar-height');
    expect(css).toContain('var(--player-dock-space)');
    expect(read('src/main.js')).toContain("initPlayer(document, window, { storageKey: PLAYER_STATE_KEY })");
    expect(read('src/main.js')).toContain("export const PLAYER_STATE_KEY = 'puffin.player.v1';");
  });

  it('measures one dock boundary and bounds the full-screen player', () => {
    const css = read('src/styles.css');
    const html = read('index.html');
    expect(css).toContain('--dock-clearance');
    expect(css).toMatch(/\.view-panel \{[^}]*padding-block-end: calc\(48px \+ var\(--dock-clearance, var\(--player-dock-space\)\)\);/);
    expect(css).toMatch(/html \{\s*scroll-padding-block-end: var\(--dock-clearance, var\(--player-dock-space\)\);/);
    expect(css).toMatch(/html\.drawer-open #player-dock \{[^}]*visibility: hidden;[^}]*pointer-events: none;/);
    expect(css).toContain('grid-template-rows: auto minmax(0, 1fr) auto');
    expect(css).toMatch(/\.player-fullscreen-body \{[^}]*min-block-size: 0;[^}]*overflow-y: auto;/);
    expect(css).toMatch(/\.player-fullscreen-transport \{[^}]*position: static;[^}]*background: var\(--page\);/);
    expect(css).toContain('@media (max-height: 420px)');
    expect(html).toContain('id="player-more"');
    expect(html).toContain('id="player-more-menu"');
  });

  it('applies the V3, V5, V7, and Download 5.11 visual design audit contracts', () => {
    const css = read('src/styles.css');
    const html = read('index.html');
    const player = read('src/player.js');
    const data = read('src/library-data.js');
    const download = read('src/download.js');

    // V3 — composition-aware headers, compact empty states, quiet install action.
    const panels = html.match(/class="view-panel"[^>]*data-composition="(empty|media|tool)"/g) || [];
    expect(panels).toHaveLength(9);
    expect(css).toMatch(/\.view-header \{[^}]*gap: 12px;[^}]*margin-bottom: 24px;/);
    expect(css).toMatch(/\.view-panel\[data-composition="media"\] \.view-header,[\s\S]*?\.view-panel\[data-composition="empty"\] \.view-header \{[^}]*margin-bottom: 32px;/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{[\s\S]*?\.view-panel\[data-composition\] \.view-header \{[^}]*margin-bottom: 20px;/);
    expect(css).toMatch(/\.empty-state \{[^}]*gap: 12px;[^}]*padding: 16px 0/);
    expect(css).toMatch(/\.empty-state h2 \{[^}]*font-size: var\(--type-section\);/);
    expect(css).toMatch(/\.empty-state p \{[^}]*max-width: 36ch;/);
    expect(css).toMatch(/\.section-head \{[^}]*margin-bottom: var\(--space-3\);/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{[\s\S]*?\.empty-state-actions \{[^}]*flex-direction: column;/);
    expect(css).toMatch(/\.empty-state-actions > \* \{[^}]*width: 100%;/);
    expect(html).toContain('<span class="desktop-install-label">Install app</span>');
    expect(css).toMatch(/\.desktop-install-button \{[^}]*background: transparent;/);
    expect(css.match(/\.desktop-install-button \{[^}]*\}/)[0]).not.toContain('box-shadow');
    expect(html).toContain('id="discover-empty-actions"');
    expect(html).toContain('id="discover-empty-details"');
    expect(html).toMatch(/<summary>Details<\/summary>/);

    // V5 — bounded raster data URLs, explicit no-art states, restrained glyphs.
    expect(data).toContain('MAX_IMAGE_DATA_URL_LENGTH');
    expect(data).toContain('RASTER_DATA_URL_PATTERN');
    expect(player).toContain('/artwork/harbor-lights.svg');
    expect(player).toContain('/artwork/low-tide.svg');
    expect(player).toContain('/artwork/copper-sky.svg');
    expect(player).toContain('dataset.artState');
    expect(css).toMatch(/\.media-hero-audio \.media-hero-art\[data-art-state="none"\] \{[^}]*width: 112px;/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{[\s\S]*?\.media-hero-audio \.media-hero-art\[data-art-state="none"\] \{[^}]*width: 80px;/);
    expect(css).toMatch(/\.media-hero-video-fallback \{[^}]*display: none;/);
    expect(css).toMatch(/\.media-hero-art-video\[data-art-state="none"\] \.media-hero-video-fallback \{[^}]*display: flex;/);
    expect(css).toMatch(/\.player-artwork,\n\.player-fs-artwork \{[^}]*position: relative;[^}]*overflow: hidden;/);
    expect(css).toMatch(/\.player-artwork\[data-art-state="none"\] \.player-artwork-glyph,[\s\S]*?\.player-fs-artwork\[data-art-state="none"\] \.player-fs-artwork-glyph \{[^}]*display: flex;/);
    expect(css).toMatch(/\.player-queue-mark \{[^}]*width: 48px;[^}]*height: 48px;/);
    expect(css).toMatch(/\.player-queue-button \{[^}]*min-height: 56px;[^}]*padding: 4px 12px;/);
    expect(css).toMatch(/\.player-lyrics-list \{[^}]*max-width: 36ch;/);

    // V7 — one KPI strip, compact unboxed zero-play state, quiet reset action.
    expect(css).toMatch(/\.stats-kpi-strip \{[^}]*border: 1px solid var\(--border\);/);
    expect(css).toMatch(/\.stats-kpi \{[^}]*padding: 16px;[^}]*background: transparent;[^}]*box-shadow: none;/);
    expect(css).toMatch(/\.stats-chart-frame\[data-empty="true"\] \{[^}]*min-height: 96px;[^}]*border: 0;/);
    expect(css).toMatch(/\.stats-chart-frame\[data-empty="true"\] \.stats-chart-empty \{[^}]*min-height: 96px;[^}]*padding: 16px;/);
    expect(html).toContain('id="stats-chart-action"');
    expect(html).toMatch(/id="stats-reset" class="empty-state-link stats-reset"/);

    // Download 5.11 — summary, 16px group gaps, conditional resolution, 6px transfer bar.
    expect(css).toMatch(/\.download-form \{[^}]*gap: var\(--space-4\);/);
    expect(css).toMatch(/\.download-pi-summary \{[^}]*min-height: 44px;/);
    expect(css).toMatch(/\.download-progress \{[^}]*height: 6px;/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{[\s\S]*?\.download-form-actions \{[^}]*flex-direction: column;/);
    expect(html).toContain('id="download-pi-summary"');
    expect(html).toContain('id="download-pi-change"');
    expect(html).toContain('id="download-format-hint"');
    expect(html).toContain('id="download-progress-bytes"');
    expect(download).toContain('qualityField.hidden = audioOnly');
    expect(download).toContain('syncPiSetupUi');
    expect(download).toContain("placeCancel('form')");
  });

  it('applies the P2 visual design audit contracts (Home/Queue, V9, conditional targets)', () => {
    const css = read('src/styles.css');
    const html = read('index.html');
    const watch = read('src/watch.js');

    // Home/Queue — history covers vs. playlist shortcut rows; queue already flat from V5.
    expect(css).toMatch(/#recently-played-list \{[^}]*gap: 16px;/);
    expect(css).toMatch(/#recently-played-list \.home-card \{[^}]*width: 202px;/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{[\s\S]*?#recently-played-list \{[^}]*gap: 12px;/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{[\s\S]*?#recently-played-list \.home-card \{[^}]*width: 158px;/);
    expect(css).toMatch(/#quick-play-list \.home-card-playlist \{[^}]*flex-direction: row;[^}]*width: 240px;[^}]*min-height: 64px;/);
    expect(css).toMatch(/#quick-play-list \.home-card-playlist \.home-card-art-button \{[^}]*width: 48px;[^}]*height: 48px;/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{[\s\S]*?#quick-play-list \.home-card-playlist \{[^}]*width: 216px;/);
    expect(css).toMatch(/\.player-queue-button \{[^}]*background: transparent;/);

    // V9 — one 200ms opacity entrance, lens only directional signal, mark settles once.
    expect(css).toMatch(/\.view-panel:not\(\[hidden\]\) \{[^}]*animation: puffin-view-enter var\(--dur-base\) var\(--ease-out\) both;/);
    expect(css).not.toContain('puffin-rise');
    expect(css).not.toContain('puffin-mark-breathe');
    expect(css).toMatch(/\.empty-state-mark \{[^}]*animation: puffin-mark-settle var\(--dur-base\) var\(--ease-out\) both;/);
    expect(css.match(/\.empty-state-mark \{[^}]*\}/)[0]).not.toContain('infinite');
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toMatch(/html\[data-reduce-motion="true"\] :is\(\.empty-state-mark\) \{[^}]*animation: none !important;/);

    // Conditional targets — artist profile, playlist/details/artwork dialogs, theater.
    expect(css).toMatch(/\.artist-dialog-head \{[^}]*grid-template-columns: 144px minmax\(0, 1fr\) auto;[^}]*gap: 16px;/);
    expect(css).toMatch(/\.artist-dialog-name \{[^}]*font-size: var\(--type-feature\);/);
    expect(css).toMatch(/\.artist-dialog-bio \{[^}]*max-width: 60ch;/);
    expect(css).toMatch(/\.artist-dialog-hero\[data-art-state="none"\] \{[^}]*width: 112px;/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{[\s\S]*?\.artist-dialog-head \{[^}]*grid-template-columns: 80px minmax\(0, 1fr\) auto;[^}]*gap: 16px;/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{[\s\S]*?\.artist-dialog-hero,\n  \.artist-dialog-hero\[data-art-state="none"\] \{[^}]*width: 80px;/);
    expect(html).toMatch(/<dialog id="playlist-dialog" class="utility-dialog playlist-dialog"/);
    expect(css).toMatch(/\.playlist-dialog \{[^}]*width: min\(440px, calc\(100vw - 32px\)\);/);
    expect(css).toMatch(/\.media-details-dialog \{[^}]*width: min\(600px, calc\(100vw - 32px\)\);/);
    expect(css).toMatch(/\.media-details-row \{[^}]*grid-template-columns: 120px minmax\(0, 1fr\);/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{[\s\S]*?\.media-details-row \{[^}]*grid-template-columns: minmax\(0, 1fr\);/);
    expect(css).toMatch(/\.artwork-preview-art \{[^}]*width: min\(100%, 560px, 80dvh\);/);
    expect(css).toMatch(/\.artwork-preview-art \.artwork-image \{[^}]*object-fit: contain;/);
    expect(css).toMatch(/\.artwork-preview-art\[data-tone\] \{[^}]*background: var\(--surface-sunken\);/);
    expect(css).toMatch(/\.video-theater-head \{[^}]*padding: max\(16px, env\(safe-area-inset-top, 0px\)\)/);
    expect(css).toMatch(/\.video-theater-controls \{[^}]*padding: 24px max\(16px, env\(safe-area-inset-right, 0px\)\)/);
    expect(css).toMatch(/\.video-subtitle-overlay \{[^}]*bottom: calc\(144px \+ env\(safe-area-inset-bottom, 0px\)\);/);
    expect(watch).toContain('theaterFocusWithinControls');
    expect(watch).toContain("theater.addEventListener('focusin', onTheaterFocusIn)");
  });

  it('applies the V4, V6, and V8 visual design audit contracts', () => {
    const css = read('src/styles.css');
    const html = read('index.html');
    const edit = read('src/edit.js');
    const library = read('src/library.js');

    // V4 — unboxed audio/video hero proportions, edge progress, no 220px audio cap.
    expect(css).toMatch(/\.media-hero \{[^}]*grid-template-columns: min\(46%, 480px\) minmax\(0, 1fr\);[^}]*gap: var\(--space-6\);/);
    expect(css).toMatch(/\.media-hero-audio \{[^}]*grid-template-columns: clamp\(248px, 22vw, 288px\) minmax\(0, 1fr\);/);
    expect(css).toMatch(/\.media-hero \{[^}]*\}/);
    expect(css.match(/\.media-hero \{[^}]*\}/)[0]).not.toMatch(/box-shadow|border:|background:|padding:/);
    expect(css).toMatch(/\.media-progress-hero \{[^}]*position: absolute;[^}]*bottom: 0;/);
    expect(css).toMatch(/\.media-hero-title \{[^}]*font-size: min\(var\(--type-hero\), 3rem\);/);
    expect(read('src/watch.js')).toContain("hasResume ? resumeLabel : 'Play'");
    expect(read('src/watch.js')).toContain('media-hero-video-fallback');

    // V6 — quiet two-pane divider, mobile playlist disclosure, mixed type metadata.
    expect(css).toMatch(/\.library-layout \{[^}]*grid-template-columns: 200px minmax\(0, 1fr\);[^}]*gap: var\(--space-4\);/);
    expect(css).toMatch(/\.playlist-browser \{[^}]*border-inline-end: 1px solid var\(--border\);/);
    expect(css).toMatch(/\.playlist-browser \{[^}]*box-shadow: none;/);
    expect(html).toContain('id="library-browser-toggle"');
    expect(html).toContain('id="library-browser-scope"');
    expect(library).toContain('mixed ? \'media-type-badge\' : \'media-type-badge visually-hidden\'');
    expect(css).toMatch(/\.library-browser-toggle \{[^}]*display: none;/);
    expect(css).toMatch(/@media \(max-width: 720px\) \{[\s\S]*?\.playlist-browser \{[^}]*display: none;/);

    // V8 — stable settings frame, mobile select, changed-first diff, quiet fields.
    expect(css).toMatch(/\.settings-dialog \{[^}]*width: min\(960px, calc\(100vw - 32px\)\);[^}]*height: min\(704px, calc\(100vh - 48px\)\);/);
    expect(css).toMatch(/\.settings-dialog \{[^}]*height: min\(704px, calc\(100dvh - 48px\)\);/);
    expect(html).toContain('id="settings-section-select"');
    expect(css).toMatch(/\.edit-row-input \{[^}]*min-height: 40px;[^}]*padding: 8px;/);
    expect(css).toMatch(/\.edit-row-save \{[^}]*min-width: 72px;/);
    expect(css).toMatch(/\.edit-track-row\[data-dirty="true"\] \.edit-row-save:not\(:disabled\) \{[^}]*background: var\(--accent\);/);
    expect(edit).toContain("['Field', 'Original', 'Proposed']");
    expect(edit).toContain("beforeTd.dataset.label = 'Original'");
    expect(edit).toContain("afterTd.dataset.label = 'Proposed'");
    expect(css).toMatch(/\.smart-fill-after\.is-changed \{[^}]*font-weight: 600;/);
  });
});
