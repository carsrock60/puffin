import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import {
  initDiscover,
  DISCOVER_CACHE_KEY,
  DISCOVER_SEEN_KEY,
  DISCOVER_CACHE_TTL_MS,
} from '../src/discover.js';
import { buildDiscoverProfile, profileFingerprint } from '../src/library-data.js';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const active = [];

afterEach(() => {
  while (active.length) {
    const env = active.pop();
    if (env.api) env.api.destroy();
    env.dom.window.close();
  }
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function jsonResponse(data, { ok = true, status = 200 } = {}) {
  return { ok, status, json: async () => data };
}

function artist(index, overrides = {}) {
  const name = `Artist ${index}`;
  return {
    id: `artist-${index}`,
    name,
    mbid: `mbid-${index}`,
    image: index % 2 === 0 ? `https://images.example/${index}.jpg` : '',
    imageSource: 'lastfm',
    imageKind: 'artist',
    reason: `Because you listen to Coastal Static`,
    tags: ['dream pop', 'shoegaze'],
    albums: [{ title: `Record ${index}`, artist: name, year: '2021', artwork: '', source: 'musicbrainz' }],
    lastfmUrl: index === 0 ? 'https://www.last.fm/music/Artist+0' : '',
    seedName: 'Coastal Static',
    ...overrides,
  };
}

function okPayload(count = 10) {
  return {
    status: 'ok',
    message: '',
    partial: false,
    seeds: [{ name: 'Coastal Static' }],
    recommendations: Array.from({ length: count }, (_, index) => artist(index)),
    albums: [
      { title: 'Drift', artist: 'Artist 0', year: '2021', artwork: 'https://images.example/album.jpg', source: 'musicbrainz', releaseGroupId: 'rg-1' },
    ],
  };
}

function artistDetail(name) {
  return {
    status: 'ok',
    artist: {
      name,
      mbid: 'mbid-0',
      image: 'https://images.example/detail.jpg',
      imageSource: 'lastfm',
      tags: ['dream pop', 'ambient', 'shoegaze'],
      bio: `${name} makes patient, hazy records.`,
      lastfmUrl: name === 'Artist 0' ? 'https://www.last.fm/music/Artist+0' : '',
      albums: [{ title: 'Drift', artist: name, year: '2021', artwork: 'https://images.example/drift.jpg', source: 'musicbrainz' }],
      topTracks: [
        { title: 'Signal', listeners: 12345, playcount: 20000, url: 'https://www.last.fm/music/Artist+0/_/Signal' },
        { title: 'Drift', listeners: 900, playcount: 1000 },
      ],
    },
  };
}

const snapshot = {
  tracks: [
    { id: 't1', title: 'Harbor Lights', artist: 'Coastal Static' },
    { id: 't2', title: 'Low Tide', artist: 'Coastal Static' },
  ],
  playHistory: [
    { trackId: 't1', title: 'Harbor Lights', artist: 'Coastal Static', playedAt: 100 },
  ],
};

function createDiscover({
  fetchImpl,
  stored = {},
  online = true,
  now = 100000,
  cacheTtlMs = DISCOVER_CACHE_TTL_MS,
  readSnapshot = async () => snapshot,
} = {}) {
  const dom = new JSDOM(indexHtml, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  window.localStorage.clear();
  for (const [key, value] of Object.entries(stored)) window.localStorage.setItem(key, value);
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => online });
  const api = initDiscover(document, window, {
    fetchImpl,
    readSnapshot,
    now: () => (typeof now === 'function' ? now() : now),
    cacheTtlMs,
  });
  const env = { dom, window, document, api };
  active.push(env);
  return env;
}

function click(window, element) {
  element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

function key(window, target, name, init = {}) {
  target.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }));
}

function defaultFetch({ detailName } = {}) {
  return vi.fn(async (url, init = {}) => {
    if (String(url).includes('/artist')) {
      const query = new URL(String(url), 'http://localhost/').searchParams;
      return jsonResponse(artistDetail(detailName || query.get('name')));
    }
    const body = JSON.parse(init.body || '{}');
    if (body.refresh && detailName === 'refresh') return jsonResponse(okPayload());
    return jsonResponse(okPayload());
  });
}

