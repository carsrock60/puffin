import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { createLibraryStore, MEMORY_LIBRARY_KEY, VIDEO_PROGRESS_KEY } from '../src/library-store.js';
import {
  buildStatsData,
  formatBytes,
  formatListeningTime,
  initStats,
  STATS_RANGES,
} from '../src/stats.js';

const chartInstances = vi.hoisted(() => []);
vi.mock('apexcharts', () => ({
  default: class MockApexCharts {
    constructor(container, options) {
      this.container = container;
      this.options = options;
      this.rendered = false;
      this.destroyed = false;
      chartInstances.push(this);
    }
    async render() {
      this.rendered = true;
      if (!this.container.querySelector('.mock-chart')) {
        const marker = this.container.ownerDocument.createElement('div');
        marker.className = 'mock-chart';
        this.container.appendChild(marker);
      }
    }
    destroy() {
      this.destroyed = true;
      while (this.container.firstChild) this.container.removeChild(this.container.firstChild);
    }
  },
}));

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const DAY = 24 * 60 * 60 * 1000;
const storeSnapshot = (value) => JSON.parse(JSON.stringify(value));
const NOW = new Date('2026-12-29T12:00:00Z').getTime();
const active = [];

const flush = async () => {
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

function makeSnapshot() {
  return {
    tracks: [
      { id: 't1', title: 'Harbor Lights', artist: 'Coastal Static', album: 'Low Tide', duration: 200, addedAt: NOW - 2 * DAY, mediaType: 'audio', genre: 'Indie, Dream Pop', size: 3 * 1024 * 1024 },
      { id: 't2', title: 'Night Ferry', artist: 'Coastal Static', album: 'Low Tide', duration: 180, addedAt: NOW - 10 * DAY, mediaType: 'audio', genre: 'Indie', size: 2 * 1024 * 1024 },
      { id: 'v1', title: 'Live Session', artist: 'Tidal', duration: 120, addedAt: NOW - 40 * DAY, mediaType: 'video', raw: {}, size: 10 * 1024 * 1024 },
    ],
    files: [
      { id: 'f1', size: 3 * 1024 * 1024 },
      { id: 'f2', size: 2 * 1024 * 1024 },
      { id: 'f3', size: 10 * 1024 * 1024 },
    ],
    playlists: [{ id: 'p1', name: 'Evening', trackIds: ['t1'] }],
    playHistory: [
      { id: 'h1', trackId: 't1', playedAt: NOW - 1 * DAY, playCount: 2 },
      { id: 'h2', trackId: 't2', playedAt: NOW - 3 * DAY, playCount: 1 },
      { id: 'h3', trackId: 't1', playedAt: NOW - 20 * DAY, playCount: 1 },
      { id: 'h4', trackId: 't1', playedAt: NOW - 40 * DAY, playCount: 5 },
    ],
    analytics: [
      { id: VIDEO_PROGRESS_KEY, value: { v1: 42 } },
      { id: 'e1', type: 'error', message: 'download failed', at: NOW - DAY },
    ],
  };
}

function createStats(snapshot = makeSnapshot(), options = {}) {
  const dom = new JSDOM(indexHtml, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window[MEMORY_LIBRARY_KEY] = snapshot;
  document.getElementById('stats-panel').hidden = false;
  const store = createLibraryStore(window, { probeMedia: async () => ({ duration: 100, artwork: '' }) });
  const readSnapshot = typeof options.readSnapshot === 'function'
    ? options.readSnapshot
    : () => store.readSnapshot();
  const api = initStats(document, window, { store, readSnapshot });
  const env = { dom, window, document, store, api, memory: window[MEMORY_LIBRARY_KEY] };
  active.push(env);
  return env;
}

afterEach(() => {
  while (active.length) {
    const env = active.pop();
    if (env.api) env.api.destroy();
    env.dom.window.close();
  }
  chartInstances.length = 0;
});

describe('Stats formatting and aggregation', () => {
  it('formats bytes and listening time without trailing zeros', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2 MB');
    expect(formatBytes(15 * 1024 * 1024)).toBe('15 MB');
    expect(formatBytes(10 * 1024 ** 3)).toBe('10 GB');
    expect(formatListeningTime(0)).toBe('0m');
    expect(formatListeningTime(20)).toBe('<1m');
    expect(formatListeningTime(125)).toBe('2m');
    expect(formatListeningTime(3660)).toBe('1h 1m');
  });

  it('builds overview, ranked lists, highlights, and chart data per range', () => {
    const snapshot = makeSnapshot();
    const all = buildStatsData(snapshot, 'all', NOW);
    expect(all.rangeLabel).toBe('All time');
    expect(all.totals.tracks).toBe(2);
    expect(all.totals.videos).toBe(1);
    expect(all.totals.mediaFiles).toBe(3);
    expect(all.totals.storageBytes).toBe(15 * 1024 * 1024);
    expect(all.totals.storage).toBe('15 MB');
    expect(all.totals.plays).toBe(9);
    expect(all.totals.uniqueTracks).toBe(2);
    expect(all.totals.activeDays).toBe(4);
    expect(all.totals.listeningSeconds).toBe(1780);
    expect(all.totals.listeningTime).toBe('29m');
    expect(all.highlights).toEqual({ topArtist: 'Coastal Static', topGenre: 'Indie', activeDays: 4 });
    expect(all.mostPlayed[0]).toEqual({ label: 'Harbor Lights', value: 8, meta: 'Coastal Static' });
    expect(all.mostPlayed[1]).toEqual({ label: 'Night Ferry', value: 1, meta: 'Coastal Static' });
    expect(all.topArtists[0]).toMatchObject({ label: 'Coastal Static', value: 9 });
    expect(all.commonGenres[0]).toMatchObject({ label: 'Indie', value: 2 });
    expect(all.favoriteAlbums[0]).toMatchObject({ label: 'Low Tide', value: 9, meta: 'Coastal Static' });
    expect(all.recentlyAdded.map((item) => item.label)).toEqual(['Harbor Lights', 'Night Ferry', 'Live Session']);
    expect(all.errors).toHaveLength(1);
    expect(all.errors[0].message).toBe('download failed');
    expect(all.chart.total).toBe(9);
    expect(all.chart.categories.length).toBe(all.chart.values.length);
    expect(all.chart.values.reduce((sum, value) => sum + value, 0)).toBe(9);

    const month = buildStatsData(snapshot, '30d', NOW);
    expect(month.totals.plays).toBe(4);
    expect(month.totals.activeDays).toBe(3);
    expect(month.mostPlayed[0]).toMatchObject({ label: 'Harbor Lights', value: 3 });
    expect(month.chart.categories).toHaveLength(30);
    expect(month.chart.total).toBe(4);

    const week = buildStatsData(snapshot, '7d', NOW);
    expect(week.totals.plays).toBe(3);
    expect(week.totals.activeDays).toBe(2);
    expect(week.chart.categories).toHaveLength(7);
    expect(week.chart.total).toBe(3);
    expect(week.highlights.topArtist).toBe('Coastal Static');
  });

  it('returns honest empty data when there is no history', () => {
    const empty = buildStatsData({ tracks: [], files: [], playlists: [], playHistory: [], analytics: [] }, 'all', NOW);
    expect(empty.totals.plays).toBe(0);
    expect(empty.totals.listeningTime).toBe('0m');
    expect(empty.mostPlayed).toEqual([]);
    expect(empty.topArtists).toEqual([]);
    expect(empty.recentlyAdded).toEqual([]);
    expect(empty.errors).toEqual([]);
    expect(empty.highlights).toEqual({ topArtist: '—', topGenre: '—', activeDays: 0 });
    expect(empty.chart.total).toBe(0);
    expect(STATS_RANGES).toEqual(['all', '30d', '7d']);
  });
});

describe('Stats dashboard wiring', () => {
  it('renders KPIs, chart, ranked lists, and recent errors from the local store', async () => {
    const { document, api, window } = createStats();
    await flush();

    expect(document.getElementById('stats-kpi-tracks').textContent).toBe('2');
    expect(document.getElementById('stats-kpi-videos').textContent).toBe('1');
    expect(document.getElementById('stats-kpi-time').textContent).toBe('29m');
    expect(document.getElementById('stats-kpi-storage').textContent).toBe('15 MB');
    expect(document.getElementById('stats-kpi-storage-meta').textContent).toBe('3 files');
    expect(document.getElementById('stats-highlight-artist').textContent).toBe('Coastal Static');
    expect(document.getElementById('stats-highlight-genre').textContent).toBe('Indie');
    expect(document.getElementById('stats-highlight-days').textContent).toBe('4');
    expect(document.getElementById('stats-most-played').textContent).toContain('Harbor Lights');
    expect(document.getElementById('stats-recently-added').textContent).toContain('Live Session');
    expect(document.getElementById('stats-common-genres').textContent).toContain('Indie');
    expect(document.getElementById('stats-favorite-albums').textContent).toContain('Low Tide');
    expect(document.getElementById('stats-errors-list').textContent).toContain('download failed');
    expect(document.getElementById('stats-activity-plays').textContent).toBe('9');
    expect(document.getElementById('stats-activity-playlists').textContent).toBe('1');
    expect(document.getElementById('stats-chart').hidden).toBe(false);
    expect(document.getElementById('stats-chart-empty').hidden).toBe(true);
    expect(document.getElementById('stats-chart-summary').textContent).toBe('9 plays · 4 active days');
    expect(document.querySelector('.stats-chart-frame').dataset.empty).toBe('false');
    expect(document.getElementById('stats-chart-action').hidden).toBe(true);
    expect(document.getElementById('stats-reset').classList.contains('empty-state-link')).toBe(true);
    expect(document.getElementById('stats-kpi-tracks-meta')).toBeNull();
    expect(chartInstances).toHaveLength(1);
    expect(chartInstances[0].rendered).toBe(true);
    expect(chartInstances[0].options.chart.type).toBe('bar');
    expect(chartInstances[0].options.colors).toHaveLength(1);
    expect(chartInstances[0].options.colors[0]).not.toBe('#008FFB');
    expect(chartInstances[0].options.series[0].data.reduce((sum, value) => sum + value, 0)).toBe(9);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(chartInstances[0].options.chart.animations.enabled).toBe(true);

    api.setRange('7d');
    await flush();
    expect(api.getRange()).toBe('7d');
    expect(document.getElementById('stats-kpi-time').textContent).toBe('9m');
    expect(document.getElementById('stats-chart-summary').textContent).toBe('3 plays · 2 active days');
    expect(document.getElementById('stats-live').textContent).toBe('');

    const radio = document.querySelector('input[data-stats-range][value="30d"]');
    radio.checked = true;
    radio.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush();
    expect(api.getRange()).toBe('30d');
    expect(document.getElementById('stats-activity-plays').textContent).toBe('4');
  });

  it('shows honest empty states when the library has no history', async () => {
    const { document } = createStats({
      tracks: [],
      files: [],
      playlists: [],
      playHistory: [],
      analytics: [],
    });
    await flush();
    expect(document.getElementById('stats-chart').hidden).toBe(true);
    const empty = document.getElementById('stats-chart-empty');
    expect(empty.hidden).toBe(false);
    expect(empty.textContent).toBe('No listening history yet. Play something to build your activity chart.');
    expect(document.querySelector('.stats-chart-frame').dataset.empty).toBe('true');
    expect(document.getElementById('stats-chart-summary').textContent).toBe('');
    expect(document.getElementById('stats-chart-action').hidden).toBe(false);
    expect(document.getElementById('stats-most-played-empty').hidden).toBe(false);
    expect(document.getElementById('stats-most-played').hidden).toBe(true);
    expect(document.getElementById('stats-recently-added-empty').hidden).toBe(false);
    expect(document.getElementById('stats-errors-list').textContent).toBe('No recent errors.');
    expect(chartInstances).toHaveLength(0);
  });

  it('does not collapse loading into the zero-play state', async () => {
    let resolveSnapshot;
    const pending = new Promise((resolve) => { resolveSnapshot = resolve; });
    const snapshot = makeSnapshot();
    const { document } = createStats(snapshot, {
      readSnapshot: async () => {
        await pending;
        return storeSnapshot(snapshot);
      },
    });
    expect(document.getElementById('stats-panel').getAttribute('aria-busy')).toBe('true');
    expect(document.querySelector('.stats-chart-frame').dataset.empty).toBe('true');
    expect(document.getElementById('stats-chart-empty').hidden).toBe(false);
    expect(document.getElementById('stats-chart-empty').textContent).toBe('Loading listening activity…');
    expect(document.getElementById('stats-chart-summary').textContent).toBe('');
    expect(document.getElementById('stats-chart-action').hidden).toBe(true);
    resolveSnapshot();
    await flush();
    expect(document.getElementById('stats-panel').getAttribute('aria-busy')).toBe('false');
    expect(document.querySelector('.stats-chart-frame').dataset.empty).toBe('false');
    expect(document.getElementById('stats-chart').hidden).toBe(false);
    expect(chartInstances).toHaveLength(1);
  });

  it('confirms and resets listening history while keeping media and video progress', async () => {
    const { document, store, window } = createStats();
    await flush();

    document.getElementById('stats-panel').hidden = false;
    const reset = document.getElementById('stats-reset');
    const confirm = document.getElementById('stats-reset-confirm');
    reset.click();
    expect(reset.hidden).toBe(true);
    expect(confirm.hidden).toBe(false);
    expect(document.activeElement).toBe(document.getElementById('stats-reset-cancel'));

    document.getElementById('stats-reset-cancel').click();
    expect(reset.hidden).toBe(false);
    expect(confirm.hidden).toBe(true);
    expect(document.activeElement).toBe(reset);

    reset.click();
    document.getElementById('stats-reset-confirm-button').click();
    await flush();

    const snapshot = await store.readSnapshot();
    expect(snapshot.playHistory).toHaveLength(0);
    expect(snapshot.analytics.map((item) => item.id)).toEqual([VIDEO_PROGRESS_KEY]);
    expect(snapshot.tracks).toHaveLength(3);
    expect(snapshot.playlists).toHaveLength(1);
    expect(document.getElementById('stats-kpi-time').textContent).toBe('0m');
    expect(document.getElementById('stats-most-played-empty').hidden).toBe(false);
    expect(document.getElementById('stats-reset-confirm').hidden).toBe(true);
    expect(document.getElementById('stats-live').textContent).toBe('Statistics reset.');
    expect(confirm.hidden).toBe(true);

    const radio = document.querySelector('input[data-stats-range][value="7d"]');
    radio.checked = true;
    radio.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(document.getElementById('stats-live').textContent).toBe('Showing Last 7 days.');
  });
});
