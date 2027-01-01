import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import {
  initUtilityDialogs,
  focusableWithin,
  PLAYLIST_DIALOG_EVENT,
  MEDIA_DETAILS_EVENT,
} from '../src/dialogs.js';
import { createLibraryStore, MEMORY_LIBRARY_KEY, LIBRARY_CHANGED_EVENT } from '../src/library-store.js';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const active = [];
const flush = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

function createDialogs() {
  const dom = new JSDOM(indexHtml, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  window[MEMORY_LIBRARY_KEY] = {
    tracks: [
      { id: 't1', title: 'Harbor Lights', artist: 'Coastal Static', album: 'Low Tide', duration: 222, addedAt: 1700000000000, mediaType: 'audio' },
      { id: 'v1', title: 'Live Session', artist: 'Coastal Static', duration: 120, addedAt: 1700000100000, mediaType: 'video' },
    ],
    files: [{ id: 'f1', trackId: 't1', name: 'harbor.mp3', type: 'audio/mpeg', size: 5242880 }],
    playlists: [
      { id: 'p1', name: 'Evening', trackIds: ['t1'], pinned: true, createdAt: 1 },
      { id: 'p2', name: 'Empty Mix', trackIds: [], pinned: false, createdAt: 2 },
    ],
    playHistory: [],
    analytics: [],
  };
  const store = createLibraryStore(window, { probeMedia: async () => ({ duration: 100, artwork: '' }) });
  const api = initUtilityDialogs(document, window, { store, readSnapshot: () => store.readSnapshot() });
  const env = { dom, window, document, api, store, memory: window[MEMORY_LIBRARY_KEY] };
  active.push(env);
  return env;
}

function click(window, element) {
  element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

function key(window, name, init = {}) {
  window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }));
}

function makeOpener(document, label = 'Open playlist') {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  document.body.appendChild(button);
  button.focus();
  return button;
}

function sampleTrack(overrides = {}) {
  return {
    id: 't1',
    title: 'Harbor Lights',
    artist: 'Coastal Static',
    album: 'Low Tide',
    duration: 222,
    isVideo: false,
    fileName: 'harbor.mp3',
    mime: 'audio/mpeg',
    size: 5242880,
    addedAt: 1700000000000,
    artwork: '',
    ...overrides,
  };
}

afterEach(() => {
  while (active.length) {
    const env = active.pop();
    if (env.api) env.api.destroy();
    env.dom.window.close();
  }
});

