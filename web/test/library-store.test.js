import { describe, it, expect, afterEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  LIBRARY_DB_NAME,
  LIBRARY_DB_VERSION,
  LIBRARY_STORES,
  parseMediaFileName,
  mediaTypeFromFile,
} from '../src/library-data.js';
import {
  createLibraryStore,
  ensureLibrarySchema,
  buildLibraryModel,
  VIDEO_PROGRESS_KEY,
} from '../src/library-store.js';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const active = [];

function createEnv() {
  const dom = new JSDOM(indexHtml, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  const store = createLibraryStore(window, {
    probeMedia: async () => ({ duration: 125, artwork: '' }),
  });
  const env = { dom, window, document: window.document, store };
  active.push(env);
  return env;
}

afterEach(() => {
  while (active.length) active.pop().dom.window.close();
});

describe('library data helpers', () => {
  it('keeps the documented puffin-library v4 stores and parses filenames', () => {
    expect(LIBRARY_DB_NAME).toBe('puffin-library');
    expect(LIBRARY_DB_VERSION).toBe(4);
    expect(LIBRARY_STORES).toEqual(['tracks', 'files', 'playlists', 'playHistory', 'analytics']);
    expect(parseMediaFileName('Artist Name - Song Title.mp3')).toEqual({ artist: 'Artist Name', title: 'Song Title' });
    expect(parseMediaFileName('Solo Track.flac')).toEqual({ artist: 'Unknown artist', title: 'Solo Track' });
    expect(mediaTypeFromFile({ name: 'clip.mp4', type: 'video/mp4' })).toBe('video');
    expect(mediaTypeFromFile({ name: 'track.mp3', type: '' })).toBe('audio');
    expect(mediaTypeFromFile({ name: 'notes.txt', type: 'text/plain' })).toBe('');
  });

  it('creates all five object stores from the schema helper', () => {
    const created = [];
    const names = [];
    const fakeDb = {
      objectStoreNames: { contains: (name) => names.includes(name) },
      createObjectStore(name, options) {
        names.push(name);
        created.push([name, options]);
      },
    };
    ensureLibrarySchema(fakeDb);
    ensureLibrarySchema(fakeDb);
    expect(created).toEqual(LIBRARY_STORES.map((name) => [name, { keyPath: 'id' }]));
  });
});

describe('library store', () => {
  it('imports supported media into tracks/files and skips unsupported files', async () => {
    const { window, document, store } = createEnv();
    const events = [];
    document.addEventListener('puffin:library-changed', (event) => events.push(event));
    const audio = new window.File(['audio-bytes'], 'Coastal Static - Harbor Lights.mp3', { type: 'audio/mpeg' });
    const video = new window.File(['video-bytes'], 'Live Session.mp4', { type: 'video/mp4' });
    const notes = new window.File(['text'], 'notes.txt', { type: 'text/plain' });

    const result = await store.importFiles([audio, video, notes]);
    expect(result.tracks).toHaveLength(2);
    expect(result.skipped).toBe(1);
    expect(result.tracks[0].title).toBe('Harbor Lights');
    expect(result.tracks[0].artist).toBe('Coastal Static');
    expect(result.tracks[0].mediaType).toBe('audio');
    expect(result.tracks[0].duration).toBe(125);
    expect(result.tracks[1].mediaType).toBe('video');
    expect(result.files).toHaveLength(2);
    expect(result.files[0].blob).toBe(audio);
    expect(events.length).toBeGreaterThan(0);

    const snapshot = await store.readSnapshot();
    expect(snapshot.tracks).toHaveLength(2);
    expect(snapshot.files).toHaveLength(2);
    const model = buildLibraryModel(snapshot);
    expect(model.audio).toHaveLength(1);
    expect(model.videos).toHaveLength(1);
    expect(model.filesMap.has(result.tracks[0].fileId)).toBe(true);
  });

  it('handles playlist CRUD, playback history and video progress', async () => {
    const { window, document, store } = createEnv();
    const result = await store.importFiles([
      new window.File(['a'], 'A - One.mp3', { type: 'audio/mpeg' }),
      new window.File(['b'], 'B - Two.mp3', { type: 'audio/mpeg' }),
    ]);
    const [first, second] = result.tracks;

    const created = await store.createPlaylist('  Evening Mix  ');
    expect(created.name).toBe('Evening Mix');
    expect(created.pinned).toBe(false);

    const renamed = await store.renamePlaylist(created.id, 'Night Drive');
    expect(renamed.name).toBe('Night Drive');

    const pinned = await store.setPinned(created.id, true);
    expect(pinned.pinned).toBe(true);

    const withTrack = await store.addToPlaylist(created.id, first.id);
    expect(withTrack.trackIds).toEqual([first.id]);
    const withSecond = await store.addToPlaylist(created.id, second.id);
    expect(withSecond.trackIds).toEqual([first.id, second.id]);
    const again = await store.addToPlaylist(created.id, first.id);
    expect(again.trackIds).toEqual([first.id, second.id]);
    const removed = await store.removeFromPlaylist(created.id, first.id);
    expect(removed.trackIds).toEqual([second.id]);

    const history = await store.recordPlay(first);
    expect(history.trackId).toBe(first.id);
    const snapshot = await store.readSnapshot();
    expect(snapshot.playHistory).toHaveLength(1);
    expect(snapshot.tracks.find((track) => track.id === first.id).lastPlayedAt).toBeGreaterThan(0);

    const saved = await store.saveVideoProgress('v1', 42, 300);
    expect(saved.position).toBe(42);
    expect(saved.duration).toBe(300);
    const progress = await store.getVideoProgress();
    expect(progress.v1.position).toBe(42);
    // The analytics key is written through the shared store contract.
    const afterProgress = await store.readSnapshot();
    expect(afterProgress.analytics.some((entry) => entry.id === VIDEO_PROGRESS_KEY)).toBe(true);
    expect(afterProgress.analytics.find((entry) => entry.id === VIDEO_PROGRESS_KEY).progress.v1.position).toBe(42);

    expect(await store.deletePlaylist(created.id)).toBe(true);
    const finalSnapshot = await store.readSnapshot();
    expect(finalSnapshot.playlists).toHaveLength(0);
    expect(document).toBeTruthy();
  });
});
