/* Puffin Phase 3 — Discover view.
 * Builds a small listening profile from IndexedDB, asks /api/discover for
 * personalized artists and albums, caches the saved mix under
 * puffin.discover.cache.v1, remembers recent picks under
 * puffin.discover.seen.v1, and renders the artist profile dialog. */

import { attachCarousel } from './carousel.js';
import {
  readLibrarySnapshot,
  buildDiscoverProfile,
  profileFingerprint,
  initialsOf,
  normalizeName,
  safeImageUrl,
} from './library-data.js';

export const DISCOVER_CACHE_KEY = 'puffin.discover.cache.v1';
export const DISCOVER_SEEN_KEY = 'puffin.discover.seen.v1';
export const DISCOVER_CACHE_TTL_MS = 45 * 60 * 1000;
export const DISCOVER_REQUEST_LIMIT = 12;
export const DISCOVER_RECOMMENDED_GRID_LIMIT = 8;
export const DISCOVER_SEEN_LIMIT = 120;
export const DISCOVER_API_BASE = '/api/discover';

export const DISCOVER_STATUS_COPY = Object.freeze({
  unconfigured: {
    tone: 'info',
    title: 'Discovery is not connected yet',
    fallback: 'Recommendations will return once the discovery service is configured.',
  },
  empty: {
    tone: 'info',
    title: 'Nothing new just yet',
    fallback: 'Add a few artists to your library so Puffin can learn what you like.',
  },
  'rate-limited': {
    tone: 'warning',
    title: 'Discovery needs a short pause',
    fallback: 'The music catalog is limiting requests. Try again in a few minutes.',
  },
  offline: {
    tone: 'danger',
    title: 'You are offline',
    fallback: 'Reconnect to refresh recommendations. Your saved mix stays here until then.',
  },
  error: {
    tone: 'danger',
    title: 'Recommendations unavailable',
    fallback: 'The discovery service did not respond. Try again when you are ready.',
  },
  partial: {
    tone: 'info',
    title: 'Some sources were slow',
    fallback: 'Showing the recommendations that came through.',
  },
});

function el(doc, tag, className, text) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function safeParse(value, fallback) {
  if (!value) return fallback;
  try {
    const parsed = JSON.parse(value);
    return parsed ?? fallback;
  } catch (error) {
    return fallback;
  }
}

function readStorage(win, key) {
  try {
    return win && win.localStorage ? win.localStorage.getItem(key) : null;
  } catch (error) {
    return null;
  }
}

function writeStorage(win, key, value) {
  try {
    if (win && win.localStorage) win.localStorage.setItem(key, value);
  } catch (error) {
    /* Storage can be unavailable (private mode); the session still works. */
  }
}

function hashString(value) {
  let hash = 0;
  const text = String(value || '');
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function stableId(name) {
  return `${normalizeName(name).slice(0, 24)}-${hashString(name).toString(36)}`;
}

function normalizeArtist(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const name = String(raw.name || '').trim().slice(0, 200);
  if (!name) return null;
  return {
    id: String(raw.id || stableId(name) || index),
    name,
    mbid: String(raw.mbid || ''),
    image: safeImageUrl(raw.image),
    imageSource: String(raw.imageSource || ''),
    imageKind: String(raw.imageKind || ''),
    reason: String(raw.reason || '').trim().slice(0, 240),
    tags: Array.isArray(raw.tags) ? raw.tags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 4) : [],
    albums: Array.isArray(raw.albums) ? raw.albums : [],
    lastfmUrl: /^https:\/\//i.test(String(raw.lastfmUrl || '')) ? String(raw.lastfmUrl) : '',
    seedName: String(raw.seedName || '').trim().slice(0, 200),
  };
}

function normalizeAlbum(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title || '').trim().slice(0, 200);
  if (!title) return null;
  return {
    title,
    artist: String(raw.artist || '').trim().slice(0, 200),
    year: String(raw.year || '').trim().slice(0, 20),
    artwork: safeImageUrl(raw.artwork),
    source: String(raw.source || ''),
    releaseGroupId: String(raw.releaseGroupId || ''),
  };
}

function normalizePayload(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const recommendations = Array.isArray(raw.recommendations)
    ? raw.recommendations.map(normalizeArtist).filter(Boolean)
    : [];
  const albums = Array.isArray(raw.albums)
    ? raw.albums.map(normalizeAlbum).filter(Boolean)
    : [];
  return {
    status: String(raw.status || (recommendations.length ? 'ok' : 'empty')),
    message: String(raw.message || ''),
    partial: Boolean(raw.partial),
    seeds: Array.isArray(raw.seeds) ? raw.seeds : [],
    recommendations,
    albums,
  };
}

function readCache(win) {
  const raw = safeParse(readStorage(win, DISCOVER_CACHE_KEY), null);
  if (!raw || typeof raw !== 'object') return null;
  // Tolerate an older shape that stored the payload directly.
  if (Array.isArray(raw.recommendations)) {
    const payload = normalizePayload(raw);
    if (!payload || (!payload.recommendations.length && !payload.albums.length)) return null;
    return { fingerprint: '', savedAt: 0, payload };
  }
  const payload = normalizePayload(raw.payload);
  if (!payload || (!payload.recommendations.length && !payload.albums.length)) return null;
  return {
    fingerprint: typeof raw.fingerprint === 'string' ? raw.fingerprint : '',
    savedAt: Number(raw.savedAt) || 0,
    payload,
  };
}

