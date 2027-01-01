/* Puffin Phase 8 — Electron desktop shell integration.
 * Connects the renderer-only UI to the preload bridge (window.puffinDesktop):
 * frameless window chrome, drag/no-drag regions, accessible topbar menu,
 * update indicator/controls, app info, devtools, desktop downloader hints,
 * and the browser desktop-app download link. The bridge keeps contextIsolation
 * and sandbox intact; this module never touches Node or Electron directly. */

const ATTENTION_STATES = new Set(['available', 'downloading', 'downloaded', 'error']);
const MENU_ITEM_SELECTOR = '[role="menuitem"], [role="menuitemcheckbox"]';

function asElement(value) {
  return value && typeof value === 'object' && value.nodeType === 1 ? value : null;
}

function safeExternalUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    return url.toString();
  } catch (error) {
    return '';
  }
}

function browserPlatformName(win) {
  const nav = win && win.navigator ? win.navigator : null;
  if (!nav) return '';
  const data = nav.userAgentData;
  const raw = data && typeof data.platform === 'string' ? data.platform
    : typeof nav.platform === 'string' ? nav.platform : '';
  if (/mac/i.test(raw)) return 'macOS';
  if (/win/i.test(raw)) return 'Windows';
  if (/linux/i.test(raw)) return 'Linux';
  return '';
}

function platformName(platform, arch) {
  const map = {
    darwin: 'macOS',
    win32: 'Windows',
    linux: 'Linux',
  };
  const name = map[platform] || (platform ? String(platform) : 'Desktop');
  return arch ? `${name} (${arch})` : name;
}

function defaultMessage(state) {
  switch (state.state) {
    case 'checking':
      return 'Checking for updates…';
    case 'available':
      return state.availableVersion
        ? `Puffin ${state.availableVersion} is available.`
        : 'A new version of Puffin is available.';
    case 'downloading':
      return `Downloading the update · ${Math.round(state.progress)}%`;
    case 'downloaded':
      return 'The update is ready. Restart Puffin to finish.';
    case 'current':
      return 'Puffin is up to date.';
    case 'error':
      return 'Puffin could not check for updates right now.';
    case 'unsupported':
      return 'Updates are available in the installed Puffin app.';
    default:
      return 'Puffin checks for updates automatically.';
  }
}

function normalizeUpdateState(raw, previous = null) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const prev = previous || {};
  const stateName = typeof source.state === 'string' && source.state ? source.state : 'idle';
  const supported = source.supported !== undefined
    ? Boolean(source.supported)
    : prev.supported !== undefined ? prev.supported : true;
  const progressRaw = Number(source.progress !== undefined ? source.progress : prev.progress);
  const progress = Number.isFinite(progressRaw) ? Math.max(0, Math.min(100, progressRaw)) : 0;
  return {
    supported,
    state: stateName,
    currentVersion: String(source.currentVersion !== undefined ? source.currentVersion : prev.currentVersion || ''),
    availableVersion: String(source.availableVersion !== undefined ? source.availableVersion : ''),
    progress,
    manual: Boolean(source.manual),
    message: typeof source.message === 'string' ? source.message : '',
    autoCheck: source.autoCheck !== undefined ? Boolean(source.autoCheck) : prev.autoCheck !== undefined ? prev.autoCheck : true,
    releaseUrl: typeof source.releaseUrl === 'string' ? source.releaseUrl : prev.releaseUrl || '',
  };
}

