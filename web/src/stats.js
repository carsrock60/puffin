/* Puffin Phase 7 — Stats dashboard.
 * Reads the local library snapshot (tracks, files, playlists, playHistory,
 * analytics) and renders KPIs, a token-styled ApexCharts activity chart,
 * ranked lists, Puffin activity counts, recent errors, and reset flow. */

import { buildLibraryModel, LIBRARY_CHANGED_EVENT } from './library-store.js';
import { el } from './media-ui.js';
import { TAB_CHANGE_EVENT } from './shell.js';

export const STATS_RANGES = Object.freeze(['all', '30d', '7d']);
export const STATS_RANGE_LABELS = Object.freeze({
  all: 'All time',
  '30d': 'Last 30 days',
  '7d': 'Last 7 days',
});

const DAY_MS = 24 * 60 * 60 * 1000;

export function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '0 B';
  const units = ['KB', 'MB', 'GB', 'TB'];
  let size = value / 1024;
  let unit = 'B';
  if (size < 1) return `${Math.round(value)} B`;
  for (const candidate of units) {
    unit = candidate;
    if (size < 1024) break;
    size /= 1024;
  }
  const digits = size >= 100 ? 0 : size >= 10 ? 1 : 2;
  return `${Number(size.toFixed(digits))} ${unit}`;
}