describe('Utility dialogs — playlist details', () => {
  it('opens from store data with focus moved inside, traps Tab and restores focus on Escape', async () => {
    const { document, window, api } = createDialogs();
    const opener = makeOpener(document);
    api.openPlaylist('p1', opener);
    await flush();

    const dialog = document.getElementById('playlist-dialog');
    const shell = document.querySelector('.app-shell');
    const name = document.getElementById('playlist-dialog-name');
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.dataset.modal).toBe('manual');
    expect(document.documentElement.classList.contains('utility-dialog-open')).toBe(true);
    expect(name.value).toBe('Evening');
    expect(document.getElementById('playlist-dialog-pin').checked).toBe(true);
    expect(document.getElementById('playlist-dialog-tracks').children).toHaveLength(1);
    expect(document.getElementById('playlist-dialog-tracks').textContent).toContain('Harbor Lights');
    expect(document.getElementById('playlist-dialog-tracks').textContent).toContain('Coastal Static');
    expect(document.getElementById('playlist-dialog-tracks').textContent).toContain('3:42');
    expect(document.getElementById('playlist-dialog-empty').hidden).toBe(true);
    expect(shell.hasAttribute('inert')).toBe(true);
    expect(shell.getAttribute('aria-hidden')).toBe('true');
    expect(document.activeElement).toBe(name);

    const focusables = focusableWithin(dialog);
    expect(focusables.length).toBeGreaterThanOrEqual(4);
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    last.focus();
    key(window, 'Tab');
    expect(document.activeElement).toBe(first);
    key(window, 'Tab', { shiftKey: true });
    expect(document.activeElement).toBe(last);

    key(window, 'Escape');
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(dialog.dataset.modal).toBeUndefined();
    expect(document.documentElement.classList.contains('utility-dialog-open')).toBe(false);
    expect(shell.hasAttribute('inert')).toBe(false);
    expect(shell.hasAttribute('aria-hidden')).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('shows the empty state for an empty playlist and closes from the backdrop and close buttons', async () => {
    const { document, window, api } = createDialogs();
    const opener = makeOpener(document);
    api.openPlaylist('p2', opener);
    await flush();
    const dialog = document.getElementById('playlist-dialog');
    expect(document.getElementById('playlist-dialog-tracks').hidden).toBe(true);
    expect(document.getElementById('playlist-dialog-empty').hidden).toBe(false);
    expect(document.getElementById('playlist-dialog-subtitle').textContent).toContain('0 tracks');

    click(window, dialog);
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.activeElement).toBe(opener);

    api.openPlaylist('p2', opener);
    await flush();
    click(window, document.getElementById('playlist-dialog-close'));
    expect(dialog.hasAttribute('open')).toBe(false);

    const liveOpener = makeOpener(document, 'Open from library');
    document.dispatchEvent(new window.CustomEvent(PLAYLIST_DIALOG_EVENT, { detail: { playlistId: 'p1', opener: liveOpener } }));
    await flush();
    expect(dialog.hasAttribute('open')).toBe(true);
    click(window, document.getElementById('playlist-dialog-cancel'));
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.activeElement).toBe(liveOpener);
    expect(api.isOpen()).toBe(false);
  });

  it('validates an empty name, then saves renamed and pinned changes and announces them', async () => {
    const { document, window, api, memory } = createDialogs();
    const opener = makeOpener(document);
    api.openPlaylist('p1', opener);
    await flush();
    const dialog = document.getElementById('playlist-dialog');
    const name = document.getElementById('playlist-dialog-name');
    const status = document.getElementById('playlist-dialog-status');

    name.value = '   ';
    click(window, document.getElementById('playlist-dialog-save'));
    await flush();
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(status.hidden).toBe(false);
    expect(status.textContent).toBe('Enter a playlist name.');
    expect(status.dataset.tone).toBe('error');
    expect(document.activeElement).toBe(name);
    expect(memory.playlists.find((item) => item.id === 'p1').name).toBe('Evening');

    let changed = 0;
    const onChange = () => { changed += 1; };
    document.addEventListener(LIBRARY_CHANGED_EVENT, onChange);
    name.value = '  Road   Trip  ';
    document.getElementById('playlist-dialog-pin').checked = false;
    click(window, document.getElementById('playlist-dialog-save'));
    await flush();
    document.removeEventListener(LIBRARY_CHANGED_EVENT, onChange);

    const record = memory.playlists.find((item) => item.id === 'p1');
    expect(record.name).toBe('Road Trip');
    expect(record.pinned).toBe(false);
    expect(changed).toBeGreaterThan(0);
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.getElementById('library-live').textContent).toBe('Renamed playlist to Road Trip.');
    expect(document.activeElement).toBe(opener);
  });
});

