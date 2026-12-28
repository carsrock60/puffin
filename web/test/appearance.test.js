import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const scriptSource = readFileSync(
  path.resolve(process.cwd(), 'public', 'appearance.js'),
  'utf8'
);

const fixture = `
  <button id="theme-toggle" type="button" aria-pressed="false">Theme</button>
  <input type="radio" name="theme" value="light" data-appearance-option="theme" />
  <input type="radio" name="theme" value="dark" data-appearance-option="theme" />
  <input type="radio" name="theme" value="system" data-appearance-option="theme" />
  <input type="radio" name="accent" value="lime" data-appearance-option="accent" />
  <input type="radio" name="accent" value="violet" data-appearance-option="accent" />
  <input type="radio" name="accent" value="emerald" data-appearance-option="accent" />
  <input type="radio" name="accent" value="rose" data-appearance-option="accent" />
  <input type="radio" name="accent" value="amber" data-appearance-option="accent" />
  <input type="radio" name="density" value="comfortable" data-appearance-option="density" />
  <input type="radio" name="density" value="compact" data-appearance-option="density" />
  <input id="appearance-reduce-motion" type="checkbox" />
  <p id="appearance-motion-hint"></p>
  <button id="appearance-reset" type="button">Reset</button>
  <p id="appearance-status" role="status" aria-live="polite"></p>
`;

function createApp({ stored, prefersDark = false } = {}) {
  const dom = new JSDOM(
    `<!doctype html><html lang="en"><head><meta name="theme-color" content="#fafafa"></head><body>${fixture}</body></html>`,
    { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true }
  );

  dom.window.matchMedia = (query) => ({
    matches: query.includes('prefers-color-scheme: dark') ? prefersDark : false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  });

  if (stored !== undefined) {
    const text = typeof stored === 'string' ? stored : JSON.stringify(stored);
    dom.window.localStorage.setItem('puffin.appearance.v1', text);
  }

  dom.window.eval(scriptSource);
  const api = dom.window.PuffinAppearance;
  api.init();
  const doc = dom.window.document;
  return { dom, window: dom.window, doc, api };
}

function storedState(window) {
  return JSON.parse(window.localStorage.getItem('puffin.appearance.v1'));
}

function fireChange(window, element) {
  element.dispatchEvent(new window.Event('change', { bubbles: true }));
}