export function formatListeningTime(seconds) {
  const value = Math.max(0, Math.round(Number(seconds) || 0));
  if (value < 60) return value > 0 ? '<1m' : '0m';
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

function safeNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function timestampOf(entry, index) {
  const raw = entry.playedAt ?? entry.timestamp ?? entry.lastPlayedAt ?? entry.lastPlayed ?? entry.played ?? entry.date ?? entry.updatedAt ?? entry.time;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (raw instanceof Date && Number.isFinite(raw.getTime())) return raw.getTime();
  return Number.isFinite(index) ? index : 0;
}

function startOfDay(timestamp) {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function dayKey(timestamp) {
  const date = new Date(timestamp);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function monthKey(timestamp) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function shortDate(timestamp) {
  const value = Number(timestamp);
  if (!Number.isFinite(value) || value <= 0) return '';
  try {
    return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch (error) {
    return '';
  }
}

function normalizeEvents(snapshot, model) {
  const trackById = new Map();
  (model.tracks || []).forEach((track) => {
    if (track && track.id) trackById.set(String(track.id), track);
  });
  const raw = Array.isArray(snapshot.playHistory) ? snapshot.playHistory : [];
  const events = [];
  raw.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const trackId = String(entry.trackId ?? entry.mediaId ?? entry.id ?? entry.key ?? '');
    const track = trackId ? trackById.get(trackId) : null;
    const title = String(entry.title ?? entry.trackTitle ?? entry.name ?? (track && track.title) ?? 'Untitled');
    const artist = String(entry.artist ?? entry.albumArtist ?? entry.creator ?? (track && track.artist) ?? 'Unknown artist');
    const count = Math.max(1, Math.floor(safeNumber(entry.playCount ?? entry.count ?? entry.plays ?? 1) || 1));
    const duration = safeNumber(track ? track.duration : entry.duration);
    events.push({
      timestamp: timestampOf(entry, index),
      trackId,
      title,
      artist,
      album: track && track.album ? track.album : '',
      duration,
      count,
    });
  });
  return events;
}

function extractGenres(track) {
  const raw = track && track.raw && typeof track.raw === 'object' ? track.raw : {};
  const value = raw.genre ?? raw.genres ?? raw.Genre ?? '';
  const list = Array.isArray(value) ? value : String(value || '').split(/[,;/|]/);
  return list
    .map((item) => String(item || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

function sortRanked(map, limit = 5) {
  return Array.from(map.entries())
    .map(([label, entry]) => ({ label, value: entry.value, meta: entry.meta || '' }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
    .slice(0, limit);
}

function sortRankedEntries(entries, limit = 5) {
  return entries
    .filter(Boolean)
    .map((entry) => ({ label: entry.label || 'Untitled', value: entry.value, meta: entry.meta || '' }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
    .slice(0, limit);
}

function buildChartBuckets(events, range, now) {
  const todayStart = startOfDay(now);
  const categories = [];
  const values = [];
  const counts = new Map();
  if (range === '7d' || range === '30d') {
    const days = range === '7d' ? 7 : 30;
    const formatter = { month: 'short', day: 'numeric' };
    for (let offset = days - 1; offset >= 0; offset -= 1) {
      const timestamp = todayStart - offset * DAY_MS;
      const key = dayKey(timestamp);
      counts.set(key, 0);
      try {
        categories.push(new Date(timestamp).toLocaleDateString(undefined, formatter));
      } catch (error) {
        categories.push(key);
      }
    }
    events.forEach((event) => {
      const key = dayKey(event.timestamp);
      if (counts.has(key)) counts.set(key, counts.get(key) + event.count);
    });
    counts.forEach((value) => values.push(value));
    return { categories, values };
  }

  if (!events.length) {
    for (let offset = 5; offset >= 0; offset -= 1) {
      const date = new Date(now);
      date.setDate(1);
      date.setMonth(date.getMonth() - offset);
      const key = monthKey(date.getTime());
      counts.set(key, 0);
      try {
        categories.push(date.toLocaleDateString(undefined, { month: 'short' }));
      } catch (error) {
        categories.push(key);
      }
    }
    counts.forEach((value) => values.push(value));
    return { categories, values };
  }

  let earliest = Math.min(...events.map((event) => event.timestamp));
  const earliestDate = new Date(earliest);
  earliestDate.setDate(1);
  earliestDate.setHours(0, 0, 0, 0);
  earliest = earliestDate.getTime();
  const cursor = new Date(earliest);
  const end = new Date(now);
  end.setDate(1);
  end.setHours(0, 0, 0, 0);
  let guard = 0;
  while (cursor.getTime() <= end.getTime() && guard < 240) {
    const key = monthKey(cursor.getTime());
    counts.set(key, 0);
    try {
      categories.push(cursor.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }));
    } catch (error) {
      categories.push(key);
    }
    cursor.setMonth(cursor.getMonth() + 1);
    guard += 1;
  }
  events.forEach((event) => {
    const key = monthKey(event.timestamp);
    if (counts.has(key)) counts.set(key, counts.get(key) + event.count);
  });
  counts.forEach((value) => values.push(value));
  return { categories, values };
}

export function buildStatsData(snapshot = {}, range = 'all', now = Date.now()) {
  const safeRange = STATS_RANGES.includes(range) ? range : 'all';
  const model = buildLibraryModel(snapshot || {});
  const events = normalizeEvents(snapshot || {}, model);
  const todayStart = startOfDay(now);
  const rangeStart = safeRange === '7d'
    ? todayStart - 6 * DAY_MS
    : safeRange === '30d'
      ? todayStart - 29 * DAY_MS
      : null;
  const filtered = rangeStart === null
    ? events
    : events.filter((event) => event.timestamp >= rangeStart && event.timestamp <= now + DAY_MS);

  const playTotal = filtered.reduce((sum, event) => sum + event.count, 0);
  const listeningSeconds = filtered.reduce((sum, event) => sum + event.count * event.duration, 0);
  const activeDays = new Set(filtered.map((event) => dayKey(event.timestamp))).size;

  const mostPlayedMap = new Map();
  const artistMap = new Map();
  const albumMap = new Map();
  const uniqueTracks = new Set();
  filtered.forEach((event) => {
    const trackKey = event.trackId || `${event.title}\u0000${event.artist}`;
    uniqueTracks.add(trackKey);
    const played = mostPlayedMap.get(trackKey) || { label: event.title || 'Untitled', value: 0, meta: event.artist };
    played.value += event.count;
    if (event.artist && event.artist !== 'Unknown artist') played.meta = event.artist;
    mostPlayedMap.set(trackKey, played);
    const artistName = event.artist || 'Unknown artist';
    const artist = artistMap.get(artistName) || { value: 0 };
    artist.value += event.count;
    artistMap.set(artistName, artist);
    if (event.album) {
      const album = albumMap.get(event.album) || { value: 0, meta: artistName };
      album.value += event.count;
      albumMap.set(event.album, album);
    }
  });
  const mostPlayed = sortRankedEntries(Array.from(mostPlayedMap.values()));

  const topArtists = sortRanked(artistMap);
  const favoriteAlbums = sortRanked(albumMap);

  const genreMap = new Map();
  (model.tracks || []).forEach((track) => {
    extractGenres(track).forEach((genre) => {
      const entry = genreMap.get(genre) || { value: 0 };
      entry.value += 1;
      genreMap.set(genre, entry);
    });
  });
  const commonGenres = sortRanked(genreMap);

  const recentlyAdded = (model.tracks || [])
    .filter((track) => track && track.addedAt)
    .sort((a, b) => safeNumber(b.addedAt) - safeNumber(a.addedAt))
    .slice(0, 5)
    .map((track) => ({
      label: track.title || 'Untitled',
      meta: track.artist || 'Unknown artist',
      value: shortDate(track.addedAt),
    }));

  const fileRecords = Array.isArray(snapshot.files) ? snapshot.files : [];
  const storageBytes = fileRecords.length
    ? fileRecords.reduce((sum, file) => sum + safeNumber(file && file.size), 0)
    : (model.tracks || []).reduce((sum, track) => sum + safeNumber(track.size), 0);
  const fileCount = fileRecords.length || (model.tracks || []).length;

  const analytics = Array.isArray(snapshot.analytics) ? snapshot.analytics : [];
  const errors = analytics
    .filter((item) => item && typeof item === 'object' && (item.type === 'error' || item.level === 'error' || item.status === 'error' || item.error))
    .map((item, index) => {
      const rawMessage = item.message ?? item.detail ?? (item.error && item.error.message) ?? item.error;
      const message = typeof rawMessage === 'string' && rawMessage.trim() ? rawMessage.trim() : 'Unknown error';
      const when = shortDate(item.at ?? item.timestamp ?? item.createdAt);
      return { message, when, order: safeNumber(item.at ?? item.timestamp ?? item.createdAt) || index };
    })
    .sort((a, b) => b.order - a.order)
    .slice(0, 5);

  const chart = buildChartBuckets(filtered, safeRange, now);

  return {
    range: safeRange,
    rangeLabel: STATS_RANGE_LABELS[safeRange],
    totals: {
      tracks: (model.audio || []).length,
      videos: (model.videos || []).length,
      mediaFiles: fileCount,
      storageBytes,
      storage: formatBytes(storageBytes),
      listeningSeconds,
      listeningTime: formatListeningTime(listeningSeconds),
      plays: playTotal,
      uniqueTracks: uniqueTracks.size,
      playlists: model.playlists.length,
      activeDays,
    },
    highlights: {
      topArtist: topArtists.length ? topArtists[0].label : '—',
      topGenre: commonGenres.length ? commonGenres[0].label : '—',
      activeDays,
    },
    mostPlayed,
    topArtists,
    commonGenres,
    favoriteAlbums,
    recentlyAdded,
    errors,
    chart: {
      categories: chart.categories,
      values: chart.values,
      total: chart.values.reduce((sum, value) => sum + value, 0),
    },
  };
}

function readTokens(doc, win) {
  const root = doc && doc.documentElement;
  const styles = root && win && typeof win.getComputedStyle === 'function' ? win.getComputedStyle(root) : null;
  const read = (name, fallback) => {
    if (!styles) return fallback;
    const value = styles.getPropertyValue(name);
    return value && value.trim() ? value.trim() : fallback;
  };
  return {
    accent: read('--accent', 'currentColor'),
    border: read('--border', 'currentColor'),
    muted: read('--muted', 'currentColor'),
    surface: read('--surface', 'transparent'),
    text: read('--text', 'currentColor'),
  };
}

function buildChartOptions(data, tokens, reducedMotion) {
  const isDark = Boolean(document.documentElement && document.documentElement.classList.contains('dark'));
  const buckets = Math.max(1, data.chart.categories.length);
  const columnWidth = buckets === 1 ? '12%' : buckets === 2 ? '22%' : buckets <= 7 ? '42%' : '62%';
  return {
    chart: {
      type: 'bar',
      height: 280,
      background: 'transparent',
      fontFamily: 'inherit',
      toolbar: { show: false },
      zoom: { enabled: false },
      animations: { enabled: !reducedMotion, speed: 260 },
      parentHeightOffset: 0,
    },
    series: [{ name: 'Plays', data: data.chart.values }],
    colors: [tokens.accent],
    fill: { type: 'solid', opacity: 1 },
    stroke: { show: false, width: 0 },
    plotOptions: {
      bar: {
        horizontal: false,
        columnWidth,
        borderRadius: 4,
        borderRadiusApplication: 'end',
        borderRadiusWhenStacked: 'last',
      },
    },
    grid: {
      borderColor: tokens.border,
      strokeDashArray: 3,
      padding: { top: 4, right: 8, bottom: 0, left: 4 },
      xaxis: { lines: { show: false } },
      yaxis: { lines: { show: true } },
      row: { colors: ['transparent'] },
    },
    xaxis: {
      categories: data.chart.categories,
      axisBorder: { show: false },
      axisTicks: { show: false },
      tooltip: { enabled: false },
      labels: {
        style: { colors: tokens.muted, fontSize: '11px' },
        hideOverlap: true,
      },
    },
    yaxis: {
      min: 0,
      forceNiceScale: true,
      tickAmount: 4,
      labels: {
        style: { colors: tokens.muted, fontSize: '11px' },
        formatter: (value) => String(Math.round(Number(value) || 0)),
      },
    },
    dataLabels: { enabled: false },
    tooltip: {
      theme: isDark ? 'dark' : 'light',
      shared: true,
      intersect: false,
      x: { show: true },
      y: {
        formatter: (value) => {
          const count = Math.round(Number(value) || 0);
          return `${count} ${count === 1 ? 'play' : 'plays'}`;
        },
      },
      style: { fontSize: '12px', fontFamily: 'inherit' },
    },
    legend: { show: false },
    noData: { text: 'No plays in this range yet.' },
  };
}

export function initStats(doc = document, win = window, options = {}) {
  if (!doc) return null;
  const panel = doc.getElementById('stats-panel');
  if (!panel) return null;
  const store = options.store || null;
  const readSnapshot = typeof options.readSnapshot === 'function'
    ? options.readSnapshot
    : (store && typeof store.readSnapshot === 'function' ? () => store.readSnapshot() : null);

  const refs = {
    rangeInputs: Array.from(doc.querySelectorAll('input[data-stats-range]')),
    reset: doc.getElementById('stats-reset'),
    confirm: doc.getElementById('stats-reset-confirm'),
    confirmButton: doc.getElementById('stats-reset-confirm-button'),
    cancel: doc.getElementById('stats-reset-cancel'),
    live: doc.getElementById('stats-live'),
    kpiTracks: doc.getElementById('stats-kpi-tracks'),
    kpiVideos: doc.getElementById('stats-kpi-videos'),
    kpiTime: doc.getElementById('stats-kpi-time'),
    kpiTimeMeta: doc.getElementById('stats-kpi-time-meta'),
    kpiStorage: doc.getElementById('stats-kpi-storage'),
    kpiStorageMeta: doc.getElementById('stats-kpi-storage-meta'),
    chartFrame: panel.querySelector('.stats-chart-frame'),
    chart: doc.getElementById('stats-chart'),
    chartEmpty: doc.getElementById('stats-chart-empty'),
    chartAction: doc.getElementById('stats-chart-action'),
    chartSummary: doc.getElementById('stats-chart-summary'),
    highlightArtist: doc.getElementById('stats-highlight-artist'),
    highlightGenre: doc.getElementById('stats-highlight-genre'),
    highlightDays: doc.getElementById('stats-highlight-days'),
    lists: {
      mostPlayed: { list: doc.getElementById('stats-most-played'), empty: doc.getElementById('stats-most-played-empty') },
      topArtists: { list: doc.getElementById('stats-top-artists'), empty: doc.getElementById('stats-top-artists-empty') },
      commonGenres: { list: doc.getElementById('stats-common-genres'), empty: doc.getElementById('stats-common-genres-empty') },
      favoriteAlbums: { list: doc.getElementById('stats-favorite-albums'), empty: doc.getElementById('stats-favorite-albums-empty') },
      recentlyAdded: { list: doc.getElementById('stats-recently-added'), empty: doc.getElementById('stats-recently-added-empty') },
    },
    activityPlays: doc.getElementById('stats-activity-plays'),
    activityTracks: doc.getElementById('stats-activity-tracks'),
    activityPlaylists: doc.getElementById('stats-activity-playlists'),
    activityFiles: doc.getElementById('stats-activity-files'),
    errorsList: doc.getElementById('stats-errors-list'),
  };

  const state = {
    range: 'all',
    snapshot: null,
    loading: Boolean(readSnapshot),
    destroyed: false,
    resetting: false,
    loadToken: 0,
    chart: null,
    chartToken: 0,
    observer: null,
    themeTimer: null,
  };

  function announce(message) {
    if (!refs.live) return;
    refs.live.textContent = '';
    refs.live.textContent = message;
  }

  function setText(node, value) {
    if (node) node.textContent = value;
  }

  function renderRanked(listRef, items, formatter) {
    if (!listRef || !listRef.list) return;
    const list = listRef.list;
    const empty = listRef.empty;
    list.textContent = '';
    if (!items.length) {
      list.hidden = true;
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;
    list.hidden = false;
    items.forEach((item, index) => {
      const row = el(doc, 'li', 'stats-ranked-row');
      row.appendChild(el(doc, 'span', 'stats-ranked-position tabular', String(index + 1)));
      const copy = el(doc, 'span', 'stats-ranked-copy');
      copy.appendChild(el(doc, 'span', 'stats-ranked-label', item.label || 'Untitled'));
      if (item.meta) copy.appendChild(el(doc, 'span', 'stats-ranked-meta', item.meta));
      row.appendChild(copy);
      row.appendChild(el(doc, 'span', 'stats-ranked-value tabular', formatter(item)));
      list.appendChild(row);
    });
  }

  async function destroyChart() {
    state.chartToken += 1;
    if (!state.chart) return;
    const existing = state.chart;
    state.chart = null;
    try {
      if (typeof existing.destroy === 'function') existing.destroy();
    } catch (error) { /* ignore chart teardown errors */ }
  }

  async function renderChart(data) {
    const container = refs.chart;
    const empty = refs.chartEmpty;
    const frame = refs.chartFrame;
    if (!container) return;
    if (panel.hidden) {
      await destroyChart();
      return;
    }
    const hasData = data.chart.total > 0;
    if (frame) frame.dataset.empty = hasData ? 'false' : 'true';
    if (refs.chartAction) refs.chartAction.hidden = hasData;
    setText(refs.chartSummary, hasData
      ? `${data.totals.plays} ${data.totals.plays === 1 ? 'play' : 'plays'} · ${data.totals.activeDays} active ${data.totals.activeDays === 1 ? 'day' : 'days'}`
      : '');
    container.setAttribute('aria-label', `Listening activity chart for ${data.rangeLabel.toLowerCase()}, ${data.totals.plays} ${data.totals.plays === 1 ? 'play' : 'plays'}`);

    if (!hasData) {
      await destroyChart();
      container.hidden = true;
      if (empty) {
        empty.hidden = false;
        empty.textContent = data.totals.plays === 0 && data.range === 'all'
          ? 'No listening history yet. Play something to build your activity chart.'
          : 'No plays in this range yet. Try a wider range or play something.';
      }
      return;
    }

    container.hidden = false;
    if (empty) empty.hidden = true;
    if (typeof doc.createElementNS !== 'function') return;

    await destroyChart();
    const token = ++state.chartToken;
    try {
      const module = await import('apexcharts');
      if (state.destroyed || token !== state.chartToken) return;
      const ApexCharts = module.default || module;
      const tokens = readTokens(doc, win);
      let prefersReduced = false;
      try {
        prefersReduced = Boolean(win && typeof win.matchMedia === 'function'
          && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
      } catch (error) { prefersReduced = false; }
      const reducedMotion = prefersReduced || doc.documentElement.getAttribute('data-reduce-motion') === 'true';
      const chart = new ApexCharts(container, buildChartOptions(data, tokens, reducedMotion));
      state.chart = chart;
      await chart.render();
      if (state.destroyed || token !== state.chartToken) {
        await destroyChart();
      }
    } catch (error) {
      if (state.chart) {
        try { state.chart.destroy(); } catch (destroyError) { /* ignore */ }
        state.chart = null;
      }
      container.hidden = true;
      if (refs.chartAction) refs.chartAction.hidden = true;
      if (empty) {
        empty.hidden = false;
        empty.textContent = 'The activity chart could not be drawn in this browser.';
      }
    }
  }

  function render() {
    if (state.destroyed) return;
    if (state.loading) {
      panel.setAttribute('aria-busy', 'true');
      if (refs.chartFrame) refs.chartFrame.dataset.empty = 'true';
      if (refs.chartSummary) refs.chartSummary.textContent = '';
      if (refs.chart) refs.chart.hidden = true;
      if (refs.chartAction) refs.chartAction.hidden = true;
      if (refs.chartEmpty) {
        refs.chartEmpty.hidden = false;
        refs.chartEmpty.textContent = 'Loading listening activity…';
      }
      return;
    }
    panel.setAttribute('aria-busy', 'false');
    const data = buildStatsData(state.snapshot || {}, state.range, Date.now());
    const totals = data.totals;
    setText(refs.kpiTracks, String(totals.tracks));
    setText(refs.kpiVideos, String(totals.videos));
    setText(refs.kpiTime, totals.listeningTime);
    setText(refs.kpiTimeMeta, data.rangeLabel);
    setText(refs.kpiStorage, totals.storage);
    setText(refs.kpiStorageMeta, `${totals.mediaFiles} ${totals.mediaFiles === 1 ? 'file' : 'files'}`);
    setText(refs.highlightArtist, data.highlights.topArtist);
    setText(refs.highlightGenre, data.highlights.topGenre);
    setText(refs.highlightDays, String(data.highlights.activeDays));

    renderRanked(refs.lists.mostPlayed, data.mostPlayed, (item) => `${item.value} ${item.value === 1 ? 'play' : 'plays'}`);
    renderRanked(refs.lists.topArtists, data.topArtists, (item) => `${item.value} ${item.value === 1 ? 'play' : 'plays'}`);
    renderRanked(refs.lists.commonGenres, data.commonGenres, (item) => `${item.value} ${item.value === 1 ? 'track' : 'tracks'}`);
    renderRanked(refs.lists.favoriteAlbums, data.favoriteAlbums, (item) => `${item.value} ${item.value === 1 ? 'play' : 'plays'}`);
    renderRanked(refs.lists.recentlyAdded, data.recentlyAdded, (item) => item.value || '');

    setText(refs.activityPlays, String(totals.plays));
    setText(refs.activityTracks, String(totals.uniqueTracks));
    setText(refs.activityPlaylists, String(totals.playlists));
    setText(refs.activityFiles, String(totals.mediaFiles));

    if (refs.errorsList) {
      refs.errorsList.textContent = '';
      if (!data.errors.length) {
        refs.errorsList.appendChild(el(doc, 'li', 'stats-error-empty', 'No recent errors.'));
      } else {
        data.errors.forEach((error) => {
          const item = el(doc, 'li', 'stats-error-row');
          item.appendChild(el(doc, 'span', 'stats-error-message', error.message));
          if (error.when) item.appendChild(el(doc, 'span', 'stats-error-when tabular', error.when));
          refs.errorsList.appendChild(item);
        });
      }
    }

    renderChart(data);
  }

  async function loadSnapshot(options = {}) {
    if (!readSnapshot) {
      state.loading = false;
      if (!options.silent) render();
      return;
    }
    const token = ++state.loadToken;
    if (!options.silent && !state.snapshot) {
      state.loading = true;
      render();
    }
    try {
      const snapshot = await readSnapshot();
      if (state.destroyed || token !== state.loadToken) return;
      state.snapshot = snapshot || {};
    } catch (error) {
      if (state.destroyed || token !== state.loadToken) return;
      if (!state.snapshot) state.snapshot = {};
    }
    state.loading = false;
    render();
  }

  function openResetConfirm() {
    if (!refs.confirm) return;
    refs.confirm.hidden = false;
    if (refs.reset) refs.reset.hidden = true;
    const target = refs.cancel || refs.confirmButton;
    if (target && typeof target.focus === 'function') target.focus();
  }

  function closeResetConfirm() {
    if (!refs.confirm) return;
    refs.confirm.hidden = true;
    if (refs.reset) {
      refs.reset.hidden = false;
      if (typeof refs.reset.focus === 'function') refs.reset.focus();
    }
  }

  async function resetStatistics() {
    if (state.resetting || !store) return;
    state.resetting = true;
    if (refs.confirmButton) refs.confirmButton.disabled = true;
    if (refs.cancel) refs.cancel.disabled = true;
    try {
      const snapshot = await store.readSnapshot();
      const removals = [];
      const history = Array.isArray(snapshot && snapshot.playHistory) ? snapshot.playHistory : [];
      history.forEach((item) => {
        if (item && item.id !== undefined && item.id !== null) removals.push(store.remove('playHistory', item.id));
      });
      const analytics = Array.isArray(snapshot && snapshot.analytics) ? snapshot.analytics : [];
      analytics.forEach((item) => {
        if (item && item.id !== undefined && item.id !== null && item.id !== 'video-progress') {
          removals.push(store.remove('analytics', item.id));
        }
      });
      await Promise.all(removals);
      const next = await store.readSnapshot();
      state.snapshot = next || {};
      state.resetting = false;
      if (refs.confirmButton) refs.confirmButton.disabled = false;
      if (refs.cancel) refs.cancel.disabled = false;
      closeResetConfirm();
      render();
      announce('Statistics reset.');
    } catch (error) {
      state.resetting = false;
      if (refs.confirmButton) refs.confirmButton.disabled = false;
      if (refs.cancel) refs.cancel.disabled = false;
      announce('Could not reset statistics. Try again.');
    }
  }

  function onRangeChange(event) {
    const target = event && event.target;
    const value = target && target.getAttribute && target.getAttribute('data-stats-range') !== null
      ? target.value
      : (target && target.name === 'stats-range' ? target.value : '');
    if (!STATS_RANGES.includes(value)) return;
    state.range = value;
    render();
    announce(`Showing ${STATS_RANGE_LABELS[value]}.`);
  }

  function onDocumentChange(event) {
    const target = event && event.target;
    if (!target || !target.name || target.name !== 'stats-range') return;
    onRangeChange(event);
  }

  function onTabChanged(event) {
    const detail = event && event.detail ? event.detail : {};
    const tab = detail.tab || detail.view;
    if (tab === 'stats') loadSnapshot();
  }

  function onLibraryChanged() {
    if (state.resetting) return;
    loadSnapshot({ silent: true });
  }

  function onResetClick() {
    openResetConfirm();
  }

  function onCancelClick() {
    closeResetConfirm();
  }

  function onConfirmClick() {
    resetStatistics();
  }

  function scheduleThemeRender() {
    if (state.destroyed || !win || typeof win.setTimeout !== 'function') return;
    if (state.themeTimer) win.clearTimeout(state.themeTimer);
    state.themeTimer = win.setTimeout(() => {
      state.themeTimer = null;
      if (!state.destroyed) render();
    }, 80);
  }

  doc.addEventListener('change', onDocumentChange);
  doc.addEventListener(TAB_CHANGE_EVENT, onTabChanged);
  doc.addEventListener(LIBRARY_CHANGED_EVENT, onLibraryChanged);
  if (refs.reset) refs.reset.addEventListener('click', onResetClick);
  if (refs.cancel) refs.cancel.addEventListener('click', onCancelClick);
  if (refs.confirmButton) refs.confirmButton.addEventListener('click', onConfirmClick);

  if (win && typeof win.MutationObserver === 'function' && doc.documentElement) {
    state.observer = new win.MutationObserver(scheduleThemeRender);
    state.observer.observe(doc.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-accent', 'data-reduce-motion'],
    });
  }

  render();
  loadSnapshot();

  return {
    refresh: () => loadSnapshot(),
    setRange(value) {
      if (!STATS_RANGES.includes(value)) return state.range;
      state.range = value;
      refs.rangeInputs.forEach((input) => { input.checked = input.value === value; });
      render();
      return state.range;
    },
    getRange: () => state.range,
    destroy() {
      state.destroyed = true;
      state.loadToken += 1;
      if (state.themeTimer && win && typeof win.clearTimeout === 'function') {
        win.clearTimeout(state.themeTimer);
        state.themeTimer = null;
      }
      if (state.observer) {
        state.observer.disconnect();
        state.observer = null;
      }
      doc.removeEventListener('change', onDocumentChange);
      doc.removeEventListener(TAB_CHANGE_EVENT, onTabChanged);
      doc.removeEventListener(LIBRARY_CHANGED_EVENT, onLibraryChanged);
      if (refs.reset) refs.reset.removeEventListener('click', onResetClick);
      if (refs.cancel) refs.cancel.removeEventListener('click', onCancelClick);
      if (refs.confirmButton) refs.confirmButton.removeEventListener('click', onConfirmClick);
      destroyChart();
    },
  };
}
