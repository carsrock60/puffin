/* Puffin Phase 6 — shared modal controller (focus trap, Escape, focus
 * restoration, inert shell + manual fallback) and the Playlist, Media Details &
 * Artwork Preview utility dialogs. */

import { buildLibraryModel, LIBRARY_CHANGED_EVENT } from './library-store.js';
import { el, populateArtwork, formatDuration, fireEvent } from './media-ui.js';

export const PLAYLIST_DIALOG_EVENT = 'puffin:playlist-dialog';
export const MEDIA_DETAILS_EVENT = 'puffin:media-details';
export const ARTWORK_PREVIEW_EVENT = 'puffin:artwork-preview';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'a[href]',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const docStates = new WeakMap();

function isVisible(node) {
  if (!node) return false;
  if (node.hidden) return false;
  if (typeof node.closest === 'function' && node.closest('[hidden]')) return false;
  return true;
}

export function focusableWithin(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  return Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR)).filter((node) => {
    if (!isVisible(node)) return false;
    if (node.disabled) return false;
    return true;
  });
}

function onDocKeydown(doc, state, event) {
  const top = state.stack[state.stack.length - 1];
  if (!top) return;
  const { controller, options } = top;
  if (typeof options.onKeydown === 'function') {
    const handled = options.onKeydown(event, controller);
    if (handled === true || event.defaultPrevented) return;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
    controller.close({ reason: 'escape' });
    return;
  }
  if (event.key !== 'Tab') return;
  const focusables = focusableWithin(controller.dialog);
  if (!focusables.length) {
    event.preventDefault();
    if (typeof controller.dialog.focus === 'function') controller.dialog.focus();
    return;
  }
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = doc.activeElement;
  const inside = controller.dialog.contains(active);
  if (event.shiftKey) {
    if (!inside || active === first || active === controller.dialog) {
      event.preventDefault();
      last.focus();
    }
  } else if (!inside || active === last) {
    event.preventDefault();
    first.focus();
  }
}

function getDocState(doc) {
  let state = docStates.get(doc);
  if (state) return state;
  state = {
    stack: [],
    classes: new Map(),
    shell: null,
    shellHadInert: false,
    shellAriaHidden: null,
  };
  state.keydown = (event) => onDocKeydown(doc, state, event);
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener('keydown', state.keydown, true);
  }
  docStates.set(doc, state);
  return state;
}

