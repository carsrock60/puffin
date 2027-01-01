/* Puffin Phase 4 — Library & Playlists.
 * Two-pane library: playlist browser with inline create/rename/pin/delete and
 * a hairline media list with search, type filter, sort, import and row actions.
 * All media is stored in IndexedDB puffin-library v4 through library-store.js. */

import {
  normalizeName,
} from './library-data.js';
import {
  buildLibraryModel,
  createLibraryStore,
  LIBRARY_CHANGED_EVENT,
} from './library-store.js';
import {
  el,
  svgIcon,
  populateArtwork,
  createPlayGlyph,
  formatDuration,
  fireEvent,
  createUrlCache,
  toPlayerTrack,
  playlistCountLabel,
} from './media-ui.js';

export const TAB_CHANGE_EVENT = 'puffin:tab-changed';
export const LIBRARY_PLAY_EVENT = 'puffin:play';
export const OPEN_VIDEO_EVENT = 'puffin:open-video';
export const OPEN_PLAYLIST_EVENT = 'puffin:open-playlist';
export const SEARCH_EVENT = 'puffin:search';

const PIN_ICON = ['M9 4h6l1 6 4 3v1H4v-1l4-3 1-6Z', 'M12 14v6'];
const DOTS_ICON = [
  ['M12 5.5v.01', 'currentColor'],
  ['M12 12v.01', 'currentColor'],
  ['M12 18.5v.01', 'currentColor'],
];
const CHECK_ICON = [['M5 12.5l4.2 4.2L19 7', 'none']];

function sortPlaylists(playlists) {
  return playlists
    .map((playlist, index) => ({ playlist, index }))
    .sort((a, b) => {
      if (a.playlist.pinned !== b.playlist.pinned) return a.playlist.pinned ? -1 : 1;
      const createdA = Number(a.playlist.createdAt) || 0;
      const createdB = Number(b.playlist.createdAt) || 0;
      if (createdA !== createdB) return createdA - createdB;
      return a.index - b.index;
    })
    .map((entry) => entry.playlist);
}

function sortTracks(tracks, sort) {
  const list = tracks.slice();
  if (sort === 'title') {
    list.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) || a.artist.localeCompare(b.artist));
  } else if (sort === 'artist') {
    list.sort((a, b) => a.artist.localeCompare(b.artist, undefined, { sensitivity: 'base' }) || a.title.localeCompare(b.title));
  } else if (sort === 'duration') {
    list.sort((a, b) => (b.duration || 0) - (a.duration || 0) || a.title.localeCompare(b.title));
  } else {
    list.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0) || a.title.localeCompare(b.title));
  }
  return list;
}

function mediaSummary(tracks) {
  const audio = tracks.filter((track) => !track.isVideo).length;
  const video = tracks.length - audio;
  const parts = [];
  if (audio > 0 || video === 0) parts.push(playlistCountLabel(audio));
  if (video > 0) parts.push(`${video} ${video === 1 ? 'video' : 'videos'}`);
  return parts.join(' \u00b7 ');
}