function actionForUpdate(state) {
  if (!state.supported || state.state === 'unsupported') {
    return { kind: 'unsupported', label: 'Updates in installed app', disabled: true };
  }
  switch (state.state) {
    case 'checking':
      return { kind: 'checking', label: 'Checking for updates…', disabled: true };
    case 'downloading':
      return { kind: 'downloading', label: `Downloading update · ${Math.round(state.progress)}%`, disabled: true };
    case 'available':
      if (state.manual) {
        return {
          kind: 'release',
          label: state.availableVersion ? `Open release page (v${state.availableVersion})` : 'Open release page',
          disabled: false,
        };
      }
      return {
        kind: 'download',
        label: state.availableVersion ? `Download update (v${state.availableVersion})` : 'Download update',
        disabled: false,
      };
    case 'downloaded':
      return {
        kind: 'install',
        label: state.availableVersion ? `Restart to install (v${state.availableVersion})` : 'Restart to install',
        disabled: false,
      };
    case 'error':
      return { kind: 'check', label: 'Try again', disabled: false };
    case 'current':
    case 'idle':
    default:
      return { kind: 'check', label: 'Check for updates', disabled: false };
  }
}

function indicatorLabel(state) {
  switch (state.state) {
    case 'available':
      return state.availableVersion ? `Update ${state.availableVersion} available` : 'Update available';
    case 'downloading':
      return `Downloading update, ${Math.round(state.progress)} percent`;
    case 'downloaded':
      return 'Update ready to install';
    case 'checking':
      return 'Checking for updates';
    case 'current':
      return 'Puffin is up to date';
    case 'error':
      return 'Update check failed';
    case 'unsupported':
      return 'Updates and app menu';
    default:
      return 'Updates and app menu';
  }
}

