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
  const shellStatus = doc.getElementById('shell-status');
  const topbarLabel = doc.getElementById('topbar-view-label');
  if (!shellEl || !sidebar) return null;

  const desktopMedia = win && typeof win.matchMedia === 'function'
    ? win.matchMedia(DESKTOP_SHELL_QUERY)
    : null;
  const isDesktop = () => (desktopMedia ? desktopMedia.matches : false);

  const navLinks = Array.from(doc.querySelectorAll('.nav-button[data-view]'));
  const viewEntries = Object.entries(SHELL_VIEWS);
  let currentView = null;
  let collapsed = readCollapsed();
  let drawerOpen = false;
  let drawerReturnFocus = null;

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

    for (const link of navLinks) {
      const label = link.dataset.label || link.textContent.trim();
      if (collapsed && desktop) {
        link.setAttribute('aria-label', label);
        link.setAttribute('title', label);
      } else {
        link.removeAttribute('aria-label');
        link.removeAttribute('title');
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

  /* True only when the element can actually receive focus: it is not hidden
     via attributes, and neither it nor an ancestor is display:none or
     visibility:hidden in the computed style. This skips navigation labels
     hidden by CSS in the collapsed rail and controls hidden at breakpoints. */
  function isElementFocusable(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.hidden || el.closest('[hidden]')) return false;
    if (el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"]')) return false;
    if (el.hasAttribute('disabled')) return false;
    if (el.getAttribute('aria-disabled') === 'true') return false;
    if (el === collapseBtn && !isDesktop()) return false;
    if (el === menuClose && isDesktop()) return false;

    let node = el;
    while (node && node.nodeType === 1) {
      if (win && typeof win.getComputedStyle === 'function') {
        let style = null;
        try {
          style = win.getComputedStyle(node);
        } catch (error) {
          style = null;
        }
        if (style && (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse')) {
          return false;
        }
      }
      node = node.parentElement;
    }
    return true;
  }

  function getFocusable() {
    if (!sidebar) return [];
    return Array.from(sidebar.querySelectorAll(FOCUSABLE_SELECTOR)).filter(isElementFocusable);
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
    const activeLink = sidebarNav.querySelector('.nav-button[aria-current="page"]');
    if (!activeLink) {
      hideLens();
      return;
    }
    const navRect = sidebarNav.getBoundingClientRect();
    const linkRect = activeLink.getBoundingClientRect();
    if (!navRect.width || !navRect.height || !linkRect.width || !linkRect.height) {
      hideLens();
      return;
    }
    const x = linkRect.left - navRect.left + sidebarNav.scrollLeft;
    const y = linkRect.top - navRect.top + sidebarNav.scrollTop;
    navLens.style.setProperty('--lens-x', `${x.toFixed(2)}px`);
    navLens.style.setProperty('--lens-y', `${y.toFixed(2)}px`);
    navLens.style.setProperty('--lens-w', `${linkRect.width.toFixed(2)}px`);
    navLens.style.setProperty('--lens-h', `${linkRect.height.toFixed(2)}px`);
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
    drawerReturnFocus = (menuOpen && typeof menuOpen.focus === 'function') ? menuOpen : doc.activeElement;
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
    const returnTarget = drawerReturnFocus || menuOpen;
    drawerReturnFocus = null;
    if (options.restoreFocus !== false && returnTarget && typeof returnTarget.focus === 'function' && isElementFocusable(returnTarget)) {
      returnTarget.focus();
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

  function writeHistory(view, mode) {
    if (!win || !win.history || mode === 'none') return;
    const nextHash = `#${view}`;
    if (win.location && win.location.hash === nextHash) return;
    try {
      if (mode === 'push' && typeof win.history.pushState === 'function') {
        win.history.pushState({ view }, '', nextHash);
      } else if (typeof win.history.replaceState === 'function') {
        win.history.replaceState(null, '', nextHash);
      }
    } catch (error) {
      /* History updates can be blocked in sandboxed documents; navigation still works. */
    }
  }

  function setView(view, options = {}) {
    const entry = SHELL_VIEWS[view];
    if (!entry) return false;
    const panel = doc.getElementById(entry.panel);
    if (!panel) return false;

    const changed = currentView !== view;
    currentView = view;

    for (const [key, candidate] of viewEntries) {
      const target = doc.getElementById(candidate.panel);
      if (!target) continue;
      const active = key === view;
      target.hidden = !active;
      if (active) target.removeAttribute('aria-hidden');
      else target.setAttribute('aria-hidden', 'true');
    }

    for (const link of navLinks) {
      if (link.dataset.view === view) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }

    if (topbarLabel) topbarLabel.textContent = entry.label;
    doc.title = view === 'discover' ? 'Puffin' : `${entry.label} · Puffin`;

    if (options.history) {
      writeHistory(view, options.history);
    } else if (options.updateHash !== false) {
      writeHistory(view, 'replace');
    }

    doc.dispatchEvent(createTabEvent({ tab: view, view, panel }));
    scheduleLens();

    if (options.announce !== false && (changed || options.forceAnnounce)) announce(`Navigated to ${entry.label}`);
    if (options.closeDrawer !== false && drawerOpen) closeDrawer({ restoreFocus: true });
    return true;
  }

  function onDocumentClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const trigger = target.closest('[data-view]');
    // View panels carry data-view too; ignore them so clicks inside a panel can
    // programmatically navigate (for example Home -> Library) without bubbling
    // back through the shell and reverting the new view.
    if (!trigger || trigger.classList.contains('view-panel') || !SHELL_VIEWS[trigger.dataset.view]) return;
    const isLink = trigger.tagName === 'A';
    if (isLink) {
      // Leave modified clicks (open in new tab/window) to the browser.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (typeof event.button === 'number' && event.button !== 0) return;
      if (trigger.target && trigger.target !== '_self') return;
      event.preventDefault();
    }
    const nextView = trigger.dataset.view;
    setView(nextView, { history: nextView === currentView ? 'none' : 'push' });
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

  function focusVisibleSidebarControl() {
    const activeLink = sidebarNav ? sidebarNav.querySelector('.nav-button[aria-current="page"]') : null;
    for (const candidate of [activeLink, collapseBtn]) {
      if (candidate && typeof candidate.focus === 'function' && isElementFocusable(candidate)) {
        candidate.focus();
        return;
      }
    }
  }

  function onMediaChange() {
    if (isDesktop() && drawerOpen) {
      const active = doc.activeElement;
      const focusNeedsHome = active === menuOpen || sidebar.contains(active) || !active || active === doc.body;
      closeDrawer({ restoreFocus: false });
      if (focusNeedsHome) focusVisibleSidebarControl();
    }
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

  function viewFromLocation() {
    const view = String((win && win.location && win.location.hash) || '').replace(/^#/, '');
    return SHELL_VIEWS[view] ? view : null;
  }

  /* Back/Forward (popstate) and manual hash edits. Pushed history entries let
     the browser traverse views naturally; this only syncs the visible panel. */
  function syncViewFromLocation() {
    const view = viewFromLocation();
    if (view && view !== currentView) {
      setView(view, { history: 'none' });
    }
  }
  const onHistoryTraversal = () => syncViewFromLocation();
  const onHashChange = () => syncViewFromLocation();
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('popstate', onHistoryTraversal);
    win.addEventListener('hashchange', onHashChange);
  }

  syncCollapsedUi();

  const initialView = viewFromLocation() || 'discover';
  setView(initialView, { history: 'replace', announce: false, closeDrawer: false });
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
        win.removeEventListener('popstate', onHistoryTraversal);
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