export function createModalController(doc, win, dialog, options = {}) {
  if (!doc || !dialog) return null;
  const state = getDocState(doc);
  const htmlClass = options.htmlClass || 'utility-dialog-open';
  let opener = null;
  let openEntry = null;

  function onCancel(event) {
    if (!openEntry) return;
    event.preventDefault();
    controller.close({ reason: 'cancel' });
  }

  function onDialogClick(event) {
    if (options.closeOnBackdrop === false) return;
    if (event.target === dialog) controller.close({ reason: 'backdrop' });
  }

  function open(trigger) {
    if (openEntry) return;
    const candidate = trigger && typeof trigger.focus === 'function'
      ? trigger
      : (doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : null);
    opener = candidate;

    let nativeShown = false;
    if (typeof dialog.showModal === 'function') {
      try {
        dialog.showModal();
        nativeShown = Boolean(dialog.open);
      } catch (error) {
        nativeShown = false;
      }
    }
    if (nativeShown) {
      delete dialog.dataset.modal;
    } else {
      dialog.setAttribute('open', '');
      dialog.dataset.modal = 'manual';
    }
    dialog.dataset.open = 'true';

    const entry = { controller, dialog, options };
    openEntry = entry;
    state.stack.push(entry);
    state.classes.set(htmlClass, (state.classes.get(htmlClass) || 0) + 1);
    doc.documentElement.classList.add(htmlClass);

    if (state.stack.length === 1) {
      const shell = doc.querySelector('.app-shell');
      if (shell) {
        state.shell = shell;
        state.shellHadInert = shell.hasAttribute('inert');
        state.shellAriaHidden = shell.getAttribute('aria-hidden');
        if (!state.shellHadInert) shell.setAttribute('inert', '');
        shell.setAttribute('aria-hidden', 'true');
      }
    }

    let target = null;
    const initial = typeof options.initialFocus === 'function' ? options.initialFocus() : options.initialFocus;
    if (initial) {
      if (typeof initial === 'string') target = dialog.querySelector(initial);
      else if (typeof initial.focus === 'function') target = initial;
    }
    if (!target) target = focusableWithin(dialog)[0] || null;
    const focusEl = target || dialog;
    if (focusEl && typeof focusEl.focus === 'function') {
      try { focusEl.focus(); } catch (error) { /* ignore */ }
    }
    if (typeof options.onOpen === 'function') options.onOpen(entry);
  }

  function close({ restoreFocus = true, reason = 'api' } = {}) {
    if (!openEntry) return;
    const entry = openEntry;
    const index = state.stack.indexOf(entry);
    if (index >= 0) state.stack.splice(index, 1);
    openEntry = null;
    delete dialog.dataset.open;
    try {
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    } catch (error) { /* ignore */ }
    dialog.removeAttribute('open');
    delete dialog.dataset.modal;

    const count = (state.classes.get(htmlClass) || 0) - 1;
    if (count > 0) state.classes.set(htmlClass, count);
    else {
      state.classes.delete(htmlClass);
      doc.documentElement.classList.remove(htmlClass);
    }

    if (!state.stack.length) {
      const shell = state.shell;
      if (shell) {
        if (!state.shellHadInert) shell.removeAttribute('inert');
        if (state.shellAriaHidden === null || state.shellAriaHidden === undefined) {
          shell.removeAttribute('aria-hidden');
        } else {
          shell.setAttribute('aria-hidden', state.shellAriaHidden);
        }
      }
      state.shell = null;
    }

    if (typeof options.onClose === 'function') options.onClose(reason, entry);
    const restore = opener;
    opener = null;
    if (restoreFocus && restore && restore.isConnected !== false && typeof restore.focus === 'function') {
      try { restore.focus(); } catch (error) { /* ignore */ }
    }
  }

  const controller = {
    dialog,
    open,
    close,
    isOpen: () => Boolean(openEntry),
    focusable: () => focusableWithin(dialog),
    destroy() {
      if (openEntry) close({ restoreFocus: false, reason: 'destroy' });
      dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('click', onDialogClick);
    },
  };

  dialog.addEventListener('cancel', onCancel);
  dialog.addEventListener('click', onDialogClick);
  return controller;
}

