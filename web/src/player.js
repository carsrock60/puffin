/* Puffin Phase 2 — player dock & full-screen music player, extended in
 * Phase 4 to play real audio files from the local library through an <audio>
 * element while keeping the simulated preview timeline for seeded tracks. */
export const PLAYER_STATE_KEY = 'puffin.player.v1';
export const PLAYER_STORAGE_KEY = PLAYER_STATE_KEY;
export const EQUALIZER_STORAGE_KEY = 'puffin.equalizer';

export const PLAYER_SPEEDS = Object.freeze([0.75, 1, 1.25, 1.5, 2]);
export const PLAYER_REPEAT_MODES = Object.freeze(['off', 'all', 'one']);
export const PLAYER_REPEAT_LABELS = Object.freeze({
  off: 'Repeat off',
  all: 'Repeat all',
  one: 'Repeat one',
});

export const EQUALIZER_FREQUENCIES = Object.freeze([
  31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000,
]);

export const EQUALIZER_PRESETS = Object.freeze({
  flat: Object.freeze({ bands: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), preamp: 0 }),
  rock: Object.freeze({ bands: Object.freeze([4, 3, 1, -1, -2, 0, 2, 3, 4, 4]), preamp: 0 }),
  pop: Object.freeze({ bands: Object.freeze([-1, 2, 4, 5, 3, 0, -1, -1, 1, 2]), preamp: 0 }),
  classical: Object.freeze({ bands: Object.freeze([4, 3, 1, -1, -2, -1, 1, 3, 4, 5]), preamp: 0 }),
  vocal: Object.freeze({ bands: Object.freeze([-3, -2, 0, 2, 4, 5, 4, 2, 0, -1]), preamp: 0 }),
  hiphop: Object.freeze({ bands: Object.freeze([5, 5, 3, 1, -1, -1, 1, 2, 3, 4]), preamp: 0 }),
});

export const EQUALIZER_PRESET_LABELS = Object.freeze({
  flat: 'Flat',
  rock: 'Rock',
  pop: 'Pop',
  classical: 'Classical',
  vocal: 'Vocal Boost',
  hiphop: 'Hip Hop',
  custom: 'Custom',
});

export const PREVIEW_TRACKS = Object.freeze([
  Object.freeze({
    id: 'harbor-lights',
    title: 'Harbor Lights',
    artist: 'Coastal Static',
    album: 'Harbor Lights',
    artwork: '/artwork/harbor-lights.svg',
    monogram: 'HL',
    duration: 222,
    lyrics: Object.freeze([
      Object.freeze({ time: 0, text: 'Harbor lights are drawing lines across the water' }),
      Object.freeze({ time: 30, text: 'Every mast a quiet needle pointing home' }),
      Object.freeze({ time: 62, text: 'We keep the kettle warm and let the evening settle' }),
      Object.freeze({ time: 96, text: 'The radio repeats the names we used to know' }),
      Object.freeze({ time: 130, text: 'Hold the tide a moment longer, let it pass us by' }),
      Object.freeze({ time: 164, text: 'Morning finds the harbor humming low and slow' }),
      Object.freeze({ time: 196, text: 'Harbor lights, stay with us tonight' }),
    ]),
  }),
  Object.freeze({
    id: 'low-tide',
    title: 'Low Tide',
    artist: 'Glass Ferry',
    album: 'Low Tide',
    artwork: '/artwork/low-tide.svg',
    monogram: 'LT',
    duration: 248,
    lyrics: Object.freeze([
      Object.freeze({ time: 0, text: 'Low tide, and the stones are showing through' }),
      Object.freeze({ time: 34, text: 'A slow walk out to where the water used to be' }),
      Object.freeze({ time: 74, text: 'Nothing here is lost, it only waits below' }),
      Object.freeze({ time: 112, text: 'Glass along the ferry wake, a thin and silver sound' }),
      Object.freeze({ time: 152, text: 'Call my name across the flats and I will turn around' }),
      Object.freeze({ time: 190, text: 'Every wave comes back again, a patient kind of grace' }),
      Object.freeze({ time: 224, text: 'Low tide, let the quiet hold us here' }),
    ]),
  }),
  Object.freeze({
    id: 'copper-sky',
    title: 'Copper Sky',
    artist: 'Marlow',
    album: 'Copper Sky',
    artwork: '/artwork/copper-sky.svg',
    monogram: 'CS',
    duration: 198,
    lyrics: Object.freeze([
      Object.freeze({ time: 0, text: 'Copper sky behind the rooftops, fading into blue' }),
      Object.freeze({ time: 28, text: 'We were counting streetlights like a patient clock' }),
      Object.freeze({ time: 58, text: 'Every window holds a version of the afternoon' }),
      Object.freeze({ time: 86, text: 'Take the long way home and let the evening talk' }),
      Object.freeze({ time: 116, text: 'There is copper in the air and gold along the road' }),
      Object.freeze({ time: 146, text: 'Keep the engine running soft, we are almost home' }),
      Object.freeze({ time: 174, text: 'Copper sky, carry us inside' }),
    ]),
  }),
]);

import { safeImageUrl } from './library-data.js';

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'a[href]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function toNumber(value) {
  const n = typeof value === 'number' ? value : Number.parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

function roundHalf(value) {
  return Math.round(value * 2) / 2;
}

export function formatTime(seconds) {
  const safe = Math.max(0, Math.floor(toNumber(seconds)));
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

function formatSpeed(speed) {
  return `${speed}×`;
}

function initialsOf(text) {
  return String(text || '')
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+/u, ''))
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('') || 'PF';
}

function bandLabel(frequency) {
  return frequency >= 1000 ? `${frequency / 1000}k` : String(frequency);
}