describe('Utility dialogs — media details and artwork preview', () => {
  it('shows all metadata rows and opens a nested artwork preview with ordered focus restoration', () => {
    const { document, window } = createDialogs();
    const opener = makeOpener(document, 'Details');
    const shell = document.querySelector('.app-shell');
    document.dispatchEvent(new window.CustomEvent(MEDIA_DETAILS_EVENT, { detail: { track: sampleTrack(), opener } }));

    const details = document.getElementById('media-details-dialog');
    const preview = document.getElementById('artwork-preview');
    expect(details.hasAttribute('open')).toBe(true);
    expect(document.documentElement.classList.contains('utility-dialog-open')).toBe(true);
    expect(document.getElementById('media-details-title').textContent).toBe('Harbor Lights');
    expect(document.getElementById('media-details-subtitle').textContent).toBe('Coastal Static · Low Tide');
    const labels = Array.from(document.querySelectorAll('#media-details-list .media-details-label')).map((node) => node.textContent);
    expect(labels).toEqual(['Title', 'Artist', 'Album', 'Type', 'Duration', 'File', 'Format', 'Size', 'Added', 'Library ID']);
    const listText = document.getElementById('media-details-list').textContent;
    expect(listText).toContain('Harbor Lights');
    expect(listText).toContain('Coastal Static');
    expect(listText).toContain('Low Tide');
    expect(listText).toContain('Audio');
    expect(listText).toContain('3:42');
    expect(listText).toContain('harbor.mp3');
    expect(listText).toContain('audio/mpeg');
    expect(listText).toContain('5.0 MB');
    expect(listText).toContain('t1');
    const detailsArt = document.getElementById('media-details-art');
    expect(detailsArt.getAttribute('role')).toBe('img');
    expect(detailsArt.getAttribute('aria-label')).toContain('Harbor Lights');
    expect(shell.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(document.getElementById('media-details-close'));

    const enlarge = document.getElementById('media-details-artwork');
    click(window, enlarge);
    expect(preview.hasAttribute('open')).toBe(true);
    expect(document.getElementById('artwork-preview-caption').textContent).toBe('Harbor Lights · Coastal Static');
    expect(document.getElementById('artwork-preview-art').getAttribute('role')).toBe('img');
    expect(document.documentElement.classList.contains('utility-dialog-open')).toBe(true);
    expect(shell.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(document.getElementById('artwork-preview-close'));

    key(window, 'Escape');
    expect(preview.hasAttribute('open')).toBe(false);
    expect(details.hasAttribute('open')).toBe(true);
    expect(document.documentElement.classList.contains('utility-dialog-open')).toBe(true);
    expect(shell.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(enlarge);

    key(window, 'Escape');
    expect(details.hasAttribute('open')).toBe(false);
    expect(document.documentElement.classList.contains('utility-dialog-open')).toBe(false);
    expect(shell.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it('renders video details with 16:9 artwork and closes from its footer button', () => {
    const { document, window, api } = createDialogs();
    const opener = makeOpener(document, 'Video details');
    api.openDetails(sampleTrack({ id: 'v1', title: 'Live Session', artist: 'Coastal Static', album: '', isVideo: true, duration: 120, fileName: 'live.mp4', mime: 'video/mp4', size: 1024 }), opener);
    expect(document.getElementById('media-details-title').textContent).toBe('Live Session');
    expect(document.getElementById('media-details-subtitle').textContent).toBe('Coastal Static');
    expect(document.getElementById('media-details-art').dataset.kind).toBe('video');
    expect(document.getElementById('media-details-list').textContent).toContain('Video');
    expect(document.getElementById('media-details-list').textContent).toContain('1.0 KB');
    click(window, document.getElementById('media-details-close'));
    expect(document.getElementById('media-details-dialog').hasAttribute('open')).toBe(false);
    expect(document.activeElement).toBe(opener);
    expect(api.isOpen()).toBe(false);
  });

  it('cancels the native dialog event and cleans up listeners on destroy', () => {
    const { document, window, api } = createDialogs();
    const opener = makeOpener(document, 'Details');
    api.openDetails(sampleTrack(), opener);
    const details = document.getElementById('media-details-dialog');
    const cancel = new window.Event('cancel', { bubbles: true, cancelable: true });
    details.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(details.hasAttribute('open')).toBe(false);
    expect(document.activeElement).toBe(opener);

    api.destroy();
    document.dispatchEvent(new window.CustomEvent(MEDIA_DETAILS_EVENT, { detail: { track: sampleTrack(), opener } }));
    expect(details.hasAttribute('open')).toBe(false);
  });
});
