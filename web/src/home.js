/* Puffin Phase 3 — Home view.
 * Renders Recently Played and Quick Play playlists from the local library
 * snapshot. Cards stay playable through the shared player event contract
 * (puffin:play) and use native scroll-snap carousels with keyboard support. */

import { attachCarousel } from './carousel.js';
import {
  readLibrarySnapshot,
  buildRecentlyPlayed,
  buildQuickPlayPlaylists,
  normalizeTrack,
  initialsOf,
  safeImageUrl,
  fileMapFromRecords,
} from './library-data.js';
import { createUrlCache, resolveTrackUrl } from './media-ui.js';

export const HOME_RECENT_LIMIT = 12;
export const HOME_QUICK_LIMIT = 12;
export const HOME_PLAY_EVENT = 'puffin:play';
export const HOME_OPEN_PLAYLIST_EVENT = 'puffin:open-playlist';
export const TAB_CHANGE_EVENT = 'puffin:tab-changed';

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function hashString(value) {
  let hash = 0;
  const text = String(value || '');
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function populateArtwork(frame, name, imageUrl) {
  if (!frame) return;
  frame.textContent = '';
  frame.dataset.tone = String(hashString(name) % 5);
  frame.dataset.loaded = 'false';
  const monogram = el(frame.ownerDocument, 'span', 'artwork-monogram', initialsOf(name, '?'));
  monogram.setAttribute('aria-hidden', 'true');
  frame.appendChild(monogram);
  const url = safeImageUrl(imageUrl);
  if (!url) {
    frame.dataset.artState = 'none';
    return;
  }
  frame.dataset.artState = 'loading';
  const img = frame.ownerDocument.createElement('img');
  img.className = 'artwork-image';
  img.alt = '';
  img.setAttribute('loading', 'lazy');
  img.setAttribute('decoding', 'async');
  img.setAttribute('width', '640');
  img.setAttribute('height', '640');
  img.addEventListener('load', () => {
    frame.dataset.loaded = 'true';
    frame.dataset.artState = 'ready';
  });
  img.addEventListener('error', () => {
    img.remove();
    frame.dataset.loaded = 'false';
    frame.dataset.artState = 'none';
  });
  img.src = url;
  frame.appendChild(img);
}

function createPlayGlyph(doc) {
  const badge = el(doc, 'span', 'home-card-play');
  badge.setAttribute('aria-hidden', 'true');
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M8 5v14l11-7Z');
  svg.appendChild(path);
  badge.appendChild(svg);
  return badge;
}

function createCard(doc, { kind, title, meta, artwork, ariaLabel, triggerData, artLabel }) {
  const article = el(doc, 'article', `media-card home-card home-card-${kind}`);
  article.dataset.carouselItem = '';

  const artButton = el(doc, 'button', 'artwork-frame home-card-art-button');
  artButton.type = 'button';
  artButton.dataset.carouselTrigger = '';
  artButton.setAttribute('aria-label', ariaLabel);
  artButton.title = artLabel || ariaLabel;
  Object.entries(triggerData || {}).forEach(([key, value]) => {
    artButton.dataset[key] = value;
  });
  populateArtwork(artButton, artLabel || title, artwork);
  artButton.appendChild(createPlayGlyph(doc));

  const body = el(doc, 'div', 'home-card-body');
  const heading = el(doc, 'h3', 'home-card-title type-card-title', title);
  heading.title = title;
  body.appendChild(heading);
  if (meta) body.appendChild(el(doc, 'p', 'home-card-meta type-secondary tabular', meta));

  article.appendChild(artButton);
  article.appendChild(body);
  return article;
}

function dispatch(win, doc, name, detail) {
  try {
    let event;
    if (win && typeof win.CustomEvent === 'function') {
      event = new win.CustomEvent(name, { detail });
    } else {
      event = doc.createEvent('CustomEvent');
      event.initCustomEvent(name, false, false, detail);
    }
    doc.dispatchEvent(event);
  } catch (error) {
    /* CustomEvent may be unavailable in minimal DOMs; actions still navigate. */
  }
}

function playlistMeta(playlist) {
  const count = Number(playlist.trackCount) || (Array.isArray(playlist.trackIds) ? playlist.trackIds.length : 0);
  if (!count) return 'Playlist';
  return `${count} ${count === 1 ? 'track' : 'tracks'}`;
}

function toPlayerTrack(track, fallback, filesMap, urlCache) {
  const source = track || fallback || {};
  const src = resolveTrackUrl(source, filesMap, urlCache);
  const trackOut = {
    id: String(source.id || ''),
    title: String(source.title || 'Untitled'),
    artist: String(source.artist || 'Unknown artist'),
    album: String(source.album || ''),
    duration: Math.max(1, Number(source.duration) || 1),
    artwork: safeImageUrl(source.artwork),
  };
  if (src) {
    trackOut.src = src;
    trackOut.mediaType = source.isVideo ? 'video' : 'audio';
  }
  return trackOut;
}

export function initHome(doc = document, win = window, options = {}) {
  const panel = doc.getElementById('home-panel');
  if (!panel) return null;

  const emptyState = doc.getElementById('home-empty');
  const content = doc.getElementById('home-content');
  const recentSection = doc.getElementById('home-recent-section');
  const recentList = doc.getElementById('recently-played-list');
  const recentLeft = doc.getElementById('recent-scroll-left');
  const recentRight = doc.getElementById('recent-scroll-right');
  const quickSection = doc.getElementById('home-quick-section');
  const quickList = doc.getElementById('quick-play-list');
  const quickLeft = doc.getElementById('quick-scroll-left');
  const quickRight = doc.getElementById('quick-scroll-right');
  const statusLive = doc.getElementById('home-status');
  if (!emptyState || !content || !recentList || !quickList) return null;

  const readSnapshot = typeof options.readSnapshot === 'function'
    ? options.readSnapshot
    : () => readLibrarySnapshot(win);

  const urlCache = createUrlCache(win);
  const state = {
    snapshot: null,
    trackById: new Map(),
    filesMap: new Map(),
    recent: [],
    playlists: [],
    requestId: 0,
    destroyed: false,
    loading: false,
  };

  const recentCarousel = attachCarousel(recentList, win, { prev: recentLeft, next: recentRight });
  const quickCarousel = attachCarousel(quickList, win, { prev: quickLeft, next: quickRight });

  function announce(message) {
    if (!statusLive) return;
    statusLive.textContent = '';
    statusLive.textContent = message;
  }

  function buildTrackIndex(snapshot) {
    const map = new Map();
    const tracks = Array.isArray(snapshot && snapshot.tracks) ? snapshot.tracks : [];
    tracks.forEach((raw, index) => {
      const track = normalizeTrack(raw, String(index));
      if (!track || track.isVideo) return;
      map.set(String(track.id), track);
    });
    return map;
  }

  function resolvePlaylistTracks(playlist) {
    if (!playlist) return [];
    const ids = Array.isArray(playlist.trackIds) ? playlist.trackIds : [];
    const out = [];
    const seen = new Set();
    ids.forEach((id) => {
      const key = String(id);
      if (seen.has(key)) return;
      const track = state.trackById.get(key);
      if (!track) return;
      seen.add(key);
      out.push(track);
    });
    return out;
  }

  function renderRecent(recent) {
    recentList.textContent = '';
    recent.forEach((item, index) => {
      const card = createCard(doc, {
        kind: 'track',
        title: item.title || 'Untitled',
        meta: item.artist || 'Unknown artist',
        artwork: item.artwork,
        ariaLabel: `Play ${item.title || 'Untitled'} by ${item.artist || 'Unknown artist'}`,
        artLabel: item.title || 'Untitled',
        triggerData: { trackIndex: String(index) },
      });
      recentList.appendChild(card);
    });
  }

  function renderPlaylists(playlists) {
    quickList.textContent = '';
    playlists.forEach((playlist, index) => {
      const playable = resolvePlaylistTracks(playlist);
      const ariaLabel = playable.length
        ? `Play playlist ${playlist.name}`
        : `Open playlist ${playlist.name} in Library`;
      const card = createCard(doc, {
        kind: 'playlist',
        title: playlist.name,
        meta: playlistMeta(playlist),
        artwork: playlist.artwork,
        ariaLabel,
        artLabel: playlist.name,
        triggerData: { playlistIndex: String(index) },
      });
      quickList.appendChild(card);
    });
  }

  function render(snapshot) {
    if (panel && typeof panel.setAttribute === 'function') panel.setAttribute('aria-busy', 'false');
    state.snapshot = snapshot || {};
    state.trackById = buildTrackIndex(state.snapshot);
    state.filesMap = fileMapFromRecords(state.snapshot.files);
    state.recent = buildRecentlyPlayed(state.snapshot, HOME_RECENT_LIMIT);
    state.playlists = buildQuickPlayPlaylists(state.snapshot, HOME_QUICK_LIMIT);

    const hasRecent = state.recent.length > 0;
    const hasPlaylists = state.playlists.length > 0;

    if (!hasRecent && !hasPlaylists) {
      panel.dataset.composition = 'empty';
      content.hidden = true;
      if (recentSection) recentSection.hidden = true;
      if (quickSection) quickSection.hidden = true;
      emptyState.hidden = false;
      return;
    }

    panel.dataset.composition = 'media';
    emptyState.hidden = true;
    content.hidden = false;
    if (recentSection) recentSection.hidden = !hasRecent;
    if (quickSection) quickSection.hidden = !hasPlaylists;
    renderRecent(state.recent);
    renderPlaylists(state.playlists);
    if (typeof recentCarousel.update === 'function') recentCarousel.update();
    if (typeof quickCarousel.update === 'function') quickCarousel.update();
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
    render(snapshot || {});
    return snapshot;
  }

  function playRecent(index) {
    const item = state.recent[index];
    if (!item) return;
    const tracks = state.recent.map((entry) => toPlayerTrack(
      state.trackById.get(String(entry.id)),
      entry,
      state.filesMap,
      urlCache
    ));
    dispatch(win, doc, HOME_PLAY_EVENT, {
      tracks,
      startIndex: index,
      autoplay: true,
      source: 'home-recently-played',
    });
    announce(`Playing ${item.title || 'Untitled'} by ${item.artist || 'Unknown artist'}`);
  }

  function openPlaylistInLibrary(playlist) {
    dispatch(win, doc, HOME_OPEN_PLAYLIST_EVENT, {
      playlistId: playlist.id,
      name: playlist.name,
    });
    const navLink = doc.querySelector('.nav-button[data-view="library"]');
    if (navLink && typeof navLink.click === 'function') {
      navLink.click();
    } else if (win && win.location) {
      win.location.hash = '#library';
    }
  }

  function playPlaylist(index) {
    const playlist = state.playlists[index];
    if (!playlist) return;
    const tracks = resolvePlaylistTracks(playlist).map((track) => toPlayerTrack(
      track,
      track,
      state.filesMap,
      urlCache
    ));
    if (tracks.length) {
      dispatch(win, doc, HOME_PLAY_EVENT, {
        tracks,
        startIndex: 0,
        autoplay: true,
        source: 'home-quick-play',
        playlistId: playlist.id,
        playlistName: playlist.name,
      });
      announce(`Playing ${playlist.name}`);
      return;
    }
    openPlaylistInLibrary(playlist);
    announce(`Opened ${playlist.name} in Library`);
  }

  function onPanelClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const trackButton = target.closest('[data-track-index]');
    if (trackButton && recentList.contains(trackButton)) {
      playRecent(Number(trackButton.dataset.trackIndex));
      return;
    }
    const playlistButton = target.closest('[data-playlist-index]');
    if (playlistButton && quickList.contains(playlistButton)) {
      playPlaylist(Number(playlistButton.dataset.playlistIndex));
    }
  }

  function onTabChanged(event) {
    const detail = event && event.detail ? event.detail : {};
    const view = detail.view || detail.tab;
    if (view !== 'home') return;
    load();
  }

  panel.addEventListener('click', onPanelClick);
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener(TAB_CHANGE_EVENT, onTabChanged);
  }

  load();

  return {
    refresh: () => load(),
    getRecent: () => state.recent.slice(),
    getPlaylists: () => state.playlists.slice(),
    playRecent: (index) => playRecent(index),
    playPlaylist: (index) => playPlaylist(index),
    destroy() {
      state.destroyed = true;
      state.requestId += 1;
      panel.removeEventListener('click', onPanelClick);
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener(TAB_CHANGE_EVENT, onTabChanged);
      }
      recentCarousel.destroy();
      quickCarousel.destroy();
      urlCache.revokeAll();
    },
  };
}
