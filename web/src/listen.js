/* Puffin Phase 4 — Listen view. Audio-only 1:1 grid, featured hero,
 * recently played carousel, and searchable/filterable library. */

import { attachCarousel } from './carousel.js';
import {
  buildRecentlyPlayed,
  normalizeName,
} from './library-data.js';
import { buildLibraryModel, createLibraryStore } from './library-store.js';
import {
  el,
  populateArtwork,
  createMediaCard,
  toPlayerTrack,
  formatDuration,
  createUrlCache,
  fireEvent,
  playlistCountLabel,
} from './media-ui.js';

export const LISTEN_PLAY_EVENT = 'puffin:play';
export const TAB_CHANGE_EVENT = 'puffin:tab-changed';
export const LIBRARY_CHANGED_EVENT = 'puffin:library-changed';

function sortTracks(tracks, sort) {
  const list = tracks.slice();
  if (sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  else if (sort === 'artist') list.sort((a, b) => a.artist.localeCompare(b.artist, undefined, { sensitivity: 'base' }) || a.title.localeCompare(b.title));
  else if (sort === 'duration') list.sort((a, b) => (b.duration || 0) - (a.duration || 0));
  else list.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0) || a.title.localeCompare(b.title));
  return list;
}

export function initListen(doc = document, win = window, options = {}) {
  const panel = doc.getElementById('listen-panel');
  if (!panel) return null;

  const content = doc.getElementById('listen-content');
  const empty = doc.getElementById('listen-empty');
  const featuredSection = doc.getElementById('listen-featured-section');
  const featuredRoot = doc.getElementById('listen-featured');
  const recentSection = doc.getElementById('listen-recent-section');
  const recentList = doc.getElementById('listen-recent-list');
  const grid = doc.getElementById('listen-grid');
  const countEl = doc.getElementById('listen-count');
  const noResults = doc.getElementById('listen-no-results');
  const searchInput = doc.getElementById('listen-search');
  const filterSelect = doc.getElementById('listen-filter');
  const sortSelect = doc.getElementById('listen-sort');
  const clearSearch = doc.getElementById('listen-clear-search');
  const live = doc.getElementById('listen-live');
  if (!content || !empty || !grid) return null;

  const store = options.store || createLibraryStore(win);
  const readSnapshot = typeof options.readSnapshot === 'function'
    ? options.readSnapshot
    : () => store.readSnapshot();
  const urlCache = createUrlCache(win);

  const state = {
    model: buildLibraryModel({}),
    trackById: new Map(),
    recent: [],
    featured: null,
    visible: [],
    query: '',
    filter: 'all',
    sort: 'added',
    currentTrackId: '',
    requestId: 0,
    loading: false,
    destroyed: false,
  };

  const recentCarousel = recentList && typeof attachCarousel === 'function'
    ? attachCarousel(recentList, win, {
      prev: doc.getElementById('listen-recent-left'),
      next: doc.getElementById('listen-recent-right'),
    })
    : null;

  function announce(message) {
    if (!live) return;
    live.textContent = '';
    live.textContent = message;
  }

  function matchesQuery(track, query) {
    if (!query) return true;
    const needle = normalizeName(query);
    if (!needle) return true;
    const haystack = normalizeName(`${track.title} ${track.artist} ${track.album}`);
    return needle.split(' ').every((part) => haystack.includes(part));
  }

  function applyFilters() {
    const audio = state.model.audio;
    let list = audio.filter((track) => matchesQuery(track, state.query));
    if (state.filter === 'played') list = list.filter((track) => track.lastPlayedAt > 0);
    else if (state.filter === 'unplayed') list = list.filter((track) => !(track.lastPlayedAt > 0));
    return sortTracks(list, state.sort);
  }

  function syncPlaying() {
    [grid, recentList].forEach((root) => {
      if (!root) return;
      root.querySelectorAll('[data-track-id]').forEach((button) => {
        const active = Boolean(state.currentTrackId) && button.dataset.trackId === state.currentTrackId;
        if (active) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
        const card = button.closest('.media-card');
        if (card) card.dataset.playing = String(active);
      });
    });
  }

  function renderFeatured(track) {
    if (!featuredRoot || !featuredSection) return;
    featuredRoot.textContent = '';
    if (!track) {
      featuredSection.hidden = true;
      return;
    }
    featuredSection.hidden = false;
    const article = el(doc, 'article', 'media-hero media-hero-audio');
    const art = el(doc, 'div', 'artwork-frame media-hero-art');
    populateArtwork(art, track.title, track.artwork, { kind: 'audio' });
    const body = el(doc, 'div', 'media-hero-body');
    const title = el(doc, 'h2', 'media-hero-title', track.title);
    title.title = track.title;
    const artist = el(doc, 'p', 'media-hero-artist', track.artist);
    const metaBits = [track.album, formatDuration(track.duration)].filter(Boolean);
    const meta = el(doc, 'p', 'media-hero-meta type-secondary tabular', metaBits.join(' \u00b7 '));
    const actions = el(doc, 'div', 'media-hero-actions');
    const play = el(doc, 'button', 'primary-button media-hero-play', 'Play');
    play.type = 'button';
    play.dataset.listenFeaturedPlay = track.id;
    play.setAttribute('aria-label', `Play ${track.title} by ${track.artist}`);
    actions.appendChild(play);
    body.appendChild(title);
    body.appendChild(artist);
    if (metaBits.length) body.appendChild(meta);
    body.appendChild(actions);
    article.appendChild(art);
    article.appendChild(body);
    featuredRoot.appendChild(article);
  }

  function renderRecent(recent) {
    if (!recentList || !recentSection) return;
    recentList.textContent = '';
    if (!recent.length) {
      recentSection.hidden = true;
      return;
    }
    recentSection.hidden = false;
    recent.forEach((track) => {
      const card = createMediaCard(doc, {
        mediaType: 'audio',
        title: track.title,
        meta: track.artist,
        artwork: track.artwork,
        ariaLabel: `Play ${track.title} by ${track.artist}`,
        triggerData: { listenQueue: 'recent', trackId: track.id },
        carousel: true,
      });
      recentList.appendChild(card);
    });
    if (recentCarousel && typeof recentCarousel.update === 'function') recentCarousel.update();
  }

  function renderGrid(tracks) {
    grid.textContent = '';
    const audioTotal = state.model.audio.length;
    if (countEl) {
      const shown = tracks.length;
      countEl.textContent = shown === audioTotal
        ? playlistCountLabel(audioTotal)
        : `${shown} of ${audioTotal} tracks`;
    }
    tracks.forEach((track) => {
      const card = createMediaCard(doc, {
        mediaType: 'audio',
        title: track.title,
        meta: track.artist,
        secondary: track.album || formatDuration(track.duration),
        artwork: track.artwork,
        ariaLabel: `Play ${track.title} by ${track.artist}`,
        triggerData: { listenQueue: 'grid', trackId: track.id },
      });
      grid.appendChild(card);
    });
    grid.hidden = tracks.length === 0;
    if (noResults) noResults.hidden = !(audioTotal > 0 && tracks.length === 0);
    syncPlaying();
  }

  function render() {
    const hasAudio = state.model.audio.length > 0;
    if (panel && typeof panel.setAttribute === 'function') panel.setAttribute('aria-busy', 'false');
    panel.dataset.composition = hasAudio ? 'media' : 'empty';
    empty.hidden = hasAudio;
    content.hidden = !hasAudio;
    if (!hasAudio) return;

    const recentTracks = state.recent.map((item) => state.trackById.get(String(item.id))).filter(Boolean);
    renderFeatured(state.featured);
    renderRecent(recentTracks);
    state.visible = applyFilters();
    renderGrid(state.visible);
  }

  async function load() {
    if (state.destroyed) return null;
    const requestId = ++state.requestId;
    state.loading = true;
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
    const recent = buildRecentlyPlayed(snapshot || {}, 12)
      .map((item) => state.trackById.get(String(item.id)))
      .filter((track) => track && !track.isVideo);
    state.recent = recent;
    const byRecent = model.audio.slice().sort((a, b) => (b.lastPlayedAt || 0) - (a.lastPlayedAt || 0));
    state.featured = byRecent.find((track) => track.lastPlayedAt > 0) || sortTracks(model.audio, 'added')[0] || null;
    render();
    return snapshot;
  }

  function playQueue(queue, startId, source) {
    const tracks = (queue || []).filter(Boolean);
    if (!tracks.length) return;
    let startIndex = tracks.findIndex((track) => String(track.id) === String(startId));
    if (startIndex < 0) startIndex = 0;
    const playerTracks = tracks.map((track) => toPlayerTrack(track, state.model.filesMap, urlCache)).filter(Boolean);
    const start = tracks[startIndex];
    state.currentTrackId = String(start.id);
    syncPlaying();
    fireEvent(win, doc, LISTEN_PLAY_EVENT, {
      tracks: playerTracks,
      startIndex,
      autoplay: true,
      source: source || 'listen',
    });
    announce(`Playing ${start.title} by ${start.artist}`);
  }

  function onPanelClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const featuredButton = target.closest('[data-listen-featured-play]');
    if (featuredButton && state.model.audio.length) {
      const id = featuredButton.dataset.listenFeaturedPlay;
      playQueue(state.model.audio, id, 'listen');
      return;
    }
    const trigger = target.closest('[data-listen-queue]');
    if (trigger && panel.contains(trigger)) {
      const queue = trigger.dataset.listenQueue === 'recent' ? state.recent : state.visible;
      playQueue(queue, trigger.dataset.trackId, trigger.dataset.listenQueue === 'recent' ? 'listen-recent' : 'listen');
    }
  }

  function onInputChange() {
    state.query = searchInput ? searchInput.value : '';
    state.filter = filterSelect ? filterSelect.value : 'all';
    state.sort = sortSelect ? sortSelect.value : 'added';
    if (!state.model.audio.length) return;
    state.visible = applyFilters();
    renderGrid(state.visible);
  }

  function onClearSearch() {
    state.query = '';
    state.filter = 'all';
    if (searchInput) searchInput.value = '';
    if (filterSelect) filterSelect.value = 'all';
    if (!state.model.audio.length) return;
    state.visible = applyFilters();
    renderGrid(state.visible);
    if (searchInput && typeof searchInput.focus === 'function') searchInput.focus();
    announce('Search cleared');
  }

  function onTabChanged(event) {
    const detail = event && event.detail ? event.detail : {};
    const view = detail.view || detail.tab;
    if (view !== 'listen') return;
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
    state.currentTrackId = String(current.id || '');
    syncPlaying();
  }

  panel.addEventListener('click', onPanelClick);
  if (searchInput) searchInput.addEventListener('input', onInputChange);
  if (filterSelect) filterSelect.addEventListener('change', onInputChange);
  if (sortSelect) sortSelect.addEventListener('change', onInputChange);
  if (clearSearch) clearSearch.addEventListener('click', onClearSearch);
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener(TAB_CHANGE_EVENT, onTabChanged);
    doc.addEventListener(LIBRARY_CHANGED_EVENT, onLibraryChanged);
    doc.addEventListener(LISTEN_PLAY_EVENT, onPlay);
  }

  load();

  return {
    refresh: () => load(),
    getVisible: () => state.visible.slice(),
    getRecent: () => state.recent.slice(),
    playTrack: (trackId) => playQueue(state.model.audio, trackId, 'listen'),
    destroy() {
      state.destroyed = true;
      state.requestId += 1;
      panel.removeEventListener('click', onPanelClick);
      if (searchInput) searchInput.removeEventListener('input', onInputChange);
      if (filterSelect) filterSelect.removeEventListener('change', onInputChange);
      if (sortSelect) sortSelect.removeEventListener('change', onInputChange);
      if (clearSearch) clearSearch.removeEventListener('click', onClearSearch);
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener(TAB_CHANGE_EVENT, onTabChanged);
        doc.removeEventListener(LIBRARY_CHANGED_EVENT, onLibraryChanged);
        doc.removeEventListener(LISTEN_PLAY_EVENT, onPlay);
      }
      if (recentCarousel && typeof recentCarousel.destroy === 'function') recentCarousel.destroy();
      urlCache.revokeAll();
    },
  };
}
