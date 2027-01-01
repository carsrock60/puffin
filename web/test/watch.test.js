import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { initWatch } from '../src/watch.js';
import { createLibraryStore, MEMORY_LIBRARY_KEY } from '../src/library-store.js';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const active = [];
const flush = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

function sampleMemory(overrides = {}) {
  return {
    tracks: [
      { id: 'v1', title: 'Live Session', artist: 'Coastal Static', album: 'Basement Tapes', duration: 120, addedAt: 5, lastPlayedAt: 90, mediaType: 'video', fileId: 'f-v1' },
      { id: 'v2', title: 'Road Movie', artist: 'Glass Ferry', duration: 100, addedAt: 8, mediaType: 'video', fileId: 'f-v2' },
      { id: 't1', title: 'Harbor Lights', artist: 'Coastal Static', duration: 222, addedAt: 3, mediaType: 'audio' },
    ],
    files: [
      { id: 'f-v1', trackId: 'v1', name: 'live.mp4', type: 'video/mp4', size: 20, blob: { size: 20, type: 'video/mp4' } },
      { id: 'f-v2', trackId: 'v2', name: 'road.mp4', type: 'video/mp4', size: 30, blob: { size: 30, type: 'video/mp4' } },
    ],
    playlists: [],
    playHistory: [{ trackId: 'v1', title: 'Live Session', artist: 'Coastal Static', playedAt: 90 }],
    analytics: [{
      id: 'video-progress',
      progress: { v1: { position: 60, duration: 120, updatedAt: 500 } },
    }],
    ...overrides,
  };
}

