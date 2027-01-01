/* Puffin Phase 7 — Settings dialog controller.
 * Eight panels (Home, Account, Appearance, Playback, Files & Storage,
 * Downloads, Privacy, About Puffin) inside the shared modal controller. */

import { createModalController } from './dialogs.js';
import {
  readDownloadPreferences,
  writeDownloadPreferences,
  normalizePiAddress,
  qualityLabel,
  TAB_CHANGE_EVENT,
} from './download.js';
import { LIBRARY_CHANGED_EVENT } from './library-store.js';
import { formatBytes } from './stats.js';

export const HOME_PREFERENCES_KEY = 'puffin.homePreferences';
export const STORAGE_LIMIT_KEY = 'puffin.mediaStorageLimitBytes';
export const DEFAULT_STORAGE_LIMIT_BYTES = 10 * 1024 * 1024 * 1024;
export const STORAGE_WARNING_RATIO = 0.8;
export const SETTINGS_SECTIONS = Object.freeze([
  'home',
  'account',
  'appearance',
  'playback',
  'storage',
  'downloads',
  'privacy',
  'about',
]);
export const PLAYER_STATE_KEY = 'puffin.player.v1';
export const EQUALIZER_STORAGE_KEY = 'puffin.equalizer';
export const APPEARANCE_STORAGE_KEY = 'puffin.appearance.v1';

const GIB = 1024 * 1024 * 1024;

