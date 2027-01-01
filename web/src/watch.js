/* Puffin Phase 4 — Watch view. Video-only 16:9 cards, featured hero,
 * Continue Watching, Recently Watched, search/filter, and an inline video
 * player that saves resumable progress in the library store. */

import { attachCarousel } from './carousel.js';
import { normalizeName } from './library-data.js';
import { buildLibraryModel, createLibraryStore } from './library-store.js';
import { createModalController } from './dialogs.js';
import {
  el,
  svgIcon,
  populateArtwork,
  createMediaCard,
  formatDuration,
  resolveTrackUrl,
  createUrlCache,
  fireEvent,
  formatRelativeTime,
} from './media-ui.js';

export const WATCH_OPEN_VIDEO_EVENT = 'puffin:open-video';
export const TAB_CHANGE_EVENT = 'puffin:tab-changed';
export const LIBRARY_CHANGED_EVENT = 'puffin:library-changed';

const THEATER_SPEEDS = Object.freeze([0.75, 1, 1.25, 1.5, 2]);
const THEATER_AUTO_HIDE_MS = 3000;

function clampNumber(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function formatClock(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value <= 0) return '0:00';
  return formatDuration(value);
}

function sortVideos(tracks, sort) {
  const list = tracks.slice();
  if (sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  else if (sort === 'duration') list.sort((a, b) => (b.duration || 0) - (a.duration || 0));
  else list.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0) || a.title.localeCompare(b.title));
  return list;
}