describe('Discover view', () => {
  it('loads recommendations, renders cards, and caches the saved mix', async () => {
    const fetchImpl = defaultFetch();
    const { document, window } = createDiscover({ fetchImpl });
    await flush();
    await flush();

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('/api/discover/recommendations');
    expect(init.method).toBe('POST');
    const body = JSON.parse(init.body);
    expect(body.limit).toBe(12);
    expect(body.artists[0].name).toBe('Coastal Static');
    expect(body.known_artists).toEqual(expect.arrayContaining(['Coastal Static']));
    expect(body.seen_artists).toEqual([]);

    const grid = document.getElementById('discover-recommended-grid');
    expect(grid.children).toHaveLength(8);
    expect(document.getElementById('discover-explore-list').children).toHaveLength(10);
    expect(document.getElementById('discover-albums-grid').children).toHaveLength(1);
    expect(document.getElementById('discover-skeleton').hidden).toBe(true);
    expect(document.getElementById('discover-content').hidden).toBe(false);
    expect(document.getElementById('discover-empty').hidden).toBe(true);
    expect(document.getElementById('discover-status').hidden).toBe(true);
    expect(document.getElementById('discover-panel').getAttribute('aria-busy')).toBe('false');
    expect(document.getElementById('discover-panel').dataset.composition).toBe('media');
    expect(document.getElementById('discover-refresh').disabled).toBe(false);
    expect(document.getElementById('discover-refresh').parentElement.classList.contains('discover-header-actions')).toBe(true);
    expect(document.getElementById('discover-refresh').classList.contains('secondary-button')).toBe(true);
    expect(document.getElementById('discover-refresh').textContent.trim()).toBe('Refresh');
    expect(document.querySelector('.discover-header-actions').hidden).toBe(false);

    const firstName = grid.querySelector('.artist-card-title');
    expect(firstName.textContent).toBe('Artist 0');
    expect(grid.querySelectorAll('.tag-chip')).toHaveLength(16);
    expect(grid.querySelectorAll('.artist-card-tags .tag-chip')).toHaveLength(16);
    const img = grid.querySelector('img.artwork-image');
    expect(img).toBeTruthy();
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.getAttribute('width')).toBe('640');
    expect(img.getAttribute('height')).toBe('640');
    expect(grid.querySelector('.artwork-monogram').textContent).toBe('A0');

    const cache = JSON.parse(window.localStorage.getItem(DISCOVER_CACHE_KEY));
    expect(cache.fingerprint).toBe(profileFingerprint(buildDiscoverProfile(snapshot)));
    expect(cache.savedAt).toBe(100000);
    expect(cache.payload.recommendations).toHaveLength(10);
    const seen = JSON.parse(window.localStorage.getItem(DISCOVER_SEEN_KEY));
    expect(seen).toHaveLength(10);
    expect(seen[0]).toBe('Artist 0');
  });

  it('reuses a fresh cache without calling the API and keeps stale mixes visible', async () => {
    const profile = buildDiscoverProfile(snapshot);
    const cacheEntry = {
      fingerprint: profileFingerprint(profile),
      savedAt: 5000,
      payload: okPayload(2),
    };
    const freshFetch = vi.fn();
    const fresh = createDiscover({
      fetchImpl: freshFetch,
      now: 6000,
      stored: { [DISCOVER_CACHE_KEY]: JSON.stringify(cacheEntry) },
    });
    await flush();
    expect(freshFetch).not.toHaveBeenCalled();
    expect(fresh.document.getElementById('discover-content').hidden).toBe(false);
    expect(fresh.document.getElementById('discover-recommended-grid').children).toHaveLength(2);

    const staleFetch = vi.fn(async () => jsonResponse({ status: 'error', message: 'Too many requests', retryable: true }, { ok: false, status: 429 }));
    const stale = createDiscover({
      fetchImpl: staleFetch,
      now: 5000 + DISCOVER_CACHE_TTL_MS + 1,
      stored: { [DISCOVER_CACHE_KEY]: JSON.stringify(cacheEntry) },
    });
    await flush();
    await flush();
    expect(staleFetch).toHaveBeenCalledTimes(1);
    expect(stale.document.getElementById('discover-content').hidden).toBe(false);
    expect(stale.document.getElementById('discover-recommended-grid').children).toHaveLength(2);
    const banner = stale.document.getElementById('discover-status');
    expect(banner.hidden).toBe(false);
    expect(banner.dataset.tone).toBe('warning');
    expect(stale.document.getElementById('discover-status-title').textContent).toBe('Discovery needs a short pause');
    expect(stale.document.getElementById('discover-status-message').textContent).toBe('Too many requests');
    expect(stale.document.getElementById('discover-status-action').hidden).toBe(false);

    click(stale.window, stale.document.getElementById('discover-status-action'));
    await flush();
    expect(staleFetch).toHaveBeenCalledTimes(2);
  });

  it('shows a calm unconfigured state and refreshes on demand', async () => {
    const fetchImpl = vi.fn(async (url, init = {}) => {
      if (init.method === 'POST' && JSON.parse(init.body || '{}').refresh) return jsonResponse(okPayload(1));
      return jsonResponse({ status: 'unconfigured', message: 'Discovery is waiting for its API key.' });
    });
    const { document, window } = createDiscover({ fetchImpl });
    await flush();
    await flush();

    expect(document.getElementById('discover-status').hidden).toBe(true);
    expect(document.getElementById('discover-empty').hidden).toBe(false);
    expect(document.getElementById('discover-empty-title').textContent).toBe('Discovery is not connected yet');
    expect(document.getElementById('discover-empty-copy').textContent).toBe('Discovery is waiting for its API key.');
    expect(document.getElementById('discover-empty-details').hidden).toBe(true);
    expect(document.getElementById('discover-panel').dataset.composition).toBe('empty');
    expect(document.getElementById('discover-content').hidden).toBe(true);

    click(window, document.getElementById('discover-refresh'));
    await flush();
    await flush();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body).refresh).toBe(true);
    expect(document.getElementById('discover-content').hidden).toBe(false);
    expect(document.getElementById('discover-status').hidden).toBe(true);
  });

  it('distinguishes offline, rate-limited, and generic errors', async () => {
    const offlineFetch = vi.fn(async () => { throw new Error('network down'); });
    const offline = createDiscover({ fetchImpl: offlineFetch, online: false });
    await flush();
    await flush();
    expect(offline.document.getElementById('discover-status').hidden).toBe(true);
    expect(offline.document.getElementById('discover-empty').hidden).toBe(false);
    expect(offline.document.getElementById('discover-empty-title').textContent).toBe('You are offline');

    const errorFetch = vi.fn(async () => jsonResponse(null, { ok: false, status: 500 }));
    const errored = createDiscover({ fetchImpl: errorFetch });
    await flush();
    await flush();
    expect(errored.document.getElementById('discover-empty-title').textContent).toBe('Recommendations unavailable');
    expect(errored.document.getElementById('discover-empty-copy').textContent).not.toContain('500');
    const details = errored.document.getElementById('discover-empty-details');
    expect(details.hidden).toBe(false);
    expect(errored.document.getElementById('discover-empty-detail-text').textContent).toContain('500');
    expect(errored.document.getElementById('discover-empty').dataset.artState).toBeUndefined();
    expect(errored.document.getElementById('discover-panel').dataset.composition).toBe('empty');
    expect(errored.document.getElementById('discover-refresh').parentElement.id).toBe('discover-empty-actions');
    expect(errored.document.getElementById('discover-refresh').classList.contains('primary-button')).toBe(true);
    expect(errored.document.getElementById('discover-refresh').textContent.trim()).toBe('Try again');
    expect(errored.document.querySelector('.discover-header-actions').hidden).toBe(true);

    const limitedFetch = vi.fn(async () => jsonResponse({ status: 'error', message: 'Catalog rate limit reached', retryable: true }, { ok: false, status: 503 }));
    const limited = createDiscover({ fetchImpl: limitedFetch });
    await flush();
    await flush();
    expect(limited.document.getElementById('discover-empty-title').textContent).toBe('Discovery needs a short pause');

    // With cached picks present, the banner carries the status and keeps the mix visible.
    const profile = buildDiscoverProfile(snapshot);
    const cacheEntry = {
      fingerprint: profileFingerprint(profile),
      savedAt: 5000,
      payload: okPayload(1),
    };
    const offlineStale = createDiscover({
      fetchImpl: offlineFetch,
      online: false,
      now: 5000 + DISCOVER_CACHE_TTL_MS + 1,
      stored: { [DISCOVER_CACHE_KEY]: JSON.stringify(cacheEntry) },
    });
    await flush();
    await flush();
    const banner = offlineStale.document.getElementById('discover-status');
    expect(banner.hidden).toBe(false);
    expect(banner.dataset.tone).toBe('danger');
    expect(offlineStale.document.getElementById('discover-status-title').textContent).toBe('You are offline');
    expect(offlineStale.document.getElementById('discover-empty').hidden).toBe(true);
    expect(offlineStale.document.getElementById('discover-recommended-grid').children).toHaveLength(1);
  });

  it('announces partial results without hiding recommendations', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ ...okPayload(2), partial: true }));
    const { document } = createDiscover({ fetchImpl });
    await flush();
    await flush();
    expect(document.getElementById('discover-content').hidden).toBe(false);
    expect(document.getElementById('discover-recommended-grid').children).toHaveLength(2);
    expect(document.getElementById('discover-status').dataset.tone).toBe('info');
    expect(document.getElementById('discover-status-title').textContent).toBe('Some sources were slow');
  });

  it('opens the artist dialog with details, traps focus, and restores focus on close', async () => {
    const fetchImpl = defaultFetch();
    const { document, window } = createDiscover({ fetchImpl });
    await flush();
    await flush();

    const trigger = document.querySelector('#discover-recommended-grid [data-artist-id]');
    click(window, trigger);
    const dialog = document.getElementById('discover-artist-dialog');
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(document.documentElement.classList.contains('artist-dialog-open')).toBe(true);
    expect(document.querySelector('.app-shell').hasAttribute('inert')).toBe(true);
    expect(document.activeElement.id).toBe('discover-artist-close');
    expect(document.getElementById('discover-artist-name').textContent).toBe('Artist 0');
    expect(document.getElementById('discover-artist-hero').dataset.tone).toBeDefined();

    await flush();
    await flush();

    const detailCall = fetchImpl.mock.calls.find(([url]) => String(url).includes('/artist'));
    expect(detailCall).toBeTruthy();
    expect(String(detailCall[0])).toContain('name=Artist+0');
    expect(document.getElementById('discover-artist-bio').textContent).toContain('patient, hazy records');
    expect(document.getElementById('discover-artist-tags').children).toHaveLength(3);
    expect(document.getElementById('discover-artist-albums').children).toHaveLength(1);
    const tracks = document.getElementById('discover-artist-tracks');
    expect(tracks.children).toHaveLength(2);
    expect(tracks.textContent).toContain('Signal');
    expect(tracks.textContent).toContain('12.3K listeners');
    expect(document.getElementById('discover-artist-status').hidden).toBe(true);
    expect(document.getElementById('discover-artist-find').href).toBe('https://www.last.fm/music/Artist+0');
    expect(document.getElementById('discover-artist-library').getAttribute('href')).toBe('#library');
    expect(document.getElementById('discover-artist-library').dataset.view).toBe('library');

    // Focus trap wraps from first to last and back.
    const find = document.getElementById('discover-artist-find');
    const links = tracks.querySelectorAll('a');
    const last = links[links.length - 1];
    find.focus();
    key(window, find, 'Tab', { shiftKey: true });
    expect(document.activeElement).toBe(last);
    key(window, last, 'Tab');
    expect(document.activeElement).toBe(find);

    key(window, document.activeElement, 'Escape');
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.documentElement.classList.contains('artist-dialog-open')).toBe(false);
    expect(document.querySelector('.app-shell').hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(trigger);

    // Second artist has no Last.fm URL; Find music falls back to Download.
    const secondTrigger = document.querySelectorAll('#discover-recommended-grid [data-artist-id]')[1];
    click(window, secondTrigger);
    await flush();
    await flush();
    expect(document.getElementById('discover-artist-find').getAttribute('href')).toBe('#download');
    expect(document.getElementById('discover-artist-find').dataset.view).toBe('download');
    expect(document.getElementById('discover-artist-find').hasAttribute('target')).toBe(false);
  });

  it('routes Search Puffin to Library with a puffin:search event', async () => {
    const fetchImpl = defaultFetch();
    const { document, window } = createDiscover({ fetchImpl });
    await flush();
    await flush();

    const trigger = document.querySelector('#discover-recommended-grid [data-artist-id]');
    click(window, trigger);
    await flush();

    const navLink = document.querySelector('.nav-button[data-view="library"]');
    let navClicked = 0;
    navLink.addEventListener('click', () => { navClicked += 1; });
    let searchDetail = null;
    document.addEventListener('puffin:search', (event) => { searchDetail = event.detail; });

    click(window, document.getElementById('discover-artist-search'));
    expect(document.getElementById('discover-artist-dialog').hasAttribute('open')).toBe(false);
    expect(searchDetail).toEqual({ query: 'Artist 0', source: 'discover-artist' });
    expect(navClicked).toBe(1);
    expect(document.getElementById('discover-live').textContent).toBe('Opened Library to search for Artist 0');
  });

  it('keeps Phase 3 modules free of innerHTML sinks', () => {
    for (const relative of ['src/discover.js', 'src/home.js', 'src/library-data.js', 'src/carousel.js']) {
      const source = readFileSync(path.resolve(process.cwd(), '..', 'web', relative), 'utf8');
      expect(source, relative).not.toMatch(/\.innerHTML\b/);
      expect(source, relative).not.toMatch(/insertAdjacentHTML|outerHTML/);
    }
  });
});
