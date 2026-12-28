/* Puffin Phase 1 app shell — navigation, mobile drawer, topbar status,
 * sidebar collapse persistence, and the puffin:tab-changed view contract. */

export const SIDEBAR_STORAGE_KEY = 'puffin.sidebarCollapsed';
export const TAB_CHANGE_EVENT = 'puffin:tab-changed';
export const DESKTOP_SHELL_QUERY = '(min-width: 1024px)';

export const SHELL_VIEWS = Object.freeze({
  discover: { label: 'Discover', panel: 'discover-panel' },
  home: { label: 'Home', panel: 'home-panel' },
  listen: { label: 'Listen', panel: 'listen-panel' },
  watch: { label: 'Watch', panel: 'watch-panel' },
  library: { label: 'Library', panel: 'play-panel' },
  download: { label: 'Download', panel: 'download-panel' },
  edit: { label: 'Edit', panel: 'edit-panel' },
  stats: { label: 'Stats', panel: 'stats-panel' },
  settings: { label: 'Settings', panel: 'settings-panel' },
});

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function initShell(doc = document, win = window) {
  const shellEl = doc.querySelector('.app-shell');
  const sidebar = doc.getElementById('app-sidebar');
  const scrim = doc.getElementById('sidebar-scrim');
  const menuOpen = doc.getElementById('mobile-menu-open');
  const menuClose = doc.getElementById('mobile-menu-close');
  const collapseBtn = doc.getElementById('sidebar-collapse');
  const main = doc.querySelector('.app-main');
  const topbar = doc.querySelector('.topbar');
  const sidebarNav = sidebar.querySelector('.sidebar-nav');
  const navLens = sidebar.querySelector('.nav-lens');
  const mainContent = doc.getElementById('main-content');
  const shellStatus = doc.getElementById('shell-status');
  const topbarLabel = doc.getElementById('topbar-view-label');
  if (!shellEl || !sidebar) return null;

  const desktopMedia = win && typeof win.matchMedia === 'function'
    ? win.matchMedia(DESKTOP_SHELL_QUERY)
    : null;
  const isDesktop = () => (desktopMedia ? desktopMedia.matches : false);

  const navButtons = Array.from(doc.querySelectorAll('.nav-button[data-view]'));
  const viewEntries = Object.entries(SHELL_VIEWS);
  let currentView = null;
  let collapsed = readCollapsed();
  let drawerOpen = false;

  function announce(message) {
    if (!shellStatus) return;
    shellStatus.textContent = '';
    shellStatus.textContent = message;
  }

  function readCollapsed() {
    try {
      return Boolean(win && win.localStorage && win.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true');
    } catch (error) {
      return false;
    }
  }

  function writeCollapsed(value) {
    try {
      if (win && win.localStorage) {
        win.localStorage.setItem(SIDEBAR_STORAGE_KEY, value ? 'true' : 'false');
      }
    } catch (error) {
      /* Storage may be unavailable (private mode); the session state still applies. */
    }
  }

  function syncCollapsedUi() {
    const desktop = isDesktop();
    shellEl.dataset.sidebarCollapsed = collapsed ? 'true' : 'false';

    if (collapseBtn) {
      const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
      collapseBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      collapseBtn.setAttribute('aria-label', label);
      collapseBtn.setAttribute('title', label);
    }

    for (const button of navButtons) {
      const label = button.dataset.label || button.textContent.trim();
      if (collapsed && desktop) {
        button.setAttribute('aria-label', label);
        button.setAttribute('title', label);
      } else {
        button.removeAttribute('aria-label');
        button.removeAttribute('title');
      }
    }
  }

  function setCollapsed(value, options = {}) {
    collapsed = Boolean(value);
    if (options.persist !== false) writeCollapsed(collapsed);
    syncCollapsedUi();
    scheduleLens();
    if (options.announce !== false) announce(collapsed ? 'Sidebar collapsed' : 'Sidebar expanded');
    return collapsed;
  }

  function getFocusable() {
    if (!sidebar) return [];
    const desktop = isDesktop();
    return Array.from(sidebar.querySelectorAll(FOCUSABLE_SELECTOR)).filter((el) => {
      if (el.hidden || el.closest('[hidden]')) return false;
      if (el.getAttribute('aria-hidden') === 'true') return false;
      if (el === collapseBtn && !desktop) return false;
      if (el === menuClose && desktop) return false;
      return true;
    });
  }

  function setMainInert(inert) {
    for (const region of [main, topbar]) {
      if (!region) continue;
      if (inert) {
        region.setAttribute('inert', '');
        region.setAttribute('aria-hidden', 'true');
      } else {
        region.removeAttribute('inert');
        region.removeAttribute('aria-hidden');
      }
    }
  }

  /* Sliding glass lens behind the active nav item. JSDOM has no layout, so
     zero-size rects leave the fallback fill active until real layout exists. */
  let lensRaf = 0;
  let lensTimer = null;
  let lensObserver = null;
  let destroyed = false;

  function hideLens() {
    if (!sidebarNav) return;
    if (sidebarNav.dataset.lensReady === 'true') delete sidebarNav.dataset.lensReady;
  }

  function updateLens() {
    if (!sidebarNav || !navLens) return;
    const activeButton = sidebarNav.querySelector('.nav-button[aria-current="page"]');
    if (!activeButton) {
      hideLens();
      return;
    }
    const navRect = sidebarNav.getBoundingClientRect();
    const btnRect = activeButton.getBoundingClientRect();
    if (!navRect.width || !navRect.height || !btnRect.width || !btnRect.height) {
      hideLens();
      return;
    }
    const x = btnRect.left - navRect.left + sidebarNav.scrollLeft;
    const y = btnRect.top - navRect.top + sidebarNav.scrollTop;
    navLens.style.setProperty('--lens-x', `${x.toFixed(2)}px`);
    navLens.style.setProperty('--lens-y', `${y.toFixed(2)}px`);
    navLens.style.setProperty('--lens-w', `${btnRect.width.toFixed(2)}px`);
    navLens.style.setProperty('--lens-h', `${btnRect.height.toFixed(2)}px`);
    sidebarNav.dataset.lensReady = 'true';
  }

  function scheduleLens() {
    if (destroyed) return;
    updateLens();
    if (lensTimer) win.clearTimeout(lensTimer);
    lensTimer = win.setTimeout(() => {
      lensTimer = null;
      if (!destroyed) updateLens();
    }, 540);
    if (typeof win.requestAnimationFrame === 'function') {
      if (lensRaf) win.cancelAnimationFrame(lensRaf);
      lensRaf = win.requestAnimationFrame(() => {
        lensRaf = 0;
        if (!destroyed) updateLens();
      });
    }
  }

  function observeLens() {
    if (!sidebarNav || typeof win.ResizeObserver !== 'function') return;
    if (!lensObserver) {
      lensObserver = new win.ResizeObserver(() => updateLens());
      lensObserver.observe(sidebarNav);
    }
  }

  function openDrawer() {
    if (isDesktop() || drawerOpen) return false;
    drawerOpen = true;
    shellEl.dataset.drawerOpen = 'true';
    if (menuOpen) menuOpen.setAttribute('aria-expanded', 'true');
    doc.documentElement.classList.add('drawer-open');
    setMainInert(true);
    const target = menuClose || getFocusable()[0] || sidebar;
    if (target && typeof target.focus === 'function') target.focus();
    return true;
  }

  function closeDrawer(options = {}) {
    if (!drawerOpen) return false;
    drawerOpen = false;
    shellEl.dataset.drawerOpen = 'false';
    if (menuOpen) menuOpen.setAttribute('aria-expanded', 'false');
    doc.documentElement.classList.remove('drawer-open');
    setMainInert(false);
    if (options.restoreFocus !== false && menuOpen && typeof menuOpen.focus === 'function') {
      menuOpen.focus();
    }
    return true;
  }

  function createTabEvent(detail) {
    if (win && typeof win.CustomEvent === 'function') {
      return new win.CustomEvent(TAB_CHANGE_EVENT, { detail });
    }
    const event = doc.createEvent('CustomEvent');
    event.initCustomEvent(TAB_CHANGE_EVENT, false, false, detail);
    return event;
  }

  function setView(view, options = {}) {
    const entry = SHELL_VIEWS[view];
    if (!entry) return false;
    const panel = doc.getElementById(entry.panel);
    if (!panel) return false;

    currentView = view;

    for (const [key, candidate] of viewEntries) {
      const target = doc.getElementById(candidate.panel);
      if (!target) continue;
      const active = key === view;
      target.hidden = !active;
      if (active) target.removeAttribute('aria-hidden');
      else target.setAttribute('aria-hidden', 'true');
    }

    for (const button of navButtons) {
      if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }

    if (topbarLabel) topbarLabel.textContent = entry.label;
    doc.title = view === 'discover' ? 'Puffin' : `${entry.label} · Puffin`;

    if (options.updateHash !== false && win && win.history && typeof win.history.replaceState === 'function') {
      try {
        win.history.replaceState(null, '', `#${view}`);
      } catch (error) {
        /* History updates can be blocked in sandboxed documents; navigation still works. */
      }
    }

    doc.dispatchEvent(createTabEvent({ tab: view, view, panel }));
    scheduleLens();

    if (options.announce !== false) announce(`Navigated to ${entry.label}`);
    if (options.closeDrawer !== false && drawerOpen) closeDrawer({ restoreFocus: true });
    return true;
  }

  function onDocumentClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const trigger = target.closest('[data-view]');
    if (!trigger || !SHELL_VIEWS[trigger.dataset.view]) return;
    if (trigger.tagName === 'A') event.preventDefault();
    setView(trigger.dataset.view);
  }

  function onDocumentKeydown(event) {
    if (!drawerOpen) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeDrawer({ restoreFocus: true });
      return;
    }

    if (event.key !== 'Tab') return;
    const items = getFocusable();
    if (items.length === 0) {
      event.preventDefault();
      return;
    }

    const first = items[0];
    const last = items[items.length - 1];
    const active = doc.activeElement;

    if (!sidebar.contains(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function onMediaChange() {
    if (isDesktop() && drawerOpen) closeDrawer({ restoreFocus: false });
    syncCollapsedUi();
    scheduleLens();
  }

  function onResize() {
    scheduleLens();
  }

  function onSidebarTransition(event) {
    if (event.target !== sidebar) return;
    if (event.propertyName === 'width' || event.propertyName === 'transform') updateLens();
  }

  if (collapseBtn) {
    collapseBtn.addEventListener('click', () => setCollapsed(!collapsed));
  }
  if (menuOpen) menuOpen.addEventListener('click', openDrawer);
  if (menuClose) menuClose.addEventListener('click', () => closeDrawer({ restoreFocus: true }));
  if (scrim) scrim.addEventListener('click', () => closeDrawer({ restoreFocus: true }));

  doc.addEventListener('click', onDocumentClick);
  doc.addEventListener('keydown', onDocumentKeydown);

  if (desktopMedia) {
    if (typeof desktopMedia.addEventListener === 'function') desktopMedia.addEventListener('change', onMediaChange);
    else if (typeof desktopMedia.addListener === 'function') desktopMedia.addListener(onMediaChange);
  }

  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('resize', onResize);
  }
  if (typeof sidebar.addEventListener === 'function') {
    sidebar.addEventListener('transitionend', onSidebarTransition);
  }
  observeLens();

  /* Topbar connection indicator (online/offline). */
  const connectionEl = doc.getElementById('connection-status');
  const connectionLabel = connectionEl ? connectionEl.querySelector('.connection-label') : null;
  function renderConnection() {
    const online = !win || !win.navigator || win.navigator.onLine !== false;
    if (connectionEl) connectionEl.dataset.state = online ? 'online' : 'offline';
    if (connectionLabel) connectionLabel.textContent = online ? 'Online' : 'Offline';
  }
  renderConnection();
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('online', renderConnection);
    win.addEventListener('offline', renderConnection);
  }

  function onHashChange() {
    const view = String((win && win.location && win.location.hash) || '').replace(/^#/, '');
    if (SHELL_VIEWS[view] && view !== currentView) {
      setView(view, { updateHash: false });
    }
  }
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('hashchange', onHashChange);
  }

  syncCollapsedUi();

  const hashView = String((win && win.location && win.location.hash) || '').replace(/^#/, '');
  const initialView = SHELL_VIEWS[hashView] ? hashView : 'discover';
  setView(initialView, { updateHash: false, announce: false, closeDrawer: false });
  scheduleLens();

  return {
    openDrawer,
    closeDrawer,
    isDrawerOpen: () => drawerOpen,
    setView,
    getView: () => currentView,
    setSidebarCollapsed: (value) => setCollapsed(value),
    isSidebarCollapsed: () => collapsed,
    toggleSidebarCollapsed: () => setCollapsed(!collapsed),
    refreshConnection: renderConnection,
    updateLens,
    destroy() {
      destroyed = true;
      if (lensTimer) {
        win.clearTimeout(lensTimer);
        lensTimer = null;
      }
      if (lensRaf && typeof win.cancelAnimationFrame === 'function') {
        win.cancelAnimationFrame(lensRaf);
        lensRaf = 0;
      }
      if (lensObserver) {
        lensObserver.disconnect();
        lensObserver = null;
      }
      doc.removeEventListener('click', onDocumentClick);
      doc.removeEventListener('keydown', onDocumentKeydown);
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('online', renderConnection);
        win.removeEventListener('offline', renderConnection);
        win.removeEventListener('hashchange', onHashChange);
        win.removeEventListener('resize', onResize);
      }
      if (typeof sidebar.removeEventListener === 'function') {
        sidebar.removeEventListener('transitionend', onSidebarTransition);
      }
      if (desktopMedia) {
        if (typeof desktopMedia.removeEventListener === 'function') desktopMedia.removeEventListener('change', onMediaChange);
        else if (typeof desktopMedia.removeListener === 'function') desktopMedia.removeListener(onMediaChange);
      }
    },
  };
}