export function initWatch(doc = document, win = window, options = {}) {
  const panel = doc.getElementById('watch-panel');
  if (!panel) return null;

  const content = doc.getElementById('watch-content');
  const empty = doc.getElementById('watch-empty');
  const featuredSection = doc.getElementById('watch-featured-section');
  const featuredRoot = doc.getElementById('watch-featured');
  const continueSection = doc.getElementById('watch-continue-section');
  const continueList = doc.getElementById('watch-continue-list');
  const recentSection = doc.getElementById('watch-recent-section');
  const recentList = doc.getElementById('watch-recent-list');
  const grid = doc.getElementById('watch-grid');
  const countEl = doc.getElementById('watch-count');
  const noResults = doc.getElementById('watch-no-results');
  const searchInput = doc.getElementById('watch-search');
  const filterSelect = doc.getElementById('watch-filter');
  const sortSelect = doc.getElementById('watch-sort');
  const clearSearch = doc.getElementById('watch-clear-search');
  const player = doc.getElementById('watch-player');
  const video = doc.getElementById('watch-video');
  const playerBack = doc.getElementById('watch-player-back');
  const playerTitle = doc.getElementById('watch-player-title');
  const playerSubtitle = doc.getElementById('watch-player-subtitle');
  const playerDetails = doc.getElementById('watch-player-details');
  const playerTheater = doc.getElementById('watch-player-theater');
  const live = doc.getElementById('watch-live');
  const theater = doc.getElementById('video-theater');
  const theaterShell = doc.getElementById('video-theater-shell');
  const theaterStage = doc.getElementById('video-theater-stage');
  const theaterTitle = doc.getElementById('video-theater-title');
  const theaterMeta = doc.getElementById('video-theater-meta');
  const theaterClose = doc.getElementById('video-theater-close');
  const theaterCenterPlay = doc.getElementById('video-theater-center-play');
  const theaterSeek = doc.getElementById('video-theater-seek');
  const theaterCurrent = doc.getElementById('video-theater-current');
  const theaterDuration = doc.getElementById('video-theater-duration');
  const theaterPlay = doc.getElementById('video-theater-play');
  const theaterMute = doc.getElementById('video-theater-mute');
  const theaterVolume = doc.getElementById('video-theater-volume');
  const theaterSpeed = doc.getElementById('video-theater-speed');
  const theaterCc = doc.getElementById('video-theater-cc');
  const theaterFullscreen = doc.getElementById('video-theater-fullscreen');
  const theaterStatus = doc.getElementById('video-theater-status');
  const subtitleOverlay = doc.getElementById('video-subtitle-overlay');
  const subtitleText = doc.getElementById('video-subtitle-text');
  const theaterHomeStage = video.parentNode;
  if (!content || !empty || !grid || !player || !video) return null;

  const store = options.store || createLibraryStore(win);
  const readSnapshot = typeof options.readSnapshot === 'function'
    ? options.readSnapshot
    : () => store.readSnapshot();
  const urlCache = createUrlCache(win);

  const state = {
    model: buildLibraryModel({}),
    trackById: new Map(),
    progress: {},
    featured: null,
    continueList: [],
    recentList: [],
    visible: [],
    query: '',
    filter: 'all',
    sort: 'added',
    activeVideo: null,
    activeUrl: '',
    pendingVideoId: '',
    opener: null,
    resumeApplied: false,
    lastSavedAt: 0,
    ended: false,
    requestId: 0,
    loading: false,
    destroyed: false,
    theaterOpen: false,
    controlsVisible: true,
    theaterTimer: null,
    ccEnabled: false,
    captionsAvailable: false,
    addedTracks: [],
    subtitleBindings: [],
    theaterScrubbing: false,
    theaterVolumeScrubbing: false,
  };

  const theaterModal = theater && typeof createModalController === 'function'
    ? createModalController(doc, win, theater, {
      htmlClass: 'video-theater-open',
      closeOnBackdrop: false,
      initialFocus: '#video-theater-play',
      onKeydown: onTheaterKeydown,
      onClose: (reason) => finalizeTheaterClosed(reason),
    })
    : null;

  const continueCarousel = continueList && typeof attachCarousel === 'function'
    ? attachCarousel(continueList, win, {
      prev: doc.getElementById('watch-continue-left'),
      next: doc.getElementById('watch-continue-right'),
    })
    : null;
  const recentCarousel = recentList && typeof attachCarousel === 'function'
    ? attachCarousel(recentList, win, {
      prev: doc.getElementById('watch-recent-left'),
      next: doc.getElementById('watch-recent-right'),
    })
    : null;

  function announce(message) {
    if (!live) return;
    live.textContent = '';
    live.textContent = message;
  }

  function progressFor(track) {
    const entry = state.progress[String(track.id)];
    if (!entry) return null;
    const duration = entry.duration > 0 ? entry.duration : (track.duration || 0);
    const ratio = duration > 0 ? Math.max(0, Math.min(1, entry.position / duration)) : 0;
    return { ...entry, duration, ratio };
  }

  function isFinished(track) {
    const p = progressFor(track);
    return Boolean(p && p.ratio >= 0.95);
  }

  function isContinue(track) {
    const p = progressFor(track);
    return Boolean(p && p.position > 1 && p.ratio < 0.95);
  }

  function matchesQuery(track, query) {
    if (!query) return true;
    const needle = normalizeName(query);
    if (!needle) return true;
    const haystack = normalizeName(`${track.title} ${track.artist} ${track.album}`);
    return needle.split(' ').every((part) => haystack.includes(part));
  }

  function applyFilters() {
    let list = state.model.videos.filter((track) => matchesQuery(track, state.query));
    if (state.filter === 'continue') list = list.filter(isContinue);
    else if (state.filter === 'unwatched') list = list.filter((track) => !progressFor(track) || progressFor(track).position <= 1);
    else if (state.filter === 'finished') list = list.filter(isFinished);
    return sortVideos(list, state.sort);
  }

  function createHeroVideoFallback(durationLabel) {
    const wrap = el(doc, 'span', 'media-hero-video-fallback');
    wrap.setAttribute('aria-hidden', 'true');
    wrap.appendChild(svgIcon(doc, ['M4 6h16v12H4z', ['M10 9l5 3-5 3V9Z', 'currentColor']]));
    if (durationLabel) wrap.appendChild(el(doc, 'span', 'type-caption tabular', durationLabel));
    return wrap;
  }

  function renderFeatured(track) {
    if (!featuredRoot || !featuredSection) return;
    featuredRoot.textContent = '';
    if (!track) {
      featuredSection.hidden = true;
      return;
    }
    featuredSection.hidden = false;
    const durationLabel = track.duration ? formatDuration(track.duration) : '';
    const article = el(doc, 'article', 'media-hero media-hero-video');
    const artButton = el(doc, 'button', 'artwork-frame media-hero-art media-hero-art-video');
    artButton.type = 'button';
    artButton.dataset.watchOpen = track.id;
    artButton.setAttribute('aria-label', `Play video ${track.title}`);
    populateArtwork(artButton, track.title, track.artwork, {
      kind: 'video',
      glyph: createHeroVideoFallback(durationLabel),
    });
    const p = progressFor(track);
    if (p && p.position > 1) {
      const bar = el(doc, 'span', 'media-progress media-progress-hero');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-label', `${Math.round(p.ratio * 100)}% watched`);
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(Math.round(p.ratio * 100)));
      const fill = el(doc, 'span', 'media-progress-fill');
      fill.style.setProperty('--media-progress', `${(p.ratio * 100).toFixed(1)}%`);
      bar.appendChild(fill);
      artButton.appendChild(bar);
    }

    const body = el(doc, 'div', 'media-hero-body');
    const title = el(doc, 'h2', 'media-hero-title', track.title);
    title.title = track.title;
    const artist = el(doc, 'p', 'media-hero-artist', track.artist);
    const meta = el(doc, 'p', 'media-hero-meta type-secondary tabular', [
      track.album,
      durationLabel,
    ].filter(Boolean).join(' \u00b7 '));
    const actions = el(doc, 'div', 'media-hero-actions');
    const hasResume = Boolean(p && p.position > 1 && p.ratio < 0.95);
    const resumeLabel = `Resume at ${formatClock(p ? p.position : 0)}`;
    const openButton = el(doc, 'button', 'primary-button media-hero-play', hasResume ? resumeLabel : 'Play');
    openButton.type = 'button';
    openButton.dataset.watchOpen = track.id;
    openButton.setAttribute('aria-label', hasResume ? `${resumeLabel} · ${track.title}` : `Play video ${track.title}`);
    actions.appendChild(openButton);
    body.appendChild(title);
    body.appendChild(artist);
    if (meta.textContent) body.appendChild(meta);
    body.appendChild(actions);
    article.appendChild(artButton);
    article.appendChild(body);
    featuredRoot.appendChild(article);
  }

  function renderCarousel(root, section, items, emptyIfNone = true) {
    if (!root || !section) return;
    root.textContent = '';
    if (!items.length) {
      if (emptyIfNone) section.hidden = true;
      return;
    }
    section.hidden = false;
    items.forEach((track) => {
      const p = progressFor(track);
      const card = createMediaCard(doc, {
        mediaType: 'video',
        title: track.title,
        meta: track.artist,
        artwork: track.artwork,
        ariaLabel: `Play video ${track.title}`,
        triggerData: { watchOpen: track.id },
        progress: p ? { ratio: p.ratio } : null,
        badge: p && p.ratio >= 0.95 ? 'Watched' : p && p.ratio > 0 ? `${Math.round(p.ratio * 100)}%` : track.duration ? formatDuration(track.duration) : '',
        carousel: true,
      });
      root.appendChild(card);
    });
  }

  function renderGrid(tracks) {
    grid.textContent = '';
    const total = state.model.videos.length;
    if (countEl) {
      const totalLabel = `${total} ${total === 1 ? 'video' : 'videos'}`;
      countEl.textContent = tracks.length === total
        ? totalLabel
        : `${tracks.length} of ${totalLabel}`;
    }
    tracks.forEach((track) => {
      const p = progressFor(track);
      const card = createMediaCard(doc, {
        mediaType: 'video',
        title: track.title,
        meta: track.artist,
        secondary: p && p.ratio >= 0.95
          ? 'Watched'
          : p && p.ratio > 0
            ? `${Math.round(p.ratio * 100)}% \u00b7 ${formatDuration(track.duration)}`
            : track.duration
              ? formatDuration(track.duration)
              : '',
        artwork: track.artwork,
        ariaLabel: `Play video ${track.title}`,
        triggerData: { watchOpen: track.id },
        progress: p ? { ratio: p.ratio } : null,
      });
      grid.appendChild(card);
    });
    grid.hidden = tracks.length === 0;
    if (noResults) noResults.hidden = !(total > 0 && tracks.length === 0);
  }

  function render() {
    const videos = state.model.videos;
    const hasVideos = videos.length > 0;
    if (panel && typeof panel.setAttribute === 'function') panel.setAttribute('aria-busy', 'false');
    if (state.activeVideo) {
      panel.dataset.composition = 'media';
      empty.hidden = true;
      content.hidden = true;
      player.hidden = false;
      return;
    }
    player.hidden = true;
    panel.dataset.composition = hasVideos ? 'media' : 'empty';
    empty.hidden = hasVideos;
    content.hidden = !hasVideos;
    if (!hasVideos) return;

    renderFeatured(state.featured);
    renderCarousel(continueList, continueSection, state.continueList);
    renderCarousel(recentList, recentSection, state.recentList);
    if (continueCarousel && typeof continueCarousel.update === 'function') continueCarousel.update();
    if (recentCarousel && typeof recentCarousel.update === 'function') recentCarousel.update();
    state.visible = applyFilters();
    renderGrid(state.visible);
  }

  async function load() {
    if (state.destroyed) return null;
    const requestId = ++state.requestId;
    state.loading = true;
    let snapshot = null;
    let progress = {};
    try {
      snapshot = await readSnapshot();
    } catch (error) {
      snapshot = null;
    }
    try {
      progress = (await store.getVideoProgress()) || {};
    } catch (error) {
      progress = {};
    }
    if (state.destroyed || requestId !== state.requestId) return null;
    state.loading = false;
    state.progress = progress;
    const model = buildLibraryModel(snapshot || {});
    state.model = model;
    state.trackById = new Map(model.tracks.map((track) => [String(track.id), track]));
    const videos = model.videos;
    const activity = (track) => Math.max(
      track.lastPlayedAt || 0,
      track.addedAt || 0,
      (progress[String(track.id)] && progress[String(track.id)].updatedAt) || 0
    );
    state.featured = videos.slice().sort((a, b) => activity(b) - activity(a) || a.title.localeCompare(b.title))[0] || null;
    state.continueList = videos
      .filter(isContinue)
      .sort((a, b) => (progress[String(b.id)].updatedAt || 0) - (progress[String(a.id)].updatedAt || 0));
    state.recentList = videos
      .filter((track) => {
        const p = progress[String(track.id)];
        return (track.lastPlayedAt > 0) || (p && p.updatedAt > 0);
      })
      .sort((a, b) => {
        const aAt = Math.max(a.lastPlayedAt || 0, (progress[String(a.id)] && progress[String(a.id)].updatedAt) || 0);
        const bAt = Math.max(b.lastPlayedAt || 0, (progress[String(b.id)] && progress[String(b.id)].updatedAt) || 0);
        return bAt - aAt;
      });
    render();
    if (state.pendingVideoId) {
      const pendingId = state.pendingVideoId;
      state.pendingVideoId = '';
      const target = state.trackById.get(String(pendingId));
      if (target && target.isVideo) openPlayer(target, null, { resume: true });
    }
    return snapshot;
  }

  function saveProgress(track, force = false) {
    if (!track || !video) return Promise.resolve(null);
    const now = Date.now();
    if (!force && now - state.lastSavedAt < 2000) return Promise.resolve(null);
    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : (track.duration || 0);
    let position = Number(video.currentTime);
    if (!Number.isFinite(position) || position < 0) position = 0;
    if (state.ended) position = duration || position;
    state.lastSavedAt = now;
    if (!duration && !position) return Promise.resolve(null);
    const entry = { position, duration, updatedAt: now };
    state.progress[String(track.id)] = entry;
    return Promise.resolve(store.saveVideoProgress(track.id, position, duration)).catch(() => null);
  }

  // ---- Video Theater -------------------------------------------------------
  function setTheaterStatus(message) {
    if (!theaterStatus) return;
    theaterStatus.textContent = '';
    theaterStatus.textContent = message;
  }

  function isTheaterVideoPlaying() {
    return Boolean(state.theaterOpen && state.activeVideo && video && !video.paused && !video.ended);
  }

  function setControlsVisible(visible) {
    state.controlsVisible = Boolean(visible);
    if (theaterShell) theaterShell.dataset.controlsVisible = String(state.controlsVisible);
  }

  function clearTheaterTimer() {
    if (state.theaterTimer !== null && state.theaterTimer !== undefined) {
      try { win.clearTimeout(state.theaterTimer); } catch (error) { /* ignore */ }
    }
    state.theaterTimer = null;
  }

  function theaterFocusWithinControls() {
    if (!theater) return false;
    const active = doc.activeElement;
    if (!active || active === theater || !theater.contains(active)) return false;
    return Boolean(active.closest && active.closest('.video-theater-controls, .video-theater-head'));
  }

  function scheduleTheaterAutoHide() {
    clearTheaterTimer();
    if (!state.theaterOpen) return;
    if (!isTheaterVideoPlaying()) {
      setControlsVisible(true);
      return;
    }
    if (theaterFocusWithinControls()) {
      setControlsVisible(true);
      return;
    }
    if (typeof win.setTimeout !== 'function') return;
    state.theaterTimer = win.setTimeout(() => {
      state.theaterTimer = null;
      if (!state.theaterOpen) return;
      if (!isTheaterVideoPlaying()) {
        setControlsVisible(true);
        return;
      }
      if (theaterFocusWithinControls()) {
        setControlsVisible(true);
        return;
      }
      setControlsVisible(false);
    }, THEATER_AUTO_HIDE_MS);
  }

  function showTheaterControls() {
    setControlsVisible(true);
    scheduleTheaterAutoHide();
  }

  function onTheaterActivity() {
    if (!state.theaterOpen) return;
    showTheaterControls();
  }

  function onTheaterFocusIn(event) {
    if (!state.theaterOpen) return;
    const target = event && event.target;
    if (target && typeof target.closest === 'function' && target.closest('.video-theater-controls, .video-theater-head')) {
      showTheaterControls();
    }
  }

  function onTheaterFocusOut() {
    if (!state.theaterOpen) return;
    scheduleTheaterAutoHide();
  }

  function syncTheaterTime() {
    if (!state.activeVideo) return;
    const duration = Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : (state.activeVideo.duration || 0);
    let current = Number.isFinite(video.currentTime) && video.currentTime > 0 ? video.currentTime : 0;
    if (duration > 0) current = clampNumber(current, 0, duration);
    if (theaterCurrent) theaterCurrent.textContent = formatClock(current);
    if (theaterDuration) theaterDuration.textContent = formatClock(duration);
    if (theaterSeek) {
      const ratio = duration > 0 ? clampNumber(current / duration, 0, 1) : 0;
      if (!state.theaterScrubbing) theaterSeek.value = String(Math.round(ratio * 1000));
      theaterSeek.style.setProperty('--range-progress', `${(ratio * 100).toFixed(1)}%`);
      theaterSeek.setAttribute('aria-valuetext', `${formatClock(current)} of ${formatClock(duration)}`);
    }
  }

  function syncTheaterVolume() {
    if (!state.activeVideo) return;
    const volume = Number.isFinite(video.volume) ? clampNumber(video.volume, 0, 1) : 1;
    const muted = Boolean(video.muted);
    if (theaterMute) {
      theaterMute.setAttribute('aria-pressed', String(muted));
      theaterMute.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
      theaterMute.title = muted ? 'Unmute (M)' : 'Mute (M)';
      theaterMute.dataset.muted = String(muted);
    }
    if (theaterVolume) {
      const percent = Math.round((muted ? 0 : volume) * 100);
      if (!state.theaterVolumeScrubbing) theaterVolume.value = String(percent);
      theaterVolume.style.setProperty('--range-progress', `${percent}%`);
      theaterVolume.setAttribute('aria-valuetext', `${percent}%`);
    }
  }

  function currentTheaterSpeed() {
    const rate = Number.isFinite(video.playbackRate) && video.playbackRate > 0 ? video.playbackRate : 1;
    let closest = THEATER_SPEEDS[0];
    THEATER_SPEEDS.forEach((speed) => {
      if (Math.abs(speed - rate) < Math.abs(closest - rate)) closest = speed;
    });
    return closest;
  }

  function syncTheaterSpeed() {
    if (!theaterSpeed) return;
    const speed = currentTheaterSpeed();
    theaterSpeed.textContent = `${speed}×`;
    theaterSpeed.setAttribute('aria-label', `Playback speed ${speed}×`);
  }

  function syncTheaterFullscreen() {
    if (!theaterFullscreen) return;
    const supported = Boolean(theater && typeof theater.requestFullscreen === 'function');
    if (!supported) {
      theaterFullscreen.disabled = true;
      theaterFullscreen.setAttribute('aria-label', 'Fullscreen unavailable');
      theaterFullscreen.title = 'Fullscreen unavailable';
      return;
    }
    const active = Boolean(doc.fullscreenElement && doc.fullscreenElement === theater);
    theaterFullscreen.disabled = false;
    theaterFullscreen.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Enter fullscreen');
    theaterFullscreen.title = active ? 'Exit fullscreen (F)' : 'Fullscreen (F)';
    theaterFullscreen.setAttribute('aria-pressed', String(active));
  }

  function syncTheaterUi() {
    if (!theaterShell) return;
    const playing = isTheaterVideoPlaying();
    theaterShell.dataset.playing = String(playing);
    theaterShell.dataset.controlsVisible = String(state.controlsVisible);
    if (theaterPlay) {
      theaterPlay.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      theaterPlay.title = playing ? 'Pause (Space)' : 'Play (Space)';
    }
    if (theaterCenterPlay) {
      theaterCenterPlay.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      theaterCenterPlay.title = playing ? 'Pause (Space)' : 'Play (Space)';
    }
    syncTheaterTime();
    syncTheaterVolume();
    syncTheaterSpeed();
  }

  function setupTheaterCaptions() {
    cleanupAddedTracks();
    state.ccEnabled = false;
    const track = state.activeVideo;
    const raw = track && track.raw && typeof track.raw === 'object' ? track.raw : {};
    const candidates = [];
    if (track && Array.isArray(track.subtitles)) candidates.push(...track.subtitles);
    if (Array.isArray(raw.subtitles)) candidates.push(...raw.subtitles);
    const added = [];
    candidates.forEach((item, index) => {
      const entry = typeof item === 'string' ? { src: item } : (item && typeof item === 'object' ? item : null);
      if (!entry) return;
      const src = String(entry.src || entry.url || '').trim();
      if (!src) return;
      const safeSrc = (/^https:\/\//i.test(src)
        || /^blob:/i.test(src)
        || (/^\//.test(src) && !src.startsWith('//'))
        || /^data:text\/vtt/i.test(src)) ? src : '';
      if (!safeSrc) return;
      const trackEl = doc.createElement('track');
      trackEl.kind = 'subtitles';
      trackEl.label = String(entry.label || entry.lang || entry.language || `Subtitles ${index + 1}`).trim() || `Subtitles ${index + 1}`;
      trackEl.srclang = String(entry.srclang || entry.lang || entry.language || 'en').trim().slice(0, 12) || 'en';
      trackEl.src = safeSrc;
      if (entry.default) trackEl.default = true;
      try { video.appendChild(trackEl); } catch (error) { /* ignore */ }
      added.push(trackEl);
    });
    state.addedTracks = added;
    let tracks = [];
    try {
      tracks = video.textTracks && typeof video.textTracks.length === 'number'
        ? Array.from(video.textTracks)
        : [];
    } catch (error) {
      tracks = [];
    }
    state.subtitleBindings = [];
    tracks.forEach((textTrack) => {
      if (!textTrack) return;
      try { textTrack.mode = 'disabled'; } catch (error) { /* ignore */ }
      if (typeof textTrack.addEventListener === 'function') {
        const handler = () => updateSubtitleOverlay();
        try {
          textTrack.addEventListener('cuechange', handler);
          state.subtitleBindings.push({ textTrack, handler });
        } catch (error) { /* ignore */ }
      }
    });
    state.captionsAvailable = tracks.length > 0 || added.length > 0;
    if (theaterCc) {
      theaterCc.disabled = !state.captionsAvailable;
      theaterCc.setAttribute('aria-pressed', 'false');
      theaterCc.setAttribute('aria-label', state.captionsAvailable ? 'Turn captions on' : 'Subtitles unavailable');
      theaterCc.title = state.captionsAvailable ? 'Captions (C)' : 'No subtitles available';
    }
    updateSubtitleOverlay();
  }

  function cleanupAddedTracks() {
    state.subtitleBindings.forEach(({ textTrack, handler }) => {
      try { textTrack.removeEventListener('cuechange', handler); } catch (error) { /* ignore */ }
    });
    state.subtitleBindings = [];
    state.addedTracks.forEach((trackEl) => {
      try { trackEl.remove(); } catch (error) { /* ignore */ }
    });
    state.addedTracks = [];
  }

  function updateSubtitleOverlay() {
    if (!subtitleOverlay) return;
    if (!state.ccEnabled) {
      subtitleOverlay.hidden = true;
      subtitleOverlay.setAttribute('aria-hidden', 'true');
      if (subtitleText) subtitleText.textContent = '';
      return;
    }
    const lines = [];
    try {
      const tracks = video.textTracks && typeof video.textTracks.length === 'number'
        ? Array.from(video.textTracks)
        : [];
      tracks.forEach((textTrack) => {
        if (!textTrack || textTrack.mode === 'disabled') return;
        const cues = textTrack.activeCues;
        if (!cues) return;
        Array.from(cues).forEach((cue) => {
          const text = cue && cue.text
            ? String(cue.text).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
            : '';
          if (text) lines.push(text);
        });
      });
    } catch (error) { /* ignore */ }
    const text = lines.join('\n');
    if (subtitleText) subtitleText.textContent = text;
    const show = Boolean(text);
    subtitleOverlay.hidden = !show;
    if (show) subtitleOverlay.removeAttribute('aria-hidden');
    else subtitleOverlay.setAttribute('aria-hidden', 'true');
  }

  function toggleCaptions() {
    if (!state.captionsAvailable || !theaterCc || theaterCc.disabled) {
      setTheaterStatus('Subtitles unavailable');
      return;
    }
    state.ccEnabled = !state.ccEnabled;
    theaterCc.setAttribute('aria-pressed', String(state.ccEnabled));
    theaterCc.setAttribute('aria-label', state.ccEnabled ? 'Turn captions off' : 'Turn captions on');
    theaterCc.title = state.ccEnabled ? 'Captions on (C)' : 'Captions off (C)';
    try {
      const tracks = video.textTracks && typeof video.textTracks.length === 'number'
        ? Array.from(video.textTracks)
        : [];
      tracks.forEach((textTrack) => {
        if (!textTrack) return;
        try { textTrack.mode = state.ccEnabled ? 'hidden' : 'disabled'; } catch (error) { /* ignore */ }
      });
    } catch (error) { /* ignore */ }
    updateSubtitleOverlay();
    setTheaterStatus(state.ccEnabled ? 'Captions on' : 'Captions off');
  }

  function toggleTheaterPlayback() {
    if (!state.activeVideo) return;
    if (video.paused || video.ended) {
      try {
        const started = video.play();
        if (started && typeof started.catch === 'function') {
          started.catch(() => setTheaterStatus('Playback could not start.'));
        }
      } catch (error) {
        setTheaterStatus('Playback could not start.');
      }
    } else {
      try { video.pause(); } catch (error) { /* ignore */ }
    }
    showTheaterControls();
  }

  function toggleTheaterMute() {
    if (!state.activeVideo) return;
    try { video.muted = !video.muted; } catch (error) { /* ignore */ }
    syncTheaterVolume();
    setTheaterStatus(video.muted ? 'Muted' : 'Unmuted');
  }

  function changeTheaterVolumeBy(delta) {
    if (!state.activeVideo) return;
    const current = Number.isFinite(video.volume) ? video.volume : 1;
    const next = clampNumber(current + delta, 0, 1);
    try {
      video.volume = next;
      if (video.muted && next > 0) video.muted = false;
    } catch (error) { /* ignore */ }
    syncTheaterVolume();
    setTheaterStatus(`Volume ${Math.round(next * 100)}%`);
    showTheaterControls();
  }

  function seekTheaterBy(delta) {
    if (!state.activeVideo) return;
    const duration = Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : (state.activeVideo.duration || 0);
    if (duration <= 0) return;
    const current = Number.isFinite(video.currentTime) ? video.currentTime : 0;
    const next = clampNumber(current + delta, 0, duration);
    try { video.currentTime = next; } catch (error) { /* ignore */ }
    syncTheaterTime();
    setTheaterStatus(`${delta > 0 ? 'Forward' : 'Back'} ${Math.abs(delta)} seconds`);
    showTheaterControls();
  }

  function cycleTheaterSpeed() {
    if (!state.activeVideo) return;
    const current = currentTheaterSpeed();
    const index = THEATER_SPEEDS.indexOf(current);
    const next = THEATER_SPEEDS[(index + 1) % THEATER_SPEEDS.length];
    try { video.playbackRate = next; } catch (error) { /* ignore */ }
    syncTheaterSpeed();
    setTheaterStatus(`Speed ${next}×`);
  }

  function toggleTheaterFullscreen() {
    if (!theater || typeof theater.requestFullscreen !== 'function') {
      setTheaterStatus('Fullscreen unavailable');
      return;
    }
    try {
      if (doc.fullscreenElement) {
        if (typeof doc.exitFullscreen === 'function') {
          const exited = doc.exitFullscreen();
          if (exited && typeof exited.catch === 'function') exited.catch(() => {});
        }
      } else {
        const requested = theater.requestFullscreen();
        if (requested && typeof requested.catch === 'function') {
          requested.catch(() => setTheaterStatus('Fullscreen unavailable'));
        }
      }
    } catch (error) {
      setTheaterStatus('Fullscreen unavailable');
    }
  }

  function onTheaterSeekInput() {
    if (!theaterSeek) return;
    state.theaterScrubbing = true;
    const ratio = clampNumber(Number(theaterSeek.value) / 1000, 0, 1);
    const duration = Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : ((state.activeVideo && state.activeVideo.duration) || 0);
    if (duration > 0) {
      try { video.currentTime = ratio * duration; } catch (error) { /* ignore */ }
    }
    if (theaterCurrent) theaterCurrent.textContent = formatClock(ratio * duration);
    theaterSeek.style.setProperty('--range-progress', `${(ratio * 100).toFixed(1)}%`);
    theaterSeek.setAttribute('aria-valuetext', `${formatClock(ratio * duration)} of ${formatClock(duration)}`);
    showTheaterControls();
  }

  function onTheaterSeekChange() {
    state.theaterScrubbing = false;
    syncTheaterTime();
    showTheaterControls();
  }

  function onTheaterVolumeInput() {
    if (!theaterVolume) return;
    state.theaterVolumeScrubbing = true;
    const percent = clampNumber(Number(theaterVolume.value), 0, 100);
    try {
      video.volume = percent / 100;
      if (percent > 0 && video.muted) video.muted = false;
    } catch (error) { /* ignore */ }
    theaterVolume.style.setProperty('--range-progress', `${percent}%`);
    theaterVolume.setAttribute('aria-valuetext', `${Math.round(percent)}%`);
    syncTheaterVolume();
    showTheaterControls();
  }

  function onTheaterVolumeChange() {
    state.theaterVolumeScrubbing = false;
    syncTheaterVolume();
    showTheaterControls();
  }

  function onTheaterKeydown(event) {
    if (!state.theaterOpen) return false;
    if (event.key === 'Escape') return false;
    if (event.ctrlKey || event.metaKey || event.altKey) return false;
    const target = event.target;
    const inField = Boolean(target && typeof target.closest === 'function'
      && target.closest('input, select, textarea, [contenteditable="true"]'));
    if (inField) return false;
    const key = event.key;
    const lower = typeof key === 'string' ? key.toLowerCase() : '';
    if (key === ' ' || key === 'Spacebar') {
      if (target && typeof target.closest === 'function' && target.closest('button, a')) return false;
      event.preventDefault();
      toggleTheaterPlayback();
      return true;
    }
    if (lower === 'k') {
      event.preventDefault();
      toggleTheaterPlayback();
      return true;
    }
    if (key === 'ArrowLeft') {
      event.preventDefault();
      seekTheaterBy(-5);
      return true;
    }
    if (key === 'ArrowRight') {
      event.preventDefault();
      seekTheaterBy(5);
      return true;
    }
    if (key === 'ArrowUp') {
      event.preventDefault();
      changeTheaterVolumeBy(0.05);
      return true;
    }
    if (key === 'ArrowDown') {
      event.preventDefault();
      changeTheaterVolumeBy(-0.05);
      return true;
    }
    if (lower === 'm') {
      event.preventDefault();
      toggleTheaterMute();
      return true;
    }
    if (lower === 'f') {
      event.preventDefault();
      toggleTheaterFullscreen();
      return true;
    }
    if (lower === 'c') {
      event.preventDefault();
      if (state.captionsAvailable) toggleCaptions();
      else setTheaterStatus('Subtitles unavailable');
      return true;
    }
    return false;
  }

  function openTheater(opener) {
    if (!state.activeVideo || !theater || !theaterModal) return false;
    if (state.theaterOpen) return true;
    const track = state.activeVideo;
    if (theaterStage && video.parentNode !== theaterStage) {
      theaterStage.insertBefore(video, theaterStage.firstChild);
    }
    try { video.controls = false; } catch (error) { /* ignore */ }
    video.removeAttribute('controls');
    video.classList.add('video-theater-video');
    state.theaterOpen = true;
    state.controlsVisible = true;
    state.theaterScrubbing = false;
    state.theaterVolumeScrubbing = false;
    if (theaterTitle) theaterTitle.textContent = track.title;
    if (theaterMeta) {
      theaterMeta.textContent = [
        track.artist,
        track.album,
        track.duration > 0 ? formatDuration(track.duration) : '',
      ].filter(Boolean).join(' · ');
    }
    setupTheaterCaptions();
    syncTheaterFullscreen();
    syncTheaterUi();
    theaterModal.open(opener || playerTheater || doc.activeElement);
    showTheaterControls();
    announce(`Theater opened for ${track.title}`);
    return true;
  }

  function finalizeTheaterClosed(reason) {
    if (!state.theaterOpen) return;
    clearTheaterTimer();
    state.theaterOpen = false;
    cleanupAddedTracks();
    state.ccEnabled = false;
    state.captionsAvailable = false;
    state.theaterScrubbing = false;
    state.theaterVolumeScrubbing = false;
    state.controlsVisible = true;
    if (subtitleOverlay) {
      subtitleOverlay.hidden = true;
      subtitleOverlay.setAttribute('aria-hidden', 'true');
    }
    if (subtitleText) subtitleText.textContent = '';
    if (theaterCc) {
      theaterCc.disabled = true;
      theaterCc.setAttribute('aria-pressed', 'false');
      theaterCc.setAttribute('aria-label', 'Subtitles unavailable');
      theaterCc.title = 'No subtitles available';
    }
    if (theaterShell) {
      theaterShell.dataset.controlsVisible = 'true';
      theaterShell.dataset.playing = 'false';
    }
    if (theaterStatus) theaterStatus.textContent = '';
    video.classList.remove('video-theater-video');
    try { video.controls = true; } catch (error) { /* ignore */ }
    video.setAttribute('controls', '');
    if (theaterHomeStage && video.parentNode !== theaterHomeStage) {
      theaterHomeStage.appendChild(video);
    }
    if (reason && reason !== 'switch' && reason !== 'player-close' && reason !== 'destroy') {
      announce('Theater closed');
    }
  }

  function closeTheater({ restoreFocus = true, reason = 'api' } = {}) {
    if (!state.theaterOpen) return;
    if (theaterModal && theaterModal.isOpen()) {
      theaterModal.close({ restoreFocus, reason });
    } else {
      finalizeTheaterClosed(reason);
    }
  }

  function onTheaterCloseClick() {
    closeTheater({ restoreFocus: true, reason: 'button' });
  }

  function onTheaterFullscreenChange() {
    syncTheaterFullscreen();
  }

  function onPlayerDetails() {
    if (!state.activeVideo) return;
    fireEvent(win, doc, 'puffin:media-details', { track: state.activeVideo, opener: playerDetails || doc.activeElement });
  }

  function onPlayerTheater() {
    openTheater(playerTheater || doc.activeElement);
  }

  function openPlayer(track, opener, config = {}) {
    if (!track || !track.isVideo) return;
    if (state.theaterOpen) closeTheater({ restoreFocus: false, reason: 'switch' });
    if (state.activeVideo) {
      try { video.pause(); } catch (error) { /* ignore */ }
    }
    state.activeVideo = track;
    state.opener = opener || doc.activeElement || null;
    state.resumeApplied = false;
    state.lastSavedAt = 0;
    state.ended = false;
    const url = resolveTrackUrl(track, state.model.filesMap, urlCache);
    state.activeUrl = url || '';
    try { video.pause(); } catch (error) { /* ignore */ }
    if (url) {
      video.src = url;
    } else {
      video.removeAttribute('src');
      try { video.load(); } catch (error) { /* ignore */ }
    }
    if (track.artwork) video.setAttribute('poster', track.artwork);
    else video.removeAttribute('poster');
    video.setAttribute('aria-label', `Video: ${track.title} by ${track.artist}`);
    if (playerTitle) playerTitle.textContent = track.title;
    if (playerSubtitle) {
      playerSubtitle.textContent = [track.artist, track.album, formatDuration(track.duration)].filter(Boolean).join(' \u00b7 ');
    }
    player.hidden = false;
    panel.dataset.composition = 'media';
    content.hidden = true;
    empty.hidden = true;
    if (opener && typeof opener.focus === 'function') {
      const back = playerBack || video;
      if (back && typeof back.focus === 'function') {
        try { back.focus(); } catch (error) { /* ignore */ }
      }
    }
    announce(`Opened ${track.title}`);
    try {
      const recorded = store.recordPlay(track);
      if (recorded && typeof recorded.catch === 'function') recorded.catch(() => {});
    } catch (error) { /* ignore */ }
    if (url && config.resume !== false) {
      try {
        const started = video.play();
        if (started && typeof started.catch === 'function') started.catch(() => {});
      } catch (error) { /* autoplay can be blocked; native controls remain */ }
    }
  }

  function closePlayer({ restoreFocus = true, announceClose = true } = {}) {
    if (!state.activeVideo) return;
    if (state.theaterOpen) closeTheater({ restoreFocus: false, reason: 'player-close' });
    const track = state.activeVideo;
    const finished = state.ended;
    const videoEl = video;
    const duration = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : (track.duration || 0);
    try { videoEl.pause(); } catch (error) { /* ignore */ }
    const save = saveProgress(track, true);
    state.activeVideo = null;
    state.activeUrl = '';
    state.ended = false;
    try {
      videoEl.removeAttribute('src');
      videoEl.removeAttribute('poster');
      if (typeof videoEl.load === 'function') videoEl.load();
    } catch (error) { /* ignore */ }
    player.hidden = true;
    // Refresh dashboard data with the saved state.
    const finish = () => {
      if (state.destroyed) return;
      load();
    };
    if (save && typeof save.then === 'function') save.then(finish, finish);
    else finish();
    if (restoreFocus) {
      const opener = state.opener;
      if (opener && opener.isConnected && typeof opener.focus === 'function') {
        try { opener.focus(); } catch (error) { /* ignore */ }
      }
    }
    state.opener = null;
    if (announceClose) announce(finished ? 'Finished video' : 'Closed video player');
  }

  function openVideoById(trackId) {
    const key = String(trackId || '');
    if (!key) return false;
    const target = state.trackById.get(key);
    if (target && target.isVideo) {
      if (state.theaterOpen) closeTheater({ restoreFocus: false, reason: 'switch' });
      if (state.activeVideo) {
        state.activeVideo = null;
      }
      openPlayer(target, doc.activeElement, { resume: true });
      return true;
    }
    state.pendingVideoId = key;
    load();
    return false;
  }

  function onPanelClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const open = target.closest('[data-watch-open]');
    if (open && panel.contains(open)) {
      const track = state.trackById.get(String(open.dataset.watchOpen));
      if (track) openPlayer(track, open, { resume: true });
    }
  }

  function onInputChange() {
    state.query = searchInput ? searchInput.value : '';
    state.filter = filterSelect ? filterSelect.value : 'all';
    state.sort = sortSelect ? sortSelect.value : 'added';
    if (!state.model.videos.length) return;
    state.visible = applyFilters();
    renderGrid(state.visible);
  }

  function onClearSearch() {
    state.query = '';
    state.filter = 'all';
    if (searchInput) searchInput.value = '';
    if (filterSelect) filterSelect.value = 'all';
    if (!state.model.videos.length) return;
    state.visible = applyFilters();
    renderGrid(state.visible);
    if (searchInput && typeof searchInput.focus === 'function') searchInput.focus();
    announce('Search cleared');
  }

  function onVideoLoadedMetadata() {
    if (!state.activeVideo) return;
    if (state.theaterOpen) syncTheaterTime();
    if (state.resumeApplied) return;
    state.resumeApplied = true;
    const saved = state.progress[String(state.activeVideo.id)];
    const duration = Number(video.duration);
    if (saved && saved.position > 1 && Number.isFinite(duration) && duration > 0) {
      const ratio = saved.position / duration;
      if (ratio < 0.95) {
        try { video.currentTime = Math.min(saved.position, Math.max(0, duration - 0.5)); } catch (error) { /* ignore */ }
        announce(`Resuming ${state.activeVideo.title} at ${formatDuration(saved.position)}`);
      }
    }
    if (state.theaterOpen) syncTheaterTime();
  }

  function onVideoTimeUpdate() {
    if (!state.activeVideo) return;
    if (Number.isFinite(video.currentTime) && video.currentTime > 0) state.ended = false;
    saveProgress(state.activeVideo, false);
    if (state.theaterOpen) {
      if (state.ccEnabled) updateSubtitleOverlay();
      syncTheaterTime();
    }
  }

  function onVideoPause() {
    if (!state.activeVideo) return;
    saveProgress(state.activeVideo, true);
    if (state.theaterOpen) {
      clearTheaterTimer();
      setControlsVisible(true);
      syncTheaterUi();
    }
  }

  function onVideoEnded() {
    if (!state.activeVideo) return;
    state.ended = true;
    saveProgress(state.activeVideo, true);
    announce(`Finished ${state.activeVideo.title}`);
    if (state.theaterOpen) {
      clearTheaterTimer();
      setControlsVisible(true);
      syncTheaterUi();
    }
  }

  function onVideoPlay() {
    if (!state.theaterOpen) return;
    syncTheaterUi();
    scheduleTheaterAutoHide();
    if (state.ccEnabled) updateSubtitleOverlay();
  }

  function onVideoVolumeChange() {
    if (!state.theaterOpen) return;
    syncTheaterVolume();
  }

  function onVideoRateChange() {
    if (!state.theaterOpen) return;
    syncTheaterSpeed();
  }

  function onVideoDurationChange() {
    if (!state.theaterOpen) return;
    syncTheaterTime();
  }

  function onVideoSeeked() {
    if (!state.theaterOpen) return;
    if (state.ccEnabled) updateSubtitleOverlay();
    syncTheaterTime();
  }

  function onDocumentKeydown(event) {
    if (state.theaterOpen || event.defaultPrevented) return;
    if (!state.activeVideo) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closePlayer({ restoreFocus: true });
    }
  }

  function onTabChanged(event) {
    const detail = event && event.detail ? event.detail : {};
    const view = detail.view || detail.tab;
    if (view === 'watch') {
      load();
      return;
    }
    if (state.activeVideo) closePlayer({ restoreFocus: false, announceClose: false });
  }

  function onLibraryChanged() {
    load();
  }

  function onOpenVideo(event) {
    const detail = event && event.detail ? event.detail : {};
    if (!detail.trackId) return;
    openVideoById(detail.trackId);
  }

  function onPlayerBack() {
    closePlayer({ restoreFocus: true });
  }

  panel.addEventListener('click', onPanelClick);
  if (playerBack) playerBack.addEventListener('click', onPlayerBack);
  if (playerDetails) playerDetails.addEventListener('click', onPlayerDetails);
  if (playerTheater) playerTheater.addEventListener('click', onPlayerTheater);
  if (searchInput) searchInput.addEventListener('input', onInputChange);
  if (filterSelect) filterSelect.addEventListener('change', onInputChange);
  if (sortSelect) sortSelect.addEventListener('change', onInputChange);
  if (clearSearch) clearSearch.addEventListener('click', onClearSearch);
  video.addEventListener('loadedmetadata', onVideoLoadedMetadata);
  video.addEventListener('timeupdate', onVideoTimeUpdate);
  video.addEventListener('pause', onVideoPause);
  video.addEventListener('ended', onVideoEnded);
  video.addEventListener('play', onVideoPlay);
  video.addEventListener('volumechange', onVideoVolumeChange);
  video.addEventListener('ratechange', onVideoRateChange);
  video.addEventListener('durationchange', onVideoDurationChange);
  video.addEventListener('seeked', onVideoSeeked);
  if (theaterClose) theaterClose.addEventListener('click', onTheaterCloseClick);
  if (theaterPlay) theaterPlay.addEventListener('click', toggleTheaterPlayback);
  if (theaterCenterPlay) theaterCenterPlay.addEventListener('click', toggleTheaterPlayback);
  if (theaterMute) theaterMute.addEventListener('click', toggleTheaterMute);
  if (theaterSpeed) theaterSpeed.addEventListener('click', cycleTheaterSpeed);
  if (theaterCc) theaterCc.addEventListener('click', toggleCaptions);
  if (theaterFullscreen) theaterFullscreen.addEventListener('click', toggleTheaterFullscreen);
  if (theaterSeek) {
    theaterSeek.addEventListener('input', onTheaterSeekInput);
    theaterSeek.addEventListener('change', onTheaterSeekChange);
  }
  if (theaterVolume) {
    theaterVolume.addEventListener('input', onTheaterVolumeInput);
    theaterVolume.addEventListener('change', onTheaterVolumeChange);
  }
  if (theater) {
    theater.addEventListener('pointermove', onTheaterActivity);
    theater.addEventListener('pointerdown', onTheaterActivity);
    theater.addEventListener('keydown', onTheaterActivity);
    theater.addEventListener('touchstart', onTheaterActivity);
    theater.addEventListener('focusin', onTheaterFocusIn);
    theater.addEventListener('focusout', onTheaterFocusOut);
  }
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener(TAB_CHANGE_EVENT, onTabChanged);
    doc.addEventListener(LIBRARY_CHANGED_EVENT, onLibraryChanged);
    doc.addEventListener(WATCH_OPEN_VIDEO_EVENT, onOpenVideo);
    doc.addEventListener('keydown', onDocumentKeydown);
    doc.addEventListener('fullscreenchange', onTheaterFullscreenChange);
  }
  syncTheaterFullscreen();

  load();

  return {
    refresh: () => load(),
    getVisible: () => state.visible.slice(),
    getContinueWatching: () => state.continueList.slice(),
    getRecentlyWatched: () => state.recentList.slice(),
    openVideo: (trackId) => openVideoById(trackId),
    closeVideo: () => closePlayer({ restoreFocus: true }),
    getActiveVideoId: () => (state.activeVideo ? String(state.activeVideo.id) : ''),
    openTheater: (opener) => openTheater(opener),
    closeTheater: () => closeTheater({ restoreFocus: true, reason: 'api' }),
    isTheaterOpen: () => Boolean(state.theaterOpen),
    destroy() {
      if (state.destroyed) return;
      state.destroyed = true;
      state.requestId += 1;
      if (state.theaterOpen) closeTheater({ restoreFocus: false, reason: 'destroy' });
      clearTheaterTimer();
      cleanupAddedTracks();
      if (state.activeVideo) {
        const track = state.activeVideo;
        saveProgress(track, true);
        state.activeVideo = null;
        try { video.pause(); } catch (error) { /* ignore */ }
      }
      panel.removeEventListener('click', onPanelClick);
      if (playerBack) playerBack.removeEventListener('click', onPlayerBack);
      if (playerDetails) playerDetails.removeEventListener('click', onPlayerDetails);
      if (playerTheater) playerTheater.removeEventListener('click', onPlayerTheater);
      if (searchInput) searchInput.removeEventListener('input', onInputChange);
      if (filterSelect) filterSelect.removeEventListener('change', onInputChange);
      if (sortSelect) sortSelect.removeEventListener('change', onInputChange);
      if (clearSearch) clearSearch.removeEventListener('click', onClearSearch);
      video.removeEventListener('loadedmetadata', onVideoLoadedMetadata);
      video.removeEventListener('timeupdate', onVideoTimeUpdate);
      video.removeEventListener('pause', onVideoPause);
      video.removeEventListener('ended', onVideoEnded);
      video.removeEventListener('play', onVideoPlay);
      video.removeEventListener('volumechange', onVideoVolumeChange);
      video.removeEventListener('ratechange', onVideoRateChange);
      video.removeEventListener('durationchange', onVideoDurationChange);
      video.removeEventListener('seeked', onVideoSeeked);
      if (theaterClose) theaterClose.removeEventListener('click', onTheaterCloseClick);
      if (theaterPlay) theaterPlay.removeEventListener('click', toggleTheaterPlayback);
      if (theaterCenterPlay) theaterCenterPlay.removeEventListener('click', toggleTheaterPlayback);
      if (theaterMute) theaterMute.removeEventListener('click', toggleTheaterMute);
      if (theaterSpeed) theaterSpeed.removeEventListener('click', cycleTheaterSpeed);
      if (theaterCc) theaterCc.removeEventListener('click', toggleCaptions);
      if (theaterFullscreen) theaterFullscreen.removeEventListener('click', toggleTheaterFullscreen);
      if (theaterSeek) {
        theaterSeek.removeEventListener('input', onTheaterSeekInput);
        theaterSeek.removeEventListener('change', onTheaterSeekChange);
      }
      if (theaterVolume) {
        theaterVolume.removeEventListener('input', onTheaterVolumeInput);
        theaterVolume.removeEventListener('change', onTheaterVolumeChange);
      }
      if (theater) {
        theater.removeEventListener('pointermove', onTheaterActivity);
        theater.removeEventListener('pointerdown', onTheaterActivity);
        theater.removeEventListener('keydown', onTheaterActivity);
        theater.removeEventListener('touchstart', onTheaterActivity);
        theater.removeEventListener('focusin', onTheaterFocusIn);
        theater.removeEventListener('focusout', onTheaterFocusOut);
      }
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener(TAB_CHANGE_EVENT, onTabChanged);
        doc.removeEventListener(LIBRARY_CHANGED_EVENT, onLibraryChanged);
        doc.removeEventListener(WATCH_OPEN_VIDEO_EVENT, onOpenVideo);
        doc.removeEventListener('keydown', onDocumentKeydown);
        doc.removeEventListener('fullscreenchange', onTheaterFullscreenChange);
      }
      if (theaterModal) theaterModal.destroy();
      if (continueCarousel && typeof continueCarousel.destroy === 'function') continueCarousel.destroy();
      if (recentCarousel && typeof recentCarousel.destroy === 'function') recentCarousel.destroy();
      urlCache.revokeAll();
      player.hidden = true;
    },
  };
}
