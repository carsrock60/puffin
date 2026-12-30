/* Puffin Phase 2 — player dock & full-screen music player.
 * Vanilla JS, DOM APIs only (no innerHTML). Playback uses a simulated preview
 * timeline over a seeded queue until the Phase 4 media library/audio engine
 * calls setQueue() with real tracks. */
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
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('') || 'PF';
}

function bandLabel(frequency) {
  return frequency >= 1000 ? `${frequency / 1000}k` : String(frequency);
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
    title: el('player-title'),
    artist: el('player-artist'),
    artworkMonogram: el('player-artwork-monogram'),
    visualizer: el('player-visualizer'),
    currentTime: el('player-current-time'),
    duration: el('player-duration'),
    status: el('player-status'),
    fsTitle: el('player-fullscreen-title'),
    fsArtist: el('player-fullscreen-artist'),
    fsMonogram: el('player-fs-monogram'),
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
    eq: {
      enabled: false,
      preset: 'flat',
      preamp: 0,
      bands: new Array(EQUALIZER_FREQUENCIES.length).fill(0),
    },
    cleanups: [],
  };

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
  function normalizeEqState(input) {
    const source = input && typeof input === 'object' ? input : {};
    const preset = Object.prototype.hasOwnProperty.call(EQUALIZER_PRESETS, source.preset)
      ? source.preset
      : source.preset === 'custom'
        ? 'custom'
        : 'flat';
    const bands = EQUALIZER_FREQUENCIES.map((_, index) => {
      const raw = Array.isArray(source.bands) ? source.bands[index] : 0;
      return clamp(roundHalf(toNumber(raw)), -12, 12);
    });
    return {
      enabled: Boolean(source.enabled),
      preset,
      preamp: clamp(roundHalf(toNumber(source.preamp)), -12, 6),
      bands,
    };
  }
  if (storedEq) state.eq = normalizeEqState(storedEq);

  function persistEq() {
    safeWrite(win, EQUALIZER_STORAGE_KEY, {
      enabled: state.eq.enabled,
      preset: state.eq.preset,
      preamp: state.eq.preamp,
      bands: state.eq.bands.slice(),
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
    if (refs.fsAlbum) refs.fsAlbum.textContent = track.album || track.title;
    if (refs.duration) refs.duration.textContent = formatTime(track.duration);
    if (refs.fsDuration) refs.fsDuration.textContent = formatTime(track.duration);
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
    if (activeItem && !refs.fullscreen.hidden && typeof activeItem.scrollIntoView === 'function') {
      try {
        activeItem.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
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
    const playing = Boolean(next);
    if (playing && state.position >= currentTrack().duration) state.position = 0;
    state.playing = playing;
    if (playing) {
      state.lastTick = Date.now();
      startTimer();
    } else {
      stopTimer();
    }
    syncTransportUi();
    rebuildQueue();
    updateTimelineUi();
    updateLyrics();
    if (announceIt) {
      announce(playing ? `Playing ${currentTrack().title}` : `Paused ${currentTrack().title}`);
    }
  }

  function setTrack(index, { autoplay = false, announceChange = true } = {}) {
    const count = state.tracks.length;
    if (!count) return;
    const next = ((index % count) + count) % count;
    state.index = next;
    state.position = 0;
    if (autoplay) {
      state.playing = true;
      state.lastTick = Date.now();
      startTimer();
    } else if (state.playing) {
      state.lastTick = Date.now();
    }
    renderAll();
    if (announceChange) {
      const track = currentTrack();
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
      if (state.playing) state.lastTick = Date.now();
      updateTimelineUi();
      updateLyrics({ forceScroll: true });
      announce(`Restarted ${currentTrack().title}`);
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
    if (state.playing) state.lastTick = Date.now();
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
      input.dataset.eqBand = String(index);

      const output = doc.createElement('output');
      output.htmlFor = input.id;
      output.textContent = `${state.eq.bands[index]} dB`;

      on(input, 'input', () => {
        const value = clamp(roundHalf(toNumber(input.value)), -12, 12);
        state.eq.bands[index] = value;
        output.textContent = `${value} dB`;
        input.setAttribute('aria-valuetext', `${value} dB`);
        if (state.eq.preset !== 'custom') {
          state.eq.preset = 'custom';
          if (refs.eqPreset) refs.eqPreset.value = 'custom';
        }
        persistEq();
      });

      band.appendChild(label);
      band.appendChild(input);
      band.appendChild(output);
      refs.eqBands.appendChild(band);
      eqBandInputs.push(input);
      eqBandOutputs.push(output);
    });
  }

  function syncEqUi() {
    if (refs.eqEnabled) refs.eqEnabled.checked = state.eq.enabled;
    if (refs.eqPreset) refs.eqPreset.value = state.eq.preset;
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
      }
      if (output) output.textContent = `${value} dB`;
    });
  }

  function applyPreset(name) {
    const preset = EQUALIZER_PRESETS[name];
    if (!preset) return;
    state.eq.preset = name;
    state.eq.bands = preset.bands.slice();
    state.eq.preamp = preset.preamp;
    persistEq();
    syncEqUi();
    announce(`${EQUALIZER_PRESET_LABELS[name]} preset`);
  }

  // ---- wiring ---------------------------------------------------------------
  buildEqualizer();
  renderAll();
  updateDockVisibility();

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
      if (state.eq.preset !== 'custom') {
        state.eq.preset = 'custom';
        if (refs.eqPreset) refs.eqPreset.value = 'custom';
      }
      persistEq();
    });
  }

  if (refs.eqForm) {
    on(refs.eqForm, 'submit', (event) => event.preventDefault());
  }

  on(doc, 'keydown', onDocumentKeydown);

  function destroy() {
    if (state.destroyed) return;
    state.destroyed = true;
    stopTimer();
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
      state.index = clamp(Math.floor(startIndex), 0, state.tracks.length - 1);
      state.position = 0;
      if (autoplay) {
        state.playing = true;
        state.lastTick = Date.now();
        startTimer();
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
        },
      };
    },
    announce,
  };
}