function readJson(win, key, fallback) {
  if (!win || !win.localStorage) return fallback;
  try {
    const raw = win.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch (error) {
    return fallback;
  }
}

function writeJson(win, key, value) {
  if (!win || !win.localStorage) return false;
  try {
    win.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    return false;
  }
}

export function readStorageLimitBytes(win) {
  if (!win || !win.localStorage) return DEFAULT_STORAGE_LIMIT_BYTES;
  try {
    const raw = win.localStorage.getItem(STORAGE_LIMIT_KEY);
    const value = Number(raw);
    if (Number.isFinite(value) && value > 0) return value;
  } catch (error) { /* ignore */ }
  return DEFAULT_STORAGE_LIMIT_BYTES;
}

export function formatStorageLimit(bytes) {
  const gb = Number(bytes) / GIB;
  if (!Number.isFinite(gb) || gb <= 0) return '0 GB';
  const rounded = Math.round(gb * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} GB`;
}

function pluralize(count, singular, plural) {
  return `${count} ${count === 1 ? singular : (plural || `${singular}s`)}`;
}

function snapshotUsage(snapshot) {
  const data = snapshot && typeof snapshot === 'object' ? snapshot : {};
  const files = Array.isArray(data.files) ? data.files : [];
  const tracks = Array.isArray(data.tracks) ? data.tracks : [];
  const playlists = Array.isArray(data.playlists) ? data.playlists : [];
  let usage = 0;
  if (files.length) {
    files.forEach((file) => {
      const size = Number(file && file.size);
      if (Number.isFinite(size) && size > 0) usage += size;
    });
  } else {
    tracks.forEach((track) => {
      const size = Number(track && track.size);
      if (Number.isFinite(size) && size > 0) usage += size;
    });
  }
  const count = files.length || tracks.length;
  return { usage, files: count, playlists: playlists.length };
}

export function initSettings(doc = document, win = window, options = {}) {
  if (!doc) return null;
  const dialog = doc.getElementById('settings-dialog');
  if (!dialog) return null;
  const store = options.store || null;
  const readSnapshot = typeof options.readSnapshot === 'function'
    ? options.readSnapshot
    : (store && typeof store.readSnapshot === 'function' ? () => store.readSnapshot() : null);

  const openLink = doc.getElementById('settings-open');
  const reopenButton = doc.getElementById('settings-reopen');
  const closeButton = doc.getElementById('settings-close');
  const tabs = Array.from(dialog.querySelectorAll('.settings-tab[data-settings-section]'));
  const panels = Array.from(dialog.querySelectorAll('[data-settings-panel]'));
  const navList = dialog.querySelector('.settings-nav-list');
  const content = doc.getElementById('settings-content');
  const sectionSelect = doc.getElementById('settings-section-select');

  const homeForm = doc.getElementById('settings-home-form');
  const acoustInput = doc.getElementById('settings-acoustid-key');
  const homeStatus = doc.getElementById('settings-home-status');
  const piInput = doc.getElementById('settings-pi-address');
  const downloadsForm = doc.getElementById('settings-downloads-form');
  const downloadsPrefs = doc.getElementById('settings-downloads-prefs');
  const downloadsStatus = doc.getElementById('settings-downloads-status');
  const storageForm = doc.getElementById('settings-storage-form');
  const storageLimitInput = doc.getElementById('settings-storage-limit');
  const storageStatus = doc.getElementById('settings-storage-status');
  const storagePanel = doc.getElementById('settings-storage');
  const storageMeter = doc.getElementById('storage-meter');
  const storageFill = doc.getElementById('storage-meter-fill');
  const storageUsageLabel = doc.getElementById('storage-usage-label');
  const storagePercent = doc.getElementById('storage-percent');
  const storageCounts = doc.getElementById('storage-counts');
  const storageWarning = doc.getElementById('storage-warning');
  const playbackSpeed = doc.getElementById('settings-playback-speed');
  const playbackEq = doc.getElementById('settings-playback-eq');
  const playbackVolume = doc.getElementById('settings-playback-volume');
  const openEqButton = doc.getElementById('settings-open-equalizer');
  const downloadInput = doc.getElementById('download-pi-address');

  const state = {
    section: 'home',
    destroyed: false,
    limitDirty: false,
    snapshot: null,
    storageToken: 0,
    statusTimers: new Map(),
  };

  function setText(node, value) {
    if (node) node.textContent = value;
  }

  function setStatus(node, message, tone = '', timerKey = '') {
    if (!node) return;
    if (timerKey && state.statusTimers.has(timerKey) && win && typeof win.clearTimeout === 'function') {
      win.clearTimeout(state.statusTimers.get(timerKey));
      state.statusTimers.delete(timerKey);
    }
    node.textContent = message || '';
    node.hidden = !message;
    if (tone) node.dataset.tone = tone;
    else delete node.dataset.tone;
  }

  function setSection(section, config = {}) {
    const next = SETTINGS_SECTIONS.includes(section) ? section : 'home';
    const changed = state.section !== next;
    state.section = next;
    panels.forEach((panel) => {
      const active = panel.getAttribute('data-settings-panel') === next;
      panel.hidden = !active;
    });
    tabs.forEach((tab) => {
      const active = tab.getAttribute('data-settings-section') === next;
      if (active) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
    if (sectionSelect) sectionSelect.value = next;
    if (content && (changed || config.resetScroll)) content.scrollTop = 0;
    if (config.focusTab) {
      if (isCompactSettings() && sectionSelect) {
        if (typeof sectionSelect.focus === 'function') sectionSelect.focus();
      } else {
        const activeTab = tabs.find((tab) => tab.getAttribute('data-settings-section') === next);
        if (activeTab && typeof activeTab.focus === 'function') activeTab.focus();
        if (activeTab && typeof activeTab.scrollIntoView === 'function' && config.scrollIntoView !== false) {
          try { activeTab.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (error) { /* ignore */ }
        }
      }
    }
  }

  function isCompactSettings() {
    const width = Number(win.innerWidth);
    return Number.isFinite(width) && width > 0 ? width <= 720 : false;
  }

  function refreshHome() {
    const prefs = readJson(win, HOME_PREFERENCES_KEY, {});
    const value = prefs.acoustIdKey ?? prefs.acoustidKey ?? prefs.acoustId ?? '';
    if (acoustInput) acoustInput.value = typeof value === 'string' ? value : '';
    setStatus(homeStatus, '');
  }

  function refreshAppearance() {
    const api = win && win.PuffinAppearance;
    let current = null;
    if (api && typeof api.load === 'function') {
      current = api.load();
    } else {
      const stored = readJson(win, APPEARANCE_STORAGE_KEY, {});
      current = {
        theme: ['light', 'dark', 'system'].includes(stored.theme) ? stored.theme : 'light',
        accent: ['lime', 'violet', 'emerald', 'rose', 'amber'].includes(stored.accent) ? stored.accent : 'lime',
        density: ['comfortable', 'compact'].includes(stored.density) ? stored.density : 'comfortable',
        reduceMotion: stored.reduceMotion === true,
      };
    }
    dialog.querySelectorAll('[data-appearance-option]').forEach((radio) => {
      const option = radio.getAttribute('data-appearance-option');
      radio.checked = radio.value === current[option];
    });
    const motion = doc.getElementById('appearance-reduce-motion');
    if (motion) motion.checked = current.reduceMotion === true;
    const hint = doc.getElementById('appearance-motion-hint');
    if (hint) {
      hint.textContent = current.reduceMotion
        ? 'Transitions and skeleton shimmer are off.'
        : 'Transitions follow your system setting.';
    }
  }

  function refreshPlayback() {
    const player = readJson(win, PLAYER_STATE_KEY, {});
    const speedValue = Number(player.speed);
    const speed = Number.isFinite(speedValue) && speedValue > 0 ? speedValue : 1;
    setText(playbackSpeed, `${speed}×`);
    const eq = readJson(win, EQUALIZER_STORAGE_KEY, {});
    const enabled = eq.enabled === true;
    const preset = typeof eq.preset === 'string' && eq.preset && eq.preset !== 'flat'
      ? eq.preset.replace(/^custom:/, '').replace(/[-_]+/g, ' ')
      : 'Flat';
    const presetLabel = preset.charAt(0).toUpperCase() + preset.slice(1);
    setText(playbackEq, `${enabled ? 'On' : 'Off'} · ${presetLabel}`);
    const volumeValue = Number(player.volume);
    const volume = Number.isFinite(volumeValue) ? Math.max(0, Math.min(1, volumeValue)) : 0.8;
    const muted = player.muted === true || volume === 0;
    setText(playbackVolume, `Volume ${Math.round(volume * 100)}%${muted ? ' · Muted' : ''}`);
  }

  function refreshDownloads() {
    const prefs = readDownloadPreferences(win);
    if (piInput) piInput.value = prefs.piAddress || '';
    const sourceLabel = prefs.source === 'search' ? 'Search' : 'Link';
    setText(
      downloadsPrefs,
      `Saved format: ${prefs.format === 'video' ? 'Video' : 'Audio'} · ${qualityLabel(prefs.quality)} · ${sourceLabel}`
    );
    setStatus(downloadsStatus, '');
  }

  function renderStorage(snapshot) {
    const limit = readStorageLimitBytes(win);
    const { usage, files, playlists } = snapshotUsage(snapshot);
    const ratio = limit > 0 ? usage / limit : 1;
    const percentValue = Math.min(100, Math.max(0, ratio * 100));
    const rounded = Math.round(percentValue);
    const tone = ratio >= 1 ? 'danger' : ratio >= STORAGE_WARNING_RATIO ? 'warning' : '';
    if (storagePanel) {
      if (tone) storagePanel.dataset.tone = tone;
      else delete storagePanel.dataset.tone;
    }
    if (storageFill) storageFill.style.width = `${Math.min(100, ratio * 100).toFixed(1)}%`;
    if (storageMeter) {
      storageMeter.setAttribute('aria-valuenow', String(rounded));
      storageMeter.setAttribute('aria-valuetext', `${rounded}% used, ${formatBytes(usage)} of ${formatStorageLimit(limit)}`);
    }
    setText(storagePercent, `${rounded}%`);
    setText(storageUsageLabel, `${formatBytes(usage)} of ${formatStorageLimit(limit)} used`);
    setText(storageCounts, `${pluralize(files, 'file')} · ${pluralize(playlists, 'playlist')}`);
    if (storageWarning) {
      if (ratio >= 1) {
        storageWarning.hidden = false;
        storageWarning.dataset.tone = 'danger';
        storageWarning.textContent = 'Storage is full. Raise the limit or remove files to keep importing.';
      } else if (ratio >= STORAGE_WARNING_RATIO) {
        storageWarning.hidden = false;
        storageWarning.dataset.tone = 'warning';
        storageWarning.textContent = `Storage is at ${rounded}% of your limit. Consider raising the limit or removing files.`;
      } else {
        storageWarning.hidden = true;
        storageWarning.textContent = '';
        delete storageWarning.dataset.tone;
      }
    }
    if (storageLimitInput && !state.limitDirty && doc.activeElement !== storageLimitInput) {
      storageLimitInput.value = String(Math.round((limit / GIB) * 10) / 10);
    }
  }

  async function refreshStorage(providedSnapshot) {
    const token = ++state.storageToken;
    let snapshot = providedSnapshot || state.snapshot;
    if (!providedSnapshot && readSnapshot) {
      try {
        snapshot = await readSnapshot();
        if (state.destroyed || token !== state.storageToken) return;
        state.snapshot = snapshot || {};
      } catch (error) {
        if (state.destroyed || token !== state.storageToken) return;
        snapshot = state.snapshot || {};
      }
    }
    renderStorage(snapshot || {});
  }

  function refreshAll() {
    refreshHome();
    refreshAppearance();
    refreshPlayback();
    refreshDownloads();
    refreshStorage();
  }

  const modal = createModalController(doc, win, dialog, {
    htmlClass: 'settings-dialog-open',
    initialFocus: () => {
      if (isCompactSettings() && sectionSelect) return sectionSelect;
      const activeTab = tabs.find((tab) => tab.getAttribute('data-settings-section') === state.section);
      return activeTab || closeButton;
    },
    onOpen: () => {
      state.limitDirty = false;
      setSection(state.section, { resetScroll: true });
      refreshAll();
    },
    onClose: () => {
      setStatus(homeStatus, '');
      setStatus(downloadsStatus, '');
      setStatus(storageStatus, '');
    },
  });

  function openDialog(trigger) {
    if (!modal || modal.isOpen()) return;
    if (state.section !== 'home' && !SETTINGS_SECTIONS.includes(state.section)) state.section = 'home';
    const target = trigger && typeof trigger.focus === 'function' ? trigger : openLink;
    modal.open(target);
  }

  function onOpenLinkClick() {
    openDialog(openLink);
  }

  function onReopenClick() {
    openDialog(reopenButton);
  }

  function onCloseClick() {
    if (modal) modal.close({ reason: 'button' });
  }

  function onTabClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const tab = target.closest('.settings-tab[data-settings-section]');
    if (!tab) return;
    setSection(tab.getAttribute('data-settings-section'));
  }

  function onSectionSelectChange() {
    if (!sectionSelect) return;
    setSection(sectionSelect.value);
  }

  function onNavKeydown(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const tab = target.closest('.settings-tab[data-settings-section]');
    if (!tab) return;
    const index = tabs.indexOf(tab);
    if (index < 0) return;
    let nextIndex = -1;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const nextTab = tabs[nextIndex];
    setSection(nextTab.getAttribute('data-settings-section'), { focusTab: true, scrollIntoView: true });
  }

  function onJumpClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const jump = target.closest('[data-settings-jump]');
    if (!jump) return;
    const destination = jump.getAttribute('data-settings-jump');
    if (SETTINGS_SECTIONS.includes(destination)) {
      setSection(destination, { focusTab: true });
      return;
    }
    if (destination === 'downloads-open') {
      if (modal) modal.close({ restoreFocus: false, reason: 'navigate' });
      const navLink = doc.querySelector('.nav-button[data-view="download"]');
      if (navLink && typeof navLink.click === 'function') {
        navLink.click();
      } else if (win && win.location) {
        try { win.location.hash = '#download'; } catch (error) { /* ignore */ }
      }
    }
  }

  function onHomeSubmit(event) {
    event.preventDefault();
    const prefs = readJson(win, HOME_PREFERENCES_KEY, {});
    const key = acoustInput ? acoustInput.value.trim() : '';
    if (key) prefs.acoustIdKey = key;
    else {
      delete prefs.acoustIdKey;
      delete prefs.acoustidKey;
      delete prefs.acoustId;
    }
    const ok = writeJson(win, HOME_PREFERENCES_KEY, prefs);
    if (ok) setStatus(homeStatus, key ? 'AcoustID application key saved.' : 'AcoustID application key cleared.');
    else setStatus(homeStatus, 'Could not save on this device.', 'error');
  }

  function syncDownloadInput(address) {
    if (!downloadInput) return;
    downloadInput.value = address;
    try {
      const event = win && typeof win.Event === 'function'
        ? new win.Event('change', { bubbles: true })
        : doc.createEvent('Event');
      if (typeof event.initEvent === 'function' && !(win && typeof win.Event === 'function')) {
        event.initEvent('change', true, false);
      }
      downloadInput.dispatchEvent(event);
    } catch (error) { /* ignore */ }
  }

  function onDownloadsSubmit(event) {
    event.preventDefault();
    const raw = piInput ? piInput.value.trim() : '';
    const normalized = normalizePiAddress(raw);
    if (raw && !normalized) {
      setStatus(downloadsStatus, 'Use an HTTPS address, or http://localhost for local testing.', 'error');
      if (piInput && typeof piInput.focus === 'function') piInput.focus();
      return;
    }
    const current = readDownloadPreferences(win);
    writeDownloadPreferences(win, { ...current, piAddress: normalized });
    if (piInput) piInput.value = normalized;
    syncDownloadInput(normalized);
    refreshDownloads();
    setStatus(downloadsStatus, normalized ? 'Pi service address saved.' : 'Pi service address cleared.');
  }

  function onStorageLimitInput() {
    state.limitDirty = true;
  }

  async function onStorageSubmit(event) {
    event.preventDefault();
    const raw = storageLimitInput ? storageLimitInput.value.trim() : '';
    const gb = Number(raw);
    if (!raw || !Number.isFinite(gb) || !Number.isInteger(gb) || gb < 1 || gb > 1000) {
      setStatus(storageStatus, 'Enter a whole number between 1 and 1000 GB.', 'error');
      if (storageLimitInput && typeof storageLimitInput.focus === 'function') storageLimitInput.focus();
      return;
    }
    const bytes = gb * GIB;
    try {
      if (win && win.localStorage) win.localStorage.setItem(STORAGE_LIMIT_KEY, String(bytes));
    } catch (error) {
      setStatus(storageStatus, 'Could not save the storage limit on this device.', 'error');
      return;
    }
    state.limitDirty = false;
    if (storageLimitInput) storageLimitInput.value = String(gb);
    await refreshStorage();
    setStatus(storageStatus, `Storage limit saved at ${formatStorageLimit(bytes)}.`);
  }

  function onOpenEqualizer() {
    if (modal) modal.close({ restoreFocus: false, reason: 'equalizer' });
    const eqButton = doc.getElementById('player-eq-button') || doc.querySelector('[data-player-action="equalizer"]');
    if (eqButton && typeof eqButton.click === 'function') eqButton.click();
  }

  function onTabChanged(event) {
    const detail = event && event.detail ? event.detail : {};
    const view = detail.tab || detail.view;
    if (view !== 'settings') return;
    if (modal && !modal.isOpen()) openDialog(openLink);
  }

  function onLibraryChanged() {
    if (modal && modal.isOpen()) refreshStorage();
  }

  if (openLink) openLink.addEventListener('click', onOpenLinkClick);
  if (reopenButton) reopenButton.addEventListener('click', onReopenClick);
  if (closeButton) closeButton.addEventListener('click', onCloseClick);
  if (navList) navList.addEventListener('click', onTabClick);
  if (navList) navList.addEventListener('keydown', onNavKeydown);
  if (sectionSelect) sectionSelect.addEventListener('change', onSectionSelectChange);
  if (homeForm) homeForm.addEventListener('submit', onHomeSubmit);
  if (downloadsForm) downloadsForm.addEventListener('submit', onDownloadsSubmit);
  if (storageForm) storageForm.addEventListener('submit', onStorageSubmit);
  if (storageLimitInput) storageLimitInput.addEventListener('input', onStorageLimitInput);
  if (openEqButton) openEqButton.addEventListener('click', onOpenEqualizer);
  dialog.addEventListener('click', onJumpClick);
  doc.addEventListener(TAB_CHANGE_EVENT, onTabChanged);
  doc.addEventListener(LIBRARY_CHANGED_EVENT, onLibraryChanged);

  setSection('home');

  if (win && win.location && win.location.hash === '#settings') {
    openDialog(openLink);
  }

  return {
    open: (trigger) => openDialog(trigger),
    close: () => { if (modal) modal.close(); },
    isOpen: () => Boolean(modal && modal.isOpen()),
    getSection: () => state.section,
    setSection: (section) => setSection(section),
    refresh: () => { if (modal && modal.isOpen()) refreshAll(); else refreshStorage(); },
    destroy() {
      state.destroyed = true;
      state.storageToken += 1;
      if (win && typeof win.clearTimeout === 'function') {
        state.statusTimers.forEach((timer) => win.clearTimeout(timer));
      }
      state.statusTimers.clear();
      if (openLink) openLink.removeEventListener('click', onOpenLinkClick);
      if (reopenButton) reopenButton.removeEventListener('click', onReopenClick);
      if (closeButton) closeButton.removeEventListener('click', onCloseClick);
      if (navList) navList.removeEventListener('click', onTabClick);
      if (navList) navList.removeEventListener('keydown', onNavKeydown);
      if (sectionSelect) sectionSelect.removeEventListener('change', onSectionSelectChange);
      if (homeForm) homeForm.removeEventListener('submit', onHomeSubmit);
      if (downloadsForm) downloadsForm.removeEventListener('submit', onDownloadsSubmit);
      if (storageForm) storageForm.removeEventListener('submit', onStorageSubmit);
      if (storageLimitInput) storageLimitInput.removeEventListener('input', onStorageLimitInput);
      if (openEqButton) openEqButton.removeEventListener('click', onOpenEqualizer);
      dialog.removeEventListener('click', onJumpClick);
      doc.removeEventListener(TAB_CHANGE_EVENT, onTabChanged);
      doc.removeEventListener(LIBRARY_CHANGED_EVENT, onLibraryChanged);
      if (modal) modal.destroy();
    },
  };
}