function safeTrackSource(value) {
  const source = String(value || '').trim();
  if (!source) return '';
  if (/^https:\/\//i.test(source)) return source;
  if (/^blob:/i.test(source)) return source;
  if (/^\//.test(source) && !source.startsWith('//')) return source;
  if (/^data:audio\//i.test(source)) return source;
  return '';
}

function safeArtworkUrl(value) {
  return safeImageUrl(value);
}

function safeRead(win, key) {
  try {
    const raw = win.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

function safeWrite(win, key, value) {
  try {
    win.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    /* Storage may be blocked (private mode/quota); player still works in memory. */
  }
}

function normalizeTracks(input) {
  if (!Array.isArray(input) || !input.length) return PREVIEW_TRACKS.map((track) => ({
    ...track,
    lyrics: track.lyrics.map((line) => ({ ...line })),
  }));
  return input.map((track, index) => {
    const duration = Math.max(1, toNumber(track && track.duration) || 1);
    const lyrics = Array.isArray(track && track.lyrics)
      ? track.lyrics
        .map((line) => ({ time: Math.max(0, toNumber(line && line.time)), text: String((line && line.text) || '') }))
        .filter((line) => line.text)
        .sort((a, b) => a.time - b.time)
      : [];
    return {
      id: String((track && track.id) || `track-${index}`),
      title: String((track && track.title) || 'Untitled track'),
      artist: String((track && track.artist) || 'Unknown artist'),
      album: String((track && track.album) || (track && track.title) || 'Untitled'),
      monogram: String((track && track.monogram) || initialsOf(track && track.title)),
      duration,
      lyrics,
      src: safeTrackSource(track && track.src),
      artwork: safeArtworkUrl(track && track.artwork),
      mediaType: track && track.mediaType === 'video' ? 'video' : 'audio',
      fileId: String((track && track.fileId) || ''),
    };
  });
}

export function initPlayer(doc, win, options = {}) {
  if (!doc || !win) return null;
  const playerKey = options.storageKey || PLAYER_STORAGE_KEY;
  const root = doc.documentElement;
  const appShell = doc.querySelector('.app-shell');

  const el = (id) => doc.getElementById(id);
  const mediaPlayer = el('media-player');
  const fullscreen = el('player-fullscreen');
  if (!mediaPlayer || !fullscreen) return null;

  const refs = {
    mediaPlayer,
    fullscreen,
    reveal: el('player-reveal'),
    close: el('player-close'),
    more: el('player-more'),
    moreMenu: el('player-more-menu'),
    trackZone: doc.querySelector('.player-zone-track'),
    iconRow: doc.querySelector('.player-icon-row'),
    actionsZone: doc.querySelector('.player-zone-actions'),
    title: el('player-title'),
    artist: el('player-artist'),
    artworkMonogram: el('player-artwork-monogram'),
    artworkFrame: doc.querySelector('.player-artwork'),
    previewBadge: doc.querySelector('.player-preview-badge'),
    visualizer: el('player-visualizer'),
    currentTime: el('player-current-time'),
    duration: el('player-duration'),
    status: el('player-status'),
    fsTitle: el('player-fullscreen-title'),
    fsArtist: el('player-fullscreen-artist'),
    fsMonogram: el('player-fs-monogram'),
    fsArtworkFrame: doc.querySelector('.player-fs-artwork'),
    fsPreview: doc.querySelector('.player-fs-preview'),
    fsAlbum: el('player-fs-album'),
    fsCurrentTime: el('player-fs-current-time'),
    fsDuration: el('player-fs-duration'),
    fsClose: el('player-fullscreen-close'),
    lyricsList: el('player-lyrics-list'),
    lyricsEmpty: el('player-lyrics-empty'),
    queueList: el('player-queue-list'),
    eqForm: el('equalizer-form'),
    eqEnabled: el('equalizer-enabled'),
    eqPreset: el('equalizer-preset'),
    eqBands: el('equalizer-bands'),
    eqPreamp: el('equalizer-preamp'),
    eqPreampValue: el('equalizer-preamp-value'),
    eqPreampGuide: el('equalizer-preamp-guide'),
    eqPresetName: el('equalizer-preset-name'),
    eqPresetSave: el('equalizer-preset-save'),
    eqPresetDelete: el('equalizer-preset-delete'),
    eqPresetStatus: el('equalizer-preset-status'),
    eqScrollHint: el('equalizer-scroll-hint'),
  };

  const state = {
    tracks: normalizeTracks(options.tracks),
    index: 0,
    position: 0,
    playing: false,
    volume: 0.8,
    muted: false,
    speed: 1,
    shuffle: false,
    repeat: 'off',
    fullscreen: false,
    opener: null,
    pane: 'lyrics',
    activeLyric: -1,
    timer: null,
    lastTick: 0,
    destroyed: false,
    moreMode: false,
    audio: null,
    audioTrackId: '',
    artworkImage: null,
    fsArtworkImage: null,
    eq: {
      enabled: false,
      preset: 'flat',
      preamp: 0,
      bands: new Array(EQUALIZER_FREQUENCIES.length).fill(0),
      customPresets: [],
    },
    cleanups: [],
  };

  // ---- dock geometry, clearance & mobile action overflow --------------------
  const secondaryButtons = refs.iconRow
    ? Array.from(refs.iconRow.querySelectorAll('button')).filter((button) => button !== refs.close)
    : [];
  let closeReturnNext = refs.close ? refs.close.nextElementSibling : null;
  let lastClearance = null;

  function viewportWidth() {
    const width = Number(win.innerWidth);
    return Number.isFinite(width) && width > 0 ? width : root.clientWidth || 0;
  }

  function isNarrowViewport() {
    const width = viewportWidth();
    return width > 0 && width <= 1023;
  }

  function isMobileViewport() {
    const width = viewportWidth();
    return width > 0 && width <= 639;
  }

  function visibleDockControl() {
    if (refs.mediaPlayer && !refs.mediaPlayer.hidden) return refs.mediaPlayer;
    if (refs.reveal && !refs.reveal.hidden) return refs.reveal;
    return null;
  }

  function setDockClearance(value) {
    if (value === null) {
      if (lastClearance !== null) {
        root.style.removeProperty('--dock-clearance');
        lastClearance = null;
      }
      return;
    }
    const next = `${value}px`;
    if (lastClearance === next) return;
    root.style.setProperty('--dock-clearance', next);
    lastClearance = next;
  }

  function updateDockClearance() {
    if (isNarrowViewport() && root.classList.contains('drawer-open')) {
      setDockClearance(0);
      return;
    }
    const control = visibleDockControl();
    if (!control) {
      setDockClearance(0);
      return;
    }
    const viewportHeight = Number(win.innerHeight) || root.clientHeight || 0;
    const rect = typeof control.getBoundingClientRect === 'function'
      ? control.getBoundingClientRect()
      : null;
    if (rect && rect.height > 0 && viewportHeight > 0) {
      setDockClearance(Math.max(0, Math.round(viewportHeight - rect.top + 20)));
      return;
    }
    // Before the first layout measurement, fall back to the declared dock space.
    setDockClearance(null);
  }

  function placeCloseForLayout() {
    if (!refs.close || !refs.trackZone || !refs.iconRow) return;
    if (isMobileViewport()) {
      if (refs.close.parentElement !== refs.trackZone) {
        if (refs.close.parentElement === refs.iconRow) {
          closeReturnNext = refs.close.nextElementSibling;
        }
        refs.trackZone.appendChild(refs.close);
      }
      return;
    }
    if (refs.close.parentElement === refs.trackZone) {
      if (closeReturnNext && closeReturnNext.parentElement === refs.iconRow) {
        refs.iconRow.insertBefore(refs.close, closeReturnNext);
      } else {
        refs.iconRow.appendChild(refs.close);
      }
      closeReturnNext = null;
    }
  }

  function isMoreMenuOpen() {
    return Boolean(refs.moreMenu && !refs.moreMenu.hidden);
  }

  function closeMoreMenu({ restoreFocus = false } = {}) {
    if (!isMoreMenuOpen()) return false;
    refs.moreMenu.hidden = true;
    if (refs.more) {
      refs.more.setAttribute('aria-expanded', 'false');
      if (restoreFocus && typeof refs.more.focus === 'function') refs.more.focus();
    }
    return true;
  }

  function openMoreMenu() {
    if (!refs.moreMenu || !refs.more) return;
    refs.moreMenu.hidden = false;
    refs.more.setAttribute('aria-expanded', 'true');
  }

  function toggleMoreMenu() {
    if (isMoreMenuOpen()) closeMoreMenu();
    else openMoreMenu();
  }

  function actionControlWidth(button) {
    if (typeof button.getBoundingClientRect === 'function') {
      const rect = button.getBoundingClientRect();
      if (rect && rect.width > 0) return rect.width;
    }
    return button.id === 'player-speed' ? 46 : 44;
  }

  function requiredActionWidth() {
    return secondaryButtons.reduce((total, button) => total + actionControlWidth(button), 0);
  }

  function applyMoreMode(compact) {
    if (!refs.actionsZone || !refs.iconRow || !refs.moreMenu || !refs.more) return;
    const next = Boolean(compact);
    if (next === state.moreMode) return;
    state.moreMode = next;
    closeMoreMenu({ restoreFocus: false });
    if (next) {
      secondaryButtons.forEach((button) => refs.moreMenu.appendChild(button));
      refs.actionsZone.dataset.moreMode = 'true';
      refs.more.hidden = false;
    } else {
      const before = refs.close && refs.close.parentElement === refs.iconRow ? refs.close : null;
      secondaryButtons.forEach((button) => refs.iconRow.insertBefore(button, before));
      delete refs.actionsZone.dataset.moreMode;
      refs.more.hidden = true;
    }
  }

  function evaluateMoreMode() {
    if (!refs.actionsZone || !refs.iconRow) return;
    if (!refs.mediaPlayer || refs.mediaPlayer.hidden) return;
    if (!isMobileViewport()) {
      applyMoreMode(false);
      return;
    }
    const iconWidth = refs.iconRow.clientWidth || 0;
    const actionsWidth = refs.actionsZone.clientWidth || 0;
    const available = iconWidth > 0 ? iconWidth : actionsWidth;
    if (!available) return;
    applyMoreMode(available < requiredActionWidth());
  }

  function refreshDockLayout() {
    placeCloseForLayout();
    evaluateMoreMode();
    updateDockClearance();
  }

  function initDockLayout() {
    on(win, 'resize', refreshDockLayout);
    on(win, 'orientationchange', refreshDockLayout);
    const visualViewport = win.visualViewport;
    if (visualViewport && typeof visualViewport.addEventListener === 'function') {
      on(visualViewport, 'resize', refreshDockLayout);
    }
    if (typeof win.matchMedia === 'function') {
      let mobileMedia = null;
      try {
        mobileMedia = win.matchMedia('(max-width: 639px)');
      } catch (error) {
        mobileMedia = null;
      }
      if (mobileMedia) {
        const handleChange = () => refreshDockLayout();
        if (typeof mobileMedia.addEventListener === 'function') {
          mobileMedia.addEventListener('change', handleChange);
          state.cleanups.push(() => mobileMedia.removeEventListener('change', handleChange));
        } else if (typeof mobileMedia.addListener === 'function') {
          mobileMedia.addListener(handleChange);
          state.cleanups.push(() => mobileMedia.removeListener(handleChange));
        }
      }
    }
    if (typeof win.ResizeObserver === 'function') {
      const observer = new win.ResizeObserver(() => refreshDockLayout());
      [refs.mediaPlayer, refs.reveal, refs.actionsZone, refs.iconRow].forEach((node) => {
        if (node) observer.observe(node);
      });
      state.cleanups.push(() => observer.disconnect());
    }
    if (typeof win.MutationObserver === 'function') {
      let drawerOpen = root.classList.contains('drawer-open');
      const drawerObserver = new win.MutationObserver(() => {
        const next = root.classList.contains('drawer-open');
        if (next === drawerOpen) return;
        drawerOpen = next;
        updateDockClearance();
      });
      drawerObserver.observe(root, { attributes: true, attributeFilter: ['class'] });
      state.cleanups.push(() => drawerObserver.disconnect());
    }
    if (refs.more) on(refs.more, 'click', toggleMoreMenu);
    on(doc, 'click', (event) => {
      if (!isMoreMenuOpen()) return;
      const target = event.target;
      if (refs.more && target && refs.more.contains(target)) return;
      if (refs.moreMenu && target && refs.moreMenu.contains(target)) return;
      closeMoreMenu({ restoreFocus: false });
    });
    state.cleanups.push(() => root.style.removeProperty('--dock-clearance'));
    refreshDockLayout();
  }

  // ---- persisted player settings -------------------------------------------
  const storedPlayer = safeRead(win, playerKey);
  if (storedPlayer && typeof storedPlayer === 'object') {
    const volume = toNumber(storedPlayer.volume);
    state.volume = clamp(Number.isFinite(volume) && storedPlayer.volume !== undefined ? volume : 0.8, 0, 1);
    state.muted = Boolean(storedPlayer.muted);
    state.speed = PLAYER_SPEEDS.includes(storedPlayer.speed) ? storedPlayer.speed : 1;
    state.shuffle = Boolean(storedPlayer.shuffle);
    state.repeat = PLAYER_REPEAT_MODES.includes(storedPlayer.repeat) ? storedPlayer.repeat : 'off';
  }

  function persistPlayer() {
    safeWrite(win, playerKey, {
      volume: Math.round(state.volume * 100) / 100,
      muted: state.muted,
      speed: state.speed,
      shuffle: state.shuffle,
      repeat: state.repeat,
    });
  }

  // ---- persisted equalizer --------------------------------------------------
  const storedEq = safeRead(win, EQUALIZER_STORAGE_KEY);
  function normalizeEqCustomPresets(list) {
    if (!Array.isArray(list)) return [];
    const seenIds = new Set();
    const seenNames = new Set();
    const out = [];
    for (const item of list) {
      if (out.length >= 16) break;
      if (!item || typeof item !== 'object') continue;
      const name = String(item.name || '').replace(/\s+/g, ' ').trim().slice(0, 32);
      if (!name) continue;
      const lower = name.toLowerCase();
      if (seenNames.has(lower)) continue;
      let id = String(item.id || '').replace(/^custom:/, '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
      if (!id || seenIds.has(id)) id = `preset-${Date.now().toString(36)}-${out.length + 1}`;
      if (seenIds.has(id)) continue;
      const bands = EQUALIZER_FREQUENCIES.map((_, index) => {
        const raw = Array.isArray(item.bands) ? item.bands[index] : 0;
        return clamp(roundHalf(toNumber(raw)), -12, 12);
      });
      out.push({
        id,
        name,
        preamp: clamp(roundHalf(toNumber(item.preamp)), -12, 6),
        bands,
      });
      seenIds.add(id);
      seenNames.add(lower);
    }
    return out;
  }
  function normalizeEqState(input) {
    const source = input && typeof input === 'object' ? input : {};
    const customPresets = normalizeEqCustomPresets(source.customPresets);
    let preset = 'flat';
    if (source.preset === 'custom') preset = 'custom';
    else if (typeof source.preset === 'string' && source.preset.startsWith('custom:')) {
      const id = source.preset.slice(7);
      preset = customPresets.some((item) => item.id === id) ? `custom:${id}` : 'custom';
    } else if (Object.prototype.hasOwnProperty.call(EQUALIZER_PRESETS, source.preset)) {
      preset = source.preset;
    }
    const bands = EQUALIZER_FREQUENCIES.map((_, index) => {
      const raw = Array.isArray(source.bands) ? source.bands[index] : 0;
      return clamp(roundHalf(toNumber(raw)), -12, 12);
    });
    return {
      enabled: Boolean(source.enabled),
      preset,
      preamp: clamp(roundHalf(toNumber(source.preamp)), -12, 6),
      bands,
      customPresets,
    };
  }
  if (storedEq) state.eq = normalizeEqState(storedEq);

  function persistEq() {
    safeWrite(win, EQUALIZER_STORAGE_KEY, {
      enabled: state.eq.enabled,
      preset: state.eq.preset,
      preamp: state.eq.preamp,
      bands: state.eq.bands.slice(),
      customPresets: state.eq.customPresets.map((preset) => ({
        id: preset.id,
        name: preset.name,
        preamp: preset.preamp,
        bands: preset.bands.slice(),
      })),
    });
  }

  // ---- helpers --------------------------------------------------------------
  const currentTrack = () => state.tracks[state.index] || state.tracks[0];

  function reducedMotion() {
    if (root.dataset.reduceMotion === 'true') return true;
    if (typeof win.matchMedia === 'function') {
      try {
        return win.matchMedia('(prefers-reduced-motion: reduce)').matches;
      } catch (error) {
        return false;
      }
    }
    return false;
  }

  function announce(message) {
    if (!refs.status) return;
    refs.status.textContent = message;
  }

  function on(target, type, handler, opts) {
    if (!target || typeof target.addEventListener !== 'function') return;
    target.addEventListener(type, handler, opts);
    state.cleanups.push(() => target.removeEventListener(type, handler, opts));
  }

  function isRealTrack(track) {
    return Boolean(track && track.src);
  }

  function syncArtworkGlyph(container, className, kind) {
    if (!container) return;
    let glyph = container.querySelector(`.${className}`);
    if (glyph && glyph.dataset.kind === kind) return;
    if (!glyph) {
      glyph = doc.createElement('span');
      glyph.className = className;
      glyph.setAttribute('aria-hidden', 'true');
      container.appendChild(glyph);
    }
    glyph.dataset.kind = kind;
    glyph.textContent = '';
    const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const paths = kind === 'video'
      ? [['M4 6h16v12H4z', 'none'], ['M10 9l5 3-5 3V9Z', 'currentColor']]
      : [
        ['M9 18V5l10-2v13', 'none'],
        ['M3 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'none'],
        ['M13 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'none'],
      ];
    paths.forEach(([d, fill]) => {
      const path = doc.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      if (fill !== 'none') path.setAttribute('fill', fill);
      svg.appendChild(path);
    });
    glyph.appendChild(svg);
  }

  function syncArtworkImage(container, current, url, className) {
    if (!container) return current;
    if (!url) {
      if (current) current.hidden = true;
      container.removeAttribute('data-has-artwork');
      container.dataset.artState = 'none';
      return current;
    }
    let img = current && current.isConnected ? current : container.querySelector(`img.${className}`);
    if (!img) {
      img = doc.createElement('img');
      img.className = className;
      img.alt = '';
      img.setAttribute('decoding', 'async');
      img.addEventListener('load', () => {
        container.dataset.artState = 'ready';
        container.setAttribute('data-has-artwork', 'true');
      });
      img.addEventListener('error', () => {
        img.hidden = true;
        container.removeAttribute('data-has-artwork');
        container.dataset.artState = 'none';
      });
      container.appendChild(img);
    }
    img.hidden = false;
    if (img.getAttribute('src') !== url) {
      container.dataset.artState = 'loading';
      container.removeAttribute('data-has-artwork');
      img.src = url;
      return img;
    }
    if (img.complete && img.naturalWidth > 0) {
      container.dataset.artState = 'ready';
      container.setAttribute('data-has-artwork', 'true');
    } else if (!container.dataset.artState || container.dataset.artState === 'none') {
      container.dataset.artState = 'loading';
    }
    return img;
  }

  function ensureAudio() {
    if (state.audio) return state.audio;
    let audio = null;
    try {
      if (typeof win.Audio === 'function') audio = new win.Audio();
      else if (doc && typeof doc.createElement === 'function') audio = doc.createElement('audio');
    } catch (error) {
      audio = null;
    }
    if (!audio) return null;
    try { audio.preload = 'metadata'; } catch (error) { /* ignore */ }
    on(audio, 'loadedmetadata', onAudioLoadedMetadata);
    on(audio, 'durationchange', onAudioLoadedMetadata);
    on(audio, 'timeupdate', onAudioTimeUpdate);
    on(audio, 'ended', onAudioEnded);
    on(audio, 'error', onAudioError);
    state.audio = audio;
    state.audioTrackId = '';
    return audio;
  }

  function syncAudioSettings() {
    const audio = state.audio;
    if (!audio) return;
    try { audio.volume = clamp(state.volume, 0, 1); } catch (error) { /* ignore */ }
    try { audio.muted = Boolean(state.muted); } catch (error) { /* ignore */ }
    try {
      audio.playbackRate = state.speed;
      audio.defaultPlaybackRate = state.speed;
    } catch (error) { /* ignore */ }
  }

  function pauseAudio() {
    if (!state.audio) return;
    try { state.audio.pause(); } catch (error) { /* ignore */ }
  }

  function detachAudio() {
    if (!state.audio) return;
    pauseAudio();
    try {
      if (typeof state.audio.removeAttribute === 'function') state.audio.removeAttribute('src');
      else state.audio.src = '';
    } catch (error) { /* ignore */ }
    try {
      if (typeof state.audio.load === 'function') state.audio.load();
    } catch (error) { /* ignore */ }
    state.audioTrackId = '';
  }

  function playAudioSilently() {
    const audio = state.audio;
    if (!audio) return;
    syncAudioSettings();
    try {
      if (typeof audio.play !== 'function') return;
      const started = audio.play();
      if (started && typeof started.catch === 'function') {
        started.catch(() => {
          if (state.destroyed || !state.playing) return;
          state.playing = false;
          stopTimer();
          syncTransportUi();
          rebuildQueue();
          announce(`Could not play ${currentTrack().title}`);
        });
      }
    } catch (error) {
      if (!state.destroyed && state.playing) {
        state.playing = false;
        stopTimer();
        syncTransportUi();
        rebuildQueue();
        announce(`Could not play ${currentTrack().title}`);
      }
    }
  }

  function loadAudioForTrack(track, { autoplay = false } = {}) {
    if (!isRealTrack(track)) {
      if (state.audio && state.audioTrackId) detachAudio();
      return;
    }
    const audio = ensureAudio();
    if (!audio) return;
    const id = String(track.id);
    if (state.audioTrackId !== id) {
      pauseAudio();
      state.audioTrackId = id;
      try { audio.src = track.src; } catch (error) {
        try { audio.setAttribute('src', track.src); } catch (innerError) { /* ignore */ }
      }
      try {
        if (typeof audio.load === 'function') audio.load();
      } catch (error) { /* ignore */ }
      try { audio.currentTime = 0; } catch (error) { /* ignore */ }
    }
    syncAudioSettings();
    if (autoplay) playAudioSilently();
  }

  function onAudioLoadedMetadata() {
    if (!state.audio) return;
    const track = currentTrack();
    if (!isRealTrack(track) || state.audioTrackId !== String(track.id)) return;
    const duration = Number(state.audio.duration);
    if (Number.isFinite(duration) && duration > 0) {
      track.duration = duration;
      updateTrackInfo();
      updateTimelineUi();
      rebuildQueue();
    }
  }

  function onAudioTimeUpdate() {
    if (!state.audio) return;
    const track = currentTrack();
    if (!isRealTrack(track) || state.audioTrackId !== String(track.id)) return;
    const time = Number(state.audio.currentTime);
    if (!Number.isFinite(time)) return;
    state.position = clamp(time, 0, track.duration || time);
    updateTimelineUi();
    updateLyrics();
  }

  function onAudioEnded() {
    const track = currentTrack();
    if (!isRealTrack(track) || state.audioTrackId !== String(track.id)) return;
    handleTrackEnd();
  }

  function onAudioError() {
    const track = currentTrack();
    if (!isRealTrack(track) || state.audioTrackId !== String(track.id)) return;
    if (!state.playing) return;
    state.playing = false;
    stopTimer();
    syncTransportUi();
    rebuildQueue();
    announce(`Could not play ${track.title}`);
  }

  function setRangeProgress(input, value, min, max) {
    if (!input) return;
    const span = max - min;
    const percent = span > 0 ? clamp(((value - min) / span) * 100, 0, 100) : 0;
    input.style.setProperty('--range-progress', `${percent.toFixed(1)}%`);
  }

  // ---- rendering ------------------------------------------------------------
  function updateTrackInfo() {
    const track = currentTrack();
    if (refs.title) refs.title.textContent = track.title;
    if (refs.artist) refs.artist.textContent = track.artist;
    if (refs.artworkMonogram) refs.artworkMonogram.textContent = track.monogram;
    if (refs.fsTitle) refs.fsTitle.textContent = track.title;
    if (refs.fsArtist) refs.fsArtist.textContent = track.artist;
    if (refs.fsMonogram) refs.fsMonogram.textContent = track.monogram;
    if (refs.fsAlbum) {
      const albumText = track.album && track.album !== track.title ? track.album : '';
      refs.fsAlbum.textContent = albumText;
      refs.fsAlbum.hidden = !albumText;
    }
    if (refs.duration) refs.duration.textContent = formatTime(track.duration);
    if (refs.fsDuration) refs.fsDuration.textContent = formatTime(track.duration);
    const real = isRealTrack(track);
    if (refs.previewBadge) refs.previewBadge.hidden = real;
    if (refs.fsPreview) refs.fsPreview.hidden = real;
    const kind = track.mediaType === 'video' ? 'video' : 'audio';
    syncArtworkGlyph(refs.artworkFrame, 'player-artwork-glyph', kind);
    syncArtworkGlyph(refs.fsArtworkFrame, 'player-fs-artwork-glyph', kind);
    const artwork = safeArtworkUrl(track.artwork);
    state.artworkImage = syncArtworkImage(refs.artworkFrame, state.artworkImage, artwork, 'player-artwork-image');
    state.fsArtworkImage = syncArtworkImage(refs.fsArtworkFrame, state.fsArtworkImage, artwork, 'player-fs-artwork-image');
  }

  function syncTransportUi() {
    refs.mediaPlayer.dataset.playing = String(state.playing);
    doc.querySelectorAll('[data-player-action="toggle"]').forEach((button) => {
      const label = state.playing ? 'Pause' : 'Play';
      button.setAttribute('aria-pressed', String(state.playing));
      button.setAttribute('aria-label', label);
      button.title = label;
    });
  }

  function updateTimelineUi() {
    const track = currentTrack();
    const position = clamp(state.position, 0, track.duration);
    const current = formatTime(position);
    const total = formatTime(track.duration);
    if (refs.currentTime) refs.currentTime.textContent = current;
    if (refs.fsCurrentTime) refs.fsCurrentTime.textContent = current;
    if (refs.duration) refs.duration.textContent = total;
    if (refs.fsDuration) refs.fsDuration.textContent = total;
    const ratio = track.duration > 0 ? position / track.duration : 0;
    doc.querySelectorAll('[data-player-range="seek"]').forEach((input) => {
      const value = Math.round(ratio * 1000);
      input.value = String(value);
      setRangeProgress(input, value, 0, 1000);
      input.setAttribute('aria-valuetext', `${current} of ${total}`);
    });
  }

  function syncSettingsUi() {
    doc.querySelectorAll('[data-player-action="shuffle"]').forEach((button) => {
      button.setAttribute('aria-pressed', String(state.shuffle));
      button.setAttribute('aria-label', state.shuffle ? 'Shuffle on' : 'Shuffle off');
      button.title = state.shuffle ? 'Shuffle on' : 'Shuffle off';
    });
    const repeatLabel = PLAYER_REPEAT_LABELS[state.repeat];
    doc.querySelectorAll('[data-player-action="repeat"]').forEach((button) => {
      button.setAttribute('aria-pressed', String(state.repeat !== 'off'));
      button.dataset.repeat = state.repeat;
      button.setAttribute('aria-label', repeatLabel);
      button.title = repeatLabel;
    });
    const repeatOne = el('player-repeat-one');
    if (repeatOne) repeatOne.hidden = state.repeat !== 'one';
    doc.querySelectorAll('[data-player-action="mute"]').forEach((button) => {
      button.setAttribute('aria-pressed', String(state.muted));
      button.setAttribute('aria-label', state.muted ? 'Unmute' : 'Mute');
      button.title = state.muted ? 'Unmute' : 'Mute';
    });
    const speedText = formatSpeed(state.speed);
    doc.querySelectorAll('[data-player-action="speed"]').forEach((button) => {
      button.textContent = speedText;
      button.setAttribute('aria-label', `Playback speed: ${speedText}`);
      button.title = `Playback speed: ${speedText}`;
    });
    const volumeValue = Math.round(state.volume * 100);
    doc.querySelectorAll('[data-player-range="volume"]').forEach((input) => {
      input.value = String(volumeValue);
      setRangeProgress(input, volumeValue, 0, 100);
      input.setAttribute('aria-valuetext', `${volumeValue}%`);
      input.disabled = state.muted;
    });
    syncAudioSettings();
  }

  function rebuildQueue() {
    if (!refs.queueList) return;
    refs.queueList.textContent = '';
    state.tracks.forEach((track, index) => {
      const item = doc.createElement('li');
      item.className = 'player-queue-item';
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'player-queue-button';
      button.dataset.queueIndex = String(index);
      if (index === state.index) button.setAttribute('aria-current', 'true');

      const mark = doc.createElement('span');
      mark.className = 'player-queue-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = track.monogram;
      const queueArtwork = safeArtworkUrl(track.artwork);
      if (queueArtwork) {
        const art = doc.createElement('img');
        art.className = 'player-queue-art-image';
        art.alt = '';
        art.setAttribute('loading', 'lazy');
        art.setAttribute('decoding', 'async');
        art.addEventListener('error', () => { art.remove(); });
        art.src = queueArtwork;
        mark.appendChild(art);
      }

      const meta = doc.createElement('span');
      meta.className = 'player-queue-meta';
      const title = doc.createElement('span');
      title.className = 'player-queue-title';
      title.textContent = track.title;
      const artist = doc.createElement('span');
      artist.className = 'player-queue-artist';
      artist.textContent = track.artist;
      meta.appendChild(title);
      meta.appendChild(artist);

      const duration = doc.createElement('span');
      duration.className = 'player-queue-duration';
      duration.textContent = formatTime(track.duration);

      button.appendChild(mark);
      button.appendChild(meta);
      button.appendChild(duration);

      if (index === state.index) {
        const now = doc.createElement('span');
        now.className = 'player-queue-playing';
        now.textContent = state.playing ? 'Playing' : 'Current';
        button.appendChild(now);
      }

      on(button, 'click', () => {
        if (index === state.index) setPlaying(true, true);
        else setTrack(index, { autoplay: true });
      });

      item.appendChild(button);
      refs.queueList.appendChild(item);
    });
  }

  function rebuildLyrics() {
    if (!refs.lyricsList) return;
    const track = currentTrack();
    const lines = track.lyrics || [];
    refs.lyricsList.textContent = '';
    state.activeLyric = -1;
    if (!lines.length) {
      if (refs.lyricsEmpty) refs.lyricsEmpty.hidden = false;
      return;
    }
    if (refs.lyricsEmpty) refs.lyricsEmpty.hidden = true;
    lines.forEach((line, index) => {
      const item = doc.createElement('li');
      item.className = 'player-lyrics-line';
      item.dataset.lyricIndex = String(index);
      item.textContent = line.text;
      refs.lyricsList.appendChild(item);
    });
    updateLyrics({ forceScroll: true });
  }

  function updateLyrics({ forceScroll = false } = {}) {
    if (!refs.lyricsList) return;
    const lines = currentTrack().lyrics || [];
    if (!lines.length) return;
    let active = 0;
    for (let i = 0; i < lines.length; i += 1) {
      if (state.position >= lines[i].time) active = i;
    }
    if (active === state.activeLyric && !forceScroll) return;
    state.activeLyric = active;
    const items = Array.from(refs.lyricsList.children);
    items.forEach((item, index) => {
      if (index === active) item.setAttribute('aria-current', 'true');
      else item.removeAttribute('aria-current');
    });
    const activeItem = items[active];
    if (activeItem && !refs.fullscreen.hidden) scrollActiveLyric(activeItem);
  }

  function scrollActiveLyric(activeItem) {
    if (!activeItem || refs.fullscreen.hidden) return;
    const behavior = reducedMotion() ? 'auto' : 'smooth';
    const scroller = refs.fullscreen.querySelector('.player-fullscreen-body');
    if (scroller && typeof scroller.scrollTo === 'function'
      && scroller.scrollHeight > scroller.clientHeight + 1
      && typeof activeItem.getBoundingClientRect === 'function') {
      const itemRect = activeItem.getBoundingClientRect();
      const scrollerRect = scroller.getBoundingClientRect();
      if (itemRect.height > 0 && scrollerRect.height > 0) {
        const top = scroller.scrollTop + (itemRect.top - scrollerRect.top)
          - (scrollerRect.height - itemRect.height) / 2;
        try {
          scroller.scrollTo({ top: Math.max(0, top), behavior });
          return;
        } catch (error) {
          /* Fall back to scrollIntoView when scrollTo is unavailable. */
        }
      }
    }
    if (typeof activeItem.scrollIntoView === 'function') {
      try {
        activeItem.scrollIntoView({ block: 'center', behavior });
      } catch (error) {
        activeItem.scrollIntoView();
      }
    }
  }

  function renderAll() {
    updateTrackInfo();
    syncTransportUi();
    updateTimelineUi();
    syncSettingsUi();
    rebuildQueue();
    rebuildLyrics();
    syncEqUi();
  }

  function updateDockVisibility() {
    const dockHidden = refs.mediaPlayer.hidden;
    if (refs.reveal) {
      refs.reveal.hidden = !dockHidden;
      refs.reveal.setAttribute('aria-expanded', String(!dockHidden));
    }
    updateDockClearance();
    evaluateMoreMode();
  }

  // ---- simulated playback ---------------------------------------------------
  function stopTimer() {
    if (state.timer != null) {
      win.clearInterval(state.timer);
      state.timer = null;
    }
  }

  function startTimer() {
    if (state.timer != null || typeof win.setInterval !== 'function') return;
    state.timer = win.setInterval(tick, 250);
  }

  function tick() {
    if (state.destroyed || !state.playing) return;
    if (isRealTrack(currentTrack())) {
      stopTimer();
      return;
    }
    const now = Date.now();
    const elapsed = Math.max(0, (now - state.lastTick) / 1000);
    state.lastTick = now;
    const delta = Math.min(elapsed, 2) * state.speed;
    const track = currentTrack();
    state.position += delta;
    if (state.position >= track.duration) {
      handleTrackEnd();
      return;
    }
    updateTimelineUi();
    updateLyrics();
  }

  function pickRandomOther() {
    if (state.tracks.length <= 1) return -1;
    let pick = Math.floor(Math.random() * (state.tracks.length - 1));
    if (pick >= state.index) pick += 1;
    return pick;
  }

  function handleTrackEnd() {
    const track = currentTrack();
    if (state.repeat === 'one') {
      state.position = 0;
      state.lastTick = Date.now();
      if (isRealTrack(track)) {
        if (state.audio) {
          try { state.audio.currentTime = 0; } catch (error) { /* ignore */ }
        }
        if (state.playing) playAudioSilently();
      } else if (state.playing) {
        startTimer();
      }
      updateTimelineUi();
      updateLyrics({ forceScroll: true });
      announce(`Replaying ${track.title}`);
      return;
    }
    if (state.shuffle) {
      const next = pickRandomOther();
      if (next !== -1) {
        setTrack(next, { autoplay: true });
        return;
      }
    }
    if (state.index < state.tracks.length - 1) {
      setTrack(state.index + 1, { autoplay: true });
      return;
    }
    if (state.repeat === 'all') {
      setTrack(0, { autoplay: true });
      return;
    }
    state.position = track.duration;
    setPlaying(false, false);
    updateTimelineUi();
    announce(`Finished ${track.title}`);
  }

  function setPlaying(next, announceIt = true) {
    if (state.destroyed) return;
    const track = currentTrack();
    const playing = Boolean(next);
    const real = isRealTrack(track);
    if (playing && state.position >= track.duration) {
      state.position = 0;
      if (real && state.audio) {
        try { state.audio.currentTime = 0; } catch (error) { /* ignore */ }
      }
    }
    state.playing = playing;
    if (playing) {
      state.lastTick = Date.now();
      if (real) {
        stopTimer();
        if (state.audioTrackId !== String(track.id)) {
          loadAudioForTrack(track, { autoplay: true });
        } else {
          playAudioSilently();
        }
      } else {
        startTimer();
      }
    } else {
      stopTimer();
      if (real) pauseAudio();
    }
    syncTransportUi();
    rebuildQueue();
    updateTimelineUi();
    updateLyrics();
    if (announceIt) {
      announce(playing ? `Playing ${track.title}` : `Paused ${track.title}`);
    }
  }

  function setTrack(index, { autoplay = false, announceChange = true } = {}) {
    const count = state.tracks.length;
    if (!count) return;
    const next = ((index % count) + count) % count;
    state.index = next;
    state.position = 0;
    if (autoplay) state.playing = true;
    const track = currentTrack();
    state.lastTick = Date.now();
    if (isRealTrack(track)) {
      stopTimer();
      loadAudioForTrack(track, { autoplay: state.playing });
    } else {
      loadAudioForTrack(track, { autoplay: false });
      if (state.playing) startTimer();
      else stopTimer();
    }
    renderAll();
    if (announceChange) {
      announce(state.playing ? `Playing ${track.title}` : `Track: ${track.title}`);
    }
  }

  function nextTrack() {
    const target = state.shuffle ? pickRandomOther() : state.index + 1;
    if (target === -1) {
      setTrack(state.index, { autoplay: false });
      return;
    }
    setTrack(target, { autoplay: false });
  }

  function previousTrack() {
    if (state.position > 3) {
      state.position = 0;
      const track = currentTrack();
      if (isRealTrack(track) && state.audio) {
        try { state.audio.currentTime = 0; } catch (error) { /* ignore */ }
      }
      if (state.playing) state.lastTick = Date.now();
      updateTimelineUi();
      updateLyrics({ forceScroll: true });
      announce(`Restarted ${track.title}`);
      return;
    }
    const count = state.tracks.length;
    const target = state.shuffle ? pickRandomOther() : (state.index - 1 + count) % count;
    if (target === -1) {
      state.position = 0;
      updateTimelineUi();
      return;
    }
    setTrack(target, { autoplay: false });
  }

  function seekToRatio(value, { announceSeek = false } = {}) {
    const track = currentTrack();
    const ratio = clamp(toNumber(value) / 1000, 0, 1);
    state.position = ratio * track.duration;
    if (isRealTrack(track)) {
      if (state.audio) {
        try { state.audio.currentTime = state.position; } catch (error) { /* ignore */ }
      }
    } else if (state.playing) {
      state.lastTick = Date.now();
    }
    updateTimelineUi();
    updateLyrics();
    if (announceSeek) {
      announce(`Seeked to ${formatTime(state.position)} of ${formatTime(track.duration)}`);
    }
  }

  function setVolumeFromInput(value, { announceVolume = false } = {}) {
    const volume = clamp(toNumber(value) / 100, 0, 1);
    state.volume = volume;
    if (volume > 0 && state.muted) state.muted = false;
    persistPlayer();
    syncSettingsUi();
    if (announceVolume) announce(`Volume ${Math.round(volume * 100)}%`);
  }

  function toggleMute() {
    state.muted = !state.muted;
    persistPlayer();
    syncSettingsUi();
    announce(state.muted ? 'Muted' : 'Unmuted');
  }

  function cycleSpeed() {
    const index = PLAYER_SPEEDS.indexOf(state.speed);
    state.speed = PLAYER_SPEEDS[(index + 1) % PLAYER_SPEEDS.length];
    if (state.playing) state.lastTick = Date.now();
    persistPlayer();
    syncSettingsUi();
    announce(`Playback speed ${formatSpeed(state.speed)}`);
  }

  function toggleShuffle() {
    state.shuffle = !state.shuffle;
    persistPlayer();
    syncSettingsUi();
    announce(state.shuffle ? 'Shuffle on' : 'Shuffle off');
  }

  function cycleRepeat() {
    const index = PLAYER_REPEAT_MODES.indexOf(state.repeat);
    state.repeat = PLAYER_REPEAT_MODES[(index + 1) % PLAYER_REPEAT_MODES.length];
    persistPlayer();
    syncSettingsUi();
    announce(PLAYER_REPEAT_LABELS[state.repeat]);
  }

  // ---- dock visibility ------------------------------------------------------
  function hideDock() {
    if (refs.mediaPlayer.hidden) return;
    closeMoreMenu({ restoreFocus: false });
    refs.mediaPlayer.hidden = true;
    updateDockVisibility();
    if (refs.reveal && typeof refs.reveal.focus === 'function') refs.reveal.focus();
    announce('Player hidden');
  }

  function showDock() {
    if (refs.mediaPlayer.hidden === false) return;
    refs.mediaPlayer.hidden = false;
    updateDockVisibility();
    const toggle = el('player-toggle');
    if (toggle && typeof toggle.focus === 'function') toggle.focus();
    announce('Player shown');
  }

  // ---- full-screen player ---------------------------------------------------
  function applyPane(pane, { announcePane = false } = {}) {
    if (!['lyrics', 'queue', 'equalizer'].includes(pane)) return;
    state.pane = pane;
    doc.querySelectorAll('[data-player-pane]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.playerPane === pane));
    });
    doc.querySelectorAll('[data-player-pane-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.playerPanePanel !== pane;
    });
    const isOpen = !refs.fullscreen.hidden;
    const queueButton = doc.querySelector('[data-player-action="queue"]');
    const eqButton = doc.querySelector('[data-player-action="equalizer"]');
    if (queueButton) queueButton.setAttribute('aria-pressed', String(isOpen && pane === 'queue'));
    if (eqButton) eqButton.setAttribute('aria-pressed', String(isOpen && pane === 'equalizer'));
    if (announcePane) announce(`${pane === 'equalizer' ? 'Equalizer' : pane[0].toUpperCase() + pane.slice(1)} view`);
  }

  function focusableInFullscreen() {
    return Array.from(refs.fullscreen.querySelectorAll(FOCUSABLE_SELECTOR)).filter((node) => {
      if (node.hidden || node.closest('[hidden]')) return false;
      if (node.disabled) return false;
      return true;
    });
  }

  function openFullscreen(pane = 'lyrics', opener) {
    if (!refs.fullscreen.hidden) {
      applyPane(pane, { announcePane: true });
      return;
    }
    closeMoreMenu({ restoreFocus: false });
    state.opener = opener && opener !== doc.body ? opener : (doc.activeElement && doc.activeElement !== doc.body ? doc.activeElement : el('player-expand'));
    state.fullscreen = true;
    refs.fullscreen.hidden = false;
    applyPane(pane, { announcePane: false });
    root.classList.add('player-fullscreen-open');
    if (refs.fullscreen && typeof refs.fullscreen.focus === 'function') refs.fullscreen.focus();
    if (appShell) {
      appShell.setAttribute('inert', '');
      appShell.inert = true;
      appShell.setAttribute('aria-hidden', 'true');
    }
    updateLyrics({ forceScroll: true });
    announce(`${pane === 'equalizer' ? 'Equalizer' : pane === 'queue' ? 'Queue' : 'Lyrics'} opened`);
  }

  function closeFullscreen(restoreFocus = true) {
    if (refs.fullscreen.hidden) return;
    refs.fullscreen.hidden = true;
    state.fullscreen = false;
    root.classList.remove('player-fullscreen-open');
    if (appShell) {
      appShell.removeAttribute('inert');
      appShell.inert = false;
      appShell.removeAttribute('aria-hidden');
    }
    const queueButton = doc.querySelector('[data-player-action="queue"]');
    const eqButton = doc.querySelector('[data-player-action="equalizer"]');
    if (queueButton) queueButton.setAttribute('aria-pressed', 'false');
    if (eqButton) eqButton.setAttribute('aria-pressed', 'false');
    if (restoreFocus) {
      const opener = state.opener;
      const fallback = el('player-expand');
      const target = opener && opener.isConnected && typeof opener.focus === 'function' && !opener.closest('[hidden]')
        ? opener
        : fallback;
      if (target && typeof target.focus === 'function') target.focus();
    }
    state.opener = null;
    announce('Player closed');
  }

  function onDocumentKeydown(event) {
    if (event.key === 'Escape' && isMoreMenuOpen()) {
      event.preventDefault();
      closeMoreMenu({ restoreFocus: true });
      return;
    }
    if (refs.fullscreen.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeFullscreen(true);
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = focusableInFullscreen();
    if (!focusables.length) {
      event.preventDefault();
      refs.fullscreen.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = doc.activeElement;
    if (event.shiftKey) {
      if (active === first || !refs.fullscreen.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !refs.fullscreen.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }

  // ---- equalizer ------------------------------------------------------------
  const eqBandInputs = [];
  const eqBandOutputs = [];

  function signedDb(value) {
    const n = roundHalf(Number(value) || 0);
    return `${n > 0 ? '+' : ''}${n} dB`;
  }

  function setEqBandFill(input, value) {
    if (!input) return;
    const percent = clamp(((value + 12) / 24) * 100, 0, 100);
    input.style.setProperty('--eq-fill', `${percent.toFixed(1)}%`);
  }

  function setPresetStatus(message, tone = '') {
    if (!refs.eqPresetStatus) return;
    refs.eqPresetStatus.textContent = message || '';
    if (tone) refs.eqPresetStatus.dataset.tone = tone;
    else delete refs.eqPresetStatus.dataset.tone;
  }

  function selectedCustomPreset() {
    if (typeof state.eq.preset !== 'string' || !state.eq.preset.startsWith('custom:')) return null;
    const id = state.eq.preset.slice(7);
    return state.eq.customPresets.find((preset) => preset.id === id) || null;
  }

  function syncPresetDeleteButton() {
    if (!refs.eqPresetDelete) return;
    const custom = selectedCustomPreset();
    refs.eqPresetDelete.disabled = !custom;
    refs.eqPresetDelete.setAttribute(
      'aria-label',
      custom ? `Delete preset ${custom.name}` : 'Delete selected custom preset'
    );
  }

  function renderPresetOptions() {
    if (!refs.eqPreset) return;
    refs.eqPreset.textContent = '';
    Object.keys(EQUALIZER_PRESETS).forEach((key) => {
      if (key === 'custom') return;
      const option = doc.createElement('option');
      option.value = key;
      option.textContent = EQUALIZER_PRESET_LABELS[key] || key;
      refs.eqPreset.appendChild(option);
    });
    state.eq.customPresets.forEach((preset) => {
      const option = doc.createElement('option');
      option.value = `custom:${preset.id}`;
      option.textContent = preset.name;
      refs.eqPreset.appendChild(option);
    });
    const custom = doc.createElement('option');
    custom.value = 'custom';
    custom.textContent = EQUALIZER_PRESET_LABELS.custom || 'Custom';
    refs.eqPreset.appendChild(custom);
    const values = Array.from(refs.eqPreset.options).map((option) => option.value);
    if (!values.includes(state.eq.preset)) state.eq.preset = 'flat';
    refs.eqPreset.value = state.eq.preset;
  }

  function updatePreampGuide() {
    if (!refs.eqPreampGuide) return;
    const maxBoost = Math.max(0, ...state.eq.bands);
    const peak = roundHalf(state.eq.preamp + maxBoost);
    const suggested = maxBoost > 0 ? -maxBoost : 0;
    if (peak > 0 && maxBoost > 0) {
      refs.eqPreampGuide.textContent = `Peak output ${signedDb(peak)} may clip. Lower Preamp to ${signedDb(suggested)} or below.`;
      refs.eqPreampGuide.dataset.tone = 'warn';
    } else if (peak > 0) {
      refs.eqPreampGuide.textContent = `Preamp adds ${signedDb(peak)} with no band boosts. Lower Preamp to 0 dB for headroom.`;
      refs.eqPreampGuide.dataset.tone = 'warn';
    } else if (maxBoost > 0) {
      refs.eqPreampGuide.textContent = `Peak output ${signedDb(peak)} — headroom safe. Suggested Preamp ${signedDb(suggested)}.`;
      refs.eqPreampGuide.dataset.tone = 'ok';
    } else {
      refs.eqPreampGuide.textContent = `No bands boosting. Peak output ${signedDb(peak)}.`;
      refs.eqPreampGuide.dataset.tone = 'ok';
    }
  }

  function markCustomPreset() {
    if (state.eq.preset === 'custom') return;
    state.eq.preset = 'custom';
    if (refs.eqPreset) refs.eqPreset.value = 'custom';
  }

  function buildEqualizer() {
    if (!refs.eqBands) return;
    refs.eqBands.textContent = '';
    eqBandInputs.length = 0;
    eqBandOutputs.length = 0;
    EQUALIZER_FREQUENCIES.forEach((frequency, index) => {
      const band = doc.createElement('div');
      band.className = 'equalizer-band';

      const label = doc.createElement('label');
      label.htmlFor = `equalizer-band-${index}`;
      label.textContent = bandLabel(frequency);
      label.title = `${frequency} Hz`;

      const input = doc.createElement('input');
      input.type = 'range';
      input.id = `equalizer-band-${index}`;
      input.className = 'equalizer-band-slider';
      input.min = '-12';
      input.max = '12';
      input.step = '0.5';
      input.value = String(state.eq.bands[index]);
      input.setAttribute('aria-label', `${frequency} Hz`);
      input.setAttribute('aria-valuetext', `${state.eq.bands[index]} dB`);
      input.dataset.eqBand = String(index);
      setEqBandFill(input, state.eq.bands[index]);

      const output = doc.createElement('output');
      output.htmlFor = input.id;
      output.textContent = `${state.eq.bands[index]} dB`;

      on(input, 'input', () => {
        const value = clamp(roundHalf(toNumber(input.value)), -12, 12);
        state.eq.bands[index] = value;
        output.textContent = `${value} dB`;
        input.setAttribute('aria-valuetext', `${value} dB`);
        setEqBandFill(input, value);
        markCustomPreset();
        syncPresetDeleteButton();
        updatePreampGuide();
        persistEq();
      });

      band.appendChild(label);
      band.appendChild(input);
      band.appendChild(output);
      refs.eqBands.appendChild(band);
      eqBandInputs.push(input);
      eqBandOutputs.push(output);
    });
    renderPresetOptions();
    const saved = selectedCustomPreset();
    if (saved && refs.eqPresetName) refs.eqPresetName.value = saved.name;
  }

  function syncEqUi() {
    if (refs.eqEnabled) refs.eqEnabled.checked = state.eq.enabled;
    if (refs.eqPreset) {
      const values = Array.from(refs.eqPreset.options).map((option) => option.value);
      if (!values.includes(state.eq.preset)) state.eq.preset = 'flat';
      refs.eqPreset.value = state.eq.preset;
    }
    const preamp = state.eq.preamp;
    if (refs.eqPreamp) {
      refs.eqPreamp.value = String(preamp);
      setRangeProgress(refs.eqPreamp, preamp, -12, 6);
      refs.eqPreamp.setAttribute('aria-valuetext', `${preamp} dB`);
    }
    if (refs.eqPreampValue) refs.eqPreampValue.textContent = `${preamp} dB`;
    state.eq.bands.forEach((value, index) => {
      const input = eqBandInputs[index];
      const output = eqBandOutputs[index];
      if (input) {
        input.value = String(value);
        input.setAttribute('aria-valuetext', `${value} dB`);
        setEqBandFill(input, value);
      }
      if (output) output.textContent = `${value} dB`;
    });
    updatePreampGuide();
    syncPresetDeleteButton();
  }

  function applyPreset(name) {
    if (typeof name === 'string' && name.startsWith('custom:')) {
      const id = name.slice(7);
      const custom = state.eq.customPresets.find((preset) => preset.id === id);
      if (!custom) return;
      state.eq.preset = `custom:${id}`;
      state.eq.bands = custom.bands.slice();
      state.eq.preamp = custom.preamp;
      if (refs.eqPresetName) refs.eqPresetName.value = custom.name;
      persistEq();
      syncEqUi();
      setPresetStatus(`Loaded ${custom.name}.`, 'ok');
      announce(`${custom.name} preset`);
      return;
    }
    const preset = EQUALIZER_PRESETS[name];
    if (!preset) return;
    state.eq.preset = name;
    state.eq.bands = preset.bands.slice();
    state.eq.preamp = preset.preamp;
    if (refs.eqPresetName) refs.eqPresetName.value = '';
    persistEq();
    syncEqUi();
    setPresetStatus('', '');
    announce(`${EQUALIZER_PRESET_LABELS[name]} preset`);
  }

  function saveCustomPreset() {
    const nameInput = refs.eqPresetName;
    const name = String(nameInput ? nameInput.value : '').replace(/\s+/g, ' ').trim().slice(0, 32);
    if (!name) {
      setPresetStatus('Enter a preset name to save.', 'error');
      if (nameInput && typeof nameInput.focus === 'function') {
        try { nameInput.focus(); } catch (error) { /* ignore */ }
      }
      return false;
    }
    let target = selectedCustomPreset();
    if (!target) {
      target = state.eq.customPresets.find((preset) => preset.name.toLowerCase() === name.toLowerCase()) || null;
    }
    if (!target) {
      if (state.eq.customPresets.length >= 16) {
        setPresetStatus('Preset limit reached (16). Delete a preset first.', 'error');
        return false;
      }
      let id = '';
      let attempt = 0;
      do {
        attempt += 1;
        id = `preset-${Date.now().toString(36)}${attempt > 1 ? `-${attempt}` : ''}`;
      } while (state.eq.customPresets.some((preset) => preset.id === id));
      target = { id, name, preamp: state.eq.preamp, bands: state.eq.bands.slice() };
      state.eq.customPresets.push(target);
    } else {
      target.name = name;
      target.preamp = state.eq.preamp;
      target.bands = state.eq.bands.slice();
    }
    state.eq.preset = `custom:${target.id}`;
    if (nameInput) nameInput.value = target.name;
    renderPresetOptions();
    syncEqUi();
    persistEq();
    setPresetStatus(`Saved preset ${target.name}.`, 'ok');
    announce(`Saved preset ${target.name}`);
    return true;
  }

  function deleteCustomPreset() {
    const custom = selectedCustomPreset();
    if (!custom) return false;
    const index = state.eq.customPresets.findIndex((preset) => preset.id === custom.id);
    if (index < 0) return false;
    state.eq.customPresets.splice(index, 1);
    state.eq.preset = 'custom';
    if (refs.eqPresetName) refs.eqPresetName.value = '';
    renderPresetOptions();
    syncEqUi();
    persistEq();
    setPresetStatus(`Deleted preset ${custom.name}.`, 'ok');
    announce(`Deleted preset ${custom.name}`);
    if (refs.eqPreset && typeof refs.eqPreset.focus === 'function') {
      try { refs.eqPreset.focus(); } catch (error) { /* ignore */ }
    }
    return true;
  }

  // ---- wiring ---------------------------------------------------------------
  buildEqualizer();
  renderAll();
  initDockLayout();
  updateDockVisibility();
  {
    const initialTrack = currentTrack();
    if (initialTrack && isRealTrack(initialTrack)) {
      loadAudioForTrack(initialTrack, { autoplay: false });
    }
  }

  const actionHandlers = {
    toggle: () => setPlaying(!state.playing, true),
    prev: () => previousTrack(),
    next: () => nextTrack(),
    shuffle: () => toggleShuffle(),
    repeat: () => cycleRepeat(),
    video: () => {},
    speed: () => cycleSpeed(),
    queue: (button) => openFullscreen('queue', button),
    equalizer: (button) => openFullscreen('equalizer', button),
    expand: (button) => openFullscreen(state.pane, button),
    close: () => hideDock(),
    mute: () => toggleMute(),
  };

  doc.querySelectorAll('[data-player-action]').forEach((button) => {
    const action = button.dataset.playerAction;
    const handler = actionHandlers[action];
    if (!handler) return;
    on(button, 'click', () => handler(button));
  });

  doc.querySelectorAll('[data-player-range]').forEach((input) => {
    const kind = input.dataset.playerRange;
    if (kind === 'seek') {
      on(input, 'input', () => seekToRatio(input.value, { announceSeek: false }));
      on(input, 'change', () => seekToRatio(input.value, { announceSeek: true }));
    } else if (kind === 'volume') {
      on(input, 'input', () => setVolumeFromInput(input.value, { announceVolume: false }));
      on(input, 'change', () => setVolumeFromInput(input.value, { announceVolume: true }));
    }
  });

  if (refs.reveal) on(refs.reveal, 'click', showDock);

  doc.querySelectorAll('[data-player-pane]').forEach((button) => {
    on(button, 'click', () => applyPane(button.dataset.playerPane, { announcePane: true }));
  });

  if (refs.fsClose) on(refs.fsClose, 'click', () => closeFullscreen(true));

  if (refs.eqEnabled) {
    on(refs.eqEnabled, 'change', () => {
      state.eq.enabled = Boolean(refs.eqEnabled.checked);
      persistEq();
      announce(state.eq.enabled ? 'Equalizer on' : 'Equalizer off');
    });
  }

  if (refs.eqPreset) {
    on(refs.eqPreset, 'change', () => {
      const value = refs.eqPreset.value;
      if (value === 'custom') {
        state.eq.preset = 'custom';
        persistEq();
        syncPresetDeleteButton();
        return;
      }
      applyPreset(value);
    });
  }

  if (refs.eqPreamp) {
    on(refs.eqPreamp, 'input', () => {
      const value = clamp(roundHalf(toNumber(refs.eqPreamp.value)), -12, 6);
      state.eq.preamp = value;
      if (refs.eqPreampValue) refs.eqPreampValue.textContent = `${value} dB`;
      refs.eqPreamp.setAttribute('aria-valuetext', `${value} dB`);
      setRangeProgress(refs.eqPreamp, value, -12, 6);
      markCustomPreset();
      syncPresetDeleteButton();
      updatePreampGuide();
      persistEq();
    });
  }

  if (refs.eqPresetSave) {
    on(refs.eqPresetSave, 'click', () => saveCustomPreset());
  }

  if (refs.eqPresetDelete) {
    on(refs.eqPresetDelete, 'click', () => deleteCustomPreset());
  }

  if (refs.eqForm) {
    on(refs.eqForm, 'submit', (event) => {
      event.preventDefault();
      saveCustomPreset();
    });
  }

  on(doc, 'keydown', onDocumentKeydown);

  function destroy() {
    if (state.destroyed) return;
    state.destroyed = true;
    stopTimer();
    if (state.audio) pauseAudio();
    state.cleanups.forEach((cleanup) => cleanup());
    state.cleanups.length = 0;
    if (!refs.fullscreen.hidden) closeFullscreen(false);
  }

  return {
    destroy,
    play: () => setPlaying(true, true),
    pause: () => setPlaying(false, true),
    setQueue(nextTracks, { startIndex = 0, autoplay = false } = {}) {
      state.tracks = normalizeTracks(nextTracks);
      state.index = state.tracks.length
        ? clamp(Math.floor(startIndex), 0, state.tracks.length - 1)
        : 0;
      state.position = 0;
      if (autoplay) state.playing = true;
      const track = currentTrack();
      state.lastTick = Date.now();
      if (track && isRealTrack(track)) {
        stopTimer();
        loadAudioForTrack(track, { autoplay: state.playing });
        if (state.audio) {
          try { state.audio.currentTime = 0; } catch (error) { /* ignore */ }
        }
      } else if (track) {
        loadAudioForTrack(track, { autoplay: false });
        if (state.playing) startTimer();
        else stopTimer();
      }
      renderAll();
    },
    getState() {
      return {
        index: state.index,
        position: state.position,
        playing: state.playing,
        volume: state.volume,
        muted: state.muted,
        speed: state.speed,
        shuffle: state.shuffle,
        repeat: state.repeat,
        fullscreen: !refs.fullscreen.hidden,
        pane: state.pane,
        dockHidden: refs.mediaPlayer.hidden,
        equalizer: {
          enabled: state.eq.enabled,
          preset: state.eq.preset,
          preamp: state.eq.preamp,
          bands: state.eq.bands.slice(),
          customPresets: state.eq.customPresets.map((preset) => ({
            id: preset.id,
            name: preset.name,
            preamp: preset.preamp,
            bands: preset.bands.slice(),
          })),
        },
      };
    },
    announce,
  };
}