export function initLibrary(doc = document, win = window, options = {}) {
  const panel = doc.getElementById('play-panel');
  if (!panel) return null;

  const layout = doc.getElementById('library-layout');
  const emptyLibrary = doc.getElementById('library-empty');
  const fileInput = doc.getElementById('library-file-input');
  const importButton = doc.getElementById('library-import-button');
  const emptyImport = doc.getElementById('library-empty-import');
  const playlistBrowser = doc.getElementById('playlist-browser');
  const libraryContent = doc.getElementById('library-content');
  const contentHead = panel.querySelector('.library-content-head');
  const browserToggle = doc.getElementById('library-browser-toggle');
  const browserScope = doc.getElementById('library-browser-scope');
  const playlistList = doc.getElementById('playlist-list');
  const pinnedList = doc.getElementById('pinned-playlists');
  const newToggle = doc.getElementById('playlist-new-toggle');
  const newForm = doc.getElementById('playlist-new-form');
  const newName = doc.getElementById('playlist-new-name');
  const newCancel = doc.getElementById('playlist-new-cancel');
  const scopeTitle = doc.getElementById('library-scope-title');
  const scopeMeta = doc.getElementById('library-scope-meta');
  const currentActions = doc.getElementById('playlist-current-actions');
  const playlistPlay = doc.getElementById('playlist-play');
  const playlistDetailsToggle = doc.getElementById('playlist-details-toggle');
  const renameToggle = doc.getElementById('playlist-rename-toggle');
  const pinToggle = doc.getElementById('playlist-pin-toggle');
  const deleteToggle = doc.getElementById('playlist-delete-toggle');
  const renameForm = doc.getElementById('playlist-rename-form');
  const renameName = doc.getElementById('playlist-rename-name');
  const renameCancel = doc.getElementById('playlist-rename-cancel');
  const deleteConfirm = doc.getElementById('playlist-delete-confirm');
  const deleteCopy = doc.getElementById('playlist-delete-copy');
  const deleteConfirmButton = doc.getElementById('playlist-delete-confirm-button');
  const deleteCancel = doc.getElementById('playlist-delete-cancel');
  const searchInput = doc.getElementById('library-search');
  const filterSelect = doc.getElementById('library-filter');
  const sortSelect = doc.getElementById('library-sort');
  const mediaList = doc.getElementById('media-list');
  const emptyPlaylist = doc.getElementById('library-empty-playlist');
  const emptyPlaylistAction = doc.getElementById('library-empty-playlist-action');
  const noResults = doc.getElementById('library-no-results');
  const clearSearch = doc.getElementById('library-clear-search');
  const live = doc.getElementById('library-live');

  if (!layout || !emptyLibrary || !playlistList || !mediaList) return null;

  const store = options.store || createLibraryStore(win);
  const readSnapshot = typeof options.readSnapshot === 'function'
    ? options.readSnapshot
    : () => store.readSnapshot();
  const urlCache = createUrlCache(win);

  const state = {
    model: buildLibraryModel({}),
    trackById: new Map(),
    activePlaylistId: '',
    pendingPlaylistId: '',
    playingId: '',
    openMenuRow: null,
    query: '',
    filter: 'all',
    sort: 'added',
    visible: [],
    importing: false,
    requestId: 0,
    loading: false,
    destroyed: false,
    renaming: false,
    deleting: false,
    creating: false,
    browserOpen: false,
  };

  function announce(message) {
    if (!live) return;
    live.textContent = '';
    live.textContent = message;
  }

  function activePlaylist() {
    if (!state.activePlaylistId) return null;
    return state.model.playlists.find((playlist) => String(playlist.id) === state.activePlaylistId) || null;
  }

  function playlistTracks(playlist) {
    if (!playlist) return [];
    const result = [];
    const seen = new Set();
    (playlist.trackIds || []).forEach((id) => {
      const key = String(id);
      if (seen.has(key)) return;
      const track = state.trackById.get(key);
      if (!track) return;
      seen.add(key);
      result.push(track);
    });
    return result;
  }

  function scopeTracks() {
    const playlist = activePlaylist();
    return playlist ? playlistTracks(playlist) : state.model.tracks.slice();
  }

  function matchesQuery(track, query) {
    if (!query) return true;
    const needle = normalizeName(query);
    if (!needle) return true;
    const haystack = normalizeName(`${track.title} ${track.artist} ${track.album} ${track.fileName || ''}`);
    return needle.split(' ').every((part) => haystack.includes(part));
  }

  function applyFilters() {
    let list = scopeTracks().filter((track) => matchesQuery(track, state.query));
    if (state.filter === 'audio') list = list.filter((track) => !track.isVideo);
    else if (state.filter === 'video') list = list.filter((track) => track.isVideo);
    return sortTracks(list, state.sort);
  }

  function navigateTo(view) {
    const navLink = doc.querySelector(`.nav-button[data-view="${view}"]`);
    if (navLink && typeof navLink.click === 'function') navLink.click();
    else if (win && win.location) win.location.hash = `#${view}`;
  }

  function isMobileLayout() {
    const width = Number(win.innerWidth);
    return Number.isFinite(width) && width > 0 ? width <= 720 : false;
  }

  function placeBrowserForLayout() {
    if (!playlistBrowser || !libraryContent || !contentHead) return;
    if (isMobileLayout()) {
      if (playlistBrowser.parentElement !== libraryContent || contentHead.nextElementSibling !== playlistBrowser) {
        contentHead.parentNode.insertBefore(playlistBrowser, contentHead.nextSibling);
      }
      return;
    }
    if (layout && playlistBrowser.parentElement !== layout) {
      layout.insertBefore(playlistBrowser, libraryContent);
    }
  }

  function setBrowserOpen(open, { restoreFocus = false } = {}) {
    const next = Boolean(open);
    state.browserOpen = next;
    if (playlistBrowser) {
      if (next) playlistBrowser.dataset.open = 'true';
      else delete playlistBrowser.dataset.open;
    }
    if (browserToggle) browserToggle.setAttribute('aria-expanded', String(next));
    if (!next && restoreFocus && isMobileLayout() && browserToggle && typeof browserToggle.focus === 'function') {
      try { browserToggle.focus(); } catch (error) { /* ignore */ }
    }
  }

  function onBrowserToggleClick() {
    if (!isMobileLayout()) return;
    placeBrowserForLayout();
    setBrowserOpen(!state.browserOpen);
  }

  function onViewportChange() {
    placeBrowserForLayout();
    if (!isMobileLayout() && state.browserOpen) setBrowserOpen(false, { restoreFocus: false });
  }

  /* ---- inline forms ------------------------------------------------------ */
  function closeMenu({ focusToggle = false } = {}) {
    const row = state.openMenuRow;
    if (!row) return;
    const toggle = row.querySelector('[data-row-menu-toggle]');
    const menu = row.querySelector('[role="menu"]');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
    if (menu) menu.hidden = true;
    state.openMenuRow = null;
    if (focusToggle && toggle && typeof toggle.focus === 'function') toggle.focus();
  }

  function setNewForm(open) {
    if (!newForm || !newToggle) return;
    newForm.hidden = !open;
    newToggle.setAttribute('aria-expanded', String(open));
    if (open) {
      if (newName) {
        newName.value = '';
        if (typeof newName.focus === 'function') newName.focus();
      }
    }
  }

  function setRenameForm(open) {
    const playlist = activePlaylist();
    if (!renameForm || !renameToggle) return;
    state.renaming = Boolean(open && playlist);
    renameForm.hidden = !state.renaming;
    renameToggle.setAttribute('aria-expanded', String(state.renaming));
    if (state.renaming) {
      if (deleteConfirm) deleteConfirm.hidden = true;
      if (deleteToggle) deleteToggle.setAttribute('aria-expanded', 'false');
      state.deleting = false;
      if (renameName) {
        renameName.value = playlist.name;
        if (typeof renameName.focus === 'function') renameName.focus();
        if (typeof renameName.select === 'function') renameName.select();
      }
    }
  }

  function setDeleteConfirm(open) {
    const playlist = activePlaylist();
    if (!deleteConfirm || !deleteToggle) return;
    state.deleting = Boolean(open && playlist);
    deleteConfirm.hidden = !state.deleting;
    deleteToggle.setAttribute('aria-expanded', String(state.deleting));
    if (state.deleting) {
      if (renameForm) renameForm.hidden = true;
      if (renameToggle) renameToggle.setAttribute('aria-expanded', 'false');
      state.renaming = false;
      if (deleteCopy) deleteCopy.textContent = `Delete "${playlist.name}"? The media files stay in your library.`;
      if (deleteCancel && typeof deleteCancel.focus === 'function') deleteCancel.focus();
    }
  }

  /* ---- rendering --------------------------------------------------------- */
  function syncPlaying() {
    if (!mediaList) return;
    mediaList.querySelectorAll('[data-library-play]').forEach((button) => {
      const active = Boolean(state.playingId) && button.dataset.libraryPlay === state.playingId;
      if (active) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
      const row = button.closest('.media-row');
      if (row) row.dataset.playing = String(active);
    });
  }

  function renderPlaylistBrowser() {
    playlistList.textContent = '';
    const total = state.model.tracks.length;
    const allItem = el(doc, 'li', 'playlist-item');
    const allButton = el(doc, 'button', 'playlist-select');
    allButton.type = 'button';
    allButton.dataset.playlistSelect = '';
    allButton.dataset.playlistId = '';
    if (!state.activePlaylistId) allButton.setAttribute('aria-current', 'true');
    allButton.setAttribute('aria-label', `All media, ${total} ${total === 1 ? 'item' : 'items'}`);
    const allMarker = el(doc, 'span', 'playlist-pin-slot');
    allMarker.setAttribute('aria-hidden', 'true');
    allButton.appendChild(allMarker);
    allButton.appendChild(el(doc, 'span', 'playlist-select-name', 'All media'));
    allButton.appendChild(el(doc, 'span', 'playlist-select-count tabular', String(total)));
    allItem.appendChild(allButton);
    playlistList.appendChild(allItem);

    const playlists = sortPlaylists(state.model.playlists);
    playlists.forEach((playlist) => {
      const count = playlistTracks(playlist).length;
      const item = el(doc, 'li', 'playlist-item');
      const button = el(doc, 'button', 'playlist-select');
      button.type = 'button';
      button.dataset.playlistSelect = '';
      button.dataset.playlistId = String(playlist.id);
      if (state.activePlaylistId === String(playlist.id)) button.setAttribute('aria-current', 'true');
      button.setAttribute(
        'aria-label',
        `${playlist.name}, ${playlistCountLabel(count)}${playlist.pinned ? ', pinned' : ''}`
      );
      const marker = el(doc, 'span', playlist.pinned ? 'playlist-pin-mark' : 'playlist-pin-slot');
      marker.setAttribute('aria-hidden', 'true');
      if (playlist.pinned) {
        marker.title = 'Pinned';
        marker.appendChild(svgIcon(doc, PIN_ICON, { className: 'playlist-pin-icon' }));
      }
      button.appendChild(marker);
      button.appendChild(el(doc, 'span', 'playlist-select-name', playlist.name));
      button.appendChild(el(doc, 'span', 'playlist-select-count tabular', String(count)));
      item.appendChild(button);
      playlistList.appendChild(item);
    });

    if (!playlists.length) {
      const hint = el(doc, 'li', 'playlist-list-hint');
      hint.appendChild(el(doc, 'p', '', 'Create a playlist to collect tracks across your library.'));
      playlistList.appendChild(hint);
    }
  }

  function renderPinned() {
    if (!pinnedList) return;
    pinnedList.textContent = '';
    const pinned = sortPlaylists(state.model.playlists).filter((playlist) => playlist.pinned);
    if (!pinned.length) {
      const item = el(doc, 'li', 'pinned-empty');
      item.appendChild(el(doc, 'p', '', 'Pin a playlist to keep it here.'));
      const link = el(doc, 'a', 'pinned-empty-action', 'Open Library');
      link.href = '#library';
      link.dataset.view = 'library';
      link.dataset.label = 'Library';
      item.appendChild(link);
      pinnedList.appendChild(item);
      return;
    }
    pinned.forEach((playlist) => {
      const item = el(doc, 'li');
      const link = el(doc, 'a', 'pinned-link');
      link.href = '#library';
      link.dataset.view = 'library';
      link.dataset.playlistId = String(playlist.id);
      link.dataset.label = playlist.name;
      if (state.activePlaylistId === String(playlist.id)) link.setAttribute('aria-current', 'page');
      const mark = el(doc, 'span', 'pinned-mark');
      mark.setAttribute('aria-hidden', 'true');
      mark.appendChild(svgIcon(doc, PIN_ICON));
      link.appendChild(mark);
      link.appendChild(el(doc, 'span', 'pinned-name', playlist.name));
      item.appendChild(link);
      pinnedList.appendChild(item);
    });
  }

  function renderScopeHeader(scope) {
    const playlist = activePlaylist();
    const scopeName = playlist ? playlist.name : 'All media';
    if (scopeTitle) scopeTitle.textContent = scopeName;
    if (browserScope) browserScope.textContent = scopeName;
    if (scopeMeta) scopeMeta.textContent = mediaSummary(scope);
    if (currentActions) currentActions.hidden = !playlist;
    if (renameToggle) renameToggle.disabled = !playlist;
    if (playlistPlay) playlistPlay.disabled = !playlist || scope.length === 0;
    if (pinToggle) {
      pinToggle.setAttribute('aria-pressed', String(Boolean(playlist && playlist.pinned)));
      const pinLabel = playlist && playlist.pinned ? 'Unpin' : 'Pin';
      pinToggle.textContent = pinLabel;
      pinToggle.setAttribute('aria-label', playlist ? `${pinLabel} playlist ${playlist.name}` : 'Pin playlist');
    }
    if (renameToggle) renameToggle.setAttribute('aria-label', playlist ? `Rename playlist ${playlist.name}` : 'Rename playlist');
    if (deleteToggle) deleteToggle.setAttribute('aria-label', playlist ? `Delete playlist ${playlist.name}` : 'Delete playlist');
    if (playlistDetailsToggle) {
      playlistDetailsToggle.disabled = !playlist;
      playlistDetailsToggle.setAttribute('aria-label', playlist ? `Details for ${playlist.name}` : 'Playlist details');
    }
  }

  function createRow(track, { mixed = false } = {}) {
    const key = String(track.id);
    const playlists = sortPlaylists(state.model.playlists);
    const item = el(doc, 'li', 'media-row');
    item.dataset.trackId = key;
    item.dataset.mediaType = track.isVideo ? 'video' : 'audio';
    item.dataset.playing = String(state.playingId === key);

    const main = el(doc, 'button', 'media-row-main');
    main.type = 'button';
    main.dataset.libraryPlay = key;
    main.setAttribute('aria-label', `${track.isVideo ? 'Play video' : 'Play audio'} ${track.title} by ${track.artist}`);
    if (state.playingId === key) main.setAttribute('aria-current', 'true');

    const art = el(doc, 'span', 'artwork-frame media-row-art');
    populateArtwork(art, track.title, track.artwork, {
      kind: track.isVideo ? 'video' : 'audio',
      glyph: createPlayGlyph(doc, { kind: track.isVideo ? 'video' : 'audio' }),
    });
    if (track.isVideo) {
      const ratio = el(doc, 'span', 'media-thumb-ratio');
      ratio.setAttribute('aria-hidden', 'true');
      art.appendChild(ratio);
    }
    main.appendChild(art);

    const body = el(doc, 'span', 'media-row-body');
    const title = el(doc, 'span', 'media-row-title', track.title);
    title.title = track.title;
    const subtitleBits = [track.artist, track.album].filter(Boolean);
    if (track.fileName && !track.album) subtitleBits.push(track.fileName);
    const subtitle = el(doc, 'span', 'media-row-sub', subtitleBits.join(' \u00b7 '));
    body.appendChild(title);
    body.appendChild(subtitle);
    main.appendChild(body);

    const meta = el(doc, 'span', 'media-row-meta');
    const kind = el(
      doc,
      'span',
      mixed ? 'media-type-badge' : 'media-type-badge visually-hidden',
      track.isVideo ? 'Video' : 'Audio'
    );
    meta.appendChild(kind);
    meta.appendChild(el(doc, 'span', 'media-row-duration tabular', formatDuration(track.duration)));
    main.appendChild(meta);

    item.appendChild(main);

    const actions = el(doc, 'div', 'media-row-actions');
    const menuId = `media-row-menu-${key.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
    const toggle = el(doc, 'button', 'icon-button round-button media-row-menu-toggle');
    toggle.type = 'button';
    toggle.dataset.rowMenuToggle = '';
    toggle.setAttribute('aria-haspopup', 'menu');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', menuId);
    toggle.setAttribute('aria-label', `More actions for ${track.title}`);
    toggle.title = 'More actions';
    toggle.appendChild(svgIcon(doc, DOTS_ICON, { className: 'media-row-dots' }));
    actions.appendChild(toggle);

    const menu = el(doc, 'div', 'media-row-menu');
    menu.id = menuId;
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', `Actions for ${track.title}`);
    menu.hidden = true;

    const detailsItem = el(doc, 'button', 'media-row-menu-item');
    detailsItem.type = 'button';
    detailsItem.setAttribute('role', 'menuitem');
    detailsItem.dataset.rowAction = 'details';
    detailsItem.dataset.trackId = key;
    detailsItem.appendChild(el(doc, 'span', 'media-row-menu-label', 'Details'));
    menu.appendChild(detailsItem);

    if (!playlists.length) {
      const note = el(doc, 'p', 'media-row-menu-empty', 'No playlists yet.');
      menu.appendChild(note);
      const create = el(doc, 'button', 'media-row-menu-item', 'New playlist');
      create.type = 'button';
      create.setAttribute('role', 'menuitem');
      create.dataset.rowAction = 'new-playlist';
      menu.appendChild(create);
    } else {
      playlists.forEach((playlist) => {
        const member = (playlist.trackIds || []).map(String).includes(key);
        const button = el(doc, 'button', 'media-row-menu-item');
        button.type = 'button';
        button.setAttribute('role', 'menuitem');
        button.dataset.rowAction = member ? 'remove' : 'add';
        button.dataset.playlistId = String(playlist.id);
        button.dataset.trackId = key;
        if (member) button.dataset.member = 'true';
        const check = el(doc, 'span', 'media-row-menu-check');
        check.setAttribute('aria-hidden', 'true');
        check.appendChild(svgIcon(doc, CHECK_ICON, { className: 'media-row-check-icon' }));
        if (!member) check.hidden = true;
        button.appendChild(check);
        button.appendChild(el(doc, 'span', 'media-row-menu-label', `${member ? 'Remove from' : 'Add to'} ${playlist.name}`));
        menu.appendChild(button);
      });
    }

    actions.appendChild(menu);
    item.appendChild(actions);
    return item;
  }

  function renderList(scope) {
    mediaList.textContent = '';
    const playlist = activePlaylist();
    const visible = applyFilters();
    state.visible = visible;

    renderScopeHeader(scope);
    const hasScope = scope.length > 0;
    const showEmptyPlaylist = Boolean(playlist) && !hasScope;
    const showNoResults = hasScope && visible.length === 0;
    if (emptyPlaylist) emptyPlaylist.hidden = !showEmptyPlaylist;
    if (noResults) noResults.hidden = !showNoResults;
    mediaList.hidden = visible.length === 0;

    const mixed = visible.some((track) => !track.isVideo) && visible.some((track) => track.isVideo);
    visible.forEach((track) => {
      mediaList.appendChild(createRow(track, { mixed }));
    });
    syncPlaying();
  }

  function render() {
    if (panel && typeof panel.setAttribute === 'function') panel.setAttribute('aria-busy', 'false');
    placeBrowserForLayout();
    const hasTracks = state.model.tracks.length > 0;
    panel.dataset.composition = hasTracks ? 'tool' : 'empty';
    layout.hidden = !hasTracks;
    emptyLibrary.hidden = hasTracks;
    renderPinned();
    if (!hasTracks) {
      state.visible = [];
      return;
    }
    renderPlaylistBrowser();
    const playlist = activePlaylist();
    if (!playlist && state.activePlaylistId) {
      state.activePlaylistId = '';
      if (state.renaming || state.deleting) {
        state.renaming = false;
        state.deleting = false;
        if (renameForm) renameForm.hidden = true;
        if (deleteConfirm) deleteConfirm.hidden = true;
        if (renameToggle) renameToggle.setAttribute('aria-expanded', 'false');
        if (deleteToggle) deleteToggle.setAttribute('aria-expanded', 'false');
      }
    }
    renderList(scopeTracks());
  }

  async function load() {
    if (state.destroyed) return null;
    const requestId = ++state.requestId;
    state.loading = true;
    if (panel && typeof panel.setAttribute === 'function') panel.setAttribute('aria-busy', 'true');
    let snapshot = null;
    try {
      snapshot = await readSnapshot();
    } catch (error) {
      snapshot = null;
    }
    if (state.destroyed || requestId !== state.requestId) return null;
    state.loading = false;
    const model = buildLibraryModel(snapshot || {});
    state.model = model;
    state.trackById = new Map(model.tracks.map((track) => [String(track.id), track]));
    if (state.pendingPlaylistId) {
      const exists = model.playlists.some((playlist) => String(playlist.id) === state.pendingPlaylistId);
      if (exists) state.activePlaylistId = state.pendingPlaylistId;
      state.pendingPlaylistId = '';
    }
    if (state.activePlaylistId && !model.playlists.some((playlist) => String(playlist.id) === state.activePlaylistId)) {
      state.activePlaylistId = '';
    }
    render();
    return snapshot;
  }

  /* ---- actions ----------------------------------------------------------- */
  function selectPlaylist(playlistId, { announceSelection = false } = {}) {
    const key = String(playlistId || '');
    const exists = !key || state.model.playlists.some((playlist) => String(playlist.id) === key);
    if (!exists) return;
    if (state.activePlaylistId === key) {
      if (announceSelection) closeMenu();
      return;
    }
    state.activePlaylistId = key;
    closeMenu();
    if (state.renaming || state.deleting) {
      state.renaming = false;
      state.deleting = false;
      if (renameForm) renameForm.hidden = true;
      if (deleteConfirm) deleteConfirm.hidden = true;
      if (renameToggle) renameToggle.setAttribute('aria-expanded', 'false');
      if (deleteToggle) deleteToggle.setAttribute('aria-expanded', 'false');
    }
    renderPlaylistBrowser();
    renderPinned();
    renderList(scopeTracks());
    if (state.browserOpen) setBrowserOpen(false, { restoreFocus: false });
    const playlist = activePlaylist();
    if (announceSelection || playlist) announce(playlist ? `Opened ${playlist.name}` : 'Showing all media');
  }

  function playQueue(queue, startId, source) {
    const tracks = (queue || []).filter((track) => track && !track.isVideo);
    if (!tracks.length) return false;
    let startIndex = tracks.findIndex((track) => String(track.id) === String(startId));
    if (startIndex < 0) startIndex = 0;
    const playerTracks = tracks.map((track) => toPlayerTrack(track, state.model.filesMap, urlCache)).filter(Boolean);
    if (!playerTracks.length) return false;
    const start = tracks[startIndex];
    state.playingId = String(start.id);
    syncPlaying();
    fireEvent(win, doc, LIBRARY_PLAY_EVENT, {
      tracks: playerTracks,
      startIndex,
      autoplay: true,
      source,
    });
    announce(`Playing ${start.title} by ${start.artist}`);
    return true;
  }

  function playTrack(track) {
    if (!track) return;
    if (track.isVideo) {
      state.playingId = String(track.id);
      syncPlaying();
      fireEvent(win, doc, OPEN_VIDEO_EVENT, { trackId: String(track.id), source: 'library' });
      announce(`Opening ${track.title} in Watch`);
      navigateTo('watch');
      return;
    }
    const scopeAudio = scopeTracks().filter((item) => !item.isVideo);
    const visibleAudio = state.visible.filter((item) => !item.isVideo);
    const queue = visibleAudio.some((item) => String(item.id) === String(track.id)) ? visibleAudio : scopeAudio;
    playQueue(queue.length ? queue : [track], track.id, 'library');
  }

  function playAll() {
    const playlist = activePlaylist();
    const scope = scopeTracks();
    if (!scope.length) {
      announce('Nothing to play');
      return;
    }
    const audio = scope.filter((track) => !track.isVideo);
    if (audio.length) {
      playQueue(audio, audio[0].id, playlist ? 'library-playlist' : 'library');
      return;
    }
    playTrack(scope[0]);
  }

  async function handleImport() {
    if (state.importing || !fileInput) return;
    const files = Array.from(fileInput.files || []);
    if (!files.length) return;
    state.importing = true;
    if (importButton) importButton.disabled = true;
    if (emptyImport) emptyImport.disabled = true;
    if (panel && typeof panel.setAttribute === 'function') panel.setAttribute('aria-busy', 'true');
    announce('Importing media.');
    let result = { tracks: [], skipped: 0 };
    try {
      result = await store.importFiles(files);
    } catch (error) {
      result = { tracks: [], skipped: files.length };
    }
    state.importing = false;
    if (importButton) importButton.disabled = false;
    if (emptyImport) emptyImport.disabled = false;
    try { fileInput.value = ''; } catch (error) { /* ignore */ }
    if (state.destroyed) return;
    await load();
    const imported = Array.isArray(result.tracks) ? result.tracks.length : 0;
    const skipped = Number(result.skipped) || 0;
    if (imported > 0) {
      announce(`Imported ${imported} ${imported === 1 ? 'file' : 'files'}${skipped ? `, skipped ${skipped}` : ''}.`);
    } else if (skipped > 0) {
      announce('No supported audio or video files were imported.');
    } else {
      announce('Nothing to import.');
    }
  }

  async function submitNewPlaylist() {
    if (state.creating) return;
    const name = String(newName ? newName.value : '').replace(/\s+/g, ' ').trim();
    if (!name) {
      announce('Enter a playlist name.');
      if (newName && typeof newName.focus === 'function') newName.focus();
      return;
    }
    state.creating = true;
    let playlist = null;
    try {
      playlist = await store.createPlaylist(name);
    } catch (error) {
      playlist = null;
    }
    state.creating = false;
    if (state.destroyed) return;
    if (!playlist) {
      announce('Could not create playlist.');
      return;
    }
    state.activePlaylistId = String(playlist.id);
    setNewForm(false);
    await load();
    announce(`Created playlist ${playlist.name}.`);
    if (scopeTitle && typeof scopeTitle.focus === 'function') {
      try { scopeTitle.focus(); } catch (error) { /* ignore */ }
    }
  }

  async function submitRename() {
    const playlist = activePlaylist();
    if (!playlist) return;
    const name = String(renameName ? renameName.value : '').replace(/\s+/g, ' ').trim();
    if (!name) {
      announce('Enter a playlist name.');
      if (renameName && typeof renameName.focus === 'function') renameName.focus();
      return;
    }
    let updated = null;
    try {
      updated = await store.renamePlaylist(playlist.id, name);
    } catch (error) {
      updated = null;
    }
    if (state.destroyed) return;
    if (!updated) {
      announce('Could not rename playlist.');
      return;
    }
    setRenameForm(false);
    await load();
    announce(`Renamed playlist to ${updated.name}.`);
    if (renameToggle && typeof renameToggle.focus === 'function') renameToggle.focus();
  }

  async function confirmDeletePlaylist() {
    const playlist = activePlaylist();
    if (!playlist) return;
    const name = playlist.name;
    let deleted = false;
    try {
      deleted = await store.deletePlaylist(playlist.id);
    } catch (error) {
      deleted = false;
    }
    if (state.destroyed) return;
    if (!deleted) {
      announce('Could not delete playlist.');
      return;
    }
    state.activePlaylistId = '';
    state.renaming = false;
    state.deleting = false;
    if (renameForm) renameForm.hidden = true;
    if (deleteConfirm) deleteConfirm.hidden = true;
    if (renameToggle) renameToggle.setAttribute('aria-expanded', 'false');
    if (deleteToggle) deleteToggle.setAttribute('aria-expanded', 'false');
    await load();
    announce(`Deleted playlist ${name}.`);
    if (newToggle && typeof newToggle.focus === 'function') newToggle.focus();
  }

  /* ---- event handlers ---------------------------------------------------- */
  function closeRowMenuFromEvent(event) {
    if (!state.openMenuRow) return;
    const target = event && event.target;
    if (target && state.openMenuRow.contains(target)) return;
    closeMenu();
  }

  function onPanelClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;

    const detailsToggle = target.closest('#playlist-details-toggle');
    if (detailsToggle && currentActions && currentActions.contains(detailsToggle)) {
      const playlist = activePlaylist();
      if (!playlist) return;
      fireEvent(win, doc, 'puffin:playlist-dialog', { playlistId: String(playlist.id), opener: detailsToggle });
      return;
    }

    const selectButton = target.closest('[data-playlist-select]');
    if (selectButton && playlistList.contains(selectButton)) {
      const wasBrowserOpen = state.browserOpen;
      selectPlaylist(selectButton.dataset.playlistId || '', { announceSelection: true });
      if (wasBrowserOpen) setBrowserOpen(false, { restoreFocus: true });
      return;
    }

    const menuToggle = target.closest('[data-row-menu-toggle]');
    if (menuToggle && mediaList.contains(menuToggle)) {
      const row = menuToggle.closest('.media-row-actions');
      const menu = row ? row.querySelector('[role="menu"]') : null;
      if (!row || !menu) return;
      const wasOpen = state.openMenuRow === row;
      closeMenu();
      if (!wasOpen) {
        state.openMenuRow = row;
        menuToggle.setAttribute('aria-expanded', 'true');
        menu.hidden = false;
        const first = menu.querySelector('.media-row-menu-item');
        if (first && typeof first.focus === 'function') first.focus();
      }
      return;
    }

    const menuItem = target.closest('[data-row-action]');
    if (menuItem && mediaList.contains(menuItem)) {
      const action = menuItem.dataset.rowAction;
      if (action === 'new-playlist') {
        closeMenu();
        setNewForm(true);
        return;
      }
      if (action === 'details') {
        const detailTrack = state.trackById.get(String(menuItem.dataset.trackId));
        const rowActions = menuItem.closest('.media-row-actions');
        const opener = (rowActions && rowActions.querySelector('[data-row-menu-toggle]')) || menuItem;
        closeMenu();
        if (!detailTrack) return;
        fireEvent(win, doc, 'puffin:media-details', { track: detailTrack, opener });
        return;
      }
      const playlistId = menuItem.dataset.playlistId;
      const trackId = menuItem.dataset.trackId;
      const playlist = state.model.playlists.find((item) => String(item.id) === String(playlistId));
      const track = state.trackById.get(String(trackId));
      if (!playlistId || !playlist || !track) return;
      closeMenu();
      const done = action === 'remove'
        ? store.removeFromPlaylist(playlistId, trackId)
        : store.addToPlaylist(playlistId, trackId);
      Promise.resolve(done).catch(() => null).then(() => {
        if (state.destroyed) return;
        load().then(() => {
          announce(action === 'remove'
            ? `Removed ${track.title} from ${playlist.name}.`
            : `Added ${track.title} to ${playlist.name}.`);
        });
      });
      return;
    }

    const playButton = target.closest('[data-library-play]');
    if (playButton && mediaList.contains(playButton)) {
      const track = state.trackById.get(String(playButton.dataset.libraryPlay));
      if (track) playTrack(track);
    }
  }

  function onPinnedClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function' || !pinnedList) return;
    const link = target.closest('.pinned-link[data-playlist-id]');
    if (!link || !pinnedList.contains(link)) return;
    const id = link.dataset.playlistId || '';
    if (id) selectPlaylist(id);
  }

  function onInputChange() {
    state.query = searchInput ? searchInput.value : '';
    state.filter = filterSelect ? filterSelect.value : 'all';
    state.sort = sortSelect ? sortSelect.value : 'added';
    if (!state.model.tracks.length) return;
    closeMenu();
    renderList(scopeTracks());
  }

  function onClearSearch() {
    state.query = '';
    state.filter = 'all';
    if (searchInput) searchInput.value = '';
    if (filterSelect) filterSelect.value = 'all';
    if (!state.model.tracks.length) return;
    renderList(scopeTracks());
    if (searchInput && typeof searchInput.focus === 'function') searchInput.focus();
    announce('Search cleared');
  }

  function onTabChanged(event) {
    const detail = event && event.detail ? event.detail : {};
    const view = detail.view || detail.tab;
    if (view !== 'library') return;
    closeMenu();
    load();
  }

  function onLibraryChanged() {
    load();
  }

  function onPlay(event) {
    const detail = event && event.detail ? event.detail : {};
    const tracks = Array.isArray(detail.tracks) ? detail.tracks : [];
    const startIndex = Number(detail.startIndex) || 0;
    const current = tracks[startIndex];
    if (!current) return;
    state.playingId = String(current.id || '');
    syncPlaying();
  }

  function onSearch(event) {
    const detail = event && event.detail ? event.detail : {};
    const query = String(detail.query || '').trim();
    state.activePlaylistId = '';
    state.pendingPlaylistId = '';
    state.query = query;
    state.filter = 'all';
    if (searchInput) searchInput.value = query;
    if (filterSelect) filterSelect.value = 'all';
    state.renaming = false;
    state.deleting = false;
    if (renameForm) renameForm.hidden = true;
    if (deleteConfirm) deleteConfirm.hidden = true;
    if (renameToggle) renameToggle.setAttribute('aria-expanded', 'false');
    if (deleteToggle) deleteToggle.setAttribute('aria-expanded', 'false');
    if (!state.model.tracks.length) {
      load();
      if (query) announce(`Searching library for ${query}`);
      return;
    }
    renderPlaylistBrowser();
    renderPinned();
    renderList(scopeTracks());
    if (query) announce(`Searching library for ${query}`);
    if (searchInput && typeof searchInput.focus === 'function' && !layout.hidden) {
      try { searchInput.focus(); } catch (error) { /* ignore */ }
    }
  }

  function onOpenPlaylist(event) {
    const detail = event && event.detail ? event.detail : {};
    const id = String(detail.playlistId || '');
    if (!id) return;
    const exists = state.model.playlists.some((playlist) => String(playlist.id) === id);
    if (exists) selectPlaylist(id);
    else state.pendingPlaylistId = id;
  }

  function onDocumentKeydown(event) {
    if (event.key !== 'Escape') return;
    if (state.openMenuRow) {
      event.preventDefault();
      closeMenu({ focusToggle: true });
      return;
    }
    if (state.deleting) {
      event.preventDefault();
      setDeleteConfirm(false);
      if (deleteToggle && typeof deleteToggle.focus === 'function') deleteToggle.focus();
      return;
    }
    if (state.renaming) {
      event.preventDefault();
      setRenameForm(false);
      if (renameToggle && typeof renameToggle.focus === 'function') renameToggle.focus();
      return;
    }
    if (newForm && !newForm.hidden) {
      event.preventDefault();
      setNewForm(false);
      if (newToggle && typeof newToggle.focus === 'function') newToggle.focus();
      return;
    }
    if (state.browserOpen) {
      event.preventDefault();
      setBrowserOpen(false, { restoreFocus: true });
    }
  }

  function onNewSubmit(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    submitNewPlaylist();
  }

  function onRenameSubmit(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    submitRename();
  }

  function onNewToggleClick() {
    setNewForm(Boolean(newForm && newForm.hidden));
  }

  function onNewCancelClick() {
    setNewForm(false);
    if (newToggle && typeof newToggle.focus === 'function') newToggle.focus();
  }

  function onRenameToggleClick() {
    if (!activePlaylist()) return;
    setRenameForm(!state.renaming);
    if (!state.renaming && renameToggle && typeof renameToggle.focus === 'function') renameToggle.focus();
  }

  function onRenameCancelClick() {
    setRenameForm(false);
    if (renameToggle && typeof renameToggle.focus === 'function') renameToggle.focus();
  }

  function onPinToggleClick() {
    const playlist = activePlaylist();
    if (!playlist) return;
    const next = !playlist.pinned;
    Promise.resolve(store.setPinned(playlist.id, next)).catch(() => null).then(() => {
      if (state.destroyed) return;
      return load().then(() => {
        announce(next ? `Pinned ${playlist.name}.` : `Unpinned ${playlist.name}.`);
      });
    });
  }

  function onDeleteToggleClick() {
    if (!activePlaylist()) return;
    setDeleteConfirm(!state.deleting);
    if (!state.deleting && deleteToggle && typeof deleteToggle.focus === 'function') deleteToggle.focus();
  }

  function onDeleteConfirmClick() {
    confirmDeletePlaylist();
  }

  function onDeleteCancelClick() {
    setDeleteConfirm(false);
    if (deleteToggle && typeof deleteToggle.focus === 'function') deleteToggle.focus();
  }

  function onEmptyPlaylistAction() {
    selectPlaylist('', { announceSelection: true });
  }

  function triggerImport() {
    if (!fileInput || state.importing) return;
    if (typeof fileInput.click === 'function') fileInput.click();
  }

  function onFileChange() {
    handleImport();
  }

  function onDocumentClick(event) {
    closeRowMenuFromEvent(event);
  }

  /* ---- wiring ------------------------------------------------------------ */
  panel.addEventListener('click', onPanelClick);
  if (pinnedList) pinnedList.addEventListener('click', onPinnedClick);
  if (browserToggle) browserToggle.addEventListener('click', onBrowserToggleClick);
  if (win && typeof win.addEventListener === 'function') win.addEventListener('resize', onViewportChange);
  if (newToggle) newToggle.addEventListener('click', onNewToggleClick);
  if (newForm) newForm.addEventListener('submit', onNewSubmit);
  if (newCancel) newCancel.addEventListener('click', onNewCancelClick);
  if (renameToggle) renameToggle.addEventListener('click', onRenameToggleClick);
  if (renameForm) renameForm.addEventListener('submit', onRenameSubmit);
  if (renameCancel) renameCancel.addEventListener('click', onRenameCancelClick);
  if (pinToggle) pinToggle.addEventListener('click', onPinToggleClick);
  if (deleteToggle) deleteToggle.addEventListener('click', onDeleteToggleClick);
  if (deleteConfirmButton) deleteConfirmButton.addEventListener('click', onDeleteConfirmClick);
  if (deleteCancel) deleteCancel.addEventListener('click', onDeleteCancelClick);
  if (playlistPlay) playlistPlay.addEventListener('click', playAll);
  if (importButton) importButton.addEventListener('click', triggerImport);
  if (emptyImport) emptyImport.addEventListener('click', triggerImport);
  if (fileInput) fileInput.addEventListener('change', onFileChange);
  if (searchInput) searchInput.addEventListener('input', onInputChange);
  if (filterSelect) filterSelect.addEventListener('change', onInputChange);
  if (sortSelect) sortSelect.addEventListener('change', onInputChange);
  if (clearSearch) clearSearch.addEventListener('click', onClearSearch);
  if (emptyPlaylistAction) emptyPlaylistAction.addEventListener('click', onEmptyPlaylistAction);
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener('click', onDocumentClick);
    doc.addEventListener('keydown', onDocumentKeydown);
    doc.addEventListener(TAB_CHANGE_EVENT, onTabChanged);
    doc.addEventListener(LIBRARY_CHANGED_EVENT, onLibraryChanged);
    doc.addEventListener(LIBRARY_PLAY_EVENT, onPlay);
    doc.addEventListener(SEARCH_EVENT, onSearch);
    doc.addEventListener(OPEN_PLAYLIST_EVENT, onOpenPlaylist);
  }

  placeBrowserForLayout();
  load();

  return {
    refresh: () => load(),
    getVisible: () => state.visible.slice(),
    getActivePlaylistId: () => state.activePlaylistId,
    selectPlaylist: (playlistId) => selectPlaylist(playlistId),
    importFiles: () => handleImport(),
    playTrack: (trackId) => {
      const track = state.trackById.get(String(trackId));
      if (track) playTrack(track);
    },
    destroy() {
      if (state.destroyed) return;
      state.destroyed = true;
      state.requestId += 1;
      state.openMenuRow = null;
      panel.removeEventListener('click', onPanelClick);
      if (pinnedList) pinnedList.removeEventListener('click', onPinnedClick);
      if (browserToggle) browserToggle.removeEventListener('click', onBrowserToggleClick);
      if (win && typeof win.removeEventListener === 'function') win.removeEventListener('resize', onViewportChange);
      if (newToggle) newToggle.removeEventListener('click', onNewToggleClick);
      if (newForm) newForm.removeEventListener('submit', onNewSubmit);
      if (newCancel) newCancel.removeEventListener('click', onNewCancelClick);
      if (renameToggle) renameToggle.removeEventListener('click', onRenameToggleClick);
      if (renameForm) renameForm.removeEventListener('submit', onRenameSubmit);
      if (renameCancel) renameCancel.removeEventListener('click', onRenameCancelClick);
      if (pinToggle) pinToggle.removeEventListener('click', onPinToggleClick);
      if (deleteToggle) deleteToggle.removeEventListener('click', onDeleteToggleClick);
      if (deleteConfirmButton) deleteConfirmButton.removeEventListener('click', onDeleteConfirmClick);
      if (deleteCancel) deleteCancel.removeEventListener('click', onDeleteCancelClick);
      if (playlistPlay) playlistPlay.removeEventListener('click', playAll);
      if (importButton) importButton.removeEventListener('click', triggerImport);
      if (emptyImport) emptyImport.removeEventListener('click', triggerImport);
      if (fileInput) fileInput.removeEventListener('change', onFileChange);
      if (searchInput) searchInput.removeEventListener('input', onInputChange);
      if (filterSelect) filterSelect.removeEventListener('change', onInputChange);
      if (sortSelect) sortSelect.removeEventListener('change', onInputChange);
      if (clearSearch) clearSearch.removeEventListener('click', onClearSearch);
      if (emptyPlaylistAction) emptyPlaylistAction.removeEventListener('click', onEmptyPlaylistAction);
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('click', onDocumentClick);
        doc.removeEventListener('keydown', onDocumentKeydown);
        doc.removeEventListener(TAB_CHANGE_EVENT, onTabChanged);
        doc.removeEventListener(LIBRARY_CHANGED_EVENT, onLibraryChanged);
        doc.removeEventListener(LIBRARY_PLAY_EVENT, onPlay);
        doc.removeEventListener(SEARCH_EVENT, onSearch);
        doc.removeEventListener(OPEN_PLAYLIST_EVENT, onOpenPlaylist);
      }
      urlCache.revokeAll();
    },
  };
}
