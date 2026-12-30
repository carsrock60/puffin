import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const webRoot = process.cwd();
const workspaceRoot = path.resolve(webRoot, '..');
const web = (...parts) => path.join(webRoot, ...parts);

function readPngSize(filePath) {
  const buffer = readFileSync(filePath);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(buffer.subarray(0, 8).equals(signature), `${path.basename(filePath)} PNG signature`).toBe(true);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

describe('brand mark and derived assets', () => {
  it('refreshes the root Puffin_Favicon.svg without losing its identity', () => {
    const rootSvg = readFileSync(path.join(workspaceRoot, 'Puffin_Favicon.svg'), 'utf8');
    expect(rootSvg).toContain('<svg');
    expect(rootSvg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(rootSvg).toContain('aria-label="Puffin"');
    expect(rootSvg).toContain('viewBox="0 0 512 512"');
    expect(rootSvg).toContain('#a3e635');
    expect(rootSvg).toContain('#4d7c0f');
    expect(rootSvg).toContain('#f2f3f5');
    expect(rootSvg).toContain('#15171a');
    expect(rootSvg).not.toMatch(/<script/i);
    expect(rootSvg).not.toMatch(/href="(?!#)/);
    expect(rootSvg).not.toContain('project/');
  });

  it('writes matching public SVG copies', () => {
    const rootSvg = readFileSync(path.join(workspaceRoot, 'Puffin_Favicon.svg'), 'utf8');
    const publicMark = readFileSync(web('public', 'Puffin_Favicon.svg'), 'utf8');
    const favicon = readFileSync(web('public', 'favicon.svg'), 'utf8');
    expect(publicMark).toBe(rootSvg);
    expect(favicon).toBe(rootSvg);
  });

  it('generates PNG icons at the required sizes', () => {
    const sizes = {
      'icon-16.png': 16,
      'icon-32.png': 32,
      'icon-180.png': 180,
      'icon-192.png': 192,
      'icon-512.png': 512,
      'icon-maskable-512.png': 512,
    };
    for (const [name, size] of Object.entries(sizes)) {
      const filePath = web('public', 'icons', name);
      expect(existsSync(filePath), name).toBe(true);
      const dimensions = readPngSize(filePath);
      expect(dimensions, name).toEqual({ width: size, height: size });
      expect(statSync(filePath).size, `${name} non-empty`).toBeGreaterThan(300);
    }
  });

  it('publishes a valid web manifest with all icon variants', () => {
    const manifest = JSON.parse(readFileSync(web('public', 'manifest.webmanifest'), 'utf8'));
    expect(manifest.name).toBe('Puffin');
    expect(manifest.short_name).toBe('Puffin');
    expect(manifest.start_url).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(manifest.background_color).toBe('#fafafa');
    expect(manifest.theme_color).toBe('#fafafa');
    expect(Array.isArray(manifest.icons)).toBe(true);

    const iconSources = manifest.icons.map((icon) => icon.src);
    expect(iconSources).toContain('/icons/icon-192.png');
    expect(iconSources).toContain('/icons/icon-512.png');
    expect(iconSources).toContain('/icons/icon-maskable-512.png');
    expect(iconSources).toContain('/Puffin_Favicon.svg');
    expect(manifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);

    for (const src of iconSources) {
      expect(existsSync(web('public', src.replace(/^\//, ''))), src).toBe(true);
    }
  });

  it('wires index.html with the appearance contract, manifest, and theme color', () => {
    const html = readFileSync(web('index.html'), 'utf8');
    expect(html).toContain('<html lang="en"');
    expect(html).toContain('data-accent="lime"');
    expect(html).toContain('<main id="main-content"');
    expect(html).toContain('rel="manifest" href="/manifest.webmanifest"');
    expect(html).toContain('<meta name="theme-color" content="#fafafa" />');
    expect(html).toContain('href="/favicon.svg"');
    expect(html).toContain('src="/Puffin_Favicon.svg"');
    expect(html).toMatch(/<script src="\/appearance\.js"><\/script>/);

    const appearanceIndex = html.indexOf('/appearance.js');
    const moduleIndex = html.indexOf('type="module"');
    expect(appearanceIndex).toBeGreaterThan(-1);
    expect(moduleIndex).toBeGreaterThan(appearanceIndex);

    expect(html).toContain('data-density="comfortable"');
    expect(html).toContain('data-reduce-motion="false"');

    for (const hook of [
      'href="#main-content"',
      'id="app-sidebar"',
      'id="sidebar-scrim"',
      'id="sidebar-collapse"',
      'id="mobile-menu-open"',
      'id="mobile-menu-close"',
      'id="pinned-playlists"',
      'id="play-panel"',
      'id="connection-status"',
      'id="theme-toggle"',
      'id="settings-open"',
      'id="shell-status"',
      'id="appearance-status"',
      'aria-pressed="false"',
      'role="status"',
      'aria-live="polite"',
      'aria-current="page"',
    ]) {
      expect(html, hook).toContain(hook);
    }

    expect(html).not.toMatch(/project\//i);
    expect(html).not.toMatch(/discover-service\/Puffin\/web/i);
  });
});

describe('web project constraints', () => {
  const pkg = JSON.parse(readFileSync(web('package.json'), 'utf8'));

  it('stays Vanilla JS + Vite 8 + Tailwind CSS v4 + DaisyUI v5', () => {
    expect(pkg.type).toBe('module');
    expect(pkg.scripts.test).toBeTruthy();
    expect(pkg.scripts.build).toBeTruthy();
    expect(pkg.devDependencies.vite).toMatch(/^\^8\./);
    expect(pkg.devDependencies.tailwindcss).toMatch(/^\^4\./);
    expect(pkg.devDependencies['@tailwindcss/vite']).toMatch(/^\^4\./);
    expect(pkg.devDependencies.daisyui).toMatch(/^\^5\./);

    const allDependencies = {
      ...(pkg.dependencies || {}),
      ...(pkg.devDependencies || {}),
    };
    for (const forbidden of ['react', 'react-dom', 'vue', 'svelte', '@sveltejs/kit', 'typescript']) {
      expect(allDependencies[forbidden], forbidden).toBeUndefined();
    }
    // The only runtime dependency permitted is the liquid-glass material layer.
    expect(Object.keys(pkg.dependencies || {})).toEqual(['@daniluk/liquid-glass']);
  });

  it('keeps the liquid glass material contract intact', () => {
    const html = readFileSync(web('index.html'), 'utf8');
    const glass = readFileSync(web('src/glass.js'), 'utf8');
    const main = readFileSync(web('src/main.js'), 'utf8');
    const css = readFileSync(web('src/styles.css'), 'utf8');

    expect(html).toContain('class="topbar-track"');
    expect(html).toContain('class="nav-lens"');
    expect(html).toContain('class="app-stage"');
    expect(html).toMatch(/<div class="ambient-glow" aria-hidden="true" data-active="false"><\/div>/);

    expect(glass).toContain("from '@daniluk/liquid-glass/browser'");
    expect(glass).toContain("GLASS_MAX_ELEMENTS = 16");
    expect(glass).toContain('bgElement: stage');
    expect(glass).toContain('drawStageBase');
    expect(glass).toContain("setGlassState('reduced')");
    expect(glass).toContain("setGlassState('fallback')");
    expect(glass).toContain("classList.add('glass-ready')");
    expect(glass).toContain("'puffin:tab-changed'");
    expect(glass).toContain('prefers-reduced-motion: reduce');
    expect(main).toContain("import { initLiquidGlass } from './glass.js';");
    expect(main).toContain('initLiquidGlass(document, window)');

    expect(css).toContain('html.glass-ready .topbar');
    expect(css).toContain('html.glass-ready #app-sidebar');
    expect(css).toContain('html.glass-ready .nav-lens');
  });

  it('keeps the desktop-only ambient hover glow layer and module contract', () => {
    const html = readFileSync(web('index.html'), 'utf8');
    const css = readFileSync(web('src/styles.css'), 'utf8');
    const js = readFileSync(web('src/ambient.js'), 'utf8');
    const main = readFileSync(web('src/main.js'), 'utf8');

    expect(html).toMatch(/<div class="ambient-glow" aria-hidden="true" data-active="false"><\/div>/);

    // Only artwork images and accent option labels may be glow sources.
    const sourceTags = html.match(/<[^>]*data-ambient-source[^>]*>/g) || [];
    for (const tag of sourceTags) {
      const isArtwork = /^<img\b/.test(tag) && /data-ambient-tone="/.test(tag);
      const isAccentOption = /^<label\b/.test(tag) && /class="accent-option"/.test(tag) && /data-accent-value="/.test(tag);
      expect(isArtwork || isAccentOption, tag).toBe(true);
    }
    const themeTag = html.match(/<[^>]*id="theme-toggle"[^>]*>/);
    expect(themeTag).toBeTruthy();
    expect(themeTag[0]).not.toContain('data-ambient-source');

    // Buttons, status dots, and navigation indicators are never glow sources.
    for (const hook of ['connection-dot', 'nav-active-indicator', 'status-dot', 'mobile-menu-open']) {
      const tags = html.match(new RegExp(`<[^>]*${hook}[^>]*>`, 'g')) || [];
      for (const tag of tags) expect(tag, hook).not.toContain('data-ambient-source');
    }

    expect(css).toMatch(/@media \(min-width: 1024px\) and \(hover: hover\) and \(pointer: fine\) \{\s*\.ambient-glow \{/);
    expect(css).toMatch(/\.ambient-glow \{\s*display: none;/);
    expect(css).toContain('--glow-harbor-lights');
    expect(css).toContain('--glow-low-tide');
    expect(css).toContain('--glow-copper-sky');
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\.ambient-glow \{[\s\S]*?transition: none !important;/);
    expect(css).toMatch(/html\[data-reduce-motion="true"\] \.ambient-glow \{[\s\S]*?transition: none !important;/);
    expect(js).toContain("export const DESKTOP_GLOW_QUERY = '(min-width: 1024px) and (hover: hover) and (pointer: fine)';");
    expect(main).toContain("import { initAmbientGlow } from './ambient.js';");
  });

  it('does not contain legacy frontend imports or asset references', () => {
    const textFiles = [
      'index.html',
      'src/styles.css',
      'src/main.js',
      'src/shell.js',
      'src/ambient.js',
      'src/glass.js',
      'src/player.js',
      'src/discover.js',
      'src/home.js',
      'src/library-data.js',
      'src/carousel.js',
      'public/appearance.js',
      'public/manifest.webmanifest',
      'vite.config.js',
      'vitest.config.js',
      'package.json',
    ];
    for (const relative of textFiles) {
      const content = readFileSync(web(relative), 'utf8');
      expect(content, relative).not.toMatch(/(?:^|[^a-z])project\//i);
      expect(content, relative).not.toMatch(/discover-service\/Puffin\/web/i);
    }
  });
});
