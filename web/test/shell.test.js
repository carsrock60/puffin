import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { initShell, SIDEBAR_STORAGE_KEY, TAB_CHANGE_EVENT } from '../src/shell.js';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const appearanceScript = readFileSync(path.resolve(process.cwd(), 'public', 'appearance.js'), 'utf8');

const active = [];

function createShell({ desktop = true, stored = {}, online = true } = {}) {
  const dom = new JSDOM(indexHtml, {
    url: 'http://localhost/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const { document } = window;

  const mediaListeners = new Set();
  const desktopMql = {
    matches: desktop,
    media: '(min-width: 1024px)',
    addEventListener(type, listener) {
      if (type === 'change') mediaListeners.add(listener);
    },
    removeEventListener(type, listener) {
      if (type === 'change') mediaListeners.delete(listener);
    },
    addListener(listener) { mediaListeners.add(listener); },
    removeListener(listener) { mediaListeners.delete(listener); },
    setMatches(next) {
      desktopMql.matches = next;
      for (const listener of Array.from(mediaListeners)) listener({ matches: next, media: desktopMql.media });
    },
  };

  window.matchMedia = (query) => {
    if (query === '(min-width: 1024px)') return desktopMql;
    return {
      matches: false,
      media: query,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
    };
  };

  let onlineState = online;
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    get: () => onlineState,
  });

  window.localStorage.clear();
  for (const [key, value] of Object.entries(stored)) window.localStorage.setItem(key, value);

  window.eval(appearanceScript);
  const appearance = window.PuffinAppearance;
  appearance.init();

  const api = initShell(document, window);

  const instance = {
    dom,
    window,
    document,
    api,
    appearance,
    desktopMql,
    setOnline(value) {
      onlineState = value;
      window.dispatchEvent(new window.Event(value ? 'online' : 'offline'));
    },
    destroy() {
      api.destroy();
      dom.window.close();
    },
  };
  active.push(instance);
  return instance;
}

function key(window, target, keyName, options = {}) {
  target.dispatchEvent(new window.KeyboardEvent('keydown', {
    key: keyName,
    bubbles: true,
    cancelable: true,
    ...options,
  }));
}

afterEach(() => {
  while (active.length) active.pop().destroy();
});

