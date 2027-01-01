import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { initShell } from '../src/shell.js';
import { initSettings, DEFAULT_STORAGE_LIMIT_BYTES, STORAGE_LIMIT_KEY } from '../src/settings.js';
import { createLibraryStore, MEMORY_LIBRARY_KEY } from '../src/library-store.js';
import { DOWNLOAD_PREFERENCES_KEY, LEGACY_PI_ADDRESS_KEY } from '../src/download.js';
import { focusableWithin } from '../src/dialogs.js';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const appearanceScript = readFileSync(path.resolve(process.cwd(), 'public', 'appearance.js'), 'utf8');
const css = readFileSync(path.resolve(process.cwd(), 'src/styles.css'), 'utf8');

const active = [];
const flush = async () => {
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

function makeSnapshot() {
  const gib = 1024 ** 3;
  return {
    tracks: [{ id: 't1', title: 'Harbor Lights', artist: 'Coastal Static', duration: 200, mediaType: 'audio' }],
    files: [
      { id: 'f1', size: 8.5 * gib },
      { id: 'f2', size: 0 },
    ],
    playlists: [{ id: 'p1', name: 'Evening', trackIds: ['t1'] }],
    playHistory: [],
    analytics: [],
  };
}

function createSettings({ stored = {}, snapshot = makeSnapshot(), width } = {}) {
  const dom = new JSDOM(indexHtml, {
    url: 'http://localhost/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const { document } = window;
  if (width) Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
  window.matchMedia = (query) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
  window.localStorage.clear();
  for (const [key, value] of Object.entries(stored)) window.localStorage.setItem(key, value);
  window.eval(appearanceScript);
  const appearance = window.PuffinAppearance;
  appearance.init();
  window[MEMORY_LIBRARY_KEY] = snapshot;
  const store = createLibraryStore(window, { probeMedia: async () => ({ duration: 100, artwork: '' }) });
  const shell = initShell(document, window);
  const api = initSettings(document, window, { store, readSnapshot: () => store.readSnapshot() });
  const env = { dom, window, document, store, shell, api, appearance, memory: window[MEMORY_LIBRARY_KEY] };
  active.push(env);
  return env;
}

function key(window, name, init = {}) {
  window.document.dispatchEvent(new window.KeyboardEvent('keydown', {
    key: name,
    bubbles: true,
    cancelable: true,
    ...init,
  }));
}

function change(window, element) {
  element.dispatchEvent(new window.Event('change', { bubbles: true }));
}

function submit(window, form) {
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
}

afterEach(() => {
  while (active.length) {
    const env = active.pop();
    if (env.api) env.api.destroy();
    if (env.shell) env.shell.destroy();
    env.dom.window.close();
  }
});

describe('Settings dialog shell and keyboard behavior', () => {
  it('renders eight sections with matching controls and opens from the sidebar', async () => {
    const { document, window } = createSettings();
    const dialog = document.getElementById('settings-dialog');
    const tabs = Array.from(dialog.querySelectorAll('.settings-tab'));
    const panels = Array.from(dialog.querySelectorAll('[data-settings-panel]'));
    expect(tabs.map((tab) => tab.dataset.settingsSection)).toEqual([
      'home', 'account', 'appearance', 'playback', 'storage', 'downloads', 'privacy', 'about',
    ]);
    expect(panels).toHaveLength(8);
    tabs.forEach((tab) => {
      const panel = document.getElementById(tab.getAttribute('aria-controls'));
      expect(panel, tab.dataset.settingsSection).toBeTruthy();
      expect(panel.getAttribute('data-settings-panel')).toBe(tab.dataset.settingsSection);
    });
    expect(dialog.id).toBe('settings-dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.querySelectorAll('.accent-option')).toHaveLength(5);
    expect(dialog.querySelector('.accent-option').getAttribute('data-accent-value')).toBe('lime');

    const opener = document.getElementById('settings-open');
    opener.click();
    await flush();
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.dataset.modal).toBe('manual');
    expect(document.documentElement.classList.contains('settings-dialog-open')).toBe(true);
    expect(document.querySelector('.app-shell').hasAttribute('inert')).toBe(true);
    expect(document.querySelector('.app-shell').getAttribute('aria-hidden')).toBe('true');
    expect(document.getElementById('settings-panel').hidden).toBe(false);
    expect(document.getElementById('settings-panel-home').hidden).toBe(false);
    expect(document.getElementById('settings-panel-about').hidden).toBe(true);
    const homeTab = dialog.querySelector('.settings-tab[data-settings-section="home"]');
    expect(homeTab.getAttribute('aria-current')).toBe('page');
    expect(document.activeElement).toBe(homeTab);
  });

  it('traps Tab, closes on Escape and close button, and restores focus', async () => {
    const { document, window } = createSettings();
    const opener = document.getElementById('settings-open');
    const dialog = document.getElementById('settings-dialog');
    opener.click();
    await flush();

    const focusables = focusableWithin(dialog);
    expect(focusables.length).toBeGreaterThan(4);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];

    last.focus();
    key(window, 'Tab');
    expect(document.activeElement).toBe(first);

    first.focus();
    key(window, 'Tab', { shiftKey: true });
    expect(document.activeElement).toBe(last);

    key(window, 'Escape');
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.documentElement.classList.contains('settings-dialog-open')).toBe(false);
    expect(document.querySelector('.app-shell').hasAttribute('inert')).toBe(false);
    expect(document.querySelector('.app-shell').hasAttribute('aria-hidden')).toBe(false);
    expect(document.activeElement).toBe(opener);

    document.getElementById('settings-reopen').click();
    await flush();
    expect(dialog.hasAttribute('open')).toBe(true);
    document.getElementById('settings-close').click();
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.activeElement).toBe(document.getElementById('settings-reopen'));
  });

  it('switches panels by click, arrow keys, and jump buttons', async () => {
    const { document, window } = createSettings();
    document.getElementById('settings-open').click();
    await flush();

    const dialog = document.getElementById('settings-dialog');
    const tab = (name) => dialog.querySelector(`.settings-tab[data-settings-section="${name}"]`);
    const appearanceTab = tab('appearance');
    appearanceTab.click();
    expect(document.getElementById('settings-panel-appearance').hidden).toBe(false);
    expect(document.getElementById('settings-panel-home').hidden).toBe(true);
    expect(appearanceTab.getAttribute('aria-current')).toBe('page');
    expect(tab('home').hasAttribute('aria-current')).toBe(false);

    appearanceTab.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(tab('playback'));
    expect(document.getElementById('settings-panel-playback').hidden).toBe(false);

    tab('playback').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(tab('about'));
    expect(document.getElementById('settings-panel-about').hidden).toBe(false);

    tab('about').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(tab('home'));

    tab('account').click();
    dialog.querySelector('[data-settings-jump="privacy"]').click();
    expect(document.getElementById('settings-panel-privacy').hidden).toBe(false);
    expect(document.activeElement).toBe(tab('privacy'));

    dialog.querySelector('[data-settings-jump="downloads-open"]').click();
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.getElementById('download-panel').hidden).toBe(false);
    expect(window.location.hash).toBe('#download');
    expect(document.querySelector('.nav-button[data-view="download"]').getAttribute('aria-current')).toBe('page');
  });
});

