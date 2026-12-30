import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const cssPath = path.resolve(process.cwd(), 'src', 'styles.css');
const rawCss = readFileSync(cssPath, 'utf8');
const css = rawCss.replace(/\/\*[\s\S]*?\*\//g, '');

function splitSelectorList(selectorText) {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const char of selectorText) {
    if (char === '(' || char === '[') depth += 1;
    if (char === ')' || char === ']') depth -= 1;
    if (char === ',' && depth === 0) {
      parts.push(current.trim().replace(/\s+/g, ' '));
      current = '';
    } else {
      current += char;
    }
  }
  if (current.trim()) parts.push(current.trim().replace(/\s+/g, ' '));
  return parts;
}

function parseRules(source) {
  const rules = {};
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let match;
  while ((match = re.exec(source))) {
    const declarations = {};
    for (const piece of match[2].split(';')) {
      const idx = piece.indexOf(':');
      if (idx === -1) continue;
      const prop = piece.slice(0, idx).trim();
      const value = piece.slice(idx + 1).trim().replace(/\s+/g, ' ');
      if (prop.startsWith('--')) declarations[prop] = value;
    }
    if (!Object.keys(declarations).length) continue;
    for (const selector of splitSelectorList(match[1])) {
      rules[selector] = { ...(rules[selector] || {}), ...declarations };
    }
  }
  return rules;
}

const rules = parseRules(css);

function resolve(mode = 'light', accent) {
  const theme = {
    ...(rules[':root'] || {}),
    ...(mode === 'dark' ? rules['html.dark'] || {} : {}),
  };
  if (accent) {
    Object.assign(theme, rules[`html[data-accent="${accent}"]`] || {});
    if (mode === 'dark') {
      Object.assign(theme, rules[`html.dark[data-accent="${accent}"]`] || {});
    }
  }
  return theme;
}

function parseHex(hex) {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((index) => parseInt(value.slice(index, index + 2), 16));
}

