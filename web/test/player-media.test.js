import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { initPlayer, PLAYER_STATE_KEY, PREVIEW_TRACKS } from '../src/player.js';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const active = [];

function createEnv(tracks) {
  const dom = new JSDOM(indexHtml, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const instances = [];
  class FakeAudio {
    constructor() {
      this.src = '';
      this.volume = 1;
      this.muted = false;
      this.playbackRate = 1;
      this.defaultPlaybackRate = 1;
      this.currentTime = 0;
      this.duration = 180;
      this.paused = true;
      this.plays = 0;
      this.pauses = 0;
      this.loads = 0;
      this.listeners = {};
      instances.push(this);
    }
    addEventListener(type, handler) {
      (this.listeners[type] = this.listeners[type] || []).push(handler);
    }
    removeEventListener(type, handler) {
      if (!this.listeners[type]) return;
      this.listeners[type] = this.listeners[type].filter((entry) => entry !== handler);
    }
    removeAttribute(name) {
      if (name === 'src') this.src = '';
    }
    setAttribute(name, value) {
      if (name === 'src') this.src = value;
    }
    load() {
      this.loads += 1;
    }
    play() {
      this.plays += 1;
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.pauses += 1;
      this.paused = true;
    }
    emit(type) {
      (this.listeners[type] || []).slice().forEach((handler) => handler());
    }
  }
  window.Audio = FakeAudio;
  const api = initPlayer(window.document, window, { storageKey: PLAYER_STATE_KEY, tracks });
  const env = { dom, window, document: window.document, api, instances };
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

const realTracks = [
  {
    id: 'real-1',
    title: 'Harbor Lights',
    artist: 'Coastal Static',
    album: 'Low Tide',
    duration: 180,
    src: 'blob:track-1',
    artwork: 'https://images.example/harbor.jpg',
    mediaType: 'audio',
  },
  {
    id: 'real-2',
    title: 'Copper Sky',
    artist: 'Glass Ferry',
    duration: 210,
    src: 'blob:track-2',
    mediaType: 'audio',
  },
];

describe('player real library media', () => {
  it('maps bundled sample artwork for preview tracks and shows no-art state after image failure', () => {
    expect(PREVIEW_TRACKS.map((track) => track.artwork)).toEqual(['/artwork/harbor-lights.svg', '/artwork/low-tide.svg', '/artwork/copper-sky.svg']);
    const { document, window } = createEnv(realTracks);
    const image = document.querySelector('.player-artwork img.player-artwork-image');
    image.dispatchEvent(new window.Event('error'));
    const frame = document.querySelector('.player-artwork');
    expect(frame.dataset.artState).toBe('none');
    expect(frame.querySelector('img').hidden).toBe(true);
    expect(frame.querySelector('.player-artwork-glyph')).toBeTruthy();
  });

  it('loads a real audio source, plays through Audio, and hides the preview badge', () => {
    const { document, window, instances } = createEnv(realTracks);
    expect(instances).toHaveLength(1);
    const audio = instances[0];
    expect(audio.src).toBe('blob:track-1');
    expect(document.getElementById('player-title').textContent).toBe('Harbor Lights');
    expect(document.getElementById('player-artist').textContent).toBe('Coastal Static');
    expect(document.querySelector('.player-preview-badge').hidden).toBe(true);
    expect(document.querySelector('.player-fs-preview').hidden).toBe(true);
    expect(document.querySelector('.player-artwork img.player-artwork-image').getAttribute('src')).toBe('https://images.example/harbor.jpg');
    expect(document.querySelector('.player-artwork').dataset.artState).toBe('loading');
    expect(document.getElementById('player-fs-album').textContent).toBe('Low Tide');
    expect(document.getElementById('player-fs-album').hidden).toBe(false);
    expect(document.querySelector('.player-queue-mark img.player-queue-art-image').getAttribute('src')).toBe('https://images.example/harbor.jpg');

    const toggle = document.getElementById('player-toggle');
    click(window, toggle);
    expect(audio.plays).toBe(1);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(document.getElementById('media-player').dataset.playing).toBe('true');
  });

  it('syncs timeline from audio events and advances to the next real track on end', () => {
    const { document, window, instances } = createEnv(realTracks);
    const audio = instances[0];
    audio.duration = 180;
    audio.currentTime = 42;
    audio.emit('loadedmetadata');
    audio.emit('timeupdate');
    expect(document.getElementById('player-current-time').textContent).toBe('0:42');
    expect(document.getElementById('player-duration').textContent).toBe('3:00');

    click(window, document.getElementById('player-toggle'));
    audio.duration = 210;
    audio.emit('ended');
    expect(document.getElementById('player-title').textContent).toBe('Copper Sky');
    expect(audio.src).toBe('blob:track-2');
    expect(document.getElementById('player-toggle').getAttribute('aria-pressed')).toBe('true');
  });

  it('switches back to the simulated preview queue for seeded tracks', () => {
    const { document, window, instances } = createEnv(realTracks);
    const audio = instances[0];
    click(window, document.getElementById('player-toggle'));
    expect(audio.plays).toBe(1);

    document.getElementById('player-toggle').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    // Queue a preview track without a source.
    const api = active[active.length - 1].api;
    api.setQueue([{ id: 'preview-1', title: 'Preview Song', artist: 'Preview Artist', duration: 200 }], { startIndex: 0, autoplay: true });
    expect(audio.pauses).toBeGreaterThan(0);
    expect(audio.currentTime).toBe(0);
    expect(document.getElementById('player-title').textContent).toBe('Preview Song');
    expect(document.querySelector('.player-preview-badge').hidden).toBe(false);
    expect(document.querySelector('.player-fs-preview').hidden).toBe(false);
    expect(api.getState().playing).toBe(true);
  });

  it('autoplays a real queue and routes seek, pause, volume, and speed to the audio element', () => {
    const { document, window, instances } = createEnv();
    const api = active[active.length - 1].api;
    api.setQueue(realTracks, { startIndex: 1, autoplay: true });
    const audio = instances[0];
    expect(audio.src).toBe('blob:track-2');
    expect(audio.plays).toBe(1);
    expect(document.getElementById('player-title').textContent).toBe('Copper Sky');

    audio.duration = 200;
    audio.emit('loadedmetadata');
    audio.emit('timeupdate');
    const seek = document.querySelector('[data-player-range="seek"]');
    seek.value = '500';
    seek.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(audio.currentTime).toBeCloseTo(100, 0);

    click(window, document.getElementById('player-mute'));
    expect(audio.muted).toBe(true);
    click(window, document.getElementById('player-speed'));
    expect(audio.playbackRate).toBe(1.25);

    click(window, document.getElementById('player-toggle'));
    expect(audio.pauses).toBeGreaterThan(0);
    expect(api.getState().playing).toBe(false);
  });
});
