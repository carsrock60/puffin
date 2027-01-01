import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { initDesktop } from '../src/desktop.js';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const active = [];

const flush = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

function click(window, element) {
  element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

function key(window, element, keyName) {
  element.dispatchEvent(new window.KeyboardEvent('keydown', { key: keyName, bubbles: true, cancelable: true }));
}

function createDom() {
  const dom = new JSDOM(indexHtml, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  active.push({ dom, window: dom.window });
  return dom.window;
}

function createDesktop(window, bridge) {
  const api = initDesktop(window.document, window, { bridge });
  active.push({ window, api });
  return api;
}

function makeUpdates(seed = {}) {
  const calls = { check: 0, download: 0, install: 0, setAutoCheck: [] };
  let statusListener = null;
  let current = {
    supported: true,
    state: 'idle',
    currentVersion: '1.0.0',
    availableVersion: '',
    progress: 0,
    manual: false,
    message: '',
    autoCheck: true,
    releaseUrl: 'https://github.com/example/puffin/releases',
    ...seed,
  };
  const updates = {
    getState: async () => ({ ...current }),
    check: async () => { calls.check += 1; return { ...current }; },
    download: async () => { calls.download += 1; return { ...current, state: 'downloading', progress: 10 }; },
    install: async () => { calls.install += 1; return true; },
    setAutoCheck: async (enabled) => {
      calls.setAutoCheck.push(enabled);
      current = { ...current, autoCheck: Boolean(enabled) };
      return { ...current };
    },
    onStatus: (listener) => {
      statusListener = listener;
      return () => { statusListener = null; };
    },
    emit(next) {
      current = { ...current, ...next };
      if (statusListener) statusListener({ ...current });
    },
    setCurrent(next) {
      current = { ...current, ...next };
    },
  };
  return { updates, calls };
}

function makeBridge(platform = 'darwin', updatesSeed = {}) {
  const { updates, calls } = makeUpdates(updatesSeed);
  const windowCalls = { minimize: 0, toggleMaximize: 0, close: 0 };
  const external = [];
  const bridge = {
    isDesktop: true,
    platform,
    arch: 'arm64',
    app: {
      getInfo: async () => ({ version: '1.2.3', platform, arch: 'arm64' }),
    },
    window: {
      minimize: async () => { windowCalls.minimize += 1; },
      toggleMaximize: async () => { windowCalls.toggleMaximize += 1; },
      close: async () => { windowCalls.close += 1; },
    },
    updates,
    openExternal: async (url) => { external.push(url); return true; },
    openDevTools: () => { bridge.devtools += 1; },
    devtools: 0,
  };
  return { bridge, updates, calls, windowCalls, external };
}

afterEach(() => {
  while (active.length) {
    const env = active.pop();
    if (env.api && typeof env.api.destroy === 'function') env.api.destroy();
    if (env.dom) env.dom.window.close();
    else if (env.window && env.window.close) env.window.close();
  }
});

describe('Browser desktop app link (no Electron bridge)', () => {
  it('keeps desktop chrome hidden and links to the standalone desktop app', async () => {
    const window = createDom();
    const api = createDesktop(window, null);
    const { document } = window;

    expect(api.isDesktop).toBe(false);
    expect(document.body.dataset.desktopShell).toBeUndefined();
    expect(document.getElementById('update-indicator').hidden).toBe(true);
    expect(document.getElementById('window-controls').hidden).toBe(true);
    expect(document.getElementById('desktop-devtools').hidden).toBe(true);

    const install = document.getElementById('desktop-install-button');
    expect(install.tagName).toBe('A');
    expect(install.hidden).toBe(false);
    expect(install.getAttribute('href')).toBe('https://github.com/carsrock60/Puffin/releases/latest');
    expect(install.getAttribute('target')).toBe('_blank');
    expect(install.getAttribute('rel')).toBe('noopener noreferrer');
    expect(install.querySelector('.desktop-install-label').textContent).toBe('Install app');
    expect(install.getAttribute('aria-label')).toBe('Download the Puffin desktop app');
    expect(install.getAttribute('title')).toBe('Download the Puffin desktop app');

    // A PWA install prompt must not take over the action or hide the link.
    let prompted = 0;
    let prevented = false;
    const promptEvent = new window.Event('beforeinstallprompt', { cancelable: true });
    promptEvent.prompt = async () => { prompted += 1; };
    promptEvent.userChoice = Promise.resolve({ outcome: 'accepted' });
    promptEvent.preventDefault = () => { prevented = true; };
    window.dispatchEvent(promptEvent);
    expect(prevented).toBe(false);
    expect(install.hidden).toBe(false);
    window.dispatchEvent(new window.Event('appinstalled'));
    expect(install.hidden).toBe(false);

    click(window, install);
    await flush();
    expect(prompted).toBe(0);
    expect(install.hidden).toBe(false);
  });

  it('labels the desktop app link for the detected platform', async () => {
    const window = createDom();
    Object.defineProperty(window.navigator, 'platform', { value: 'MacIntel', configurable: true });
    createDesktop(window, null);
    const install = window.document.getElementById('desktop-install-button');
    expect(install.getAttribute('aria-label')).toBe('Download the Puffin desktop app for macOS');
    expect(install.getAttribute('title')).toBe('Download the Puffin desktop app for macOS');
    expect(install.getAttribute('href')).toBe('https://github.com/carsrock60/Puffin/releases/latest');
    expect(install.hidden).toBe(false);
  });

  it('ignores desktop bridge objects that explicitly report they are not desktop', async () => {
    const window = createDom();
    const api = createDesktop(window, { isDesktop: false, platform: 'darwin' });
    expect(api.isDesktop).toBe(false);
    expect(window.document.body.dataset.desktopShell).toBeUndefined();
  });
});

describe('Desktop shell on macOS', () => {
  it('marks the body, shows the update indicator and populates update state', async () => {
    const window = createDom();
    const { bridge } = makeBridge('darwin', {
      state: 'available',
      availableVersion: '2.0.0',
      manual: false,
      message: '',
      autoCheck: true,
    });
    const api = createDesktop(window, bridge);
    await flush();
    const { document } = window;

    expect(api.isDesktop).toBe(true);
    expect(api.platform).toBe('darwin');
    expect(document.body.dataset.desktopShell).toBe('true');
    expect(document.body.dataset.desktopPlatform).toBe('darwin');

    const trigger = document.getElementById('update-indicator');
    expect(trigger.hidden).toBe(false);
    expect(trigger.dataset.state).toBe('available');
    expect(trigger.getAttribute('aria-label')).toBe('Update 2.0.0 available');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    const dot = trigger.querySelector('.update-dot');
    expect(dot.hidden).toBe(false);
    expect(dot.dataset.state).toBe('available');

    expect(document.getElementById('desktop-app-info').textContent).toBe('Puffin 1.2.3 · macOS (arm64)');
    expect(document.getElementById('update-status').textContent).toBe('Puffin 2.0.0 is available.');
    expect(document.getElementById('update-action').textContent).toBe('Download update (v2.0.0)');
    expect(document.getElementById('update-action').disabled).toBe(false);
    expect(document.getElementById('update-auto-check').getAttribute('aria-checked')).toBe('true');

    // macOS uses native traffic lights; custom window controls stay hidden.
    expect(document.getElementById('window-controls').hidden).toBe(true);
    expect(document.getElementById('desktop-devtools').hidden).toBe(false);
    // The browser download link is not shown inside the desktop app.
    expect(document.getElementById('desktop-install-button').hidden).toBe(true);
  });

  it('keeps the attention dot hidden for idle and current updates', async () => {
    const window = createDom();
    const { bridge, updates } = makeBridge('darwin', { state: 'current', message: 'Puffin is up to date.' });
    createDesktop(window, bridge);
    await flush();
    const trigger = window.document.getElementById('update-indicator');
    expect(trigger.dataset.state).toBe('current');
    expect(trigger.querySelector('.update-dot').hidden).toBe(true);
    expect(window.document.getElementById('update-action').textContent).toBe('Check for updates');

    updates.emit({
      state: 'downloaded',
      availableVersion: '2.0.0',
      progress: 100,
      message: 'The update is ready. Restart Puffin to finish.',
    });
    expect(trigger.dataset.state).toBe('downloaded');
    expect(trigger.querySelector('.update-dot').hidden).toBe(false);
    expect(window.document.getElementById('update-action').textContent).toBe('Restart to install (v2.0.0)');
    expect(window.document.getElementById('update-status').textContent).toBe('The update is ready. Restart Puffin to finish.');
  });

  it('opens the accessible topbar menu and supports arrow, edge, escape and tab keys', async () => {
    const window = createDom();
    const { bridge } = makeBridge('darwin');
    const api = createDesktop(window, bridge);
    await flush();
    const { document } = window;
    const trigger = document.getElementById('update-indicator');
    const menu = document.getElementById('topbar-menu');
    const action = document.getElementById('update-action');
    const autoCheck = document.getElementById('update-auto-check');
    const devtools = document.getElementById('desktop-devtools');

    expect(menu.hidden).toBe(true);
    expect(api.isMenuOpen()).toBe(false);

    click(window, trigger);
    expect(api.isMenuOpen()).toBe(true);
    expect(menu.hidden).toBe(false);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(action);

    key(window, menu, 'ArrowDown');
    expect(document.activeElement).toBe(autoCheck);
    key(window, menu, 'End');
    expect(document.activeElement).toBe(devtools);
    key(window, menu, 'ArrowDown');
    expect(document.activeElement).toBe(action);
    key(window, menu, 'ArrowUp');
    expect(document.activeElement).toBe(devtools);
    key(window, menu, 'Home');
    expect(document.activeElement).toBe(action);

    key(window, menu, 'Escape');
    expect(api.isMenuOpen()).toBe(false);
    expect(menu.hidden).toBe(true);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);

    // Keyboard open from the trigger positions focus on the last item for ArrowUp.
    key(window, trigger, 'ArrowUp');
    expect(api.isMenuOpen()).toBe(true);
    expect(document.activeElement).toBe(devtools);
    key(window, trigger, 'Escape');
    expect(api.isMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(trigger);

    // ArrowDown on trigger opens with the first item.
    key(window, trigger, 'ArrowDown');
    expect(document.activeElement).toBe(action);
    key(window, menu, 'Tab');
    expect(api.isMenuOpen()).toBe(false);
    expect(document.activeElement).toBe(trigger);

    // Clicking the trigger while open toggles it closed; outside pointerdown closes too.
    click(window, trigger);
    expect(api.isMenuOpen()).toBe(true);
    click(window, trigger);
    expect(api.isMenuOpen()).toBe(false);

    click(window, trigger);
    document.body.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
    expect(api.isMenuOpen()).toBe(false);
  });

  it('routes update actions through the preload bridge', async () => {
    const window = createDom();
    const { bridge, updates, calls, external } = makeBridge('darwin');
    const api = createDesktop(window, bridge);
    await flush();
    const { document } = window;
    const action = document.getElementById('update-action');

    click(window, document.getElementById('update-indicator'));
    click(window, action);
    await flush();
    expect(calls.check).toBe(1);

    updates.setCurrent({ state: 'available', availableVersion: '2.1.0', manual: false });
    updates.emit({ state: 'available', availableVersion: '2.1.0', manual: false });
    expect(action.textContent).toBe('Download update (v2.1.0)');
    click(window, action);
    await flush();
    expect(calls.download).toBe(1);
    expect(action.textContent).toBe('Downloading update · 10%');
    expect(action.disabled).toBe(true);

    updates.setCurrent({ state: 'downloaded', availableVersion: '2.1.0', progress: 100 });
    updates.emit({ state: 'downloaded', availableVersion: '2.1.0', progress: 100 });
    expect(action.textContent).toBe('Restart to install (v2.1.0)');
    click(window, action);
    await flush();
    expect(calls.install).toBe(1);

    // Manual updates open the release page instead of using the in-app item.
    updates.setCurrent({ state: 'available', availableVersion: '3.0.0', manual: true, releaseUrl: 'https://example.com/releases/puffin' });
    updates.emit({ state: 'available', availableVersion: '3.0.0', manual: true, releaseUrl: 'https://example.com/releases/puffin' });
    expect(action.textContent).toBe('Open release page (v3.0.0)');
    click(window, action);
    await flush();
    expect(external).toEqual(['https://example.com/releases/puffin']);

    // Unsafe release URLs are never sent to openExternal.
    updates.setCurrent({ state: 'available', availableVersion: '3.0.1', manual: true, releaseUrl: 'file:///etc/passwd' });
    updates.emit({ state: 'available', availableVersion: '3.0.1', manual: true, releaseUrl: 'file:///etc/passwd' });
    click(window, action);
    await flush();
    expect(external).toHaveLength(1);
    expect(document.getElementById('update-status').textContent).toContain('release page is unavailable');

    // Auto-check toggles through the bridge and reflects aria-checked.
    const autoCheck = document.getElementById('update-auto-check');
    expect(autoCheck.getAttribute('aria-checked')).toBe('true');
    click(window, autoCheck);
    await flush();
    expect(calls.setAutoCheck).toEqual([false]);
    expect(autoCheck.getAttribute('aria-checked')).toBe('false');
    click(window, autoCheck);
    await flush();
    expect(calls.setAutoCheck).toEqual([false, true]);
    expect(autoCheck.getAttribute('aria-checked')).toBe('true');

    // Devtools closes the menu and invokes the bridge.
    const menu = document.getElementById('topbar-menu');
    api.closeMenu();
    click(window, document.getElementById('update-indicator'));
    expect(menu.hidden).toBe(false);
    click(window, document.getElementById('desktop-devtools'));
    expect(menu.hidden).toBe(true);
    expect(bridge.devtools).toBe(1);
  });

  it('disables update controls when updates are unsupported by the build', async () => {
    const window = createDom();
    const { bridge } = makeBridge('darwin', {
      supported: false,
      state: 'unsupported',
      message: 'Updates are available in the installed Puffin app.',
    });
    createDesktop(window, bridge);
    await flush();
    const { document } = window;
    const action = document.getElementById('update-action');
    expect(action.disabled).toBe(true);
    expect(action.textContent).toBe('Updates in installed app');
    expect(document.getElementById('update-auto-check').disabled).toBe(true);
    expect(document.getElementById('update-status').textContent).toBe('Updates are available in the installed Puffin app.');
    expect(document.getElementById('update-indicator').querySelector('.update-dot').hidden).toBe(true);
  });

  it('recovers from rejected update checks with an error state and retry action', async () => {
    const window = createDom();
    const { bridge } = makeBridge('darwin');
    bridge.updates.check = async () => { throw new Error('Network offline'); };
    createDesktop(window, bridge);
    await flush();
    const { document } = window;

    click(window, document.getElementById('update-indicator'));
    click(window, document.getElementById('update-action'));
    await flush();

    const trigger = document.getElementById('update-indicator');
    expect(trigger.dataset.state).toBe('error');
    expect(trigger.querySelector('.update-dot').hidden).toBe(false);
    expect(document.getElementById('update-status').textContent).toBe('Network offline');
    expect(document.getElementById('update-action').textContent).toBe('Try again');
  });

  it('hides the update action when the bridge exposes no update API', async () => {
    const window = createDom();
    const bridge = {
      isDesktop: true,
      platform: 'darwin',
      app: { getInfo: async () => ({ version: '1.0.0', platform: 'darwin', arch: 'x64' }) },
      window: {},
    };
    createDesktop(window, bridge);
    await flush();
    const { document } = window;
    expect(document.getElementById('update-indicator').hidden).toBe(false);
    expect(document.getElementById('update-action').hidden).toBe(true);
    expect(document.getElementById('update-auto-check').hidden).toBe(true);
    expect(document.getElementById('desktop-devtools').hidden).toBe(true);
    expect(document.getElementById('window-controls').hidden).toBe(true);
  });

  it('removes listeners and closes the menu on destroy', async () => {
    const window = createDom();
    const { bridge, updates } = makeBridge('darwin');
    const api = createDesktop(window, bridge);
    await flush();
    const { document } = window;
    const menu = document.getElementById('topbar-menu');
    click(window, document.getElementById('update-indicator'));
    expect(menu.hidden).toBe(false);

    api.destroy();
    expect(menu.hidden).toBe(true);
    expect(document.getElementById('update-indicator').getAttribute('aria-expanded')).toBe('false');

    const before = document.getElementById('update-status').textContent;
    updates.emit({ state: 'available', availableVersion: '9.9.9' });
    expect(document.getElementById('update-status').textContent).toBe(before);
    expect(document.getElementById('desktop-install-button').hidden).toBe(true);
  });
});

describe('Desktop shell window controls on Windows/Linux', () => {
  it('shows custom controls and routes minimize, maximize, double-click and close', async () => {
    const window = createDom();
    const { bridge, windowCalls } = makeBridge('win32');
    createDesktop(window, bridge);
    await flush();
    const { document } = window;

    const controls = document.getElementById('window-controls');
    expect(controls.hidden).toBe(false);

    click(window, document.getElementById('window-minimize'));
    click(window, document.getElementById('window-maximize'));
    click(window, document.getElementById('window-close'));
    expect(windowCalls).toEqual({ minimize: 1, toggleMaximize: 1, close: 1 });

    const topbar = document.querySelector('.topbar');
    topbar.dispatchEvent(new window.MouseEvent('dblclick', { bubbles: true, cancelable: true }));
    expect(windowCalls.toggleMaximize).toBe(2);

    // Double-clicking an interactive control must not toggle the window.
    click(window, document.getElementById('window-maximize'));
    const dbl = new window.MouseEvent('dblclick', { bubbles: true, cancelable: true });
    document.getElementById('window-maximize').dispatchEvent(dbl);
    expect(windowCalls.toggleMaximize).toBe(3);
  });

  it('also shows custom controls on Linux with matching app info', async () => {
    const window = createDom();
    const { bridge } = makeBridge('linux');
    createDesktop(window, bridge);
    await flush();
    expect(window.document.getElementById('window-controls').hidden).toBe(false);
    expect(window.document.getElementById('desktop-app-info').textContent).toBe('Puffin 1.2.3 · Linux (arm64)');
  });
});
