import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import {
  initPlayer,
  PREVIEW_TRACKS,
  EQUALIZER_FREQUENCIES,
  EQUALIZER_PRESETS,
  PLAYER_STATE_KEY,
  EQUALIZER_STORAGE_KEY,
} from '../src/player.js';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const active = [];

function createPlayer({ stored = {}, eqStored = null, reduced = false, tracks } = {}) {
  const dom = new JSDOM(indexHtml, {
    url: 'http://localhost/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const { document } = window;
  for (const [key, value] of Object.entries(stored)) {
    window.localStorage.setItem(key, JSON.stringify(value));
  }
  if (eqStored) window.localStorage.setItem(EQUALIZER_STORAGE_KEY, JSON.stringify(eqStored));
  if (reduced) document.documentElement.dataset.reduceMotion = 'true';
  const api = initPlayer(document, window, { storageKey: PLAYER_STATE_KEY, tracks });
  const env = { dom, window, document, api };
  active.push(env);
  return env;
}

function click(window, element) {
  element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

function setRange(window, input, value, type = 'input') {
  input.value = String(value);
  input.dispatchEvent(new window.Event(type, { bubbles: true }));
}

function key(window, target, name, init = {}) {
  target.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }));
}

const visibleFocusables = (root) => Array.from(root.querySelectorAll(
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
)).filter((node) => !node.hidden && !node.closest('[hidden]') && !node.disabled);

afterEach(() => {
  vi.useRealTimers();
  while (active.length) {
    const env = active.pop();
    if (env.api) env.api.destroy();
    env.dom.window.close();
  }
});