function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '—';
  if (value < 1024) return `${Math.round(value)} B`;
  const units = ['KB', 'MB', 'GB'];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${size >= 10 ? Math.round(size) : size.toFixed(1)} ${units[unit]}`;
}

function formatDate(timestamp) {
  const value = Number(timestamp);
  if (!Number.isFinite(value) || value <= 0) return '—';
  try {
    return new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch (error) {
    return '—';
  }
}

function renderTrackArtwork(frame, track, eager = false) {
  if (!frame || !track) return;
  frame.dataset.kind = track.isVideo ? 'video' : 'audio';
  frame.setAttribute('role', 'img');
  frame.setAttribute('aria-label', `${track.title || 'Track'} artwork`);
  populateArtwork(frame, track.title || 'Track', track.artwork, {
    kind: track.isVideo ? 'video' : 'audio',
    eager,
  });
}

export function initUtilityDialogs(doc = document, win = window, options = {}) {
  if (!doc) return null;
  const store = options.store || null;
  const readSnapshot = typeof options.readSnapshot === 'function'
    ? options.readSnapshot
    : (store && typeof store.readSnapshot === 'function' ? () => store.readSnapshot() : null);

  const playlistDialog = doc.getElementById('playlist-dialog');
  const playlistTitle = doc.getElementById('playlist-dialog-title');
  const playlistSubtitle = doc.getElementById('playlist-dialog-subtitle');
  const playlistName = doc.getElementById('playlist-dialog-name');
  const playlistPin = doc.getElementById('playlist-dialog-pin');
  const playlistStatus = doc.getElementById('playlist-dialog-status');
  const playlistTracks = doc.getElementById('playlist-dialog-tracks');
  const playlistEmpty = doc.getElementById('playlist-dialog-empty');
  const playlistSave = doc.getElementById('playlist-dialog-save');
  const playlistClose = doc.getElementById('playlist-dialog-close');
  const playlistCloseFoot = doc.getElementById('playlist-dialog-cancel');

  const detailsDialog = doc.getElementById('media-details-dialog');
  const detailsTitle = doc.getElementById('media-details-title');
  const detailsSubtitle = doc.getElementById('media-details-subtitle');
  const detailsArt = doc.getElementById('media-details-art');
  const detailsList = doc.getElementById('media-details-list');
  const detailsArtworkButton = doc.getElementById('media-details-artwork');
  const detailsClose = doc.getElementById('media-details-close');
  const detailsCloseX = doc.getElementById('media-details-close-x');

  const previewDialog = doc.getElementById('artwork-preview');
  const previewTitle = doc.getElementById('artwork-preview-title');
  const previewCaption = doc.getElementById('artwork-preview-caption');
  const previewArt = doc.getElementById('artwork-preview-art');
  const previewClose = doc.getElementById('artwork-preview-close');
  const previewCloseX = doc.getElementById('artwork-preview-close-x');
  const libraryLive = doc.getElementById('library-live');

  let destroyed = false;
  let playlistRequest = 0;
  let activePlaylistId = '';
  let activePlaylistName = '';
  let activePlaylistPinned = false;
  let savingPlaylist = false;
  let detailTrack = null;

  function announce(message) {
    if (!libraryLive) return;
    libraryLive.textContent = '';
    libraryLive.textContent = message;
  }

  function setPlaylistStatus(message, tone = '') {
    if (!playlistStatus) return;
    playlistStatus.textContent = message || '';
    playlistStatus.hidden = !message;
    if (tone) playlistStatus.dataset.tone = tone;
    else delete playlistStatus.dataset.tone;
  }

  const playlistModal = playlistDialog ? createModalController(doc, win, playlistDialog, {
    htmlClass: 'utility-dialog-open',
    initialFocus: '#playlist-dialog-name',
    onClose: () => {
      activePlaylistId = '';
      activePlaylistName = '';
      activePlaylistPinned = false;
      savingPlaylist = false;
      if (playlistSave) playlistSave.disabled = false;
      setPlaylistStatus('', '');
    },
  }) : null;

  const detailsModal = detailsDialog ? createModalController(doc, win, detailsDialog, {
    htmlClass: 'utility-dialog-open',
    initialFocus: '#media-details-close',
    onClose: () => {
      detailTrack = null;
    },
  }) : null;

  const previewModal = previewDialog ? createModalController(doc, win, previewDialog, {
    htmlClass: 'utility-dialog-open',
    initialFocus: '#artwork-preview-close',
  }) : null;

  function renderPlaylistTracks(playlist, model) {
    if (!playlistTracks) return;
    playlistTracks.textContent = '';
    const trackById = new Map(model.tracks.map((track) => [String(track.id), track]));
    const ids = Array.isArray(playlist.trackIds) ? playlist.trackIds : [];
    let shown = 0;
    ids.forEach((id) => {
      const track = trackById.get(String(id));
      if (!track) return;
      shown += 1;
      const item = el(doc, 'li', 'utility-dialog-track');
      const art = el(doc, 'span', 'artwork-frame utility-dialog-track-art');
      art.setAttribute('aria-hidden', 'true');
      populateArtwork(art, track.title, track.artwork, { kind: track.isVideo ? 'video' : 'audio' });
      item.appendChild(art);
      const copy = el(doc, 'span', 'utility-dialog-track-copy');
      copy.appendChild(el(doc, 'span', 'utility-dialog-track-title', track.title));
      copy.appendChild(el(doc, 'span', 'utility-dialog-track-meta type-secondary', [track.artist, track.album].filter(Boolean).join(' · ')));
      item.appendChild(copy);
      item.appendChild(el(doc, 'span', 'utility-dialog-track-duration tabular', formatDuration(track.duration)));
      playlistTracks.appendChild(item);
    });
    if (playlistEmpty) playlistEmpty.hidden = shown > 0;
    if (playlistTracks) playlistTracks.hidden = shown === 0;
  }

  function openPlaylistDialog(detail) {
    const playlistId = detail && detail.playlistId ? String(detail.playlistId) : '';
    if (!playlistId || !playlistModal || !readSnapshot) return;
    const request = ++playlistRequest;
    Promise.resolve().then(() => readSnapshot()).then((snapshot) => {
      if (destroyed || request !== playlistRequest) return;
      const model = buildLibraryModel(snapshot || {});
      const playlist = model.playlists.find((item) => String(item.id) === playlistId);
      if (!playlist) return;
      activePlaylistId = String(playlist.id);
      activePlaylistName = playlist.name;
      activePlaylistPinned = Boolean(playlist.pinned);
      if (playlistTitle) playlistTitle.textContent = playlist.name;
      if (playlistSubtitle) {
        const count = Array.isArray(playlist.trackIds) ? playlist.trackIds.length : 0;
        playlistSubtitle.textContent = `${count} ${count === 1 ? 'track' : 'tracks'}${playlist.pinned ? ' · Pinned' : ''}`;
      }
      if (playlistName) playlistName.value = playlist.name;
      if (playlistPin) playlistPin.checked = Boolean(playlist.pinned);
      renderPlaylistTracks(playlist, model);
      setPlaylistStatus('', '');
      playlistModal.open(detail && detail.opener ? detail.opener : doc.activeElement);
    }).catch(() => {});
  }

  async function savePlaylistDialog() {
    if (!activePlaylistId || savingPlaylist || !store) return;
    const name = String(playlistName ? playlistName.value : '').replace(/\s+/g, ' ').trim();
    if (!name) {
      setPlaylistStatus('Enter a playlist name.', 'error');
      if (playlistName && typeof playlistName.focus === 'function') playlistName.focus();
      return;
    }
    const pinned = Boolean(playlistPin && playlistPin.checked);
    const renamed = name !== activePlaylistName;
    const pinnedChanged = pinned !== activePlaylistPinned;
    savingPlaylist = true;
    if (playlistSave) playlistSave.disabled = true;
    let failed = false;
    try {
      if (renamed) {
        const result = await store.renamePlaylist(activePlaylistId, name);
        if (!result) failed = true;
      }
      if (!failed && pinnedChanged) {
        const result = await store.setPinned(activePlaylistId, pinned);
        if (!result) failed = true;
      }
    } catch (error) {
      failed = true;
    }
    savingPlaylist = false;
    if (destroyed) return;
    if (playlistSave) playlistSave.disabled = false;
    if (failed) {
      setPlaylistStatus('Could not save playlist changes. Try again.', 'error');
      return;
    }
    if (renamed || pinnedChanged) {
      fireEvent(win, doc, LIBRARY_CHANGED_EVENT, { at: Date.now() });
    }
    const message = renamed
      ? `Renamed playlist to ${name}.`
      : pinnedChanged
        ? `${pinned ? 'Pinned' : 'Unpinned'} playlist ${name}.`
        : `Playlist ${name} unchanged.`;
    announce(message);
    playlistModal.close({ reason: 'save' });
  }

  function renderDetailsList(track) {
    if (!detailsList) return;
    detailsList.textContent = '';
    const rows = [
      ['Title', track.title || 'Untitled'],
      ['Artist', track.artist || 'Unknown artist'],
      ['Album', track.album || '—'],
      ['Type', track.isVideo ? 'Video' : 'Audio'],
      ['Duration', formatDuration(track.duration)],
      ['File', track.fileName || '—'],
      ['Format', track.mime || '—'],
      ['Size', formatBytes(track.size)],
      ['Added', formatDate(track.addedAt)],
      ['Library ID', track.id || '—'],
    ];
    rows.forEach(([label, value]) => {
      const row = el(doc, 'div', 'media-details-row');
      row.appendChild(el(doc, 'dt', 'media-details-label', label));
      row.appendChild(el(doc, 'dd', 'media-details-value', String(value)));
      detailsList.appendChild(row);
    });
  }

  function openDetailsDialog(detail) {
    const track = detail && detail.track;
    if (!track || !detailsModal) return;
    detailTrack = track;
    if (detailsTitle) detailsTitle.textContent = track.title || 'Untitled';
    if (detailsSubtitle) {
      detailsSubtitle.textContent = [track.artist, track.album].filter(Boolean).join(' · ') || (track.isVideo ? 'Video' : 'Audio');
    }
    renderTrackArtwork(detailsArt, track, false);
    renderDetailsList(track);
    detailsModal.open(detail && detail.opener ? detail.opener : doc.activeElement);
  }

  function openArtworkPreview(detail) {
    const track = detail && detail.track ? detail.track : detailTrack;
    if (!track || !previewModal) return;
    if (previewTitle) previewTitle.textContent = 'Artwork preview';
    if (previewCaption) {
      previewCaption.textContent = [track.title, track.artist].filter(Boolean).join(' · ');
    }
    renderTrackArtwork(previewArt, track, true);
    previewModal.open(detail && detail.opener ? detail.opener : doc.activeElement);
  }

  function onPlaylistEvent(event) {
    openPlaylistDialog(event && event.detail ? event.detail : {});
  }
  function onDetailsEvent(event) {
    openDetailsDialog(event && event.detail ? event.detail : {});
  }
  function onArtworkEvent(event) {
    openArtworkPreview(event && event.detail ? event.detail : {});
  }

  function onPlaylistSubmit(event) {
    if (event) event.preventDefault();
    savePlaylistDialog();
  }

  function onDetailsArtworkClick() {
    if (!detailTrack) return;
    openArtworkPreview({ track: detailTrack, opener: detailsArtworkButton || doc.activeElement });
  }

  function onPreviewClose() {
    if (previewModal) previewModal.close({ reason: 'button' });
  }
  function onDetailsClose() {
    if (detailsModal) detailsModal.close({ reason: 'button' });
  }
  function onPlaylistClose() {
    if (playlistModal) playlistModal.close({ reason: 'button' });
  }

  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener(PLAYLIST_DIALOG_EVENT, onPlaylistEvent);
    doc.addEventListener(MEDIA_DETAILS_EVENT, onDetailsEvent);
    doc.addEventListener(ARTWORK_PREVIEW_EVENT, onArtworkEvent);
  }
  if (playlistDialog) {
    if (playlistName) playlistName.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        savePlaylistDialog();
      }
    });
    if (playlistSave) playlistSave.addEventListener('click', savePlaylistDialog);
    if (playlistClose) playlistClose.addEventListener('click', onPlaylistClose);
    if (playlistCloseFoot) playlistCloseFoot.addEventListener('click', onPlaylistClose);
  }
  if (detailsArtworkButton) detailsArtworkButton.addEventListener('click', onDetailsArtworkClick);
  if (detailsClose) detailsClose.addEventListener('click', onDetailsClose);
  if (detailsCloseX) detailsCloseX.addEventListener('click', onDetailsClose);
  if (previewClose) previewClose.addEventListener('click', onPreviewClose);
  if (previewCloseX) previewCloseX.addEventListener('click', onPreviewClose);

  return {
    openPlaylist: (playlistId, opener) => openPlaylistDialog({ playlistId, opener }),
    openDetails: (track, opener) => openDetailsDialog({ track, opener }),
    openArtwork: (track, opener) => openArtworkPreview({ track, opener }),
    isOpen: () => Boolean(
      (playlistModal && playlistModal.isOpen())
      || (detailsModal && detailsModal.isOpen())
      || (previewModal && previewModal.isOpen())
    ),
    destroy() {
      if (destroyed) return;
      destroyed = true;
      playlistRequest += 1;
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener(PLAYLIST_DIALOG_EVENT, onPlaylistEvent);
        doc.removeEventListener(MEDIA_DETAILS_EVENT, onDetailsEvent);
        doc.removeEventListener(ARTWORK_PREVIEW_EVENT, onArtworkEvent);
      }
      if (playlistModal) playlistModal.destroy();
      if (detailsModal) detailsModal.destroy();
      if (previewModal) previewModal.destroy();
    },
  };
}