describe('Appearance settings persistence', () => {
  it('applies theme, accent, density, and reduced motion live and persists after reload', async () => {
    const first = createSettings();
    const { document, window, appearance } = first;
    document.getElementById('settings-open').click();
    await flush();
    document.querySelector('.settings-tab[data-settings-section="appearance"]').click();

    const radio = (option, value) => document.querySelector(`[data-appearance-option="${option}"][value="${value}"]`);
    const dark = radio('theme', 'dark');
    dark.checked = true;
    change(window, dark);
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    const violet = radio('accent', 'violet');
    violet.checked = true;
    change(window, violet);
    expect(document.documentElement.getAttribute('data-accent')).toBe('violet');

    const compact = radio('density', 'compact');
    compact.checked = true;
    change(window, compact);
    expect(document.documentElement.getAttribute('data-density')).toBe('compact');

    const motion = document.getElementById('appearance-reduce-motion');
    motion.checked = true;
    change(window, motion);
    expect(document.documentElement.getAttribute('data-reduce-motion')).toBe('true');
    expect(document.getElementById('appearance-motion-hint').textContent).toBe('Transitions and skeleton shimmer are off.');
    expect(document.getElementById('appearance-status').textContent).toBe('Reduced motion enabled.');

    const persisted = JSON.parse(window.localStorage.getItem('puffin.appearance.v1'));
    expect(persisted).toEqual({ theme: 'dark', accent: 'violet', density: 'compact', reduceMotion: true });
    expect(appearance.getState()).toEqual(persisted);

    // Simulate a reload with the persisted appearance payload.
    const second = createSettings({ stored: { 'puffin.appearance.v1': JSON.stringify(persisted) } });
    const doc2 = second.document;
    expect(doc2.documentElement.classList.contains('dark')).toBe(true);
    expect(doc2.documentElement.getAttribute('data-accent')).toBe('violet');
    expect(doc2.documentElement.getAttribute('data-density')).toBe('compact');
    expect(doc2.documentElement.getAttribute('data-reduce-motion')).toBe('true');
    doc2.getElementById('settings-open').click();
    await flush();
    doc2.querySelector('.settings-tab[data-settings-section="appearance"]').click();
    expect(doc2.querySelector('[data-appearance-option="theme"][value="dark"]').checked).toBe(true);
    expect(doc2.querySelector('[data-appearance-option="accent"][value="violet"]').checked).toBe(true);
    expect(doc2.querySelector('[data-appearance-option="density"][value="compact"]').checked).toBe(true);
    expect(doc2.getElementById('appearance-reduce-motion').checked).toBe(true);
    expect(doc2.getElementById('appearance-motion-hint').textContent).toBe('Transitions and skeleton shimmer are off.');

    doc2.getElementById('appearance-reset').click();
    expect(doc2.documentElement.classList.contains('dark')).toBe(false);
    expect(doc2.documentElement.getAttribute('data-accent')).toBe('lime');
    expect(doc2.documentElement.getAttribute('data-density')).toBe('comfortable');
    expect(doc2.documentElement.getAttribute('data-reduce-motion')).toBe('false');
    expect(doc2.querySelector('[data-appearance-option="theme"][value="light"]').checked).toBe(true);
    expect(doc2.getElementById('appearance-motion-hint').textContent).toBe('Transitions follow your system setting.');
  });
});