describe('player dock', () => {
  it('renders the seeded preview queue and initial transport state', () => {
    const { document, window } = createPlayer();
    expect(PREVIEW_TRACKS).toHaveLength(3);
    expect(document.getElementById('player-title').textContent).toBe('Harbor Lights');
    expect(document.getElementById('player-artist').textContent).toBe('Coastal Static');
    expect(document.getElementById('player-artwork-monogram').textContent).toBe('HL');
    expect(document.getElementById('player-duration').textContent).toBe('3:42');
    expect(document.getElementById('player-current-time').textContent).toBe('0:00');
    expect(document.getElementById('player-fullscreen-title').textContent).toBe('Harbor Lights');
    expect(document.getElementById('player-fs-monogram').textContent).toBe('HL');
    expect(document.getElementById('player-fs-album').textContent).toBe('Harbor Lights');

    const toggle = document.getElementById('player-toggle');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(toggle.getAttribute('aria-label')).toBe('Play');
    expect(document.getElementById('media-player').dataset.playing).toBe('false');
    expect(document.getElementById('player-video-expand').disabled).toBe(true);
    expect(document.getElementById('player-repeat').dataset.repeat).toBe('off');
    expect(document.getElementById('player-repeat-one').hidden).toBe(true);
    expect(document.getElementById('player-speed').textContent).toBe('1×');
    expect(document.getElementById('player-status').getAttribute('role')).toBe('status');
    expect(document.getElementById('player-status').getAttribute('aria-live')).toBe('polite');
    expect(document.getElementById('player-reveal').hidden).toBe(true);

    const queueButtons = document.querySelectorAll('.player-queue-button');
    expect(queueButtons).toHaveLength(3);
    expect(queueButtons[0].getAttribute('aria-current')).toBe('true');
    expect(queueButtons[1].querySelector('.player-queue-title').textContent).toBe('Low Tide');
    expect(queueButtons[2].querySelector('.player-queue-title').textContent).toBe('Copper Sky');

    const lines = document.querySelectorAll('#player-lyrics-list .player-lyrics-line');
    expect(lines).toHaveLength(7);
    expect(lines[0].getAttribute('aria-current')).toBe('true');
    expect(lines[1].getAttribute('aria-current')).toBeNull();
    expect(document.getElementById('player-lyrics-empty').hidden).toBe(true);
  });

  it('toggles play/pause with live announcements and advances the simulated timeline', () => {
    vi.useFakeTimers();
    const { document, window } = createPlayer();
    const toggle = document.getElementById('player-toggle');
    const status = document.getElementById('player-status');

    click(window, toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(toggle.getAttribute('aria-label')).toBe('Pause');
    expect(document.getElementById('media-player').dataset.playing).toBe('true');
    expect(status.textContent).toBe('Playing Harbor Lights');

    vi.advanceTimersByTime(1000);
    expect(document.getElementById('player-current-time').textContent).toBe('0:01');
    expect(document.getElementById('player-seek').value).toBe(String(Math.round((1 / 222) * 1000)));

    click(window, toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(toggle.getAttribute('aria-label')).toBe('Play');
    expect(document.getElementById('media-player').dataset.playing).toBe('false');
    expect(status.textContent).toBe('Paused Harbor Lights');

    const pausedAt = document.getElementById('player-current-time').textContent;
    vi.advanceTimersByTime(1500);
    expect(document.getElementById('player-current-time').textContent).toBe(pausedAt);
  });

  it('seeks with keyboard-accessible ranges, updates progress, lyrics and announcements', () => {
    const { document, window } = createPlayer();
    const seek = document.getElementById('player-seek');
    const fsSeek = document.getElementById('player-fs-seek');

    setRange(window, seek, 500, 'input');
    expect(document.getElementById('player-current-time').textContent).toBe('1:51');
    expect(document.getElementById('player-fs-current-time').textContent).toBe('1:51');
    expect(seek.getAttribute('aria-valuetext')).toBe('1:51 of 3:42');
    expect(fsSeek.value).toBe('500');
    expect(seek.style.getPropertyValue('--range-progress')).toBe('50.0%');

    const lines = Array.from(document.querySelectorAll('#player-lyrics-list .player-lyrics-line'));
    expect(lines[3].getAttribute('aria-current')).toBe('true');
    expect(lines[0].getAttribute('aria-current')).toBeNull();

    setRange(window, seek, 500, 'change');
    expect(document.getElementById('player-status').textContent).toBe('Seeked to 1:51 of 3:42');
  });

  it('switches tracks from transport buttons and the queue, preserving playback state', () => {
    const { document, window } = createPlayer();
    const status = document.getElementById('player-status');

    click(window, document.getElementById('player-next'));
    expect(document.getElementById('player-title').textContent).toBe('Low Tide');
    expect(document.getElementById('player-artist').textContent).toBe('Glass Ferry');
    expect(document.getElementById('player-artwork-monogram').textContent).toBe('LT');
    expect(document.getElementById('player-duration').textContent).toBe('4:08');
    expect(document.getElementById('player-fullscreen-title').textContent).toBe('Low Tide');
    expect(document.getElementById('player-seek').value).toBe('0');
    expect(status.textContent).toBe('Track: Low Tide');
    expect(document.querySelectorAll('.player-queue-button')[1].getAttribute('aria-current')).toBe('true');

    click(window, document.getElementById('player-prev'));
    expect(document.getElementById('player-title').textContent).toBe('Harbor Lights');

    const queueButtons = document.querySelectorAll('.player-queue-button');
    click(window, queueButtons[2]);
    expect(document.getElementById('player-title').textContent).toBe('Copper Sky');
    expect(document.getElementById('player-artist').textContent).toBe('Marlow');
    expect(document.getElementById('player-fs-album').textContent).toBe('Copper Sky');
    expect(status.textContent).toBe('Playing Copper Sky');
    expect(document.getElementById('player-toggle').getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelectorAll('.player-queue-button')[2].getAttribute('aria-current')).toBe('true');
    expect(document.querySelectorAll('.player-queue-playing')[0].textContent).toBe('Playing');

    click(window, document.getElementById('player-next'));
    expect(document.getElementById('player-title').textContent).toBe('Harbor Lights');
  });

  it('cycles speed, shuffle, repeat, mute and volume, and persists preferences', () => {
    const { document, window } = createPlayer();
    const status = document.getElementById('player-status');
    const speed = document.getElementById('player-speed');
    const shuffle = document.getElementById('player-shuffle');
    const repeat = document.getElementById('player-repeat');
    const repeatOne = document.getElementById('player-repeat-one');
    const mute = document.getElementById('player-mute');
    const volume = document.getElementById('player-volume');

    click(window, speed);
    expect(speed.textContent).toBe('1.25×');
    expect(speed.getAttribute('aria-label')).toBe('Playback speed: 1.25×');
    expect(status.textContent).toBe('Playback speed 1.25×');
    click(window, speed);
    click(window, speed);
    expect(speed.textContent).toBe('2×');
    click(window, speed);
    expect(speed.textContent).toBe('0.75×');
    click(window, speed);
    expect(speed.textContent).toBe('1×');

    click(window, shuffle);
    expect(shuffle.getAttribute('aria-pressed')).toBe('true');
    expect(status.textContent).toBe('Shuffle on');
    click(window, shuffle);
    expect(shuffle.getAttribute('aria-pressed')).toBe('false');
    expect(status.textContent).toBe('Shuffle off');

    click(window, repeat);
    expect(repeat.dataset.repeat).toBe('all');
    expect(repeat.getAttribute('aria-pressed')).toBe('true');
    expect(repeat.getAttribute('aria-label')).toBe('Repeat all');
    click(window, repeat);
    expect(repeat.dataset.repeat).toBe('one');
    expect(repeatOne.hidden).toBe(false);
    expect(status.textContent).toBe('Repeat one');
    click(window, repeat);
    expect(repeat.dataset.repeat).toBe('off');
    expect(repeatOne.hidden).toBe(true);
    expect(repeat.getAttribute('aria-pressed')).toBe('false');

    click(window, mute);
    expect(mute.getAttribute('aria-pressed')).toBe('true');
    expect(mute.getAttribute('aria-label')).toBe('Unmute');
    expect(volume.disabled).toBe(true);
    expect(status.textContent).toBe('Muted');
    click(window, mute);
    expect(volume.disabled).toBe(false);

    setRange(window, volume, 40, 'input');
    expect(volume.value).toBe('40');
    expect(volume.style.getPropertyValue('--range-progress')).toBe('40.0%');
    expect(volume.getAttribute('aria-valuetext')).toBe('40%');
    setRange(window, volume, 40, 'change');
    expect(status.textContent).toBe('Volume 40%');

    const saved = JSON.parse(window.localStorage.getItem(PLAYER_STATE_KEY));
    expect(saved).toEqual({ volume: 0.4, muted: false, speed: 1, shuffle: false, repeat: 'off' });
  });

  it('restores persisted player preferences on init', () => {
    const { document } = createPlayer({
      stored: {
        [PLAYER_STATE_KEY]: { volume: 0.35, muted: true, speed: 1.5, shuffle: true, repeat: 'one' },
      },
    });
    expect(document.getElementById('player-speed').textContent).toBe('1.5×');
    expect(document.getElementById('player-shuffle').getAttribute('aria-pressed')).toBe('true');
    expect(document.getElementById('player-repeat').dataset.repeat).toBe('one');
    expect(document.getElementById('player-repeat-one').hidden).toBe(false);
    expect(document.getElementById('player-mute').getAttribute('aria-pressed')).toBe('true');
    expect(document.getElementById('player-volume').value).toBe('35');
    expect(document.getElementById('player-volume').disabled).toBe(true);
  });

  it('auto-advances at the end of a track and stops after the queue when repeat is off', () => {
    vi.useFakeTimers();
    const { document, window, api } = createPlayer();
    api.setQueue([
      { id: 'a', title: 'Short A', artist: 'Test', duration: 1, lyrics: [] },
      { id: 'b', title: 'Short B', artist: 'Test', duration: 1, lyrics: [] },
    ], { startIndex: 0, autoplay: true });
    expect(document.getElementById('player-title').textContent).toBe('Short A');
    expect(document.getElementById('player-lyrics-empty').hidden).toBe(false);

    vi.advanceTimersByTime(1000);
    expect(document.getElementById('player-title').textContent).toBe('Short B');
    expect(document.getElementById('player-toggle').getAttribute('aria-pressed')).toBe('true');
    expect(document.getElementById('player-status').textContent).toBe('Playing Short B');

    vi.advanceTimersByTime(1250);
    expect(document.getElementById('player-toggle').getAttribute('aria-pressed')).toBe('false');
    expect(document.getElementById('player-status').textContent).toBe('Finished Short B');
  });

  it('hides the dock into the reveal button and restores focus', () => {
    const { document, window } = createPlayer();
    const mediaPlayer = document.getElementById('media-player');
    const reveal = document.getElementById('player-reveal');

    click(window, document.getElementById('player-close'));
    expect(mediaPlayer.hidden).toBe(true);
    expect(reveal.hidden).toBe(false);
    expect(reveal.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(reveal);
    expect(document.getElementById('player-status').textContent).toBe('Player hidden');

    click(window, reveal);
    expect(mediaPlayer.hidden).toBe(false);
    expect(reveal.hidden).toBe(true);
    expect(reveal.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(document.getElementById('player-toggle'));
    expect(document.getElementById('player-status').textContent).toBe('Player shown');
  });

  it('opens the full-screen player with a focus trap, pane switching and Escape restoration', () => {
    const { document, window } = createPlayer();
    const expand = document.getElementById('player-expand');
    const fs = document.getElementById('player-fullscreen');
    const shell = document.querySelector('.app-shell');

    expand.focus();
    click(window, expand);
    expect(fs.hidden).toBe(false);
    expect(document.documentElement.classList.contains('player-fullscreen-open')).toBe(true);
    expect(shell.hasAttribute('inert')).toBe(true);
    expect(shell.getAttribute('aria-hidden')).toBe('true');
    expect(document.activeElement).toBe(fs);
    expect(document.getElementById('player-status').textContent).toBe('Lyrics opened');

    const lyricsTab = document.querySelector('[data-player-pane="lyrics"]');
    const queueTab = document.querySelector('[data-player-pane="queue"]');
    const eqTab = document.querySelector('[data-player-pane="equalizer"]');
    expect(lyricsTab.getAttribute('aria-pressed')).toBe('true');
    expect(document.getElementById('player-pane-lyrics').hidden).toBe(false);
    expect(document.getElementById('player-pane-queue').hidden).toBe(true);

    click(window, queueTab);
    expect(queueTab.getAttribute('aria-pressed')).toBe('true');
    expect(lyricsTab.getAttribute('aria-pressed')).toBe('false');
    expect(document.getElementById('player-pane-queue').hidden).toBe(false);
    expect(document.getElementById('player-pane-lyrics').hidden).toBe(true);
    expect(document.querySelector('[data-player-action="queue"]').getAttribute('aria-pressed')).toBe('true');

    const focusables = visibleFocusables(fs);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    last.focus();
    key(window, last, 'Tab');
    expect(document.activeElement).toBe(first);
    key(window, first, 'Tab', { shiftKey: true });
    expect(document.activeElement).toBe(last);

    key(window, last, 'Escape');
    expect(fs.hidden).toBe(true);
    expect(document.documentElement.classList.contains('player-fullscreen-open')).toBe(false);
    expect(shell.hasAttribute('inert')).toBe(false);
    expect(shell.hasAttribute('aria-hidden')).toBe(false);
    expect(document.activeElement).toBe(expand);
    expect(document.querySelector('[data-player-action="queue"]').getAttribute('aria-pressed')).toBe('false');
    expect(document.getElementById('player-status').textContent).toBe('Player closed');
  });

  it('opens direct Queue/Equalizer panes from the dock and closes with the close button', () => {
    const { document, window } = createPlayer();
    const fs = document.getElementById('player-fullscreen');
    const queueButton = document.getElementById('player-queue-button');
    const eqButton = document.getElementById('player-eq-button');

    queueButton.focus();
    click(window, queueButton);
    expect(fs.hidden).toBe(false);
    expect(queueButton.getAttribute('aria-pressed')).toBe('true');
    expect(eqButton.getAttribute('aria-pressed')).toBe('false');
    expect(document.querySelector('[data-player-pane="queue"]').getAttribute('aria-pressed')).toBe('true');
    expect(document.getElementById('player-pane-queue').hidden).toBe(false);
    expect(document.getElementById('player-status').textContent).toBe('Queue opened');

    click(window, document.getElementById('player-fullscreen-close'));
    expect(fs.hidden).toBe(true);
    expect(queueButton.getAttribute('aria-pressed')).toBe('false');
    expect(document.activeElement).toBe(queueButton);

    click(window, eqButton);
    expect(document.querySelector('[data-player-pane="equalizer"]').getAttribute('aria-pressed')).toBe('true');
    expect(document.getElementById('player-pane-equalizer').hidden).toBe(false);
    expect(eqButton.getAttribute('aria-pressed')).toBe('true');
    expect(document.getElementById('player-status').textContent).toBe('Equalizer opened');
  });

  it('renders the 10-band equalizer, applies presets, marks custom edits and persists under puffin.equalizer', () => {
    const { document, window } = createPlayer();
    const bands = document.querySelectorAll('#equalizer-bands .equalizer-band');
    expect(bands).toHaveLength(EQUALIZER_FREQUENCIES.length);
    expect(document.querySelectorAll('#equalizer-bands input[type="range"]')).toHaveLength(10);
    expect(bands[0].querySelector('label').textContent).toBe('31');
    expect(bands[5].querySelector('label').textContent).toBe('1k');
    expect(bands[9].querySelector('label').textContent).toBe('16k');
    expect(bands[0].querySelector('output').textContent).toBe('0 dB');

    const preset = document.getElementById('equalizer-preset');
    const enabled = document.getElementById('equalizer-enabled');
    const preamp = document.getElementById('equalizer-preamp');
    const preampValue = document.getElementById('equalizer-preamp-value');
    setRange(window, preset, 'rock', 'change');
    const sliders = document.querySelectorAll('#equalizer-bands input[type="range"]');
    expect(Array.from(sliders).map((slider) => Number(slider.value))).toEqual(Array.from(EQUALIZER_PRESETS.rock.bands));
    expect(bands[0].querySelector('output').textContent).toBe('4 dB');
    expect(document.getElementById('player-status').textContent).toBe('Rock preset');

    enabled.checked = true;
    enabled.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(document.getElementById('player-status').textContent).toBe('Equalizer on');

    setRange(window, sliders[2], 6, 'input');
    expect(preset.value).toBe('custom');
    expect(bands[2].querySelector('output').textContent).toBe('6 dB');

    setRange(window, preamp, -3, 'input');
    expect(preampValue.textContent).toBe('-3 dB');
    expect(preamp.getAttribute('aria-valuetext')).toBe('-3 dB');
    expect(preset.value).toBe('custom');

    const saved = JSON.parse(window.localStorage.getItem(EQUALIZER_STORAGE_KEY));
    expect(saved.enabled).toBe(true);
    expect(saved.preset).toBe('custom');
    expect(saved.preamp).toBe(-3);
    expect(saved.bands[2]).toBe(6);
    expect(saved.bands[0]).toBe(4);
  });

  it('restores persisted equalizer settings on init', () => {
    const bands = [1, 2, 3, 4, 5, 4, 3, 2, 1, 0];
    const { document } = createPlayer({
      eqStored: { enabled: true, preset: 'custom', preamp: 2, bands },
    });
    expect(document.getElementById('equalizer-enabled').checked).toBe(true);
    expect(document.getElementById('equalizer-preset').value).toBe('custom');
    expect(document.getElementById('equalizer-preamp').value).toBe('2');
    expect(document.getElementById('equalizer-preamp-value').textContent).toBe('2 dB');
    const sliders = Array.from(document.querySelectorAll('#equalizer-bands input[type="range"]'));
    expect(sliders.map((slider) => Number(slider.value))).toEqual(bands);
    expect(document.querySelectorAll('#equalizer-bands output')[1].textContent).toBe('2 dB');
  });

  it('uses instant lyric scrolling under reduced motion and cleans up on destroy', () => {
    vi.useFakeTimers();
    const { document, window, api } = createPlayer({ reduced: true });
    const scroller = vi.fn();
    window.HTMLElement.prototype.scrollIntoView = scroller;

    click(window, document.getElementById('player-expand'));
    scroller.mockClear();
    setRange(window, document.getElementById('player-fs-seek'), 500, 'input');
    expect(scroller).toHaveBeenCalled();
    const options = scroller.mock.calls[scroller.mock.calls.length - 1][0];
    expect(options).toEqual({ block: 'center', behavior: 'auto' });

    click(window, document.getElementById('player-toggle'));
    expect(api.getState().playing).toBe(true);
    api.destroy();
    expect(api.getState().fullscreen).toBe(false);
    const frozenAt = document.getElementById('player-current-time').textContent;
    vi.advanceTimersByTime(1000);
    expect(document.getElementById('player-current-time').textContent).toBe(frozenAt);
    expect(api.getState().playing).toBe(true);
  });
});