describe('appearance contract', () => {
  it('exposes the documented API and storage key', () => {
    const { api } = createApp();
    expect(api.STORAGE_KEY).toBe('puffin.appearance.v1');
    expect(api.ACCENTS).toEqual(['lime', 'violet', 'emerald', 'rose', 'amber']);
    expect(api.DEFAULTS).toEqual({
      theme: 'light',
      accent: 'lime',
      density: 'comfortable',
      reduceMotion: false,
    });
  });

  it('applies defaults with no stored preference', () => {
    const { doc } = createApp();
    const root = doc.documentElement;
    expect(root.classList.contains('dark')).toBe(false);
    expect(root.getAttribute('data-accent')).toBe('lime');
    expect(root.getAttribute('data-density')).toBe('comfortable');
    expect(root.getAttribute('data-reduce-motion')).toBe('false');
    expect(doc.querySelector('meta[name="theme-color"]').getAttribute('content')).toBe('#fafafa');
    expect(doc.getElementById('theme-toggle').getAttribute('aria-pressed')).toBe('false');
    expect(doc.querySelector('[data-appearance-option="accent"][value="lime"]').checked).toBe(true);
    expect(doc.querySelector('[data-appearance-option="density"][value="comfortable"]').checked).toBe(true);
    expect(doc.getElementById('appearance-reduce-motion').checked).toBe(false);
  });

  it('applies persisted preferences to html hooks and controls', () => {
    const { doc } = createApp({
      stored: { theme: 'dark', accent: 'violet', density: 'compact', reduceMotion: true },
    });
    const root = doc.documentElement;
    expect(root.classList.contains('dark')).toBe(true);
    expect(root.getAttribute('data-accent')).toBe('violet');
    expect(root.getAttribute('data-density')).toBe('compact');
    expect(root.getAttribute('data-reduce-motion')).toBe('true');
    expect(doc.querySelector('meta[name="theme-color"]').getAttribute('content')).toBe('#0d0e10');
    expect(doc.getElementById('theme-toggle').getAttribute('aria-pressed')).toBe('true');
    expect(doc.querySelector('[data-appearance-option="accent"][value="violet"]').checked).toBe(true);
    expect(doc.querySelector('[data-appearance-option="density"][value="compact"]').checked).toBe(true);
    expect(doc.getElementById('appearance-reduce-motion').checked).toBe(true);
    expect(doc.getElementById('appearance-motion-hint').textContent).toMatch(/off/i);
  });

  it('sanitizes invalid stored values and corrupt JSON', () => {
    const invalid = createApp({
      stored: { theme: 'neon', accent: 'purple', density: 'ultra', reduceMotion: 'yes' },
    });
    const root = invalid.doc.documentElement;
    expect(root.classList.contains('dark')).toBe(false);
    expect(root.getAttribute('data-accent')).toBe('lime');
    expect(root.getAttribute('data-density')).toBe('comfortable');
    expect(root.getAttribute('data-reduce-motion')).toBe('false');

    const corrupt = createApp({ stored: '{not-json' });
    expect(corrupt.doc.documentElement.getAttribute('data-accent')).toBe('lime');

    const legacy = createApp({ stored: { accent: 'blue' } });
    expect(legacy.doc.documentElement.getAttribute('data-accent')).toBe('lime');
  });

  it('resolves system theme via prefers-color-scheme', () => {
    const dark = createApp({ stored: { theme: 'system' }, prefersDark: true });
    expect(dark.doc.documentElement.classList.contains('dark')).toBe(true);
    expect(dark.doc.querySelector('meta[name="theme-color"]').getAttribute('content')).toBe('#0d0e10');

    const light = createApp({ stored: { theme: 'system' }, prefersDark: false });
    expect(light.doc.documentElement.classList.contains('dark')).toBe(false);
  });

  it('toggles theme with #theme-toggle and persists it', () => {
    const { window, doc } = createApp();
    doc.getElementById('theme-toggle').click();
    expect(doc.documentElement.classList.contains('dark')).toBe(true);
    expect(storedState(window).theme).toBe('dark');
    expect(doc.querySelector('meta[name="theme-color"]').getAttribute('content')).toBe('#0d0e10');
    expect(doc.getElementById('theme-toggle').getAttribute('aria-pressed')).toBe('true');

    doc.getElementById('theme-toggle').click();
    expect(doc.documentElement.classList.contains('dark')).toBe(false);
    expect(storedState(window).theme).toBe('light');
  });

  it('updates accent, density, and reduced motion from documented controls', () => {
    const { window, doc } = createApp();

    const rose = doc.querySelector('[data-appearance-option="accent"][value="rose"]');
    rose.checked = true;
    fireChange(window, rose);
    expect(doc.documentElement.getAttribute('data-accent')).toBe('rose');
    expect(storedState(window).accent).toBe('rose');
    expect(doc.getElementById('appearance-status').textContent).toMatch(/Accent set to rose/i);

    const compact = doc.querySelector('[data-appearance-option="density"][value="compact"]');
    compact.checked = true;
    fireChange(window, compact);
    expect(doc.documentElement.getAttribute('data-density')).toBe('compact');
    expect(storedState(window).density).toBe('compact');

    const motion = doc.getElementById('appearance-reduce-motion');
    motion.checked = true;
    fireChange(window, motion);
    expect(doc.documentElement.getAttribute('data-reduce-motion')).toBe('true');
    expect(storedState(window).reduceMotion).toBe(true);
    expect(doc.getElementById('appearance-motion-hint').textContent).toMatch(/off/i);

    const themeRadio = doc.querySelector('[data-appearance-option="theme"][value="dark"]');
    themeRadio.checked = true;
    fireChange(window, themeRadio);
    expect(doc.documentElement.classList.contains('dark')).toBe(true);
    expect(storedState(window).theme).toBe('dark');
  });

  it('resets to defaults with #appearance-reset', () => {
    const { window, doc } = createApp({
      stored: { theme: 'dark', accent: 'amber', density: 'compact', reduceMotion: true },
    });
    doc.getElementById('appearance-reset').click();
    const root = doc.documentElement;
    expect(root.classList.contains('dark')).toBe(false);
    expect(root.getAttribute('data-accent')).toBe('lime');
    expect(root.getAttribute('data-density')).toBe('comfortable');
    expect(root.getAttribute('data-reduce-motion')).toBe('false');
    expect(storedState(window)).toEqual({
      theme: 'light',
      accent: 'lime',
      density: 'comfortable',
      reduceMotion: false,
    });
    expect(doc.querySelector('[data-appearance-option="accent"][value="lime"]').checked).toBe(true);
    expect(doc.getElementById('appearance-reduce-motion').checked).toBe(false);
    expect(doc.getElementById('appearance-status').textContent).toMatch(/reset/i);
  });
});