describe('Settings panels — storage, downloads, home, playback, privacy, about', () => {
  it('shows storage usage, warns at 80%, saves a validated limit, and flags full storage', async () => {
    const { document, window, api } = createSettings();
    document.getElementById('settings-open').click();
    await flush();
    document.querySelector('.settings-tab[data-settings-section="storage"]').click();

    const panel = document.getElementById('settings-storage');
    const meter = document.getElementById('storage-meter');
    const warning = document.getElementById('storage-warning');
    const limitInput = document.getElementById('settings-storage-limit');
    const form = document.getElementById('settings-storage-form');

    expect(limitInput.value).toBe('10');
    expect(document.getElementById('storage-usage-label').textContent).toBe('8.5 GB of 10 GB used');
    expect(document.getElementById('storage-percent').textContent).toBe('85%');
    expect(document.getElementById('storage-counts').textContent).toBe('2 files · 1 playlist');
    expect(meter.getAttribute('aria-valuenow')).toBe('85');
    expect(meter.getAttribute('aria-valuemin')).toBe('0');
    expect(meter.getAttribute('aria-valuemax')).toBe('100');
    expect(document.getElementById('storage-meter-fill').style.width).toBe('85%');
    expect(panel.dataset.tone).toBe('warning');
    expect(warning.hidden).toBe(false);
    expect(warning.dataset.tone).toBe('warning');
    expect(warning.textContent).toBe('Storage is at 85% of your limit. Consider raising the limit or removing files.');

    limitInput.value = '0.5';
    submit(window, form);
    expect(document.getElementById('settings-storage-status').textContent).toBe('Enter a whole number between 1 and 1000 GB.');
    expect(document.getElementById('settings-storage-status').dataset.tone).toBe('error');
    expect(window.localStorage.getItem(STORAGE_LIMIT_KEY)).toBeNull();
    expect(document.activeElement).toBe(limitInput);

    limitInput.value = '5';
    limitInput.dispatchEvent(new window.Event('input', { bubbles: true }));
    submit(window, form);
    await flush();
    expect(window.localStorage.getItem(STORAGE_LIMIT_KEY)).toBe(String(5 * 1024 ** 3));
    expect(document.getElementById('settings-storage-status').textContent).toBe('Storage limit saved at 5 GB.');
    expect(document.getElementById('storage-percent').textContent).toBe('100%');
    expect(meter.getAttribute('aria-valuenow')).toBe('100');
    expect(panel.dataset.tone).toBe('danger');
    expect(warning.dataset.tone).toBe('danger');
    expect(warning.textContent).toBe('Storage is full. Raise the limit or remove files to keep importing.');
    expect(document.getElementById('storage-meter-fill').style.width).toBe('100%');

    // A library change refreshes usage while the dialog is open.
    api.refresh();
    await flush();
    expect(document.getElementById('settings-storage').dataset.tone).toBe('danger');
    expect(DEFAULT_STORAGE_LIMIT_BYTES).toBe(10 * 1024 ** 3);
  });

  it('saves the Pi address to Downloads preferences without losing format, quality, or source', async () => {
    const { document, window } = createSettings({
      stored: {
        [DOWNLOAD_PREFERENCES_KEY]: JSON.stringify({
          piAddress: 'https://old.tailnet.ts.net',
          format: 'video',
          quality: 1080,
          source: 'search',
        }),
      },
    });
    document.getElementById('settings-open').click();
    await flush();
    document.querySelector('.settings-tab[data-settings-section="downloads"]').click();

    const input = document.getElementById('settings-pi-address');
    const form = document.getElementById('settings-downloads-form');
    expect(input.value).toBe('https://old.tailnet.ts.net');
    expect(document.getElementById('settings-downloads-prefs').textContent).toBe('Saved format: Video · 1080p · Search');

    const downloadInput = document.getElementById('download-pi-address');
    let changeEvents = 0;
    downloadInput.addEventListener('change', () => { changeEvents += 1; });

    input.value = 'https://new.tailnet.ts.net/';
    submit(window, form);
    expect(document.getElementById('settings-downloads-status').textContent).toBe('Pi service address saved.');
    expect(JSON.parse(window.localStorage.getItem(DOWNLOAD_PREFERENCES_KEY))).toEqual({
      piAddress: 'https://new.tailnet.ts.net',
      format: 'video',
      quality: 1080,
      source: 'search',
    });
    expect(input.value).toBe('https://new.tailnet.ts.net');
    expect(downloadInput.value).toBe('https://new.tailnet.ts.net');
    expect(changeEvents).toBe(1);
    expect(document.getElementById('settings-downloads-prefs').textContent).toBe('Saved format: Video · 1080p · Search');

    input.value = 'ftp://invalid';
    submit(window, form);
    expect(document.getElementById('settings-downloads-status').dataset.tone).toBe('error');
    expect(document.getElementById('settings-downloads-status').textContent).toBe('Use an HTTPS address, or http://localhost for local testing.');
    expect(JSON.parse(window.localStorage.getItem(DOWNLOAD_PREFERENCES_KEY)).piAddress).toBe('https://new.tailnet.ts.net');

    const legacy = createSettings({ stored: { [LEGACY_PI_ADDRESS_KEY]: 'https://legacy.tailnet.ts.net' } });
    legacy.document.getElementById('settings-open').click();
    await flush();
    legacy.document.querySelector('.settings-tab[data-settings-section="downloads"]').click();
    expect(legacy.document.getElementById('settings-pi-address').value).toBe('https://legacy.tailnet.ts.net');
  });

  it('persists the optional AcoustID key in puffin.homePreferences without dropping other keys', async () => {
    const stored = JSON.stringify({ acoustIdKey: 'old-key', pinned: ['p1'], sort: 'recent' });
    const { document, window } = createSettings({ stored: { 'puffin.homePreferences': stored } });
    document.getElementById('settings-open').click();
    await flush();

    const input = document.getElementById('settings-acoustid-key');
    const form = document.getElementById('settings-home-form');
    expect(input.type).toBe('password');
    expect(input.value).toBe('old-key');

    input.value = 'new-key';
    submit(window, form);
    expect(document.getElementById('settings-home-status').textContent).toBe('AcoustID application key saved.');
    expect(JSON.parse(window.localStorage.getItem('puffin.homePreferences'))).toEqual({
      acoustIdKey: 'new-key',
      pinned: ['p1'],
      sort: 'recent',
    });

    input.value = '   ';
    submit(window, form);
    expect(document.getElementById('settings-home-status').textContent).toBe('AcoustID application key cleared.');
    expect(JSON.parse(window.localStorage.getItem('puffin.homePreferences'))).toEqual({
      pinned: ['p1'],
      sort: 'recent',
    });
  });

  it('summarizes playback preferences and opens the equalizer from Settings', async () => {
    const { document, window } = createSettings({
      stored: {
        'puffin.player.v1': JSON.stringify({ speed: 1.5, volume: 0.4, muted: false }),
        'puffin.equalizer': JSON.stringify({ enabled: true, preset: 'rock' }),
      },
    });
    document.getElementById('settings-open').click();
    await flush();
    document.querySelector('.settings-tab[data-settings-section="playback"]').click();

    expect(document.getElementById('settings-playback-speed').textContent).toBe('1.5×');
    expect(document.getElementById('settings-playback-eq').textContent).toBe('On · Rock');
    expect(document.getElementById('settings-playback-volume').textContent).toBe('Volume 40%');

    let clicks = 0;
    document.getElementById('player-eq-button').addEventListener('click', () => { clicks += 1; });
    document.getElementById('settings-open-equalizer').click();
    expect(clicks).toBe(1);
    expect(document.getElementById('settings-dialog').hasAttribute('open')).toBe(false);
    expect(document.documentElement.classList.contains('settings-dialog-open')).toBe(false);
  });

  it('shows honest privacy dataflow lists and the About brand mark', async () => {
    const { document, window } = createSettings();
    document.getElementById('settings-open').click();
    await flush();
    document.querySelector('.settings-tab[data-settings-section="privacy"]').click();
    const privacy = document.getElementById('settings-panel-privacy');
    expect(privacy.querySelectorAll('.settings-dataflow')).toHaveLength(3);
    expect(privacy.textContent).toContain('Stays on this device');
    expect(privacy.textContent).toContain('Discover sends at most 8 seed artists');
    expect(privacy.textContent).toContain('Never sent');
    expect(privacy.textContent).toContain('No analytics, advertising, or account telemetry is collected by Puffin.');

    document.querySelector('.settings-tab[data-settings-section="about"]').click();
    const about = document.getElementById('settings-panel-about');
    const mark = about.querySelector('.settings-about-mark');
    expect(mark.getAttribute('src')).toBe('/Puffin_Favicon.svg');
    expect(mark.getAttribute('width')).toBe('56');
    expect(mark.getAttribute('height')).toBe('56');
    expect(about.textContent).toContain('Version 1.0.0');
    expect(about.textContent).toContain('Puffin is a local-first music and video player');

    expect(css).toMatch(/\.settings-dataflow \{[^}]*max-width: 65ch;/);
    expect(css).toMatch(/\.settings-dialog \{[^}]*width: min\(960px, calc\(100vw - 32px\)\);/);
    expect(css).toMatch(/\.stats-kpi-strip \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
    expect(css).toContain('.stats-chart-frame');
    expect(css).toContain('.accent-chip-main');
    expect(css).toContain('html[data-reduce-motion="true"] .settings-dialog[open]');
  });

  it('uses a native section chooser on phones and keeps every section reachable', async () => {
    const { document, window } = createSettings({ width: 390 });
    document.getElementById('settings-open').click();
    await flush();
    const select = document.getElementById('settings-section-select');
    expect(select).toBeTruthy();
    expect(document.activeElement).toBe(select);
    expect(Array.from(select.options).map((option) => option.value)).toEqual([
      'home', 'account', 'appearance', 'playback', 'storage', 'downloads', 'privacy', 'about',
    ]);

    select.value = 'appearance';
    select.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(document.getElementById('settings-panel-appearance').hidden).toBe(false);
    expect(document.getElementById('settings-panel-home').hidden).toBe(true);
    expect(document.querySelector('.settings-tab[data-settings-section="appearance"]').getAttribute('aria-current')).toBe('page');

    document.querySelector('.settings-tab[data-settings-section="privacy"]').click();
    expect(select.value).toBe('privacy');
    expect(document.getElementById('settings-panel-privacy').hidden).toBe(false);
    expect(select.value).toBe('privacy');

    document.querySelector('[data-settings-jump="downloads-open"]').click();
    expect(document.getElementById('settings-dialog').hasAttribute('open')).toBe(false);
  });

  it('leads panels with content and keeps the dialog frame stable', async () => {
    const { document } = createSettings();
    document.getElementById('settings-open').click();
    await flush();
    expect(document.querySelector('#settings-panel-home .settings-panel-head')).toBeNull();
    expect(document.getElementById('settings-acoustid-key')).toBeTruthy();
    expect(document.querySelector('#settings-panel-account .settings-facts')).toBeNull();
    expect(document.querySelector('#settings-panel-account .settings-disclosure').textContent).toContain('No sign-in required');
    const css = readFileSync(path.resolve(process.cwd(), 'src', 'styles.css'), 'utf8');
    expect(css).toMatch(/\.settings-dialog \{[^}]*height: min\(704px, calc\(100vh - 48px\)\);/);
    expect(css).toMatch(/\.settings-dialog \{[^}]*height: min\(704px, calc\(100dvh - 48px\)\);/);
    expect(css).toMatch(/\.settings-nav \{\s*display: none;/);
    expect(css).toMatch(/\.settings-section-picker \{[\s\S]*?display: block;/);
    expect(css).toMatch(/\.settings-section-select \{[^}]*height: 44px;/);
    expect(css).toMatch(/\.accent-option:has\(input:checked\) \.accent-chip \{\s*box-shadow:/);
    expect(css).not.toMatch(/\.accent-option \{[^}]*border: 1px solid var\(--border\);/);
  });
});
