import { describe, it, expect } from 'vitest';
import {
  buildDiscoverProfile,
  profileFingerprint,
  buildRecentlyPlayed,
  buildQuickPlayPlaylists,
  safeImageUrl,
  normalizeName,
  initialsOf,
  LIBRARY_DB_NAME,
  LIBRARY_STORES,
} from '../src/library-data.js';

describe('library data helpers', () => {
  it('keeps the documented IndexedDB contract names', () => {
    expect(LIBRARY_DB_NAME).toBe('puffin-library');
    expect(LIBRARY_STORES).toEqual(['tracks', 'files', 'playlists', 'playHistory', 'analytics']);
  });

  it('builds a compact Discover profile without videos or duplicates', () => {
    const snapshot = {
      tracks: [
        { id: 't1', title: 'Harbor Lights', artist: 'Coastal Static' },
        { id: 't2', title: 'Low Tide', artist: 'Coastal Static' },
        { id: 't3', title: 'Copper Sky', artist: 'Coastal Static' },
        { id: 't4', title: 'Glass Ferry', artist: 'Glass Ferry' },
        { id: 'v1', title: 'Live Video', artist: 'Coastal Static', mediaType: 'video' },
      ],
      playHistory: [
        { trackId: 't1', title: 'Harbor Lights', artist: 'Coastal Static', playedAt: 900, playCount: 4 },
        { trackId: 't4', title: 'Glass Ferry', artist: 'Glass Ferry', playedAt: 700, playCount: 1 },
      ],
    };

    const profile = buildDiscoverProfile(snapshot);
    expect(profile.seeds.map((seed) => seed.name)).toContain('Coastal Static');
    expect(profile.seeds.map((seed) => seed.name)).toContain('Glass Ferry');
    expect(profile.known_artists).toEqual(expect.arrayContaining(['Coastal Static', 'Glass Ferry']));
    const coastal = profile.seeds.find((seed) => seed.name === 'Coastal Static');
    expect(coastal.sample_tracks).toEqual(['Harbor Lights', 'Low Tide']);
    expect(coastal.play_count).toBe(4);
    expect(coastal.library_count).toBe(3);
    expect(profile.known_artists).not.toContain('Unknown artist');
  });

  it('caps seeds at 8, known artists at 40, and sample tracks at 2', () => {
    const tracks = [];
    for (let index = 0; index < 45; index += 1) {
      const artist = `Artist ${index}`;
      tracks.push({ id: `a${index}-1`, title: 'One', artist });
      tracks.push({ id: `a${index}-2`, title: 'Two', artist });
      tracks.push({ id: `a${index}-3`, title: 'Three', artist });
    }
    const profile = buildDiscoverProfile({ tracks });
    expect(profile.seeds).toHaveLength(8);
    expect(profile.known_artists).toHaveLength(40);
    for (const seed of profile.seeds) {
      expect(seed.sample_tracks.length).toBeLessThanOrEqual(2);
    }
  });

  it('produces a stable fingerprint independent of known-artist ordering', () => {
    const a = profileFingerprint({
      seeds: [{ name: 'Björk', play_count: 2, library_count: 1, sample_tracks: ['Jóga'] }],
      known_artists: ['Beta', 'Alpha'],
    });
    const b = profileFingerprint({
      seeds: [{ name: 'bjork', play_count: 2, library_count: 1, sample_tracks: ['Jóga'] }],
      known_artists: ['alpha', 'beta'],
    });
    expect(a).toBe(b);
    expect(normalizeName('  AC/DC & Co  ')).toBe('ac dc and co');
    expect(initialsOf('Coastal Static')).toBe('CS');
    expect(initialsOf('Marlow')).toBe('MA');
    expect(initialsOf('"Harbor Lights!"')).toBe('HL');
    expect(initialsOf('— Low Tide')).toBe('LT');
    expect(initialsOf('...')).toBe('?');
  });

  it('orders recently played from history first, then track timestamps, deduped', () => {
    const snapshot = {
      tracks: [
        { id: 't1', title: 'Harbor Lights', artist: 'Coastal Static', lastPlayedAt: 200 },
        { id: 't2', title: 'Low Tide', artist: 'Glass Ferry', lastPlayedAt: 600 },
        { id: 'v1', title: 'Video', artist: 'Marlow', mediaType: 'video', lastPlayedAt: 999 },
      ],
      playHistory: [
        { trackId: 't1', title: 'Harbor Lights', artist: 'Coastal Static', playedAt: 900 },
        { trackId: 't1', title: 'Harbor Lights', artist: 'Coastal Static', playedAt: 950 },
        { trackId: 'missing', title: 'Ghost', artist: 'No One', playedAt: 800 },
      ],
    };
    const recent = buildRecentlyPlayed(snapshot, 10);
    expect(recent.map((item) => item.title)).toEqual(['Harbor Lights', 'Ghost', 'Low Tide']);
    expect(recent.some((item) => item.title === 'Video')).toBe(false);
  });

  it('sorts pinned playlists first and normalizes track ids', () => {
    const playlists = buildQuickPlayPlaylists({
      playlists: [
        { id: 'p1', name: 'Loose', tracks: [{ id: 't1' }, { id: 't2' }] },
        { id: 'p2', name: 'Pinned', trackIds: ['t3'], pinned: true },
      ],
    });
    expect(playlists.map((playlist) => playlist.name)).toEqual(['Pinned', 'Loose']);
    expect(playlists[1].trackIds).toEqual(['t1', 't2']);
    expect(playlists[1].trackCount).toBe(2);
  });

  it('accepts only safe image URLs', () => {
    expect(safeImageUrl('https://cdn.example/cover.jpg')).toBe('https://cdn.example/cover.jpg');
    expect(safeImageUrl('data:image/png;base64,abc')).toBe('data:image/png;base64,abc');
    expect(safeImageUrl('/icons/icon-192.png')).toBe('/icons/icon-192.png');
    expect(safeImageUrl('javascript:alert(1)')).toBe('');
    expect(safeImageUrl('http://insecure.example/cover.jpg')).toBe('');
    expect(safeImageUrl('//evil.example/cover.jpg')).toBe('');
    const longDataUrl = `data:image/png;base64,${'A'.repeat(4000)}`;
    expect(safeImageUrl(longDataUrl)).toBe(longDataUrl);
    const oversize = `data:image/png;base64,${'A'.repeat(2_000_001)}`;
    expect(safeImageUrl(oversize)).toBe('');
    expect(safeImageUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe('');
    expect(safeImageUrl('data:image/png;base64,')).toBe('');
    expect(safeImageUrl(`data:image/jpeg;base64,${'A'.repeat(500)}`)).not.toBe('');
    expect(safeImageUrl('  https://cdn.example/cover.jpg  ')).toBe('https://cdn.example/cover.jpg');
  });
});
