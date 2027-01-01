import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import { initLibrary } from '../src/library.js';
import { createLibraryStore, MEMORY_LIBRARY_KEY } from '../src/library-store.js';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const active = [];

const flush = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

function seedMemory(window, overrides = {}) {
  window[MEMORY_LIBRARY_KEY] = {
    tracks: [
      { id: 't1', title: 'Harbor Lights', artist: 'Coastal Static', album: 'Low Tide', duration: 222, addedAt: 3, mediaType: 'audio' },
      { id: 't2', title: 'Copper Sky', artist: 'Glass Ferry', duration: 180, addedAt: 2, mediaType: 'audio' },
      { id: 'v1', title: 'Live Session', artist: 'Coastal Static', duration: 300, addedAt: 1, mediaType: 'video' },
    ],
    files: [],
    playlists: [
      { id: 'p1', name: 'Evening', trackIds: ['t1'], pinned: true, createdAt: 1 },
      { id: 'p2', name: 'Empty Mix', trackIds: [], pinned: false, createdAt: 2 },
    ],
    playHistory: [],
    analytics: [],
    ...overrides,
  };
}

function createLibrary(overrides, { width } = {}) {
  const dom = new JSDOM(indexHtml, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  if (width) Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
  if (overrides !== null) seedMemory(window, overrides);
  const store = createLibraryStore(window, { probeMedia: async () => ({ duration: 100, artwork: '' }) });
  const api = initLibrary(document, window, { store });
  const env = { dom, window, document, api, store };
  active.push(env);
  return env;
}

function click(window, element) {
  element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

function submit(window, form) {
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
}

afterEach(() => {
  while (active.length) {
    const env = active.pop();
    if (env.api) env.api.destroy();
    env.dom.window.close();
  }
});

describe('Library view', () => {
  it('shows the editorial empty state when the library has no media', async () => {
    const { document } = createLibrary({ tracks: [], playlists: [], files: [], playHistory: [], analytics: [] });
    await flush();
    expect(document.getElementById('play-panel').getAttribute('aria-busy')).toBe('false');
    expect(document.getElementById('library-empty').hidden).toBe(false);
    expect(document.getElementById('library-layout').hidden).toBe(true);
    expect(document.querySelector('#pinned-playlists .pinned-empty')).toBeTruthy();
    expect(document.getElementById('library-empty-import').classList.contains('primary-button')).toBe(true);
    expect(document.querySelector('#library-empty a[href="#download"]').classList.contains('secondary-button')).toBe(true);
    expect(document.querySelector('#library-empty a[href="#discover"]').classList.contains('empty-state-link')).toBe(true);
  });

  it('renders the playlist browser, pinned sidebar, and hairline media rows', async () => {
    const { document, window } = createLibrary();
    await flush();
    expect(document.getElementById('library-layout').hidden).toBe(false);
    expect(document.getElementById('library-empty').hidden).toBe(true);
    expect(document.getElementById('library-scope-title').textContent).toBe('All media');
    expect(document.getElementById('library-scope-meta').textContent).toContain('2 tracks');
    expect(document.getElementById('library-scope-meta').textContent).toContain('1 video');

    const rows = document.querySelectorAll('#media-list .media-row');
    expect(rows).toHaveLength(3);
    expect(rows[0].querySelector('.media-row-title').textContent).toBe('Harbor Lights');
    expect(rows[0].querySelector('.media-row-duration').classList.contains('tabular')).toBe(true);
    expect(rows[2].dataset.mediaType).toBe('video');
    expect(rows[2].querySelector('.media-type-badge').textContent).toBe('Video');

    const selects = document.querySelectorAll('#playlist-list .playlist-select');
    expect(selects).toHaveLength(3);
    expect(selects[0].getAttribute('aria-current')).toBe('true');
    expect(selects[1].dataset.playlistId).toBe('p1');
    expect(selects[1].querySelector('.playlist-pin-mark')).toBeTruthy();

    const pinned = document.querySelectorAll('#pinned-playlists .pinned-link');
    expect(pinned).toHaveLength(1);
    expect(pinned[0].dataset.playlistId).toBe('p1');
    expect(pinned[0].querySelector('.pinned-name').textContent).toBe('Evening');

    // Close a row menu with Escape and return focus to its toggle.
    const toggle = rows[0].querySelector('[data-row-menu-toggle]');
    click(window, toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(rows[0].querySelector('[role="menu"]').hidden).toBe(false);
    document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(rows[0].querySelector('[role="menu"]').hidden).toBe(true);
  });

  it('switches playlists, shows the empty-playlist state, and syncs pinned links', async () => {
    const { document, window } = createLibrary();
    await flush();

    const evening = document.querySelector('#playlist-list .playlist-select[data-playlist-id="p1"]');
    click(window, evening);
    expect(document.getElementById('library-scope-title').textContent).toBe('Evening');
    expect(document.getElementById('playlist-current-actions').hidden).toBe(false);
    expect(document.querySelectorAll('#media-list .media-row')).toHaveLength(1);
    expect(document.querySelector('#pinned-playlists .pinned-link').getAttribute('aria-current')).toBe('page');

    const empty = document.querySelector('#playlist-list .playlist-select[data-playlist-id="p2"]');
    click(window, empty);
    expect(document.getElementById('library-empty-playlist').hidden).toBe(false);
    expect(document.getElementById('media-list').hidden).toBe(true);
    expect(document.getElementById('playlist-play').disabled).toBe(true);

    click(window, document.getElementById('library-empty-playlist-action'));
    expect(document.getElementById('library-scope-title').textContent).toBe('All media');
    expect(document.querySelectorAll('#media-list .media-row')).toHaveLength(3);

    // Pinned link in the sidebar selects the playlist as well.
    click(window, document.querySelector('#pinned-playlists .pinned-link'));
    expect(document.getElementById('library-scope-title').textContent).toBe('Evening');
  });

  it('creates, renames, pins, populates and deletes a playlist from the UI', async () => {
    const { document, window, store } = createLibrary();
    await flush();

    click(window, document.getElementById('playlist-new-toggle'));
    expect(document.getElementById('playlist-new-form').hidden).toBe(false);
    document.getElementById('playlist-new-name').value = 'Road Trip';
    submit(window, document.getElementById('playlist-new-form'));
    await flush();

    let playlist = window[MEMORY_LIBRARY_KEY].playlists.find((item) => item.name === 'Road Trip');
    expect(playlist).toBeTruthy();
    expect(document.getElementById('library-scope-title').textContent).toBe('Road Trip');
    expect(document.getElementById('library-empty-playlist').hidden).toBe(false);

    // Rename
    click(window, document.getElementById('playlist-rename-toggle'));
    expect(document.getElementById('playlist-rename-form').hidden).toBe(false);
    document.getElementById('playlist-rename-name').value = 'Summer Drive';
    submit(window, document.getElementById('playlist-rename-form'));
    await flush();
    playlist = window[MEMORY_LIBRARY_KEY].playlists.find((item) => item.id === playlist.id);
    expect(playlist.name).toBe('Summer Drive');
    expect(document.getElementById('library-scope-title').textContent).toBe('Summer Drive');

    // Pin
    click(window, document.getElementById('playlist-pin-toggle'));
    await flush();
    expect(document.getElementById('playlist-pin-toggle').getAttribute('aria-pressed')).toBe('true');
    const pinnedLinks = document.querySelectorAll('#pinned-playlists .pinned-link');
    expect(Array.from(pinnedLinks).some((link) => link.dataset.playlistId === playlist.id)).toBe(true);

    // Add a track through the row actions menu from All media.
    click(window, document.querySelector('#playlist-list .playlist-select[data-playlist-id=""]'));
    const firstRow = document.querySelector('#media-list .media-row');
    click(window, firstRow.querySelector('[data-row-menu-toggle]'));
    const addItem = firstRow.querySelector('[data-row-action="add"]');
    expect(addItem).toBeTruthy();
    addItem.dataset.playlistId = playlist.id;
    click(window, addItem);
    await flush();
    playlist = window[MEMORY_LIBRARY_KEY].playlists.find((item) => item.id === playlist.id);
    expect(playlist.trackIds).toEqual(['t1']);

    // Switch into the playlist and remove the track.
    click(window, document.querySelector(`#playlist-list .playlist-select[data-playlist-id="${playlist.id}"]`));
    const playlistRow = document.querySelector('#media-list .media-row');
    expect(playlistRow.dataset.trackId).toBe('t1');
    click(window, playlistRow.querySelector('[data-row-menu-toggle]'));
    const removeItem = playlistRow.querySelector(`[data-row-action="remove"][data-playlist-id="${playlist.id}"]`);
    expect(removeItem).toBeTruthy();
    click(window, removeItem);
    await flush();
    playlist = await store.getAll('playlists').then((list) => list.find((item) => item.id === playlist.id));
    expect(playlist.trackIds).toEqual([]);
    expect(document.getElementById('library-empty-playlist').hidden).toBe(false);

    // Delete with inline confirmation
    click(window, document.getElementById('playlist-delete-toggle'));
    expect(document.getElementById('playlist-delete-confirm').hidden).toBe(false);
    click(window, document.getElementById('playlist-delete-confirm-button'));
    await flush();
    expect(window[MEMORY_LIBRARY_KEY].playlists.some((item) => item.id === playlist.id)).toBe(false);
    expect(document.getElementById('library-scope-title').textContent).toBe('All media');
    expect(document.getElementById('library-live').textContent).toContain('Deleted playlist');
  });

  it('plays audio rows through puffin:play with a queue and opens videos in Watch', async () => {
    const { document, window } = createLibrary();
    const plays = [];
    const opens = [];
    document.addEventListener('puffin:play', (event) => plays.push(event.detail));
    document.addEventListener('puffin:open-video', (event) => opens.push(event.detail));
    await flush();

    const firstRow = document.querySelector('#media-list .media-row');
    click(window, firstRow.querySelector('[data-library-play]'));
    expect(plays).toHaveLength(1);
    expect(plays[0].source).toBe('library');
    expect(plays[0].tracks).toHaveLength(2);
    expect(plays[0].tracks.map((track) => track.title)).toEqual(['Harbor Lights', 'Copper Sky']);
    expect(plays[0].startIndex).toBe(0);
    expect(firstRow.dataset.playing).toBe('true');
    expect(firstRow.querySelector('[data-library-play]').getAttribute('aria-current')).toBe('true');
    expect(document.getElementById('library-live').textContent).toContain('Playing Harbor Lights');

    const videoRow = document.querySelector('#media-list .media-row[data-media-type="video"]');
    click(window, videoRow.querySelector('[data-library-play]'));
    expect(opens).toHaveLength(1);
    expect(opens[0].trackId).toBe('v1');
  });

  it('searches and filters media, handles zero results, and reacts to puffin:search', async () => {
    const { document, window } = createLibrary();
    await flush();
    const search = document.getElementById('library-search');
    const filter = document.getElementById('library-filter');

    search.value = 'harbor';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(document.querySelectorAll('#media-list .media-row')).toHaveLength(1);

    search.value = 'nothing-matches';
    search.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(document.getElementById('library-no-results').hidden).toBe(false);
    expect(document.getElementById('media-list').hidden).toBe(true);

    click(window, document.getElementById('library-clear-search'));
    expect(search.value).toBe('');
    expect(document.getElementById('library-no-results').hidden).toBe(true);
    expect(document.querySelectorAll('#media-list .media-row')).toHaveLength(3);

    filter.value = 'video';
    filter.dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(document.querySelectorAll('#media-list .media-row')).toHaveLength(1);
    expect(document.querySelector('#media-list .media-row').dataset.mediaType).toBe('video');

    // Selecting a playlist then receiving a global search resets to all media.
    click(window, document.querySelector('#playlist-list .playlist-select[data-playlist-id="p1"]'));
    document.dispatchEvent(new window.CustomEvent('puffin:search', { detail: { query: 'copper' } }));
    expect(document.getElementById('library-scope-title').textContent).toBe('All media');
    expect(search.value).toBe('copper');
    expect(filter.value).toBe('all');
    expect(document.querySelectorAll('#media-list .media-row')).toHaveLength(1);
    expect(document.querySelector('#media-list .media-row-title').textContent).toBe('Copper Sky');
  });

  it('imports media files through the store and refreshes the list', async () => {
    const { document, window } = createLibrary({ tracks: [], playlists: [], files: [], playHistory: [], analytics: [] });
    await flush();
    const input = document.getElementById('library-file-input');
    const file = new window.File(['abc'], 'New Artist - Fresh Track.mp3', { type: 'audio/mpeg' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new window.Event('change', { bubbles: true }));
    await flush();
    await flush();
    expect(document.getElementById('library-layout').hidden).toBe(false);
    expect(document.getElementById('library-empty').hidden).toBe(true);
    const rows = document.querySelectorAll('#media-list .media-row');
    expect(rows).toHaveLength(1);
    expect(rows[0].querySelector('.media-row-title').textContent).toBe('Fresh Track');
    expect(document.getElementById('library-live').textContent).toContain('Imported 1 file');
  });

  it('shows media type inline only in mixed lists and keeps it in accessible names', async () => {
    const { document, window } = createLibrary();
    await flush();
    const rows = Array.from(document.querySelectorAll('#media-list .media-row'));
    expect(rows).toHaveLength(3);
    rows.forEach((row) => {
      const badge = row.querySelector('.media-type-badge');
      expect(badge.classList.contains('visually-hidden')).toBe(false);
      const main = row.querySelector('.media-row-main');
      expect(main.getAttribute('aria-label')).toMatch(/^Play (?:audio|video) /);
    });

    const filter = document.getElementById('library-filter');
    filter.value = 'video';
    filter.dispatchEvent(new window.Event('change', { bubbles: true }));
    const videoRows = document.querySelectorAll('#media-list .media-row');
    expect(videoRows).toHaveLength(1);
    expect(videoRows[0].querySelector('.media-type-badge').classList.contains('visually-hidden')).toBe(true);
    expect(videoRows[0].querySelector('.media-row-main').getAttribute('aria-label')).toMatch(/^Play video /);

    filter.value = 'audio';
    filter.dispatchEvent(new window.Event('change', { bubbles: true }));
    const audioRows = document.querySelectorAll('#media-list .media-row');
    expect(audioRows).toHaveLength(2);
    audioRows.forEach((row) => {
      expect(row.querySelector('.media-type-badge').classList.contains('visually-hidden')).toBe(true);
      expect(row.querySelector('.media-row-main').getAttribute('aria-label')).toMatch(/^Play audio /);
    });
  });

  it('folds playlist selection into a labeled disclosure on phones with focus return', async () => {
    const { document, window } = createLibrary(undefined, { width: 600 });
    document.getElementById('play-panel').removeAttribute('hidden');
    await flush();
    const layout = document.getElementById('library-layout');
    const browser = document.getElementById('playlist-browser');
    const content = document.getElementById('library-content');
    const head = document.querySelector('.library-content-head');
    const toggle = document.getElementById('library-browser-toggle');
    const scope = document.getElementById('library-browser-scope');

    expect(browser.parentElement).toBe(content);
    expect(head.nextElementSibling).toBe(browser);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(browser.dataset.open).toBeUndefined();
    expect(scope.textContent).toBe('All media');

    click(window, toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(browser.dataset.open).toBe('true');

    const evening = browser.querySelector('.playlist-select[data-playlist-id="p1"]');
    click(window, evening);
    expect(document.getElementById('library-scope-title').textContent).toBe('Evening');
    expect(scope.textContent).toBe('Evening');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(browser.dataset.open).toBeUndefined();
    expect(document.activeElement).toBe(toggle);

    click(window, toggle);
    expect(browser.dataset.open).toBe('true');
    document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(browser.dataset.open).toBeUndefined();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggle);

    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
    window.dispatchEvent(new window.Event('resize'));
    expect(browser.parentElement).toBe(layout);
  });
});

describe('Library details triggers', () => {
  it('requests playlist details and row media details events with the right openers', async () => {
    const { document, window } = createLibrary();
    await flush();
    const requests = [];
    const detailRequests = [];
    document.addEventListener('puffin:playlist-dialog', (event) => requests.push(event.detail));
    document.addEventListener('puffin:media-details', (event) => detailRequests.push(event.detail));

    click(window, document.querySelector('#playlist-list .playlist-select[data-playlist-id="p1"]'));
    const detailsToggle = document.getElementById('playlist-details-toggle');
    expect(detailsToggle.disabled).toBe(false);
    expect(detailsToggle.getAttribute('aria-label')).toBe('Details for Evening');
    expect(detailsToggle.closest('#playlist-current-actions')).toBeTruthy();
    click(window, detailsToggle);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ playlistId: 'p1', opener: detailsToggle });

    const row = document.querySelector('#media-list .media-row');
    expect(row.dataset.trackId).toBe('t1');
    const toggle = row.querySelector('[data-row-menu-toggle]');
    expect(toggle.getAttribute('aria-label')).toBe('More actions for Harbor Lights');
    click(window, toggle);
    const menu = row.querySelector('[role="menu"]');
    expect(menu.getAttribute('aria-label')).toBe('Actions for Harbor Lights');
    const detailsItem = row.querySelector('[data-row-action="details"]');
    expect(detailsItem.textContent).toBe('Details');
    click(window, detailsItem);
    expect(detailRequests).toHaveLength(1);
    expect(detailRequests[0].track.id).toBe('t1');
    expect(detailRequests[0].opener).toBe(toggle);
    expect(menu.hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');

    click(window, document.querySelector('#playlist-list .playlist-select[data-playlist-id=""]'));
    expect(document.getElementById('playlist-current-actions').hidden).toBe(true);
    expect(detailsToggle.disabled).toBe(true);
    expect(detailsToggle.getAttribute('aria-label')).toBe('Playlist details');
  });
});