function writeCache(win, entry) {
  writeStorage(win, DISCOVER_CACHE_KEY, JSON.stringify(entry));
}

function readSeen(win) {
  const raw = safeParse(readStorage(win, DISCOVER_SEEN_KEY), []);
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item || '').trim()).filter(Boolean).slice(-DISCOVER_SEEN_LIMIT);
  }
  if (raw && Array.isArray(raw.artists)) {
    return raw.artists.map((item) => String(item || '').trim()).filter(Boolean).slice(-DISCOVER_SEEN_LIMIT);
  }
  return [];
}

function mergeSeen(win, names) {
  const existing = readSeen(win);
  const seenKeys = new Set();
  const merged = [];
  const add = (value) => {
    const clean = String(value || '').trim().slice(0, 200);
    const key = normalizeName(clean);
    if (!key || seenKeys.has(key)) return;
    seenKeys.add(key);
    merged.push(clean);
  };
  existing.forEach(add);
  names.forEach(add);
  const bounded = merged.slice(-DISCOVER_SEEN_LIMIT);
  writeStorage(win, DISCOVER_SEEN_KEY, JSON.stringify(bounded));
  return bounded;
}

function formatCount(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return '';
  if (number >= 1000000) return `${(number / 1000000).toFixed(1).replace(/\.0$/, '')}M listeners`;
  if (number >= 1000) return `${(number / 1000).toFixed(1).replace(/\.0$/, '')}K listeners`;
  return `${number} listeners`;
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

function createArtistCard(doc, artist, { compact = false } = {}) {
  const article = el(doc, 'article', compact ? 'artist-card artist-card-compact' : 'artist-card');
  if (compact) article.dataset.carouselItem = '';

  const art = el(doc, 'div', 'artwork-frame artist-card-art');
  populateArtwork(art, artist.name, artist.image);

  const body = el(doc, 'div', 'artist-card-body');
  const title = el(doc, 'h3', 'artist-card-title', artist.name);
  title.title = artist.name;

  const reasonText = artist.reason
    || (artist.seedName ? `Because you listen to ${artist.seedName}` : 'Similar to artists in your library');
  const reason = el(doc, 'p', 'artist-card-reason', reasonText);

  body.appendChild(title);
  body.appendChild(reason);

  if (!compact) {
    const tagList = el(doc, 'ul', 'tag-list artist-card-tags');
    tagList.setAttribute('aria-label', `${artist.name} tags`);
    artist.tags.slice(0, 2).forEach((tag) => {
      tagList.appendChild(el(doc, 'li', 'tag-chip', tag));
    });
    if (!artist.tags.length) tagList.dataset.empty = 'true';
    body.appendChild(tagList);
  }

  const trigger = el(doc, 'button', compact ? 'secondary-button artist-card-trigger artist-card-trigger-compact' : 'secondary-button artist-card-trigger', 'View artist');
  trigger.type = 'button';
  trigger.dataset.artistId = artist.id;
  trigger.dataset.carouselTrigger = '';
  trigger.setAttribute('aria-label', `View ${artist.name} artist profile`);
  body.appendChild(trigger);

  article.appendChild(art);
  article.appendChild(body);
  return article;
}

function createAlbumCard(doc, album) {
  const article = el(doc, 'article', 'album-card');
  const art = el(doc, 'div', 'artwork-frame album-card-art');
  populateArtwork(art, album.title, album.artwork);
  const body = el(doc, 'div', 'album-card-body');
  const title = el(doc, 'h3', 'album-card-title', album.title);
  title.title = album.title;
  const metaParts = [album.artist, album.year].filter(Boolean);
  const meta = el(doc, 'p', 'album-card-meta type-caption tabular', metaParts.join(' · '));
  body.appendChild(title);
  body.appendChild(meta);
  article.appendChild(art);
  article.appendChild(body);
  return article;
}

function buildSkeleton(doc, container, count = 8) {
  container.textContent = '';
  const section = el(doc, 'div', 'discover-section');
  const head = el(doc, 'div', 'section-head');
  const heading = el(doc, 'div', 'section-heading');
  heading.appendChild(el(doc, 'div', 'discover-skeleton skeleton-heading'));
  heading.appendChild(el(doc, 'div', 'discover-skeleton skeleton-subheading'));
  head.appendChild(heading);
  section.appendChild(head);

  const grid = el(doc, 'div', 'card-grid discover-grid');
  for (let index = 0; index < count; index += 1) {
    const card = el(doc, 'article', 'artist-card discover-skeleton-card');
    const art = el(doc, 'div', 'artwork-frame artist-card-art discover-skeleton');
    const body = el(doc, 'div', 'artist-card-body');
    body.appendChild(el(doc, 'div', 'discover-skeleton skeleton-line skeleton-line-title'));
    body.appendChild(el(doc, 'div', 'discover-skeleton skeleton-line skeleton-line-reason'));
    body.appendChild(el(doc, 'div', 'discover-skeleton skeleton-line skeleton-line-short'));
    body.appendChild(el(doc, 'div', 'discover-skeleton skeleton-line skeleton-line-tags'));
    body.appendChild(el(doc, 'div', 'discover-skeleton skeleton-line skeleton-line-button'));
    card.appendChild(art);
    card.appendChild(body);
    grid.appendChild(card);
  }
  section.appendChild(grid);
  container.appendChild(section);
}

export function initDiscover(doc = document, win = window, options = {}) {
  const panel = doc.getElementById('discover-panel');
  if (!panel) return null;

  const refreshButton = doc.getElementById('discover-refresh');
  const headerActions = panel.querySelector('.discover-header-actions');
  const emptyActions = doc.getElementById('discover-empty-actions');
  const emptyDetails = doc.getElementById('discover-empty-details');
  const emptyDetailText = doc.getElementById('discover-empty-detail-text');
  const statusBanner = doc.getElementById('discover-status');
  const statusTitle = doc.getElementById('discover-status-title');
  const statusMessage = doc.getElementById('discover-status-message');
  const statusAction = doc.getElementById('discover-status-action');
  const skeleton = doc.getElementById('discover-skeleton');
  const content = doc.getElementById('discover-content');
  const emptyState = doc.getElementById('discover-empty');
  const emptyTitle = doc.getElementById('discover-empty-title');
  const emptyCopy = doc.getElementById('discover-empty-copy');
  const recommendedSection = doc.getElementById('discover-recommended-section');
  const recommendedGrid = doc.getElementById('discover-recommended-grid');
  const recommendedSubtitle = doc.getElementById('discover-recommended-subtitle');
  const exploreSection = doc.getElementById('discover-explore-section');
  const exploreList = doc.getElementById('discover-explore-list');
  const exploreLeft = doc.getElementById('explore-scroll-left');
  const exploreRight = doc.getElementById('explore-scroll-right');
  const albumsSection = doc.getElementById('discover-albums-section');
  const albumsGrid = doc.getElementById('discover-albums-grid');
  const dialog = doc.getElementById('discover-artist-dialog');
  const dialogClose = doc.getElementById('discover-artist-close');
  const dialogHero = doc.getElementById('discover-artist-hero');
  const dialogName = doc.getElementById('discover-artist-name');
  const dialogReason = doc.getElementById('discover-artist-reason');
  const dialogTags = doc.getElementById('discover-artist-tags');
  const dialogStatus = doc.getElementById('discover-artist-status');
  const dialogBio = doc.getElementById('discover-artist-bio');
  const dialogAlbums = doc.getElementById('discover-artist-albums');
  const dialogTracks = doc.getElementById('discover-artist-tracks');
  const dialogAlbumsSection = doc.getElementById('discover-artist-albums-section');
  const dialogTracksSection = doc.getElementById('discover-artist-tracks-section');
  const dialogFind = doc.getElementById('discover-artist-find');
  const dialogLibrary = doc.getElementById('discover-artist-library');
  const dialogSearch = doc.getElementById('discover-artist-search');
  if (!refreshButton || !content || !skeleton || !emptyState || !exploreList) return null;

  const fetchImpl = typeof options.fetchImpl === 'function'
    ? options.fetchImpl
    : (typeof win.fetch === 'function' ? win.fetch.bind(win) : null);
  const readSnapshot = typeof options.readSnapshot === 'function'
    ? options.readSnapshot
    : () => readLibrarySnapshot(win);
  const cacheTtlMs = Number.isFinite(options.cacheTtlMs) ? options.cacheTtlMs : DISCOVER_CACHE_TTL_MS;
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const apiBase = typeof options.apiBase === 'string' ? options.apiBase : DISCOVER_API_BASE;

  const state = {
    profile: { seeds: [], known_artists: [] },
    fingerprint: '',
    payload: null,
    savedPayload: null,
    loading: false,
    requestId: 0,
    status: 'idle',
    banner: null,
    destroyed: false,
    dialogOpen: false,
    dialogOpener: null,
    dialogRequestId: 0,
    currentArtist: null,
    details: new Map(),
  };

  const artistsById = new Map();
  const carousel = attachCarousel(exploreList, win, { prev: exploreLeft, next: exploreRight });

  function announce(message) {
    const live = doc.getElementById('discover-live');
    if (!live) return;
    live.textContent = '';
    live.textContent = message;
  }

  function setLoadingUi(loading) {
    state.loading = loading;
    panel.setAttribute('aria-busy', loading ? 'true' : 'false');
    refreshButton.disabled = loading;
    refreshButton.setAttribute('aria-busy', loading ? 'true' : 'false');
    if (loading) refreshButton.dataset.loading = 'true';
    else delete refreshButton.dataset.loading;
  }

  function setBanner(banner) {
    state.banner = banner;
    if (!statusBanner || !statusTitle || !statusMessage) return;
    if (!banner) {
      statusBanner.hidden = true;
      statusBanner.dataset.tone = 'info';
      statusTitle.textContent = '';
      statusMessage.textContent = '';
      if (statusAction) statusAction.hidden = true;
      return;
    }
    statusBanner.hidden = false;
    statusBanner.dataset.tone = banner.tone || 'info';
    statusTitle.textContent = banner.title || '';
    statusMessage.textContent = banner.message || '';
    if (statusAction) {
      statusAction.hidden = !banner.action;
      statusAction.textContent = banner.actionLabel || 'Try again';
    }
  }

  function hasRenderable(payload) {
    return Boolean(payload && (payload.recommendations.length || payload.albums.length));
  }

  function syncRefreshPlacement(empty) {
    if (!refreshButton) return;
    const label = refreshButton.querySelector('.discover-refresh-label');
    if (empty) {
      refreshButton.className = 'primary-button discover-refresh';
      if (label) label.textContent = 'Try again';
      if (emptyActions && refreshButton.parentElement !== emptyActions) {
        emptyActions.insertBefore(refreshButton, emptyActions.firstChild);
      }
      if (headerActions) headerActions.hidden = true;
    } else {
      refreshButton.className = 'secondary-button discover-refresh';
      if (label) label.textContent = 'Refresh';
      if (headerActions && refreshButton.parentElement !== headerActions) {
        headerActions.appendChild(refreshButton);
      }
      if (headerActions) headerActions.hidden = false;
    }
  }

  function showSkeleton() {
    panel.dataset.composition = 'media';
    syncRefreshPlacement(false);
    skeleton.hidden = false;
    content.hidden = true;
    emptyState.hidden = true;
  }

  function showEmpty(statusKey, message, detail = '') {
    const copy = DISCOVER_STATUS_COPY[statusKey] || DISCOVER_STATUS_COPY.error;
    panel.dataset.composition = 'empty';
    syncRefreshPlacement(true);
    skeleton.hidden = true;
    content.hidden = true;
    emptyState.hidden = false;
    if (emptyTitle) emptyTitle.textContent = copy.title;
    const bodyCopy = statusKey === 'error' ? copy.fallback : (message || copy.fallback);
    if (emptyCopy) emptyCopy.textContent = bodyCopy;
    const technical = statusKey === 'error' ? (detail || message || '') : detail;
    if (emptyDetails && emptyDetailText) {
      emptyDetailText.textContent = technical;
      emptyDetails.hidden = !technical;
      emptyDetails.open = false;
    }
  }

  function renderArtist(artist) {
    artistsById.set(artist.id, artist);
    return artist;
  }

  function renderContent(payload) {
    artistsById.clear();
    recommendedGrid.textContent = '';
    exploreList.textContent = '';
    albumsGrid.textContent = '';

    const artists = payload.recommendations.map(renderArtist);
    const gridArtists = artists.slice(0, DISCOVER_RECOMMENDED_GRID_LIMIT);
    gridArtists.forEach((artist) => {
      recommendedGrid.appendChild(createArtistCard(doc, artist));
    });
    artists.forEach((artist) => {
      exploreList.appendChild(createArtistCard(doc, artist, { compact: true }));
    });
    payload.albums.forEach((album) => {
      albumsGrid.appendChild(createAlbumCard(doc, album));
    });

    const hasArtists = artists.length > 0;
    if (recommendedSection) recommendedSection.hidden = !hasArtists;
    if (exploreSection) exploreSection.hidden = !hasArtists;
    if (albumsSection) albumsSection.hidden = payload.albums.length === 0;
    if (recommendedSubtitle) {
      const seedNames = payload.seeds
        .map((seed) => (seed && typeof seed === 'object' ? seed.name : seed))
        .filter(Boolean)
        .slice(0, 3);
      recommendedSubtitle.textContent = seedNames.length
        ? `Picked from ${seedNames.join(', ')}${payload.seeds.length > seedNames.length ? ' and more' : ''}.`
        : 'Picked from the artists you listen to.';
    }

    panel.dataset.composition = 'media';
    syncRefreshPlacement(false);
    skeleton.hidden = true;
    emptyState.hidden = true;
    content.hidden = false;
    if (typeof carousel.update === 'function') carousel.update();
  }

  function buildRequestBody(forceRefresh) {
    return {
      artists: state.profile.seeds,
      known_artists: state.profile.known_artists,
      seen_artists: readSeen(win),
      limit: DISCOVER_REQUEST_LIMIT,
      refresh: Boolean(forceRefresh),
    };
  }

  function handleFailure(statusKey, message, { retryable = true, keptContent = false } = {}) {
    const copy = DISCOVER_STATUS_COPY[statusKey] || DISCOVER_STATUS_COPY.error;
    state.status = statusKey;
    const keep = Boolean(state.payload && hasRenderable(state.payload)) && (keptContent || state.payload);
    if (keep) {
      // Stale cached picks stay visible with the status banner explaining why.
      setBanner({
        tone: copy.tone,
        title: copy.title,
        message: message || copy.fallback,
        action: retryable ? 'retry' : null,
        actionLabel: 'Try again',
      });
      renderContent(state.payload);
    } else {
      // With nothing to show, the empty state carries the single status message
      // instead of repeating it in both the banner and the empty state.
      setBanner(null);
      showEmpty(statusKey, message || copy.fallback);
    }
  }

  async function fetchRecommendations({ refresh = false } = {}) {
    if (state.destroyed) return null;
    const requestId = ++state.requestId;
    setLoadingUi(true);

    if (!hasRenderable(state.payload)) {
      setBanner(null);
      showSkeleton();
    } else if (refresh) {
      setBanner({ tone: 'info', title: 'Refreshing recommendations', message: 'Looking for a fresh set of artists.', action: null });
    } else {
      setBanner(null);
    }
    announce(refresh ? 'Refreshing recommendations' : 'Loading recommendations');

    if (!fetchImpl) {
      setLoadingUi(false);
      state.payload = state.savedPayload || state.payload;
      handleFailure('error', 'This browser cannot reach the discovery service.', { keptContent: Boolean(state.payload && hasRenderable(state.payload)) });
      return null;
    }

    let response = null;
    let networkError = null;
    try {
      response = await fetchImpl(`${apiBase}/recommendations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildRequestBody(refresh)),
      });
    } catch (error) {
      networkError = error;
    }

    if (state.destroyed || requestId !== state.requestId) return null;

    if (networkError) {
      setLoadingUi(false);
      const offline = Boolean(win.navigator && win.navigator.onLine === false);
      const kept = state.savedPayload || state.payload;
      state.payload = kept && hasRenderable(kept) ? kept : null;
      handleFailure(
        offline ? 'offline' : 'error',
        offline ? DISCOVER_STATUS_COPY.offline.fallback : 'Could not reach the discovery service.',
        { keptContent: Boolean(state.payload), retryable: true }
      );
      return null;
    }

    let data = null;
    try {
      data = typeof response.json === 'function' ? await response.json() : null;
    } catch (error) {
      data = null;
    }
    if (state.destroyed || requestId !== state.requestId) return null;

    if (!response.ok) {
      setLoadingUi(false);
      const message = data && data.message ? String(data.message) : '';
      const rateLimited = response.status === 429 || (response.status === 503 && /rate|limit|busy|shortly/i.test(message));
      const kept = state.savedPayload || state.payload;
      state.payload = kept && hasRenderable(kept) ? kept : null;
      handleFailure(
        rateLimited ? 'rate-limited' : 'error',
        message || `Discovery service returned status ${response.status}.`,
        { keptContent: Boolean(state.payload), retryable: data ? data.retryable !== false : true }
      );
      return null;
    }

    const payload = normalizePayload(data);
    if (!payload) {
      setLoadingUi(false);
      const kept = state.savedPayload || state.payload;
      state.payload = kept && hasRenderable(kept) ? kept : null;
      handleFailure('error', 'The discovery service returned an unexpected response.', {
        keptContent: Boolean(state.payload),
        retryable: true,
      });
      return null;
    }

    setLoadingUi(false);

    if (payload.status === 'unconfigured') {
      const kept = state.savedPayload || state.payload;
      if (kept && hasRenderable(kept)) {
        state.payload = kept;
        renderContent(kept);
        state.status = 'unconfigured';
        setBanner({
          tone: 'info',
          title: DISCOVER_STATUS_COPY.unconfigured.title,
          message: payload.message || DISCOVER_STATUS_COPY.unconfigured.fallback,
          action: null,
        });
      } else {
        state.payload = null;
        state.status = 'unconfigured';
        setBanner(null);
        showEmpty('unconfigured', payload.message || DISCOVER_STATUS_COPY.unconfigured.fallback);
      }
      return payload;
    }

    if (payload.status === 'empty' || (!hasRenderable(payload) && payload.status !== 'error')) {
      if (payload.status === 'empty' || payload.status === 'ok') {
        const kept = state.savedPayload || state.payload;
        if (kept && hasRenderable(kept) && payload.status === 'ok') {
          state.payload = kept;
          renderContent(kept);
          setBanner({
            tone: 'info',
            title: DISCOVER_STATUS_COPY.empty.title,
            message: payload.message || DISCOVER_STATUS_COPY.empty.fallback,
            action: 'retry',
          });
          return payload;
        }
        state.payload = null;
        state.status = 'empty';
        setBanner(null);
        showEmpty('empty', payload.message || DISCOVER_STATUS_COPY.empty.fallback);
        return payload;
      }
    }

    if (payload.status === 'error') {
      const kept = state.savedPayload || state.payload;
      state.payload = kept && hasRenderable(kept) ? kept : null;
      handleFailure('error', payload.message, { keptContent: Boolean(state.payload), retryable: true });
      return payload;
    }

    // Success with recommendations/albums.
    state.payload = payload;
    state.status = 'ok';
    state.savedPayload = payload;
    writeCache(win, {
      fingerprint: state.fingerprint,
      savedAt: now(),
      payload: {
        status: 'ok',
        message: payload.message,
        partial: payload.partial,
        seeds: payload.seeds,
        recommendations: payload.recommendations.map((artist) => ({
          id: artist.id,
          name: artist.name,
          mbid: artist.mbid,
          image: artist.image,
          imageSource: artist.imageSource,
          imageKind: artist.imageKind,
          reason: artist.reason,
          tags: artist.tags,
          albums: artist.albums,
          lastfmUrl: artist.lastfmUrl,
          seedName: artist.seedName,
        })),
        albums: payload.albums,
      },
    });
    mergeSeen(win, payload.recommendations.map((artist) => artist.name));
    renderContent(payload);
    if (payload.partial) {
      setBanner({
        tone: DISCOVER_STATUS_COPY.partial.tone,
        title: DISCOVER_STATUS_COPY.partial.title,
        message: DISCOVER_STATUS_COPY.partial.fallback,
        action: null,
      });
    } else {
      setBanner(null);
    }
    announce('Recommendations updated');
    return payload;
  }

  // ---- artist profile dialog ------------------------------------------------
  function dialogFocusables() {
    if (!dialog) return [];
    return Array.from(dialog.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter((node) => {
      if (node.hidden || node.closest('[hidden]')) return false;
      if (node.getAttribute('aria-hidden') === 'true') return false;
      if (node.hasAttribute('disabled')) return false;
      return true;
    });
  }

  function setAppInert(inert) {
    const appShell = doc.querySelector('.app-shell');
    if (!appShell) return;
    if (inert) {
      appShell.setAttribute('inert', '');
      appShell.setAttribute('aria-hidden', 'true');
    } else {
      appShell.removeAttribute('inert');
      appShell.removeAttribute('aria-hidden');
    }
  }

  function renderDialogTags(tags) {
    if (!dialogTags) return;
    dialogTags.textContent = '';
    const list = Array.isArray(tags) ? tags.map((tag) => String(tag).trim()).filter(Boolean).slice(0, 8) : [];
    list.forEach((tag) => dialogTags.appendChild(el(doc, 'li', 'tag-chip', tag)));
    dialogTags.hidden = list.length === 0;
  }

  function renderDialogAlbums(albums) {
    if (!dialogAlbums) return;
    dialogAlbums.textContent = '';
    const normalized = (Array.isArray(albums) ? albums : []).map(normalizeAlbum).filter(Boolean);
    if (dialogAlbumsSection) dialogAlbumsSection.hidden = normalized.length === 0;
    normalized.forEach((album) => dialogAlbums.appendChild(createAlbumCard(doc, album)));
  }

  function renderDialogTracks(tracks) {
    if (!dialogTracks) return;
    dialogTracks.textContent = '';
    const list = Array.isArray(tracks) ? tracks : [];
    if (dialogTracksSection) dialogTracksSection.hidden = list.length === 0;
    list.slice(0, 8).forEach((track, index) => {
      if (!track || typeof track !== 'object') return;
      const title = String(track.title || track.name || '').trim();
      if (!title) return;
      const row = el(doc, 'li', 'artist-track-row');
      row.appendChild(el(doc, 'span', 'artist-track-index type-caption tabular', String(index + 1).padStart(2, '0')));
      const copy = el(doc, 'span', 'artist-track-copy');
      copy.appendChild(el(doc, 'span', 'artist-track-title', title));
      const metaText = formatCount(track.listeners);
      if (metaText) copy.appendChild(el(doc, 'span', 'artist-track-meta type-caption tabular', metaText));
      row.appendChild(copy);
      if (track.url && /^https:\/\//i.test(String(track.url))) {
        const link = el(doc, 'a', 'artist-track-link icon-button round-button');
        link.href = String(track.url);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('aria-label', `Open ${title} on Last.fm`);
        link.title = 'Open on Last.fm';
        const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', 'M14 5h5v5M19 5l-8 8M11 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-5');
        svg.appendChild(path);
        link.appendChild(svg);
        row.appendChild(link);
      }
      dialogTracks.appendChild(row);
    });
  }

  function setDialogActions(artist, detail) {
    const lastfm = detail && detail.lastfmUrl ? String(detail.lastfmUrl) : artist.lastfmUrl;
    if (dialogFind) {
      if (lastfm && /^https:\/\//i.test(lastfm)) {
        dialogFind.href = lastfm;
        dialogFind.target = '_blank';
        dialogFind.rel = 'noopener noreferrer';
        dialogFind.removeAttribute('data-view');
        dialogFind.title = `Find ${artist.name} on Last.fm`;
      } else {
        dialogFind.href = '#download';
        dialogFind.setAttribute('data-view', 'download');
        dialogFind.removeAttribute('target');
        dialogFind.removeAttribute('rel');
        dialogFind.title = 'Find music in Download';
      }
    }
    if (dialogLibrary) {
      dialogLibrary.href = '#library';
      dialogLibrary.setAttribute('data-view', 'library');
    }
    if (dialogSearch) {
      dialogSearch.disabled = false;
    }
  }

  function populateDialog(artist, detail) {
    const name = detail && detail.name ? String(detail.name) : artist.name;
    if (dialogName) dialogName.textContent = name;
    if (dialogReason) {
      dialogReason.textContent = artist.reason
        || (artist.seedName ? `Because you listen to ${artist.seedName}` : 'Similar to artists in your library');
    }
    populateArtwork(dialogHero, name, detail ? detail.image : artist.image);
    renderDialogTags(detail ? detail.tags : artist.tags);
    if (dialogBio) {
      const bio = detail && detail.bio ? String(detail.bio) : '';
      dialogBio.textContent = bio || `No biography is available for ${name} yet.`;
    }
    renderDialogAlbums(detail ? detail.albums : artist.albums);
    renderDialogTracks(detail ? detail.topTracks : []);
    setDialogActions(artist, detail);
    if (dialogStatus) {
      dialogStatus.hidden = Boolean(detail);
      dialogStatus.textContent = detail ? '' : 'Loading artist details…';
    }
  }

  async function loadArtistDetail(artist) {
    if (!fetchImpl) return;
    const requestId = ++state.dialogRequestId;
    const cached = state.details.get(artist.id);
    if (cached) {
      populateDialog(artist, cached);
      return;
    }
    const params = new URLSearchParams({ name: artist.name });
    if (artist.mbid) params.set('mbid', artist.mbid);
    try {
      const response = await fetchImpl(`${apiBase}/artist?${params.toString()}`, { method: 'GET' });
      const data = typeof response.json === 'function' ? await response.json() : null;
      if (state.destroyed || requestId !== state.dialogRequestId || !state.dialogOpen || state.currentArtist !== artist) return;
      if (!response.ok || !data || data.status !== 'ok' || !data.artist) {
        const message = data && data.message ? String(data.message) : 'Artist details could not be loaded right now.';
        if (dialogStatus) {
          dialogStatus.hidden = false;
          dialogStatus.textContent = message;
        }
        return;
      }
      const detail = {
        name: String(data.artist.name || artist.name),
        image: safeImageUrl(data.artist.image),
        tags: Array.isArray(data.artist.tags) ? data.artist.tags : [],
        bio: String(data.artist.bio || ''),
        lastfmUrl: /^https:\/\//i.test(String(data.artist.lastfmUrl || '')) ? String(data.artist.lastfmUrl) : '',
        albums: Array.isArray(data.artist.albums) ? data.artist.albums : [],
        topTracks: Array.isArray(data.artist.topTracks) ? data.artist.topTracks : [],
      };
      state.details.set(artist.id, detail);
      if (dialogStatus) dialogStatus.hidden = true;
      populateDialog(artist, detail);
    } catch (error) {
      if (state.destroyed || requestId !== state.dialogRequestId) return;
      const offline = Boolean(win.navigator && win.navigator.onLine === false);
      if (dialogStatus) {
        dialogStatus.hidden = false;
        dialogStatus.textContent = offline
          ? 'You are offline. Artist details will load when you reconnect.'
          : 'Artist details could not be loaded right now.';
      }
    }
  }

  function openArtistDialog(artist, opener) {
    if (!dialog) return;
    state.dialogOpener = opener && typeof opener.focus === 'function' ? opener : doc.activeElement;
    state.currentArtist = artist;
    state.dialogOpen = true;
    state.dialogRequestId += 1;
    populateDialog(artist, state.details.get(artist.id));
    if (dialogHero) dialogHero.dataset.tone = String(hashString(artist.name) % 5);

    let shown = false;
    if (typeof dialog.showModal === 'function') {
      try {
        dialog.showModal();
        shown = true;
      } catch (error) {
        shown = false;
      }
    }
    if (!shown) {
      dialog.setAttribute('open', '');
      dialog.dataset.modal = 'manual';
    } else {
      delete dialog.dataset.modal;
    }
    dialog.dataset.open = 'true';
    doc.documentElement.classList.add('artist-dialog-open');
    setAppInert(true);
    const focusTarget = dialogClose || dialogFocusables()[0] || dialog;
    if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
    announce(`${artist.name} artist profile opened`);
    loadArtistDetail(artist);
  }

  function closeArtistDialog({ restoreFocus = true } = {}) {
    if (!dialog || !state.dialogOpen) return;
    state.dialogOpen = false;
    state.dialogRequestId += 1;
    delete dialog.dataset.open;
    doc.documentElement.classList.remove('artist-dialog-open');
    try {
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    } catch (error) {
      /* ignore */
    }
    dialog.removeAttribute('open');
    delete dialog.dataset.modal;
    setAppInert(false);
    const opener = state.dialogOpener;
    state.dialogOpener = null;
    state.currentArtist = null;
    if (restoreFocus && opener && opener.isConnected !== false && typeof opener.focus === 'function') {
      opener.focus();
    }
    announce('Artist profile closed');
  }

  function searchPuffinForArtist() {
    const artist = state.currentArtist;
    const query = artist ? artist.name : '';
    closeArtistDialog({ restoreFocus: false });
    const navLink = doc.querySelector('.nav-button[data-view="library"]');
    if (navLink && typeof navLink.click === 'function') {
      navLink.click();
    } else if (win.location) {
      win.location.hash = '#library';
    }
    try {
      const event = typeof win.CustomEvent === 'function'
        ? new win.CustomEvent('puffin:search', { detail: { query, source: 'discover-artist' } })
        : doc.createEvent('CustomEvent');
      if (!event.detail) event.initCustomEvent('puffin:search', false, false, { query, source: 'discover-artist' });
      doc.dispatchEvent(event);
    } catch (error) {
      /* CustomEvent unavailable in some minimal DOMs. */
    }
    announce(`Opened Library to search for ${query}`);
  }

  // ---- event wiring ---------------------------------------------------------
  function onRefreshClick() {
    if (state.loading || state.destroyed) return;
    fetchRecommendations({ refresh: true });
  }

  function onStatusAction() {
    if (state.loading || state.destroyed) return;
    fetchRecommendations({ refresh: false });
  }

  function onPanelClick(event) {
    const trigger = event.target && typeof event.target.closest === 'function'
      ? event.target.closest('[data-artist-id]')
      : null;
    if (!trigger || !panel.contains(trigger)) return;
    const artist = artistsById.get(trigger.dataset.artistId);
    if (artist) openArtistDialog(artist, trigger);
  }

  function onDialogKeydown(event) {
    if (!dialog || !state.dialogOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeArtistDialog({ restoreFocus: true });
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = dialogFocusables();
    if (!focusables.length) {
      event.preventDefault();
      if (dialog && typeof dialog.focus === 'function') dialog.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = doc.activeElement;
    if (event.shiftKey) {
      if (active === first || !dialog.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !dialog.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }

  function onDialogCancel(event) {
    event.preventDefault();
    closeArtistDialog({ restoreFocus: true });
  }

  function onDialogClick(event) {
    if (event.target === dialog) {
      closeArtistDialog({ restoreFocus: true });
      return;
    }
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    if (target.closest('#discover-artist-search')) {
      event.preventDefault();
      searchPuffinForArtist();
      return;
    }
    if (target.closest('#discover-artist-close')) {
      event.preventDefault();
      closeArtistDialog({ restoreFocus: true });
      return;
    }
    const viewLink = target.closest('a[data-view]');
    if (viewLink) {
      // Let the shell handle navigation, but close the modal first.
      closeArtistDialog({ restoreFocus: false });
    }
  }

  refreshButton.addEventListener('click', onRefreshClick);
  if (statusAction) statusAction.addEventListener('click', onStatusAction);
  panel.addEventListener('click', onPanelClick);
  if (dialog) {
    dialog.addEventListener('keydown', onDialogKeydown);
    dialog.addEventListener('cancel', onDialogCancel);
    dialog.addEventListener('click', onDialogClick);
  }

  buildSkeleton(doc, skeleton, 8);
  skeleton.hidden = true;
  content.hidden = true;
  emptyState.hidden = true;

  async function initialize() {
    showSkeleton();
    setLoadingUi(true);
    let snapshot = null;
    try {
      snapshot = await readSnapshot();
    } catch (error) {
      snapshot = null;
    }
    if (state.destroyed) return;
    state.profile = buildDiscoverProfile(snapshot || {});
    state.fingerprint = profileFingerprint(state.profile);

    const cache = readCache(win);
    const cacheMatches = Boolean(cache && cache.fingerprint === state.fingerprint && cache.payload);
    if (cacheMatches) {
      state.savedPayload = cache.payload;
      const age = now() - cache.savedAt;
      if (cache.savedAt > 0 && age >= 0 && age <= cacheTtlMs) {
        state.payload = cache.payload;
        state.status = 'ok';
        setLoadingUi(false);
        renderContent(cache.payload);
        return;
      }
      // Stale saved mix stays visible while a fresh set loads.
      state.payload = cache.payload;
      renderContent(cache.payload);
    }
    await fetchRecommendations({ refresh: false });
  }

  initialize();

  return {
    refresh: () => fetchRecommendations({ refresh: true }),
    reload: () => initialize(),
    openArtist: (artistName) => {
      for (const artist of artistsById.values()) {
        if (normalizeName(artist.name) === normalizeName(artistName)) {
          openArtistDialog(artist, doc.activeElement);
          return true;
        }
      }
      return false;
    },
    closeArtist: () => closeArtistDialog({ restoreFocus: true }),
    isDialogOpen: () => state.dialogOpen,
    getBanner: () => state.banner,
    getPayload: () => state.payload,
    destroy() {
      state.destroyed = true;
      state.requestId += 1;
      state.dialogRequestId += 1;
      refreshButton.removeEventListener('click', onRefreshClick);
      if (statusAction) statusAction.removeEventListener('click', onStatusAction);
      panel.removeEventListener('click', onPanelClick);
      if (dialog) {
        dialog.removeEventListener('keydown', onDialogKeydown);
        dialog.removeEventListener('cancel', onDialogCancel);
        dialog.removeEventListener('click', onDialogClick);
      }
      if (state.dialogOpen) closeArtistDialog({ restoreFocus: false });
      carousel.destroy();
    },
  };
}