export function initDesktop(doc = document, win = window, options = {}) {
  const cleanups = [];
  const addListener = (target, type, handler, listenerOptions) => {
    if (!target || typeof target.addEventListener !== 'function') return;
    target.addEventListener(type, handler, listenerOptions);
    cleanups.push(() => target.removeEventListener(type, handler, listenerOptions));
  };

  const body = doc && doc.body ? doc.body : null;
  const supplied = options.bridge !== undefined
    ? options.bridge
    : win && win.puffinDesktop && win.puffinDesktop.isDesktop
      ? win.puffinDesktop
      : null;
  const bridge = supplied && supplied.isDesktop !== false ? supplied : null;
  const isDesktop = Boolean(bridge);
  const platform = bridge && typeof bridge.platform === 'string' ? bridge.platform : '';
  const customControls = isDesktop && (platform === 'win32' || platform === 'linux');
  const updatesApi = isDesktop && bridge.updates ? bridge.updates : null;

  const desktopLive = asElement(doc.getElementById('desktop-live'));
  let destroyed = false;

  function announce(message) {
    if (!desktopLive || !message) return;
    desktopLive.textContent = '';
    desktopLive.textContent = String(message);
  }

  if (body && isDesktop) {
    body.dataset.desktopShell = 'true';
    if (platform) body.dataset.desktopPlatform = platform;
  }

  // ---- Desktop app download link (browser only; Electron installs via its installer) ----
  const installButton = asElement(doc.getElementById('desktop-install-button'));
  if (installButton) {
    if (isDesktop) {
      installButton.hidden = true;
    } else {
      const osName = browserPlatformName(win);
      const label = osName
        ? `Download the Puffin desktop app for ${osName}`
        : 'Download the Puffin desktop app';
      installButton.setAttribute('aria-label', label);
      installButton.setAttribute('title', label);
      installButton.hidden = false;
    }
  }

  // ---- Desktop topbar menu + update indicator ----
  const trigger = asElement(doc.getElementById('update-indicator'));
  const menu = asElement(doc.getElementById('topbar-menu'));
  const appInfoEl = asElement(doc.getElementById('desktop-app-info'));
  const updateStatusEl = asElement(doc.getElementById('update-status'));
  const updateActionBtn = asElement(doc.getElementById('update-action'));
  const autoCheckBtn = asElement(doc.getElementById('update-auto-check'));
  const devtoolsBtn = asElement(doc.getElementById('desktop-devtools'));
  const updateDot = trigger ? asElement(trigger.querySelector('.update-dot')) : null;
  const updateIcon = trigger ? asElement(trigger.querySelector('svg')) : null;

  let menuOpen = false;
  let lastUpdateState = null;

  function menuItems() {
    if (!menu) return [];
    return Array.from(menu.querySelectorAll(MENU_ITEM_SELECTOR)).filter((item) => !item.disabled && !item.hidden);
  }

  function closeMenu({ restoreFocus = false } = {}) {
    if (!menu || !trigger) return;
    if (!menuOpen && menu.hidden) return;
    menuOpen = false;
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus && typeof trigger.focus === 'function') trigger.focus();
  }

  function openMenu(focus = 'first') {
    if (!menu || !trigger || trigger.hidden) return;
    menuOpen = true;
    menu.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    const items = menuItems();
    if (!items.length) return;
    const target = focus === 'last' ? items[items.length - 1] : items[0];
    if (target && typeof target.focus === 'function') target.focus();
  }

  function moveMenuFocus(delta) {
    const items = menuItems();
    if (!items.length) return;
    const active = doc.activeElement;
    const index = items.indexOf(active);
    if (index === -1) {
      const fallback = delta > 0 ? items[0] : items[items.length - 1];
      if (fallback && typeof fallback.focus === 'function') fallback.focus();
      return;
    }
    const next = (index + delta + items.length) % items.length;
    if (typeof items[next].focus === 'function') items[next].focus();
  }

  function focusMenuEdge(edge) {
    const items = menuItems();
    if (!items.length) return;
    const target = edge === 'last' ? items[items.length - 1] : items[0];
    if (target && typeof target.focus === 'function') target.focus();
  }

  function renderUpdateState(raw) {
    const state = normalizeUpdateState(raw, lastUpdateState);
    lastUpdateState = state;
    if (trigger) {
      trigger.dataset.state = state.state;
      const label = indicatorLabel(state);
      trigger.setAttribute('aria-label', label);
      trigger.setAttribute('title', label);
    }
    if (updateDot) {
      const attention = ATTENTION_STATES.has(state.state);
      updateDot.hidden = !attention;
      updateDot.dataset.state = state.state;
    }
    if (updateIcon) updateIcon.dataset.state = state.state;
    if (updateStatusEl) {
      updateStatusEl.textContent = state.message || defaultMessage(state);
    }
    if (updateActionBtn) {
      const action = actionForUpdate(state);
      updateActionBtn.textContent = action.label;
      updateActionBtn.disabled = action.disabled;
      updateActionBtn.dataset.action = action.kind;
    }
    if (autoCheckBtn) {
      autoCheckBtn.setAttribute('aria-checked', state.autoCheck ? 'true' : 'false');
      autoCheckBtn.disabled = !state.supported || !updatesApi || typeof updatesApi.setAutoCheck !== 'function';
    }
    return state;
  }

  async function callUpdates(method) {
    if (!updatesApi || typeof updatesApi[method] !== 'function') return;
    try {
      const next = await updatesApi[method]();
      if (destroyed || !next || typeof next !== 'object') return;
      renderUpdateState(next);
    } catch (error) {
      if (destroyed) return;
      renderUpdateState({
        ...(lastUpdateState || { supported: true }),
        state: 'error',
        message: error && error.message ? String(error.message) : 'Puffin could not complete that update action.',
      });
    }
  }

  async function onUpdateAction() {
    if (!lastUpdateState) return;
    const action = actionForUpdate(lastUpdateState);
    if (action.disabled) return;
    if (action.kind === 'release') {
      const url = safeExternalUrl(lastUpdateState.releaseUrl);
      if (!url || !bridge || typeof bridge.openExternal !== 'function') {
        renderUpdateState({
          ...lastUpdateState,
          state: 'error',
          message: 'The release page is unavailable right now. Try again in a moment.',
        });
        return;
      }
      try {
        const opened = await bridge.openExternal(url);
        if (opened === false) {
          renderUpdateState({
            ...lastUpdateState,
            state: 'error',
            message: 'Puffin could not open the release page in your browser.',
          });
        }
      } catch (error) {
        renderUpdateState({
          ...lastUpdateState,
          state: 'error',
          message: 'Puffin could not open the release page in your browser.',
        });
      }
      return;
    }
    if (action.kind === 'install') {
      try {
        const started = await updatesApi.install();
        if (started === false && !destroyed) {
          renderUpdateState({
            ...lastUpdateState,
            state: 'error',
            message: 'The update is not ready to install yet.',
          });
        }
      } catch (error) {
        if (!destroyed) {
          renderUpdateState({
            ...lastUpdateState,
            state: 'error',
            message: 'Puffin could not restart to finish the update.',
          });
        }
      }
      return;
    }
    if (action.kind === 'download') {
      await callUpdates('download');
      return;
    }
    await callUpdates('check');
  }

  async function onAutoCheckToggle() {
    if (!lastUpdateState || !updatesApi || typeof updatesApi.setAutoCheck !== 'function') return;
    const nextValue = !lastUpdateState.autoCheck;
    try {
      const next = await updatesApi.setAutoCheck(nextValue);
      if (destroyed) return;
      if (next && typeof next === 'object') {
        renderUpdateState(next);
      } else {
        renderUpdateState({ ...lastUpdateState, autoCheck: nextValue });
      }
    } catch (error) {
      if (destroyed) return;
      renderUpdateState({
        ...lastUpdateState,
        message: error && error.message ? String(error.message) : 'Puffin could not save that update preference.',
      });
    }
  }

  if (isDesktop && trigger) {
    trigger.hidden = false;
    if (updatesApi && typeof updatesApi.getState === 'function') {
      Promise.resolve()
        .then(() => updatesApi.getState())
        .then((initial) => {
          if (!destroyed && initial && typeof initial === 'object') renderUpdateState(initial);
        })
        .catch((error) => {
          if (destroyed) return;
          renderUpdateState({
            supported: true,
            state: 'error',
            message: error && error.message ? String(error.message) : 'Puffin could not read the update status.',
            autoCheck: true,
            releaseUrl: '',
          });
        });
      if (typeof updatesApi.onStatus === 'function') {
        try {
          const unsubscribe = updatesApi.onStatus((payload) => {
            if (destroyed) return;
            if (payload && typeof payload === 'object') renderUpdateState(payload);
          });
          if (typeof unsubscribe === 'function') cleanups.push(unsubscribe);
        } catch (error) {
          /* Status subscription is optional; polling still works after actions. */
        }
      }
    } else {
      if (updateActionBtn) updateActionBtn.hidden = true;
      if (autoCheckBtn) autoCheckBtn.hidden = true;
    }

    if (menu && typeof trigger.focus === 'function') {
      const onTriggerClick = () => {
        if (menuOpen) closeMenu({ restoreFocus: false });
        else openMenu('first');
      };
      const onTriggerKeydown = (event) => {
        if (!event) return;
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          if (menuOpen) moveMenuFocus(1);
          else openMenu('first');
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          if (menuOpen) moveMenuFocus(-1);
          else openMenu('last');
        } else if (event.key === 'Escape' && menuOpen) {
          event.preventDefault();
          closeMenu({ restoreFocus: true });
        }
      };
      const onMenuKeydown = (event) => {
        if (!event) return;
        switch (event.key) {
          case 'ArrowDown':
            event.preventDefault();
            moveMenuFocus(1);
            break;
          case 'ArrowUp':
            event.preventDefault();
            moveMenuFocus(-1);
            break;
          case 'Home':
            event.preventDefault();
            focusMenuEdge('first');
            break;
          case 'End':
            event.preventDefault();
            focusMenuEdge('last');
            break;
          case 'Escape':
            event.preventDefault();
            closeMenu({ restoreFocus: true });
            break;
          case 'Tab':
            closeMenu({ restoreFocus: false });
            if (typeof trigger.focus === 'function') trigger.focus();
            break;
          default:
            break;
        }
      };
      const onDocPointerDown = (event) => {
        if (!menuOpen) return;
        const target = event ? event.target : null;
        if (target && typeof target.closest === 'function') {
          if (menu.contains(target) || trigger.contains(target)) return;
        }
        closeMenu({ restoreFocus: false });
      };
      addListener(trigger, 'click', onTriggerClick);
      addListener(trigger, 'keydown', onTriggerKeydown);
      addListener(menu, 'keydown', onMenuKeydown);
      addListener(doc, 'pointerdown', onDocPointerDown, true);
    }

    if (updateActionBtn) addListener(updateActionBtn, 'click', onUpdateAction);
    if (autoCheckBtn) addListener(autoCheckBtn, 'click', onAutoCheckToggle);
  } else if (trigger) {
    trigger.hidden = true;
  }

  // ---- App info & developer tools ----
  if (isDesktop && bridge && bridge.app && typeof bridge.app.getInfo === 'function') {
    Promise.resolve()
      .then(() => bridge.app.getInfo())
      .then((info) => {
        if (destroyed || !appInfoEl || !info || typeof info !== 'object') return;
        const version = info.version ? `Puffin ${info.version}` : 'Puffin desktop';
        appInfoEl.textContent = `${version} · ${platformName(info.platform || platform, info.arch)}`;
      })
      .catch(() => {
        /* Keep the static label when app info is unavailable. */
      });
  }
  if (devtoolsBtn) {
    if (isDesktop && bridge && typeof bridge.openDevTools === 'function') {
      const onDevtools = () => {
        closeMenu({ restoreFocus: false });
        try {
          const result = bridge.openDevTools();
          if (result && typeof result.catch === 'function') result.catch(() => {});
        } catch (error) {
          /* Devtools can be disabled in some builds. */
        }
      };
      addListener(devtoolsBtn, 'click', onDevtools);
    } else {
      devtoolsBtn.hidden = true;
    }
  }

  // ---- Custom frameless window controls (Windows & Linux) ----
  const windowControls = asElement(doc.getElementById('window-controls'));
  if (isDesktop && customControls && windowControls && bridge.window) {
    windowControls.hidden = false;
    const bindWindowControl = (id, method) => {
      const button = asElement(doc.getElementById(id));
      const api = bridge.window;
      if (!button || !api || typeof api[method] !== 'function') return;
      const onClick = () => {
        try {
          const result = api[method]();
          if (result && typeof result.catch === 'function') result.catch(() => {});
        } catch (error) {
          /* The window may already be closing. */
        }
      };
      addListener(button, 'click', onClick);
    };
    bindWindowControl('window-minimize', 'minimize');
    bindWindowControl('window-maximize', 'toggleMaximize');
    bindWindowControl('window-close', 'close');

    const topbar = asElement(doc.querySelector('.topbar'));
    if (topbar) {
      const onTopbarDblClick = (event) => {
        const target = event ? event.target : null;
        if (target && typeof target.closest === 'function'
          && target.closest('button, a, input, select, textarea, [role="menu"], [role="menuitem"], [role="menuitemcheckbox"]')) {
          return;
        }
        const api = bridge.window;
        if (!api || typeof api.toggleMaximize !== 'function') return;
        try {
          const result = api.toggleMaximize();
          if (result && typeof result.catch === 'function') result.catch(() => {});
        } catch (error) {
          /* Ignore transient window-state failures. */
        }
      };
      addListener(topbar, 'dblclick', onTopbarDblClick);
    }
  } else if (windowControls) {
    windowControls.hidden = true;
  }

  return {
    isDesktop,
    platform,
    openMenu: () => openMenu('first'),
    closeMenu: (restoreFocus = false) => closeMenu({ restoreFocus }),
    isMenuOpen: () => menuOpen,
    getUpdateState: () => lastUpdateState,
    checkForUpdates: () => callUpdates('check'),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (menu) menu.hidden = true;
      if (trigger) trigger.setAttribute('aria-expanded', 'false');
      menuOpen = false;
      while (cleanups.length) {
        const cleanup = cleanups.pop();
        try {
          cleanup();
        } catch (error) {
          /* Listener targets may already be gone. */
        }
      }
    },
  };
}
