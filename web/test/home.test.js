import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { initHome } from '../src/home.js';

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

const sampleSnapshot = {
  tracks: [
    { id: 't1', title: 'Harbor Lights', artist: 'Coastal Static', duration: 222, artwork: 'https://images.example/harbor.jpg', lastPlayedAt: 100 },
    { id: 't2', title: 'Low Tide', artist: 'Glass Ferry', duration: 248 },
    { id: 'v1', title: 'Live Session', artist: 'Coastal Static', mediaType: 'video' },
  ],
  playHistory: [
    { trackId: 't1', title: 'Harbor Lights', artist: 'Coastal Static', playedAt: 900 },
    { trackId: 't2', title: 'Low Tide', artist: 'Glass Ferry', playedAt: 800 },
  ],
  playlists: [
    { id: 'p1', name: 'Evening', trackIds: ['t1', 't2'], pinned: true },
    { id: 'p2', name: 'Empty', trackIds: [], pinned: false },
  ],
};

function createHome({ snapshot = sampleSnapshot, readSnapshot } = {}) {
  const dom = new JSDOM(indexHtml, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  window.localStorage.clear();
  const reader = readSnapshot || (async () => snapshot);
  const api = initHome(document, window, { readSnapshot: reader });
  const env = { dom, window, document, api };
  active.push(env);
  return env;
}

function click(window, element) {
  element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

describe('Home view', () => {
  it('keeps the clean bordered empty state when the library is empty', async () => {
    const { document } = createHome({
      snapshot: { tracks: [], playHistory: [], playlists: [] },
    });
    expect(document.getElementById('home-empty').hidden).toBe(true);
    expect(document.getElementById('home-panel').getAttribute('aria-busy')).toBe('true');
    await flush();
    expect(document.getElementById('home-panel').getAttribute('aria-busy')).toBe('false');
    expect(document.getElementById('home-empty').hidden).toBe(false);
    expect(document.getElementById('home-content').hidden).toBe(true);
    expect(document.getElementById('home-recent-section').hidden).toBe(true);
    expect(document.getElementById('home-quick-section').hidden).toBe(true);
    expect(document.getElementById('home-panel').dataset.composition).toBe('empty');
    expect(document.getElementById('home-empty').textContent).toContain('No recent plays');
    const actions = document.querySelectorAll('#home-empty .empty-state-actions > *');
    expect(actions).toHaveLength(1);
    expect(actions[0].classList.contains('primary-button')).toBe(true);
    expect(actions[0].getAttribute('href')).toBe('#library');
  });

  it('renders Recently Played and Quick Play carousels from the library snapshot', async () => {
    const { document } = createHome();
    await flush();

    expect(document.getElementById('home-empty').hidden).toBe(true);
    expect(document.getElementById('home-content').hidden).toBe(false);
    expect(document.getElementById('home-panel').dataset.composition).toBe('media');
    expect(document.getElementById('home-recent-section').hidden).toBe(false);
    expect(document.getElementById('home-quick-section').hidden).toBe(false);

    const recentList = document.getElementById('recently-played-list');
    expect(recentList.children).toHaveLength(2);
    expect(recentList.querySelectorAll('.home-card-title')[0].textContent).toBe('Harbor Lights');
    expect(recentList.querySelectorAll('.home-card-title')[1].textContent).toBe('Low Tide');
    const artButton = recentList.querySelector('.home-card-art-button');
    expect(artButton.getAttribute('aria-label')).toBe('Play Harbor Lights by Coastal Static');
    expect(artButton.dataset.trackIndex).toBe('0');
    expect(artButton.dataset.carouselTrigger).toBe('');
    expect(artButton.dataset.artState).toBe('loading');
    expect(recentList.querySelectorAll('.home-card-art-button')[1].dataset.artState).toBe('none');
    const img = artButton.querySelector('img.artwork-image');
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('decoding')).toBe('async');
    expect(img.getAttribute('width')).toBe('640');
    expect(img.getAttribute('height')).toBe('640');
    expect(artButton.querySelector('.artwork-monogram').textContent).toBe('HL');
    expect(artButton.querySelector('.home-card-play')).toBeTruthy();

    const quickList = document.getElementById('quick-play-list');
    expect(quickList.children).toHaveLength(2);
    expect(quickList.querySelectorAll('.home-card-title')[0].textContent).toBe('Evening');
    expect(quickList.querySelectorAll('.home-card-title')[1].textContent).toBe('Empty');
    expect(quickList.querySelectorAll('.home-card-art-button')[0].getAttribute('aria-label')).toBe('Play playlist Evening');
    expect(quickList.querySelectorAll('.home-card-art-button')[1].getAttribute('aria-label')).toBe('Open playlist Empty in Library');
    expect(quickList.querySelectorAll('.home-card-playlist')[0]).toBeTruthy();
    expect(quickList.querySelectorAll('.home-card-meta')[0].textContent).toBe('2 tracks');
  });

  it('plays recent tracks and playlists through the player event contract', async () => {
    const { document, window } = createHome();
    await flush();

    const playEvents = [];
    const openEvents = [];
    document.addEventListener('puffin:play', (event) => playEvents.push(event.detail));
    document.addEventListener('puffin:open-playlist', (event) => openEvents.push(event.detail));

    const recentButton = document.querySelector('#recently-played-list [data-track-index="1"]');
    click(window, recentButton);
    expect(playEvents).toHaveLength(1);
    expect(playEvents[0].source).toBe('home-recently-played');
    expect(playEvents[0].startIndex).toBe(1);
    expect(playEvents[0].autoplay).toBe(true);
    expect(playEvents[0].tracks.map((track) => track.title)).toEqual(['Harbor Lights', 'Low Tide']);
    expect(playEvents[0].tracks[0].duration).toBe(222);
    expect(document.getElementById('home-status').textContent).toBe('Playing Low Tide by Glass Ferry');

    const evening = document.querySelector('#quick-play-list [data-playlist-index="0"]');
    click(window, evening);
    expect(playEvents).toHaveLength(2);
    expect(playEvents[1].source).toBe('home-quick-play');
    expect(playEvents[1].playlistId).toBe('p1');
    expect(playEvents[1].tracks.map((track) => track.id)).toEqual(['t1', 't2']);
    expect(document.getElementById('home-status').textContent).toBe('Playing Evening');

    const navLink = document.querySelector('.nav-button[data-view="library"]');
    let navClicks = 0;
    navLink.addEventListener('click', () => { navClicks += 1; });
    const emptyPlaylist = document.querySelector('#quick-play-list [data-playlist-index="1"]');
    click(window, emptyPlaylist);
    expect(openEvents).toEqual([{ playlistId: 'p2', name: 'Empty' }]);
    expect(navClicks).toBe(1);
    expect(document.getElementById('home-status').textContent).toBe('Opened Empty in Library');
  });

  it('refreshes when the Home tab becomes active and ignores other tabs', async () => {
    const readSnapshot = vi.fn(async () => sampleSnapshot);
    const { document, window } = createHome({ readSnapshot });
    await flush();
    expect(readSnapshot).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new window.CustomEvent('puffin:tab-changed', { detail: { view: 'discover' } }));
    await flush();
    expect(readSnapshot).toHaveBeenCalledTimes(1);

    readSnapshot.mockImplementation(async () => ({
      ...sampleSnapshot,
      tracks: [
        ...sampleSnapshot.tracks,
        { id: 't3', title: 'Copper Sky', artist: 'Marlow', lastPlayedAt: 1000 },
      ],
      playHistory: [
        { trackId: 't3', title: 'Copper Sky', artist: 'Marlow', playedAt: 1000 },
        ...sampleSnapshot.playHistory,
      ],
    }));
    document.dispatchEvent(new window.CustomEvent('puffin:tab-changed', { detail: { view: 'home' } }));
    await flush();
    expect(readSnapshot).toHaveBeenCalledTimes(2);
    const titles = Array.from(document.querySelectorAll('#recently-played-list .home-card-title')).map((node) => node.textContent);
    expect(titles[0]).toBe('Copper Sky');
    expect(titles).toHaveLength(3);
  });
});