function luminance(hex) {
  const channels = parseHex(hex).map((channel) => {
    const v = channel / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrast(foreground, background) {
  const a = luminance(foreground);
  const b = luminance(background);
  const [lighter, darker] = a > b ? [a, b] : [b, a];
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Puffin design tokens', () => {
  it('matches the master light and dark neutral tokens from DESIGN.md', () => {
    const light = resolve('light');
    expect(light['--page']).toBe('#fafafa');
    expect(light['--surface']).toBe('#ffffff');
    expect(light['--surface-elevated']).toBe('#ffffff');
    expect(light['--surface-sunken']).toBe('#f7f7f6');
    expect(light['--text']).toBe('#141414');
    expect(light['--muted']).toBe('#5f5f68');
    expect(light['--text-subtle']).toBe('#7c7c85');
    expect(light['--border']).toBe('#eaeaea');
    expect(light['--border-strong']).toBe('#d4d4d8');
    expect(light['--disabled-bg']).toBe('#f1f1f2');
    expect(light['--disabled-text']).toBe('#6b6b73');
    expect(light['--disabled-border']).toBe('#dcdce0');
    expect(light['--accent']).toBe('#4d7c0f');
    expect(light['--accent-hover']).toBe('#3f6212');
    expect(light['--accent-soft']).toBe('#f0f6e6');
    expect(light['--accent-contrast']).toBe('#ffffff');

    const dark = resolve('dark');
    expect(dark['--page']).toBe('#0d0e10');
    expect(dark['--surface']).toBe('#15171a');
    expect(dark['--surface-elevated']).toBe('#1c2024');
    expect(dark['--surface-sunken']).toBe('#090a0c');
    expect(dark['--text']).toBe('#f2f3f5');
    expect(dark['--muted']).toBe('#8b929e');
    expect(dark['--text-subtle']).toBe('#6f7783');
    expect(dark['--border']).toBe('#23262b');
    expect(dark['--border-strong']).toBe('#343941');
    expect(dark['--disabled-bg']).toBe('#181b1f');
    expect(dark['--disabled-text']).toBe('#757d89');
    expect(dark['--disabled-border']).toBe('#2b3037');
    expect(dark['--accent']).toBe('#a3e635');
    expect(dark['--accent-hover']).toBe('#bef264');
    expect(dark['--accent-soft']).toBe('#1f2a12');
    expect(dark['--accent-contrast']).toBe('#0d0e10');
  });

  it('defines semantic status tokens in light and dark', () => {
    const light = resolve('light');
    expect(light['--success']).toBe('#1f7a4d');
    expect(light['--success-soft']).toBe('#e6f4ec');
    expect(light['--warning']).toBe('#9a5b04');
    expect(light['--warning-soft']).toBe('#fdf1dc');
    expect(light['--danger']).toBe('#b52d36');
    expect(light['--danger-soft']).toBe('#fcebec');
    expect(light['--info']).toBe('#256384');
    expect(light['--info-soft']).toBe('#e7f2f8');

    const dark = resolve('dark');
    expect(dark['--success']).toBe('#6fd09b');
    expect(dark['--success-soft']).toBe('#1a3426');
    expect(dark['--warning']).toBe('#f0be6a');
    expect(dark['--warning-soft']).toBe('#3a2d15');
    expect(dark['--danger']).toBe('#f28b92');
    expect(dark['--danger-soft']).toBe('#422124');
    expect(dark['--info']).toBe('#8bc4e0');
    expect(dark['--info-soft']).toBe('#1c323f');
  });

  it('defines all 5 accent palettes for light and dark exactly as documented', () => {
    const expected = {
      light: {
        lime: ['#4d7c0f', '#3f6212', '#f0f6e6', '#ffffff'],
        violet: ['#633f91', '#4f3175', '#efeaf6', '#ffffff'],
        emerald: ['#1e664b', '#17523c', '#e4f2eb', '#ffffff'],
        rose: ['#9c324e', '#7e283f', '#f9e9ee', '#ffffff'],
        amber: ['#7d4d05', '#643d04', '#f8edd9', '#ffffff'],
      },
      dark: {
        lime: ['#a3e635', '#bef264', '#1f2a12', '#0d0e10'],
        violet: ['#ceb2f8', '#dcc9fb', '#342842', '#21132d'],
        emerald: ['#8cd4af', '#a5e0c2', '#1f362b', '#0f261b'],
        rose: ['#f0aec0', '#f7c7d4', '#42262f', '#2d121b'],
        amber: ['#ecc172', '#f3d493', '#3f331f', '#281a06'],
      },
    };

    for (const mode of ['light', 'dark']) {
      for (const [accent, [main, hover, soft, contrastColor]] of Object.entries(expected[mode])) {
        const theme = resolve(mode, accent);
        expect(theme['--accent']).toBe(main);
        expect(theme['--accent-hover']).toBe(hover);
        expect(theme['--accent-soft']).toBe(soft);
        expect(theme['--accent-contrast']).toBe(contrastColor);
      }
    }
  });

  it('defines typography, spacing, radii, motion, z-layers, and elevation tokens', () => {
    const light = resolve('light');
    for (const name of [
      '--type-page', '--type-section', '--type-card-title', '--type-body',
      '--type-secondary', '--type-caption', '--type-eyebrow', '--type-kpi',
      '--type-lyrics-active', '--type-lyrics',
      '--font-sans', '--font-display', '--font-mono',
      '--space-1', '--space-2', '--space-3', '--space-4', '--space-5',
      '--space-6', '--space-8', '--space-10',
      '--radius-xs', '--radius-sm', '--radius-md', '--radius-lg',
      '--radius-xl', '--radius-pill',
      '--ease-out', '--ease-standard', '--dur-fast', '--dur-base', '--dur-slow',
      '--shadow-resting', '--shadow-hover', '--shadow-floating', '--backdrop-bg',
      '--sidebar-width', '--sidebar-width-collapsed', '--topbar-height',
      '--accent', '--accent-hover', '--accent-soft', '--accent-contrast',
    ]) {
      expect(light[name], name).toBeTruthy();
    }

    expect(light['--z-base']).toBe('0');
    expect(light['--z-sticky']).toBe('10');
    expect(light['--z-sidebar']).toBe('20');
    expect(light['--z-player']).toBe('30');
    expect(light['--z-popover']).toBe('50');
    expect(light['--z-dialog']).toBe('60');
    expect(light['--z-theater']).toBe('70');

    expect(light['--shadow-resting']).toBe('0 1px 2px rgb(20 20 20 / 0.04)');
    expect(light['--shadow-hover']).toBe('0 8px 20px rgb(0 0 0 / 0.12)');
    expect(light['--shadow-floating']).toBe('0 18px 44px rgb(0 0 0 / 0.16)');
    expect(light['--backdrop-bg']).toBe('rgb(13 14 16 / 0.48)');

    const dark = resolve('dark');
    expect(dark['--shadow-resting']).toBe('none');
    expect(dark['--shadow-hover']).toBe('0 8px 20px rgb(0 0 0 / 0.35)');
    expect(dark['--shadow-floating']).toBe('0 20px 50px rgb(0 0 0 / 0.5)');
    expect(dark['--backdrop-bg']).toBe('rgb(0 0 0 / 0.62)');
  });

  it('disables DaisyUI default themes and maps semantic variables to Puffin tokens', () => {
    expect(rawCss).toMatch(/@plugin "daisyui"\s*\{[^}]*themes:\s*false;/);
    const light = resolve('light');
    expect(light['--color-base-100']).toBe('var(--surface)');
    expect(light['--color-base-200']).toBe('var(--page)');
    expect(light['--color-base-300']).toBe('var(--surface-sunken)');
    expect(light['--color-base-content']).toBe('var(--text)');
    expect(light['--color-primary']).toBe('var(--accent)');
    expect(light['--color-primary-content']).toBe('var(--accent-contrast)');
    expect(light['--color-success']).toBe('var(--success)');
    expect(light['--color-warning']).toBe('var(--warning)');
    expect(light['--color-error']).toBe('var(--danger)');
    expect(light['--color-info']).toBe('var(--info)');
    expect(light['--depth']).toBe('0');
    expect(light['--noise']).toBe('0');
  });

  it('enforces WCAG 2.2 AA contrast for text, accents, and status tokens', () => {
    const neutrals = {
      light: {
        page: '#fafafa', surface: '#ffffff', sunken: '#f7f7f6',
        text: '#141414', muted: '#5f5f68',
        disabledBg: '#f1f1f2', disabledText: '#6b6b73',
      },
      dark: {
        page: '#0d0e10', surface: '#15171a', sunken: '#090a0c',
        text: '#f2f3f5', muted: '#8b929e',
        disabledBg: '#181b1f', disabledText: '#757d89',
      },
    };

    for (const mode of ['light', 'dark']) {
      const n = neutrals[mode];
      for (const [label, fg, bg] of [
        ['text/page', n.text, n.page],
        ['text/surface', n.text, n.surface],
        ['text/sunken', n.text, n.sunken],
        ['muted/page', n.muted, n.page],
        ['muted/surface', n.muted, n.surface],
        ['muted/sunken', n.muted, n.sunken],
      ]) {
        expect(contrast(fg, bg), `${mode} ${label}`).toBeGreaterThanOrEqual(4.5);
      }

      // Small muted text also sits over tinted translucent sidebar/topbar glass
      // (measured around #dfdfdf in light mode), so hold 4.5:1 against that too.
      expect(contrast(n.muted, mode === 'light' ? '#dcdcdc' : '#23262b'), `${mode} muted/tinted glass`).toBeGreaterThanOrEqual(4.5);

      // WCAG exempts inactive controls, but Puffin keeps disabled labels legible.
      expect(contrast(n.disabledText, n.disabledBg), `${mode} disabled`).toBeGreaterThanOrEqual(4);

      const tokens = resolve(mode);
      for (const name of ['success', 'warning', 'danger', 'info']) {
        expect(
          contrast(tokens[`--${name}`], tokens[`--${name}-soft`]),
          `${mode} ${name} on soft`
        ).toBeGreaterThanOrEqual(4.5);
      }
    }

    for (const mode of ['light', 'dark']) {
      for (const accent of ['lime', 'violet', 'emerald', 'rose', 'amber']) {
        const theme = resolve(mode, accent);
        expect(
          contrast(theme['--accent-contrast'], theme['--accent']),
          `${mode} ${accent} primary button`
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrast(theme['--accent-contrast'], theme['--accent-hover']),
          `${mode} ${accent} primary button hover`
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrast(theme['--accent'], theme['--accent-soft']),
          `${mode} ${accent} active nav`
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('implements focus rings, pointer-gated hover, and reduced-motion rules', () => {
    expect(rawCss).toContain(':focus-visible');
    expect(rawCss).toMatch(/outline:\s*2\.5px solid var\(--accent\)/);
    expect(rawCss).toMatch(/@media \(hover: hover\) and \(pointer: fine\)/);
    expect(rawCss).toContain('@media (prefers-reduced-motion: reduce)');
    expect(rawCss).toContain('html[data-reduce-motion="true"]');
    expect(rawCss).toMatch(/\.skeleton,[\s\S]*?animation:\s*none !important/);
    expect(rawCss).toContain('scroll-behavior: auto');
    expect(rawCss).not.toMatch(/outline:\s*none(?!\s*;?\s*$)/);
  });

  it('disables animations explicitly for the custom reduced-motion preference', () => {
    expect(rawCss).not.toContain('animation-duration: 0.001ms');
    expect(rawCss).toMatch(/html\[data-reduce-motion="true"\] \*,\s*html\[data-reduce-motion="true"\] \*::before,\s*html\[data-reduce-motion="true"\] \*::after \{\s*animation: none !important;/);
    expect(rawCss).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?animation: none !important;/);
    expect(rawCss).not.toContain('.view-orbit');
  });

  it('keeps the desktop-only sidebar collapse control hidden on mobile', () => {
    expect(rawCss).toMatch(/\.sidebar-head \.sidebar-collapse \{\s*display: none;/);
    expect(rawCss).toMatch(/@media \(min-width: 1024px\)[\s\S]*?\.sidebar-head \.sidebar-collapse \{\s*display: inline-flex;/);
    expect(rawCss).not.toMatch(/\n\.sidebar-collapse \{\s*display: inline-flex;/);
  });

  it('keeps the sidebar resilient for long playlist names and large lists', () => {
    expect(rawCss).toMatch(/\.pinned-name \{[^}]*text-overflow: ellipsis/);
    expect(rawCss).toMatch(/\.pinned-list \{[^}]*overflow-y: auto/);
    expect(rawCss).toMatch(/\.sidebar-nav \{[^}]*overflow-y: auto/);
    expect(rawCss).toMatch(/\.sidebar-nav \{[^}]*overscroll-behavior: contain/);
    expect(rawCss).toMatch(/@media \(min-width: 1024px\) and \(max-width: 1279px\)/);
    expect(rawCss).toContain('.pinned-empty-action');
    expect(rawCss).toContain('.empty-state-actions');
  });

  it('keeps Phase 1 shell and primitive styles free of hardcoded hex colors', () => {
    const marker = 'Phase 1 app shell';
    const index = rawCss.indexOf(marker);
    expect(index).toBeGreaterThan(-1);
    const shellCss = rawCss.slice(index);
    expect(shellCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