describe('Phase 1 app shell', () => {
  it('renders every navigation destination and starts on Discover', () => {
    const { document } = createShell();
    const navButtons = Array.from(document.querySelectorAll('.nav-button[data-view]'));
    expect(navButtons.map((button) => button.dataset.view)).toEqual([
      'discover', 'home', 'listen', 'watch', 'library', 'download', 'edit', 'stats', 'settings',
    ]);

    const current = navButtons.filter((button) => button.getAttribute('aria-current') === 'page');
    expect(current).toHaveLength(1);
    expect(current[0].dataset.view).toBe('discover');

    expect(document.getElementById('discover-panel').hidden).toBe(false);
    for (const id of ['home-panel', 'listen-panel', 'watch-panel', 'play-panel', 'download-panel', 'edit-panel', 'stats-panel', 'settings-panel']) {
      expect(document.getElementById(id).hidden, id).toBe(true);
    }
    expect(document.getElementById('topbar-view-label').textContent).toBe('Discover');
    expect(document.title).toBe('Puffin');
  });

  it('switches views with aria-current, hash routing, and puffin:tab-changed detail', () => {
    const { window, document } = createShell();
    const events = [];
    document.addEventListener(TAB_CHANGE_EVENT, (event) => events.push(event.detail));

    const libraryButton = document.querySelector('.nav-button[data-view="library"]');
    libraryButton.click();

    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({
      tab: 'library',
      view: 'library',
      panel: document.getElementById('play-panel'),
    });
    expect(document.getElementById('play-panel').hidden).toBe(false);
    expect(document.getElementById('discover-panel').hidden).toBe(true);
    expect(libraryButton.getAttribute('aria-current')).toBe('page');
    expect(document.querySelector('.nav-button[data-view="discover"]').hasAttribute('aria-current')).toBe(false);
    expect(document.getElementById('topbar-view-label').textContent).toBe('Library');
    expect(document.title).toBe('Library · Puffin');
    expect(window.location.hash).toBe('#library');
    expect(document.getElementById('shell-status').textContent).toBe('Navigated to Library');

    const settingsButton = document.getElementById('settings-open');
    settingsButton.click();
    expect(document.getElementById('settings-panel').hidden).toBe(false);
    expect(settingsButton.getAttribute('aria-current')).toBe('page');
    expect(document.getElementById('shell-status').textContent).toBe('Navigated to Settings');
  });

  it('restores the view from the URL hash on load', () => {
    const { window, document } = createShell();
    window.location.hash = '#watch';
    window.dispatchEvent(new window.HashChangeEvent('hashchange'));
    expect(document.getElementById('watch-panel').hidden).toBe(false);
    expect(document.querySelector('.nav-button[data-view="watch"]').getAttribute('aria-current')).toBe('page');
  });

  it('collapses the desktop sidebar, persists puffin.sidebarCollapsed, and restores it on reload', () => {
    const first = createShell({ desktop: true });
    const { document, window } = first;
    const shell = document.querySelector('.app-shell');
    const collapse = document.getElementById('sidebar-collapse');
    const discover = document.querySelector('.nav-button[data-view="discover"]');

    expect(shell.dataset.sidebarCollapsed).toBe('false');
    expect(collapse.getAttribute('aria-expanded')).toBe('true');
    expect(collapse.getAttribute('aria-label')).toBe('Collapse sidebar');
    expect(discover.hasAttribute('aria-label')).toBe(false);

    collapse.click();
    expect(shell.dataset.sidebarCollapsed).toBe('true');
    expect(collapse.getAttribute('aria-expanded')).toBe('false');
    expect(collapse.getAttribute('aria-label')).toBe('Expand sidebar');
    expect(discover.getAttribute('aria-label')).toBe('Discover');
    expect(discover.getAttribute('title')).toBe('Discover');
    expect(window.localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('true');
    expect(document.getElementById('shell-status').textContent).toBe('Sidebar collapsed');

    collapse.click();
    expect(window.localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('false');
    expect(shell.dataset.sidebarCollapsed).toBe('false');
    expect(discover.hasAttribute('aria-label')).toBe(false);

    first.destroy();
    active.pop();

    const second = createShell({ desktop: true, stored: { [SIDEBAR_STORAGE_KEY]: 'true' } });
    const secondShell = second.document.querySelector('.app-shell');
    expect(secondShell.dataset.sidebarCollapsed).toBe('true');
    expect(second.document.getElementById('sidebar-collapse').getAttribute('aria-expanded')).toBe('false');
    expect(second.document.querySelector('.nav-button[data-view="home"]').getAttribute('aria-label')).toBe('Home');
  });

  it('keeps full labels available when the collapsed desktop preference is viewed on mobile', () => {
    const { document, desktopMql } = createShell({ desktop: true, stored: { [SIDEBAR_STORAGE_KEY]: 'true' } });
    const home = document.querySelector('.nav-button[data-view="home"]');
    expect(home.getAttribute('aria-label')).toBe('Home');

    desktopMql.setMatches(false);
    expect(home.hasAttribute('aria-label')).toBe(false);
    expect(document.querySelector('.app-shell').dataset.sidebarCollapsed).toBe('true');

    desktopMql.setMatches(true);
    expect(home.getAttribute('aria-label')).toBe('Home');
  });

  it('opens the mobile drawer with focus inside, traps Tab, and restores focus on Escape and scrim', () => {
    const { window, document } = createShell({ desktop: false });
    const shell = document.querySelector('.app-shell');
    const menuOpen = document.getElementById('mobile-menu-open');
    const scrim = document.getElementById('sidebar-scrim');
    const main = document.querySelector('.app-main');
    const topbar = document.querySelector('.topbar');
    const sidebar = document.getElementById('app-sidebar');

    menuOpen.focus();
    menuOpen.click();

    expect(shell.dataset.drawerOpen).toBe('true');
    expect(menuOpen.getAttribute('aria-expanded')).toBe('true');
    expect(document.documentElement.classList.contains('drawer-open')).toBe(true);
    expect(main.hasAttribute('inert')).toBe(true);
    expect(main.getAttribute('aria-hidden')).toBe('true');
    expect(topbar.hasAttribute('inert')).toBe(true);
    expect(topbar.getAttribute('aria-hidden')).toBe('true');
    expect(document.activeElement).toBe(document.getElementById('mobile-menu-close'));
    expect(sidebar.contains(document.activeElement)).toBe(true);

    const settings = document.getElementById('settings-open');
    const brand = document.querySelector('.sidebar-brand');
    settings.focus();
    key(window, settings, 'Tab');
    expect(document.activeElement).toBe(brand);
    key(window, brand, 'Tab', { shiftKey: true });
    expect(document.activeElement).toBe(settings);

    key(window, document.activeElement, 'Escape');
    expect(shell.dataset.drawerOpen).toBe('false');
    expect(menuOpen.getAttribute('aria-expanded')).toBe('false');
    expect(document.documentElement.classList.contains('drawer-open')).toBe(false);
    expect(main.hasAttribute('inert')).toBe(false);
    expect(main.hasAttribute('aria-hidden')).toBe(false);
    expect(topbar.hasAttribute('inert')).toBe(false);
    expect(topbar.hasAttribute('aria-hidden')).toBe(false);
    expect(document.activeElement).toBe(menuOpen);

    menuOpen.click();
    scrim.click();
    expect(shell.dataset.drawerOpen).toBe('false');
    expect(document.activeElement).toBe(menuOpen);

    menuOpen.click();
    document.querySelector('.nav-button[data-view="home"]').click();
    expect(document.getElementById('home-panel').hidden).toBe(false);
    expect(shell.dataset.drawerOpen).toBe('false');
    expect(document.activeElement).toBe(menuOpen);
  });

  it('closes the mobile drawer without focus restoration when resizing to desktop', () => {
    const { document, desktopMql } = createShell({ desktop: false });
    const shell = document.querySelector('.app-shell');
    const menuOpen = document.getElementById('mobile-menu-open');
    menuOpen.click();
    expect(shell.dataset.drawerOpen).toBe('true');

    desktopMql.setMatches(true);
    expect(shell.dataset.drawerOpen).toBe('false');
    expect(document.documentElement.classList.contains('drawer-open')).toBe(false);
    expect(menuOpen.getAttribute('aria-expanded')).toBe('false');
  });

  it('reflects online and offline events in #connection-status', () => {
    const { document, setOnline } = createShell({ online: true });
    const status = document.getElementById('connection-status');
    const label = status.querySelector('.connection-label');

    expect(status.dataset.state).toBe('online');
    expect(label.textContent).toBe('Online');

    setOnline(false);
    expect(status.dataset.state).toBe('offline');
    expect(label.textContent).toBe('Offline');

    setOnline(true);
    expect(status.dataset.state).toBe('online');
    expect(label.textContent).toBe('Online');
  });

  it('wires #theme-toggle to the appearance contract and persists theme changes', () => {
    const { document, window } = createShell();
    const toggle = document.getElementById('theme-toggle');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');

    toggle.click();
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(toggle.getAttribute('aria-label')).toBe('Switch to light theme');
    expect(document.querySelector('meta[name="theme-color"]').getAttribute('content')).toBe('#0d0e10');

    const stored = JSON.parse(window.localStorage.getItem('puffin.appearance.v1'));
    expect(stored.theme).toBe('dark');
  });
});
