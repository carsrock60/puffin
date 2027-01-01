import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import {
  initEdit,
  filenameFromMask,
  parseFilenameMask,
  applyCase,
  buildMusicBrainzUrl,
  parseMusicBrainzCandidates,
  rankCandidatesLexically,
} from '../src/edit.js';
import { createLibraryStore, MEMORY_LIBRARY_KEY } from '../src/library-store.js';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const active = [];

const UUID1 = '11111111-1111-4111-8111-111111111111';
const UUID2 = '22222222-2222-4222-8222-222222222222';
const UUID3 = '33333333-3333-4333-8333-333333333333';

const flush = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

async function waitFor(check, attempts = 40) {
  for (let index = 0; index < attempts; index += 1) {
    if (check()) return true;
    await flush();
  }
  return Boolean(check());
}

function click(window, element) {
  element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

function submit(window, form) {
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
}

function change(window, element, value) {
  if (value !== undefined) element.value = value;
  element.dispatchEvent(new window.Event('change', { bubbles: true }));
}

function jsonResponse(data, init = {}) {
  return {
    ok: init.ok !== undefined ? init.ok : true,
    status: init.status || 200,
    json: async () => data,
    text: async () => JSON.stringify(data),
  };
}

function seedMemory(window, overrides = {}) {
  window[MEMORY_LIBRARY_KEY] = {
    tracks: [
      { id: 't1', title: 'Harbor Lights', artist: 'Coastal Static', album: 'Low Tide', fileName: 'old.mp3', duration: 222, addedAt: 2, mediaType: 'audio', fileId: 'f1' },
      { id: 't2', title: 'Copper Skies', artist: 'Glass Ferry', album: '', fileName: 'Glass Ferry - Copper Sky.flac', duration: 180, addedAt: 1, mediaType: 'audio', fileId: 'f2' },
    ],
    files: [
      { id: 'f1', trackId: 't1', name: 'old.mp3', type: 'audio/mpeg', size: 1000 },
      { id: 'f2', trackId: 't2', name: 'Glass Ferry - Copper Sky.flac', type: 'audio/flac', size: 2000 },
    ],
    playlists: [],
    playHistory: [],
    analytics: [],
    ...overrides,
  };
}

function createEdit({ overrides, fetchImpl, seed = true } = {}) {
  const dom = new JSDOM(indexHtml, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  // The raw index.html keeps non-default views hidden until the shell switches tabs.
  const editPanel = window.document.getElementById('edit-panel');
  if (editPanel) editPanel.removeAttribute('hidden');
  if (seed) seedMemory(window, overrides);
  const store = createLibraryStore(window, { probeMedia: async () => ({ duration: 100, artwork: '' }) });
  const api = initEdit(window.document, window, { store, fetchImpl });
  const env = { dom, window, document: window.document, store, api };
  active.push(env);
  return env;
}

afterEach(() => {
  while (active.length) {
    const env = active.pop();
    if (env.api && typeof env.api.destroy === 'function') env.api.destroy();
    env.dom.window.close();
  }
});

describe('Edit mask and parsing helpers', () => {
  it('builds filenames from masks while preserving extensions and safety', () => {
    const track = { title: 'Harbor Lights', artist: 'Coastal Static', album: 'Low Tide', fileName: 'old.mp3' };
    expect(filenameFromMask(track, '{artist} - {title}')).toBe('Coastal Static - Harbor Lights.mp3');
    expect(filenameFromMask(track, '{album}/{title}')).toBe('Low TideHarbor Lights.mp3');
    expect(filenameFromMask({ ...track, title: 'Bad: "Name"?' }, '{title}')).toBe('Bad Name.mp3');
    expect(filenameFromMask({ ...track, artist: '', title: 'Solo' }, '{artist} - {title}')).toBe('Solo.mp3');
  });

  it('parses filename masks in both directions and applies case modes', () => {
    expect(parseFilenameMask('Glass Ferry - Copper Sky.flac', '{artist} - {title}')).toEqual({
      title: 'Copper Sky',
      artist: 'Glass Ferry',
    });
    expect(parseFilenameMask('03 - Glass Ferry - Copper Sky.mp3', '{track} - {artist} - {title}')).toEqual({
      title: 'Copper Sky',
      artist: 'Glass Ferry',
      trackNumber: '3',
    });
    expect(parseFilenameMask('No separator here', '{artist} - {title}')).toBeNull();
    expect(parseFilenameMask('anything', 'no tokens')).toBeNull();
    expect(applyCase('harbor lights', 'title')).toBe('Harbor Lights');
    expect(applyCase('the old man and the sea', 'title')).toBe('The Old Man and the Sea');
    expect(applyCase('rock-n-roll', 'title')).toBe('Rock-N-Roll');
    expect(applyCase('Harbor', 'lower')).toBe('harbor');
    expect(applyCase('Harbor', 'upper')).toBe('HARBOR');
  });

  it('builds MusicBrainz URLs, parses candidates and ranks lexically as fallback', () => {
    const url = buildMusicBrainzUrl({ title: 'Harbor Lights', artist: 'Coastal Static' });
    expect(url).toContain('https://musicbrainz.org/ws/2/recording?fmt=json&limit=5&query=');
    expect(url).toContain(encodeURIComponent('recording:"Harbor Lights" AND artist:"Coastal Static"'));

    const candidates = parseMusicBrainzCandidates({
      recordings: [
        {
          id: UUID1,
          title: 'Harbor Lights',
          length: 222000,
          score: 100,
          'artist-credit': [{ name: 'Coastal Static' }],
          releases: [{ title: 'Low Tide', date: '2019-05-01' }],
          'first-release-date': '2019-05-01',
        },
        { id: 'not-a-uuid', title: 'Ignored' },
      ],
    });
    expect(candidates).toHaveLength(1);
    expect(candidates[0]).toMatchObject({
      id: UUID1,
      title: 'Harbor Lights',
      artist: 'Coastal Static',
      duration: 222,
      search_score: 1,
      album: 'Low Tide',
      year: '2019',
    });

    const ranked = rankCandidatesLexically(
      { title: 'Harbor Lights', artist: 'Coastal Static', duration: 222 },
      [
        { id: UUID2, title: 'Completely Different', artist: 'Nobody', duration: 100, search_score: 0.2 },
        ...candidates,
      ],
    );
    expect(ranked[0].id).toBe(UUID1);
    expect(ranked[0].score).toBeGreaterThan(0.9);
    expect(ranked[0].reason).toContain('lexical only');
  });
});

describe('Edit workspace', () => {
  it('shows the editorial empty state when there is no media', async () => {
    const { document } = createEdit({ seed: false });
    await flush();
    expect(document.getElementById('edit-panel').getAttribute('aria-busy')).toBe('false');
    expect(document.getElementById('edit-empty').hidden).toBe(false);
    expect(document.getElementById('edit-workspace').hidden).toBe(true);
    expect(document.querySelector('#edit-empty h2').textContent).toBe('No files to edit');
    expect(document.querySelector('#edit-empty a[href="#library"]').classList.contains('primary-button')).toBe(true);
  });

  it('edits and saves a single row, announces it and persists the track', async () => {
    const { document, window } = createEdit();
    await flush();
    expect(document.getElementById('edit-workspace').hidden).toBe(false);
    const rows = document.querySelectorAll('#edit-track-list .edit-track-row');
    expect(rows).toHaveLength(2);
    expect(document.getElementById('edit-list-count').textContent).toBe('2 tracks');
    const initialStatus = document.querySelector('.edit-row-status');
    expect(initialStatus.textContent).toBe('Ready');
    expect(initialStatus.classList.contains('visually-hidden')).toBe(true);
    expect(initialStatus.dataset.tone).toBe('idle');

    const row = document.querySelector('#edit-track-list .edit-track-row[data-track-id="t1"]');
    const titleInput = row.querySelector('[data-row-field="title"]');
    const save = row.querySelector('[data-row-save]');
    expect(save.disabled).toBe(true);
    titleInput.value = 'Harbor Lights (Remastered)';
    titleInput.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(save.disabled).toBe(false);
    expect(row.dataset.dirty).toBe('true');
    const changedStatus = row.querySelector('.edit-row-status');
    expect(changedStatus.textContent).toBe('Changed');
    expect(changedStatus.classList.contains('visually-hidden')).toBe(false);

    click(window, save);
    await flush();
    await flush();
    const stored = window[MEMORY_LIBRARY_KEY].tracks.find((track) => track.id === 't1');
    expect(stored.title).toBe('Harbor Lights (Remastered)');
    expect(stored.updatedAt).toBeGreaterThan(0);
    expect(save.disabled).toBe(true);
    expect(row.dataset.dirty).toBe('false');
    expect(row.querySelector('.edit-row-status').textContent).toBe('Saved');
    expect(document.getElementById('edit-live').textContent).toBe('Saved Harbor Lights (Remastered)');
  });

  it('applies batch metadata and capitalization to selected tracks', async () => {
    const { document, window } = createEdit();
    await flush();
    const rows = document.querySelectorAll('#edit-track-list .edit-track-row');
    rows[0].querySelector('[data-row-select]').checked = true;
    rows[0].querySelector('[data-row-select]').dispatchEvent(new window.Event('change', { bubbles: true }));
    rows[1].querySelector('[data-row-select]').checked = true;
    rows[1].querySelector('[data-row-select]').dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(document.getElementById('edit-selection-count').textContent).toBe('2 selected');
    expect(document.getElementById('edit-smart-fill').disabled).toBe(false);
    expect(document.getElementById('edit-select-all').checked).toBe(true);

    // Lowercase source titles so capitalization visibly changes them.
    window[MEMORY_LIBRARY_KEY].tracks[0].title = 'harbor lights';
    window[MEMORY_LIBRARY_KEY].tracks[1].title = 'copper sky';
    await window.document.dispatchEvent(new window.CustomEvent('puffin:library-changed'));
    await flush();

    document.getElementById('edit-batch-artist').value = 'New Artist';
    document.getElementById('edit-batch-album').value = 'Night Mix';
    document.getElementById('edit-batch-album-artist').value = 'New Artist';
    document.getElementById('edit-batch-genre').value = 'ambient pop';
    document.getElementById('edit-batch-year').value = '2020';
    document.getElementById('edit-batch-track-number').value = '5';
    change(window, document.getElementById('edit-batch-case'), 'title');
    submit(window, document.getElementById('edit-batch-form'));
    await flush();
    await flush();
    await flush();

    const tracks = window[MEMORY_LIBRARY_KEY].tracks;
    expect(tracks[0].title).toBe('Harbor Lights');
    expect(tracks[1].title).toBe('Copper Sky');
    expect(tracks[0].artist).toBe('New Artist');
    expect(tracks[0].album).toBe('Night Mix');
    expect(tracks[0].albumArtist).toBe('New Artist');
    expect(tracks[0].genre).toBe('Ambient Pop');
    expect(tracks[0].year).toBe('2020');
    expect(tracks[0].trackNumber).toBe('5');
    expect(tracks[1].artist).toBe('New Artist');
    expect(document.getElementById('edit-live').textContent).toBe('Updated metadata on 2 tracks');
    expect(document.getElementById('edit-batch-artist').value).toBe('');
    expect(document.getElementById('edit-batch-case').value).toBe('keep');
  });

  it('converts between tags and filenames for selected tracks', async () => {
    const { document, window } = createEdit();
    await flush();
    const t1Row = document.querySelector('#edit-track-list .edit-track-row[data-track-id="t1"]');
    t1Row.querySelector('[data-row-select]').checked = true;
    t1Row.querySelector('[data-row-select]').dispatchEvent(new window.Event('change', { bubbles: true }));

    document.getElementById('edit-mask-input').value = '{artist} - {title}';
    change(window, document.getElementById('edit-mask-direction'), 'tags-to-filename');
    submit(window, document.getElementById('edit-mask-form'));
    await flush();
    await flush();
    await flush();

    let tracks = window[MEMORY_LIBRARY_KEY].tracks;
    let files = window[MEMORY_LIBRARY_KEY].files;
    expect(tracks.find((track) => track.id === 't1').fileName).toBe('Coastal Static - Harbor Lights.mp3');
    expect(files.find((file) => file.id === 'f1').name).toBe('Coastal Static - Harbor Lights.mp3');
    expect(document.getElementById('edit-live').textContent).toBe('Renamed 1 track');

    // Clear selection and select t2 for filename → tags conversion.
    const all = document.getElementById('edit-select-all');
    all.checked = false;
    change(window, all);
    const t2Row = document.querySelector('#edit-track-list .edit-track-row[data-track-id="t2"]');
    t2Row.querySelector('[data-row-select]').checked = true;
    t2Row.querySelector('[data-row-select]').dispatchEvent(new window.Event('change', { bubbles: true }));
    change(window, document.getElementById('edit-mask-direction'), 'filename-to-tags');
    submit(window, document.getElementById('edit-mask-form'));
    await flush();
    await flush();
    await flush();

    tracks = window[MEMORY_LIBRARY_KEY].tracks;
    const t2 = tracks.find((track) => track.id === 't2');
    expect(t2.artist).toBe('Glass Ferry');
    expect(t2.title).toBe('Copper Sky');
    expect(document.getElementById('edit-live').textContent).toBe('Updated tags on 1 track');
  });
});

describe('Smart Fill preview dialog', () => {
  function smartFillFetch({ rankMode = 'ai', calls = [] } = {}) {
    return async (url, init = {}) => {
      const method = (init.method || 'GET').toUpperCase();
      let body = null;
      if (init.body) {
        try { body = JSON.parse(init.body); } catch (error) { body = null; }
      }
      calls.push({ url, method, body });
      if (url.startsWith('https://musicbrainz.org/ws/2/recording')) {
        const query = decodeURIComponent(url);
        if (query.includes('Harbor')) {
          return jsonResponse({
            recordings: [
              {
                id: UUID1,
                title: 'Harbor Lights',
                length: 222000,
                score: 100,
                'artist-credit': [{ name: 'Coastal Static' }],
                releases: [{ title: 'Low Tide', date: '2019-05-01' }],
                'first-release-date': '2019-05-01',
              },
              {
                id: UUID2,
                title: 'Harbor Lights (Live)',
                length: 230000,
                score: 86,
                'artist-credit': [{ name: 'Coastal Static' }],
                releases: [{ title: 'Live at the Docks', date: '2021-07-10' }],
                'first-release-date': '2021-07-10',
              },
            ],
          });
        }
        return jsonResponse({
          recordings: [
            {
              id: UUID3,
              title: 'Copper Sky',
              length: 180000,
              score: 95,
              'artist-credit': [{ name: 'Glass Ferry' }],
              releases: [{ title: 'Glass Works', date: '2020-02-02' }],
              'first-release-date': '2020-02-02',
            },
          ],
        });
      }
      if (url.endsWith('/api/smart-fill/rank') && method === 'POST') {
        if (rankMode === 'offline') {
          return jsonResponse({ detail: 'Smart Fill AI is not configured.' }, { ok: false, status: 503 });
        }
        const title = body && body.title;
        if (title && title.includes('Copper')) {
          return jsonResponse({
            ranked_candidates: body.candidates.map((candidate) => ({ id: candidate.id, score: 0.2, reason: 'Low relevance' })),
            best_match_id: null,
          });
        }
        return jsonResponse({
          ranked_candidates: [
            { id: UUID1, score: 0.92, reason: 'Exact title and primary artist match.' },
            { id: UUID2, score: 0.55, reason: 'Live version differs in length.' },
          ],
          best_match_id: UUID1,
        });
      }
      return jsonResponse({ detail: 'not found' }, { ok: false, status: 404 });
    };
  }

  function selectTrack(window, document, id) {
    const row = document.querySelector(`#edit-track-list .edit-track-row[data-track-id="${id}"]`);
    const checkbox = row.querySelector('[data-row-select]');
    checkbox.checked = true;
    checkbox.dispatchEvent(new window.Event('change', { bubbles: true }));
    return row;
  }

  it('opens the review dialog, shows AI confidence and diff, and cancels with Escape restoring focus', async () => {
    const calls = [];
    const { document, window } = createEdit({ fetchImpl: smartFillFetch({ calls }) });
    await flush();
    selectTrack(window, document, 't1');
    const smartFillButton = document.getElementById('edit-smart-fill');
    smartFillButton.focus();
    click(window, smartFillButton);

    const dialog = document.getElementById('smart-fill-preview');
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(document.querySelector('.app-shell').hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(document.getElementById('smart-fill-close'));

    await waitFor(() => dialog.querySelectorAll('.smart-fill-item').length === 1);
    const item = dialog.querySelector('.smart-fill-item');
    expect(item.querySelector('.smart-fill-confidence').textContent).toBe('AI match · 92%');
    expect(item.querySelector('.smart-fill-confidence').dataset.tone).toBe('ai');
    expect(item.querySelector('.smart-fill-reason').textContent).toContain('Exact title');
    expect(item.querySelectorAll('.smart-fill-option')).toHaveLength(3);
    const diffHeaders = Array.from(item.querySelectorAll('.smart-fill-diff-table thead th')).map((th) => th.textContent);
    expect(diffHeaders).toEqual(['Field', 'Original', 'Proposed']);
    const diffRows = Array.from(item.querySelectorAll('.smart-fill-diff-table tbody tr'));
    expect(diffRows[0].classList.contains('is-changed')).toBe(true);
    expect(diffRows[diffRows.length - 1].classList.contains('is-changed')).toBe(false);
    expect(diffRows[0].querySelector('.smart-fill-before').dataset.label).toBe('Original');
    expect(diffRows[0].querySelector('.smart-fill-after').dataset.label).toBe('Proposed');
    const radios = item.querySelectorAll('input[type="radio"]');
    expect(radios[1].checked).toBe(true);
    expect(radios[1].value).toBe(UUID1);
    const yearRow = Array.from(item.querySelectorAll('.smart-fill-diff-table tbody tr'))
      .find((row) => row.querySelector('th').textContent === 'Year');
    expect(yearRow.querySelector('.smart-fill-after.is-changed').textContent).toBe('2019');
    const apply = document.getElementById('smart-fill-apply');
    expect(apply.textContent).toBe('Review selected recordings');
    expect(apply.disabled).toBe(false);
    expect(document.getElementById('smart-fill-cancel').textContent).toBe('No, cancel');

    // Switching to the alternative updates the diff and the pending patch.
    radios[2].checked = true;
    radios[2].dispatchEvent(new window.Event('change', { bubbles: true }));
    expect(item.querySelector('.smart-fill-diff-host').textContent).toContain('Harbor Lights (Live)');
    expect(item.querySelector('.smart-fill-diff-host').textContent).toContain('Live at the Docks');

    dialog.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.querySelector('.app-shell').hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(smartFillButton);
    expect(calls.some((call) => call.url.endsWith('/api/smart-fill/rank') && call.method === 'POST')).toBe(true);
    const rankCall = calls.find((call) => call.url.endsWith('/api/smart-fill/rank'));
    expect(rankCall.body.candidates).toHaveLength(2);
    expect(rankCall.body.title).toBe('Harbor Lights');
    expect(rankCall.body.artist).toBe('Coastal Static');
  });

  it('applies the reviewed Smart Fill match to the library', async () => {
    const { document, window } = createEdit({ fetchImpl: smartFillFetch() });
    await flush();
    selectTrack(window, document, 't1');
    const smartFillButton = document.getElementById('edit-smart-fill');
    smartFillButton.focus();
    click(window, smartFillButton);
    const dialog = document.getElementById('smart-fill-preview');
    await waitFor(() => document.getElementById('smart-fill-apply').disabled === false);
    click(window, document.getElementById('smart-fill-apply'));
    await waitFor(() => !dialog.hasAttribute('open'));
    await waitFor(() => document.activeElement === smartFillButton);
    await flush();
    await flush();

    const stored = window[MEMORY_LIBRARY_KEY].tracks.find((track) => track.id === 't1');
    expect(stored.title).toBe('Harbor Lights');
    expect(stored.albumArtist).toBe('Coastal Static');
    expect(stored.year).toBe('2019');
    expect(stored.metadataSource).toBe('smart-fill');
    expect(stored.enrichmentConfidence).toBe(0.92);
    const row = document.querySelector('#edit-track-list .edit-track-row[data-track-id="t1"]');
    expect(row.querySelector('.edit-row-status').textContent).toBe('AI match · 92%');
    expect(document.getElementById('edit-live').textContent).toBe('Smart Fill updated 1 track');
    expect(document.activeElement).toBe(smartFillButton);
  });

  it('falls back to honest lexical catalog cues when Smart Fill AI is unavailable', async () => {
    const { document, window } = createEdit({ fetchImpl: smartFillFetch({ rankMode: 'offline' }) });
    await flush();
    selectTrack(window, document, 't1');
    click(window, document.getElementById('edit-smart-fill'));
    const dialog = document.getElementById('smart-fill-preview');
    await waitFor(() => dialog.querySelectorAll('.smart-fill-item').length === 1);
    const item = dialog.querySelector('.smart-fill-item');
    expect(item.querySelector('.smart-fill-confidence').textContent).toBe('Catalog match · lexical only');
    expect(item.querySelector('.smart-fill-confidence').dataset.tone).toBe('catalog');
    expect(item.querySelector('.smart-fill-reason').textContent).toContain('lexical only');
    expect(item.querySelector('.smart-fill-reason').textContent).toContain('not configured or unavailable');
    const radios = item.querySelectorAll('input[type="radio"]');
    expect(radios[1].checked).toBe(true);
    expect(document.getElementById('smart-fill-apply').disabled).toBe(false);

    click(window, document.getElementById('smart-fill-cancel'));
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(document.activeElement).toBe(document.getElementById('edit-smart-fill'));
  });

  it('shows no confident match honestly and keeps apply disabled', async () => {
    const { document, window } = createEdit({ fetchImpl: smartFillFetch() });
    await flush();
    selectTrack(window, document, 't2');
    click(window, document.getElementById('edit-smart-fill'));
    const dialog = document.getElementById('smart-fill-preview');
    await waitFor(() => dialog.querySelectorAll('.smart-fill-item').length === 1);
    const item = dialog.querySelector('.smart-fill-item');
    expect(item.querySelector('.smart-fill-confidence').textContent).toBe('No confident match');
    expect(item.querySelector('.smart-fill-confidence').dataset.tone).toBe('none');
    expect(item.querySelector('input[type="radio"]').checked).toBe(true);
    expect(document.getElementById('smart-fill-apply').disabled).toBe(true);
  });
});