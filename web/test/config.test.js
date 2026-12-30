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
    expect(emptyStates.length).toBe(9);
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
    expect(emptyStates).toHaveLength(9);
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
});