function createWatch({ memory = sampleMemory() } = {}) {
  const dom = new JSDOM(indexHtml, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  let created = 0;
  if (window.URL) {
    window.URL.createObjectURL = () => {
      created += 1;
      return `blob:watch-${created}`;
    };
    window.URL.revokeObjectURL = () => {};
  }
  window.HTMLMediaElement.prototype.play = function play() {
    this.__playing = true;
    return Promise.resolve();
  };
  window.HTMLMediaElement.prototype.pause = function pause() {
    this.__playing = false;
  };
  window.HTMLMediaElement.prototype.load = function load() {};

  window[MEMORY_LIBRARY_KEY] = memory;
  const store = createLibraryStore(window, { probeMedia: async () => ({ duration: 0, artwork: '' }) });
  const api = initWatch(document, window, { store });
  const env = { dom, window, document, api, store, memory };
  active.push(env);
  return env;
}

function click(window, element) {
  element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

afterEach(() => {
  vi.useRealTimers();
  while (active.length) {
    const env = active.pop();
    if (env.api) env.api.destroy();
    env.dom.window.close();
  }
});

describe('Watch view', () => {
  it('shows the editorial empty state when there are no videos', async () => {
    const { document } = createWatch({ memory: sampleMemory({ tracks: [{ id: 't1', title: 'Audio Only', artist: 'A', duration: 100, mediaType: 'audio' }], files: [], analytics: [], playHistory: [] }) });
    await flush();
    expect(document.getElementById('watch-panel').getAttribute('aria-busy')).toBe('false');
    expect(document.getElementById('watch-empty').hidden).toBe(false);
    expect(document.getElementById('watch-content').hidden).toBe(true);
    expect(document.getElementById('watch-player').hidden).toBe(true);
    expect(document.getElementById('watch-panel').dataset.composition).toBe('empty');
    const actions = document.querySelectorAll('#watch-empty .empty-state-actions > *');
    expect(actions[0].classList.contains('primary-button')).toBe(true);
    expect(actions[0].getAttribute('href')).toBe('#library');
  });

  it('renders the featured hero, Continue Watching, Recently Watched, and 16:9 cards', async () => {
    const { document } = createWatch();
    await flush();
    expect(document.getElementById('watch-empty').hidden).toBe(true);
    expect(document.getElementById('watch-content').hidden).toBe(false);
    expect(document.getElementById('watch-featured-section').hidden).toBe(false);
    expect(document.querySelector('#watch-featured .media-hero-video .media-hero-title').textContent).toBe('Live Session');
    const heroProgress = document.querySelector('#watch-featured .media-progress-hero');
    expect(heroProgress).toBeTruthy();
    expect(heroProgress.getAttribute('aria-valuenow')).toBe('50');

    expect(document.getElementById('watch-continue-section').hidden).toBe(false);
    expect(document.querySelectorAll('#watch-continue-list .media-card')).toHaveLength(1);

    const recentCards = document.querySelectorAll('#watch-recent-list .media-card');
    expect(recentCards).toHaveLength(1);

    const gridCards = document.querySelectorAll('#watch-grid .media-card');
    expect(gridCards).toHaveLength(2);
    gridCards.forEach((card) => {
      expect(card.classList.contains('media-card-video')).toBe(true);
      expect(card.querySelector('.media-thumb-ratio')).toBeTruthy();
    });
    expect(document.querySelector('#watch-grid .media-card-video .media-progress')).toBeTruthy();
    expect(document.getElementById('watch-count').textContent).toBe('2 videos');
  });

  it('labels the featured video Play or Resume at the saved time and marks a missing frame', async () => {
    const { document } = createWatch();
    await flush();
    const resumeButton = document.querySelector('#watch-featured .media-hero-play');
    expect(resumeButton.textContent).toBe('Resume at 1:00');
    expect(resumeButton.getAttribute('aria-label')).toBe('Resume at 1:00 · Live Session');
    const fallback = document.querySelector('#watch-featured .media-hero-video-fallback');
    expect(fallback).toBeTruthy();
    expect(fallback.querySelector('svg')).toBeTruthy();
    expect(fallback.textContent).toContain('2:00');
    expect(document.querySelector('#watch-featured .media-hero-art').dataset.artState).toBe('none');
    expect(document.getElementById('watch-panel').dataset.composition).toBe('media');

    const fresh = createWatch({
      memory: sampleMemory({
        tracks: [{ id: 'v2', title: 'Road Movie', artist: 'Glass Ferry', duration: 100, addedAt: 8, mediaType: 'video', fileId: 'f-v2' }],
        playHistory: [],
        analytics: [],
      }),
    });
    await flush();
    const playButton = fresh.document.querySelector('#watch-featured .media-hero-play');
    expect(playButton.textContent).toBe('Play');
    expect(playButton.getAttribute('aria-label')).toBe('Play video Road Movie');
    expect(fresh.document.querySelector('#watch-featured .media-hero-video-fallback').textContent).toContain('1:40');
  });

  it('filters and searches videos, handles zero results, and clears search', async () => {
    const { document, window } = createWatch();
    await flush();
    const search = document.getElementById('watch-search');
    const filter = document.getElementById('watch-filter');

    search.value = 'road';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(document.querySelectorAll('#watch-grid .media-card')).toHaveLength(1);
    expect(document.getElementById('watch-count').textContent).toBe('1 of 2 videos');

    search.value = 'nothing';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(document.getElementById('watch-no-results').hidden).toBe(false);
    expect(document.getElementById('watch-grid').hidden).toBe(true);
    click(window, document.getElementById('watch-clear-search'));
    expect(search.value).toBe('');
    expect(document.getElementById('watch-no-results').hidden).toBe(true);
    expect(document.querySelectorAll('#watch-grid .media-card')).toHaveLength(2);

    filter.value = 'continue';
    filter.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(document.querySelectorAll('#watch-grid .media-card')).toHaveLength(1);
    expect(document.querySelector('#watch-grid .media-card-title').textContent).toBe('Live Session');

    filter.value = 'unwatched';
    filter.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(document.querySelectorAll('#watch-grid .media-card')).toHaveLength(1);
    expect(document.querySelector('#watch-grid .media-card-title').textContent).toBe('Road Movie');

    filter.value = 'finished';
    filter.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(document.getElementById('watch-no-results').hidden).toBe(false);
  });

  it('opens the inline player with resume, saves progress, and returns to the dashboard', async () => {
    const { document, window, memory } = createWatch();
    await flush();
    const video = document.getElementById('watch-video');
    Object.defineProperty(video, 'duration', { value: 100, configurable: true });

    const card = document.querySelector('#watch-grid [data-watch-open="v2"]');
    click(window, card);
    await flush();

    expect(document.getElementById('watch-player').hidden).toBe(false);
    expect(document.getElementById('watch-content').hidden).toBe(true);
    expect(document.getElementById('watch-player-title').textContent).toBe('Road Movie');
    expect(video.getAttribute('src')).toMatch(/^blob:watch-/);
    expect(video.getAttribute('poster')).toBeNull();
    expect(document.getElementById('watch-live').textContent).toBe('Opened Road Movie');

    video.currentTime = 40;
    video.dispatchEvent(new window.Event('timeupdate'));
    await flush();
    let record = memory.analytics.find((entry) => entry.id === 'video-progress');
    expect(record.progress.v2.position).toBe(40);

    click(window, document.getElementById('watch-player-back'));
    await flush();
    expect(document.getElementById('watch-player').hidden).toBe(true);
    expect(document.getElementById('watch-content').hidden).toBe(false);
    record = memory.analytics.find((entry) => entry.id === 'video-progress');
    expect(record.progress.v2.position).toBe(40);
    expect(memory.playHistory.some((entry) => entry.trackId === 'v2')).toBe(true);
  });

  it('resumes saved video progress on loadedmetadata and marks ended videos finished', async () => {
    const { document, window, memory } = createWatch();
    await flush();
    const video = document.getElementById('watch-video');
    Object.defineProperty(video, 'duration', { value: 120, configurable: true });

    document.dispatchEvent(new window.CustomEvent('puffin:open-video', { detail: { trackId: 'v1' } }));
    await flush();
    expect(document.getElementById('watch-player').hidden).toBe(false);
    expect(document.getElementById('watch-player-title').textContent).toBe('Live Session');

    video.dispatchEvent(new window.Event('loadedmetadata'));
    expect(video.currentTime).toBe(60);
    expect(document.getElementById('watch-live').textContent).toContain('Resuming Live Session');

    video.currentTime = 120;
    video.dispatchEvent(new window.Event('ended'));
    await flush();
    const record = memory.analytics.find((entry) => entry.id === 'video-progress');
    expect(record.progress.v1.position).toBe(120);

    document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await flush();
    expect(document.getElementById('watch-player').hidden).toBe(true);
    expect(document.getElementById('watch-content').hidden).toBe(false);
    expect(document.querySelector('#watch-grid .media-card[data-playing]')).toBeNull();
    expect(document.querySelector('.media-card-video .media-card-badge').textContent).toBeTruthy();
  });

  it('closes an active video when switching tabs', async () => {
    const { document, window } = createWatch();
    await flush();
    click(window, document.querySelector('#watch-grid [data-watch-open="v2"]'));
    await flush();
    expect(document.getElementById('watch-player').hidden).toBe(false);
    document.dispatchEvent(new window.CustomEvent('puffin:tab-changed', { detail: { view: 'library' } }));
    await flush();
    expect(document.getElementById('watch-player').hidden).toBe(true);
  });
});

describe('Watch video theater', () => {
  const withSubtitles = () => sampleMemory({
    tracks: [
      { id: 'v1', title: 'Live Session', artist: 'Coastal Static', album: 'Basement Tapes', duration: 120, addedAt: 5, lastPlayedAt: 90, mediaType: 'video', fileId: 'f-v1', subtitles: [{ src: 'https://example.com/live.vtt', label: 'English', srclang: 'en' }] },
      { id: 'v2', title: 'Road Movie', artist: 'Glass Ferry', duration: 100, addedAt: 8, mediaType: 'video', fileId: 'f-v2' },
      { id: 't1', title: 'Harbor Lights', artist: 'Coastal Static', duration: 222, addedAt: 3, mediaType: 'audio' },
    ],
  });

  it('opens a full-bleed theater, moves the video, exposes captions and restores everything on Escape', async () => {
    const { document, window } = createWatch({ memory: withSubtitles() });
    document.getElementById('watch-panel').removeAttribute('hidden');
    await flush();
    const video = document.getElementById('watch-video');
    const homeStage = video.parentNode;
    const shell = document.querySelector('.app-shell');
    Object.defineProperty(video, 'duration', { value: 120, configurable: true });

    document.dispatchEvent(new window.CustomEvent('puffin:open-video', { detail: { trackId: 'v1' } }));
    await flush();
    const opener = document.getElementById('watch-player-theater');
    opener.focus();
    click(window, opener);

    const theater = document.getElementById('video-theater');
    const stage = document.getElementById('video-theater-stage');
    const cc = document.getElementById('video-theater-cc');
    expect(theater.hasAttribute('open')).toBe(true);
    expect(theater.dataset.modal).toBe('manual');
    expect(document.documentElement.classList.contains('video-theater-open')).toBe(true);
    expect(video.parentNode).toBe(stage);
    expect(video.hasAttribute('controls')).toBe(false);
    expect(document.getElementById('video-theater-title').textContent).toBe('Live Session');
    expect(document.getElementById('video-theater-meta').textContent).toContain('Coastal Static');
    expect(document.getElementById('watch-live').textContent).toBe('Theater opened for Live Session');
    expect(document.activeElement).toBe(document.getElementById('video-theater-play'));
    expect(shell.hasAttribute('inert')).toBe(true);
    expect(shell.getAttribute('aria-hidden')).toBe('true');

    expect(cc.disabled).toBe(false);
    expect(cc.getAttribute('aria-pressed')).toBe('false');
    expect(cc.getAttribute('aria-label')).toBe('Turn captions on');
    expect(video.querySelectorAll('track')).toHaveLength(1);
    expect(video.querySelector('track').getAttribute('kind')).toBe('subtitles');
    expect(video.querySelector('track').getAttribute('src')).toBe('https://example.com/live.vtt');

    click(window, cc);
    expect(cc.getAttribute('aria-pressed')).toBe('true');
    expect(cc.getAttribute('aria-label')).toBe('Turn captions off');
    expect(document.getElementById('video-theater-status').textContent).toBe('Captions on');
    click(window, cc);
    expect(cc.getAttribute('aria-pressed')).toBe('false');

    document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(theater.hasAttribute('open')).toBe(false);
    expect(theater.dataset.modal).toBeUndefined();
    expect(document.documentElement.classList.contains('video-theater-open')).toBe(false);
    expect(video.parentNode).toBe(homeStage);
    expect(video.hasAttribute('controls')).toBe(true);
    expect(video.querySelectorAll('track')).toHaveLength(0);
    expect(shell.hasAttribute('inert')).toBe(false);
    expect(shell.hasAttribute('aria-hidden')).toBe(false);
    expect(document.getElementById('watch-player').hidden).toBe(false);
    expect(document.activeElement).toBe(opener);
    expect(document.getElementById('watch-live').textContent).toBe('Theater closed');
  });

  it('disables CC when no subtitles exist and handles keyboard shortcuts without closing the player', async () => {
    const { document, window } = createWatch();
    await flush();
    const video = document.getElementById('watch-video');
    Object.defineProperty(video, 'duration', { value: 100, configurable: true });

    document.dispatchEvent(new window.CustomEvent('puffin:open-video', { detail: { trackId: 'v1' } }));
    await flush();
    click(window, document.getElementById('watch-player-theater'));

    const cc = document.getElementById('video-theater-cc');
    expect(cc.disabled).toBe(true);
    expect(cc.getAttribute('aria-label')).toBe('Subtitles unavailable');
    expect(cc.title).toBe('No subtitles available');

    video.currentTime = 30;
    const key = (name, init = {}) => document.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }));
    key('ArrowRight');
    expect(video.currentTime).toBe(35);
    key('ArrowLeft');
    expect(video.currentTime).toBe(30);
    expect(document.getElementById('video-theater-status').textContent).toMatch(/Back 5 seconds/);

    key('m');
    expect(video.muted).toBe(true);
    expect(document.getElementById('video-theater-mute').getAttribute('aria-pressed')).toBe('true');
    expect(document.getElementById('video-theater-mute').getAttribute('aria-label')).toBe('Unmute');
    key('m');
    expect(video.muted).toBe(false);

    const speedButton = document.getElementById('video-theater-speed');
    click(window, speedButton);
    expect(video.playbackRate).toBe(1.25);
    expect(speedButton.textContent).toBe('1.25×');
    expect(speedButton.getAttribute('aria-label')).toBe('Playback speed 1.25×');

    const playSpy = vi.spyOn(video, 'play');
    const bodyTarget = document.body;
    bodyTarget.dispatchEvent(new window.KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    expect(playSpy).toHaveBeenCalledTimes(1);

    // Space on a focused button is left to the button.
    const closeButton = document.getElementById('video-theater-close');
    closeButton.dispatchEvent(new window.KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    expect(playSpy).toHaveBeenCalledTimes(1);

    // Escape closes the theater only; the inline watch player remains open.
    key('Escape');
    expect(document.getElementById('video-theater').hasAttribute('open')).toBe(false);
    expect(document.getElementById('watch-player').hidden).toBe(false);
  });

  it('auto-fades controls after 3 seconds of inactivity while playing and reveals them on activity', async () => {
    const { document, window } = createWatch();
    await flush();
    const video = document.getElementById('watch-video');
    Object.defineProperty(video, 'duration', { value: 100, configurable: true });
    document.dispatchEvent(new window.CustomEvent('puffin:open-video', { detail: { trackId: 'v1' } }));
    await flush();
    click(window, document.getElementById('watch-player-theater'));

    const theater = document.getElementById('video-theater');
    const shell = document.getElementById('video-theater-shell');
    expect(shell.dataset.controlsVisible).toBe('true');

    // Move focus out of the controls so the inactive fade can run.
    document.getElementById('video-theater-stage').focus();
    vi.useFakeTimers();
    Object.defineProperty(video, 'paused', { value: false, configurable: true });
    video.dispatchEvent(new window.Event('play'));
    expect(shell.dataset.playing).toBe('true');
    expect(shell.dataset.controlsVisible).toBe('true');

    vi.advanceTimersByTime(2999);
    expect(shell.dataset.controlsVisible).toBe('true');
    vi.advanceTimersByTime(1);
    expect(shell.dataset.controlsVisible).toBe('false');

    theater.dispatchEvent(new window.Event('pointermove', { bubbles: true }));
    expect(shell.dataset.controlsVisible).toBe('true');
    vi.advanceTimersByTime(3000);
    expect(shell.dataset.controlsVisible).toBe('false');

    theater.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    expect(shell.dataset.controlsVisible).toBe('true');

    // Keyboard focus within the controls keeps them visible past the fade delay.
    document.getElementById('video-theater-play').focus();
    vi.advanceTimersByTime(4000);
    expect(shell.dataset.controlsVisible).toBe('true');
    document.getElementById('video-theater-stage').focus();
    vi.advanceTimersByTime(3000);
    expect(shell.dataset.controlsVisible).toBe('false');

    Object.defineProperty(video, 'paused', { value: true, configurable: true });
    video.dispatchEvent(new window.Event('pause'));
    vi.advanceTimersByTime(5000);
    expect(shell.dataset.playing).toBe('false');
    expect(shell.dataset.controlsVisible).toBe('true');
  });
});

