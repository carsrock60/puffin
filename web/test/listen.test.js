import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { initListen } from '../src/listen.js';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const active = [];
const flush = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

const sampleSnapshot = {
  tracks: [
    { id: 't1', title: 'Harbor Lights', artist: 'Coastal Static', album: 'Low Tide', duration: 222, artwork: 'https://images.example/harbor.jpg', addedAt: 10, lastPlayedAt: 100, fileId: 'f1', mediaType: 'audio' },
    { id: 't2', title: 'Copper Sky', artist: 'Glass Ferry', duration: 180, addedAt: 20, mediaType: 'audio' },
    { id: 't3', title: 'Low Tide', artist: 'Glass Ferry', duration: 248, addedAt: 5, lastPlayedAt: 90, mediaType: 'audio' },
    { id: 'v1', title: 'Live Session', artist: 'Coastal Static', duration: 300, addedAt: 30, mediaType: 'video' },
  ],
  files: [{ id: 'f1', trackId: 't1', name: 'harbor.mp3', type: 'audio/mpeg', size: 12, blob: { size: 12, type: 'audio/mpeg' } }],
  playHistory: [
    { trackId: 't1', title: 'Harbor Lights', artist: 'Coastal Static', playedAt: 900 },
    { trackId: 't3', title: 'Low Tide', artist: 'Glass Ferry', playedAt: 800 },
  ],
  playlists: [],
  analytics: [],
};

function createListen({ snapshot = sampleSnapshot, readSnapshot } = {}) {
  const dom = new JSDOM(indexHtml, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  let created = 0;
  if (window.URL) {
    window.URL.createObjectURL = () => {
      created += 1;
      return `blob:listen-${created}`;
    };
    window.URL.revokeObjectURL = () => {};
  }
  const calls = { count: 0 };
  const reader = readSnapshot || (async () => {
    calls.count += 1;
    return snapshot;
  });
  const api = initListen(document, window, { readSnapshot: reader });
  const env = { dom, window, document, api, calls };
  active.push(env);
  return env;
}

function click(window, element) {
  element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

afterEach(() => {
  while (active.length) {
    const env = active.pop();
    if (env.api) env.api.destroy();
    env.dom.window.close();
  }
});

describe('Listen view', () => {
  it('shows the empty state with no audio', async () => {
    const { document } = createListen({ snapshot: { tracks: [], files: [], playHistory: [], playlists: [], analytics: [] } });
    await flush();
    expect(document.getElementById('listen-panel').getAttribute('aria-busy')).toBe('false');
    expect(document.getElementById('listen-empty').hidden).toBe(false);
    expect(document.getElementById('listen-content').hidden).toBe(true);
    expect(document.getElementById('listen-panel').dataset.composition).toBe('empty');
    const actions = document.querySelectorAll('#listen-empty .empty-state-actions > *');
    expect(actions[0].classList.contains('primary-button')).toBe(true);
    expect(actions[0].getAttribute('href')).toBe('#library');
  });

  it('renders only audio in the featured hero, recent row, and 1:1 grid', async () => {
    const { document } = createListen();
    await flush();
    expect(document.getElementById('listen-empty').hidden).toBe(true);
    expect(document.getElementById('listen-content').hidden).toBe(false);
    expect(document.getElementById('listen-featured-section').hidden).toBe(false);
    expect(document.getElementById('listen-recent-section').hidden).toBe(false);
    expect(document.querySelector('#listen-recent-section .section-heading p')).toBeNull();

    // Featured = most recently played audio.
    expect(document.querySelector('#listen-featured .media-hero-title').textContent).toBe('Harbor Lights');
    expect(document.querySelector('#listen-featured .media-hero-art').classList.contains('artwork-frame')).toBe(true);
    expect(document.querySelector('#listen-featured .media-hero-art').dataset.artState).toBe('loading');
    expect(document.getElementById('listen-panel').dataset.composition).toBe('media');

    const recentCards = document.querySelectorAll('#listen-recent-list .media-card');
    expect(recentCards).toHaveLength(2);
    expect(recentCards[0].classList.contains('media-card-audio')).toBe(true);

    const gridCards = document.querySelectorAll('#listen-grid .media-card');
    expect(gridCards).toHaveLength(3);
    expect(Array.from(gridCards).some((card) => card.textContent.includes('Live Session'))).toBe(false);
    expect(document.querySelector('#listen-count').textContent).toBe('3 tracks');

    const img = document.querySelector('#listen-grid .media-card-art img.artwork-image');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.getAttribute('width')).toBe('640');
    expect(img.getAttribute('height')).toBe('640');
  });

  it('plays audio cards through puffin:play with a resolved blob source', async () => {
    const { document, window } = createListen();
    const plays = [];
    document.addEventListener('puffin:play', (event) => plays.push(event.detail));
    await flush();

    const cardButton = document.querySelector('#listen-grid [data-track-id="t1"]');
    click(window, cardButton);
    expect(plays).toHaveLength(1);
    expect(plays[0].source).toBe('listen');
    expect(plays[0].startIndex).toBe(1);
    expect(plays[0].tracks).toHaveLength(3);
    expect(plays[0].tracks[1].src).toBe('blob:listen-1');
    expect(cardButton.getAttribute('aria-current')).toBe('true');
    expect(document.getElementById('listen-live').textContent).toContain('Playing Harbor Lights');

    const featuredPlay = document.querySelector('#listen-featured [data-listen-featured-play]');
    click(window, featuredPlay);
    expect(plays).toHaveLength(2);
    expect(plays[1].source).toBe('listen');
    expect(plays[1].tracks[plays[1].startIndex].id).toBe('t1');
  });

  it('filters, sorts, handles zero results, and reloads on tab/library events', async () => {
    const { document, window, calls } = createListen();
    await flush();
    expect(calls.count).toBe(1);

    const search = document.getElementById('listen-search');
    const filter = document.getElementById('listen-filter');
    search.value = 'harbor';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(document.querySelectorAll('#listen-grid .media-card')).toHaveLength(1);
    expect(document.getElementById('listen-count').textContent).toBe('1 of 3 tracks');

    search.value = 'zzzz';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(document.getElementById('listen-no-results').hidden).toBe(false);
    expect(document.getElementById('listen-grid').hidden).toBe(true);

    click(window, document.getElementById('listen-clear-search'));
    expect(search.value).toBe('');
    expect(document.getElementById('listen-no-results').hidden).toBe(true);
    expect(document.querySelectorAll('#listen-grid .media-card')).toHaveLength(3);

    filter.value = 'played';
    filter.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(document.querySelectorAll('#listen-grid .media-card')).toHaveLength(2);

    const sort = document.getElementById('listen-sort');
    sort.value = 'title';
    sort.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(document.querySelector('#listen-grid .media-card-title').textContent).toBe('Harbor Lights');

    document.dispatchEvent(new window.CustomEvent('puffin:tab-changed', { detail: { view: 'listen' } }));
    document.dispatchEvent(new window.CustomEvent('puffin:library-changed'));
    await flush();
    expect(calls.count).toBe(3);
  });
});
