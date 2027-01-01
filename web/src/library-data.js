/* Puffin library data reader for Discover and Home.
 * Reads the documented IndexedDB contract (puffin-library v4) defensively so
 * both views stay useful when the library is empty, unavailable, or still
 * being populated by later phases. Never creates or mutates stores. */

export const LIBRARY_DB_NAME = 'puffin-library';
export const LIBRARY_DB_VERSION = 4;
export const LIBRARY_STORES = Object.freeze(['tracks', 'files', 'playlists', 'playHistory', 'analytics']);
export const DISCOVER_SEED_LIMIT = 8;
export const DISCOVER_KNOWN_LIMIT = 40;
export const DISCOVER_SAMPLE_TRACK_LIMIT = 2;

const EMPTY_SNAPSHOT = Object.freeze({
  tracks: [],
  files: [],
  playlists: [],
  playHistory: [],
  analytics: [],
});

function emptySnapshot() {
  return {
    tracks: EMPTY_SNAPSHOT.tracks.slice(),
    files: EMPTY_SNAPSHOT.files.slice(),
    playlists: EMPTY_SNAPSHOT.playlists.slice(),
    playHistory: EMPTY_SNAPSHOT.playHistory.slice(),
    analytics: EMPTY_SNAPSHOT.analytics.slice(),
  };
}

function readStore(db, win, storeName) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(Array.isArray(value) ? value : []);
    };
    try {
      if (!db.objectStoreNames || !db.objectStoreNames.contains(storeName)) {
        done([]);
        return;
      }
      const transaction = db.transaction(storeName, 'readonly');
      const request = transaction.objectStore(storeName).getAll();
      request.onsuccess = () => done(request.result);
      request.onerror = () => done([]);
      transaction.onerror = () => done([]);
      transaction.onabort = () => done([]);
    } catch (error) {
      done([]);
    }
  });
}

/* Open the existing puffin-library database read-only. If the database does
 * not exist yet (fresh device, or Phase 4 has not created it), abort the
 * create transaction so no partial v1 schema is written to the user's device. */
export function readLibrarySnapshot(win = globalThis) {
  const idb = win && win.indexedDB;
  if (!idb || typeof idb.open !== 'function') return Promise.resolve(emptySnapshot());

  return new Promise((resolve) => {
    let settled = false;
    let db = null;
    let timer = null;
    const finish = (snapshot) => {
      if (settled) return;
      settled = true;
      if (timer) {
        try { win.clearTimeout(timer); } catch (error) { /* ignore */ }
        timer = null;
      }
      if (db) {
        try { db.close(); } catch (error) { /* ignore */ }
        db = null;
      }
      resolve(snapshot || emptySnapshot());
    };

    try {
      timer = win.setTimeout(() => finish(emptySnapshot()), 1600);
    } catch (error) {
      timer = null;
    }

    let request;
    try {
      request = idb.open(LIBRARY_DB_NAME);
    } catch (error) {
      finish(emptySnapshot());
      return;
    }

    request.onupgradeneeded = (event) => {
      // Database does not exist yet; avoid creating an empty schema from a read.
      try {
        const transaction = event.target && event.target.transaction;
        if (transaction && typeof transaction.abort === 'function') transaction.abort();
      } catch (error) {
        /* ignore */
      }
    };
    request.onerror = () => finish(emptySnapshot());
    request.onblocked = () => finish(emptySnapshot());
    request.onsuccess = async () => {
      db = request.result;
      if (!db) {
        finish(emptySnapshot());
        return;
      }
      try {
        const [tracks, files, playlists, playHistory, analytics] = await Promise.all(
          LIBRARY_STORES.map((name) => readStore(db, win, name))
        );
        finish({ tracks, files, playlists, playHistory, analytics });
      } catch (error) {
        finish(emptySnapshot());
      }
    };
  });
}

function asText(value, limit = 200) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\s+/g, ' ').trim().slice(0, limit);
}

function asNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

export function normalizeName(value) {
  return asText(value, 200)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function initialsOf(value, fallback = '?') {
  const text = asText(value, 120);
  if (!text) return fallback;
  const words = text
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+/u, ''))
    .filter(Boolean);
  if (!words.length) return fallback;
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/* Bounded raster data URLs (video probe canvases, embedded thumbnails) are
 * validated whole before use; ordinary URL text keeps the 2,000-char limit. */
export const MAX_IMAGE_DATA_URL_LENGTH = 2_000_000;
const RASTER_DATA_URL_PATTERN = /^data:image\/(?:png|jpe?g|webp|gif|bmp|avif);base64,[a-z0-9+/]+={0,2}$/i;

export function safeImageUrl(value) {
  if (value === null || value === undefined) return '';
  const raw = String(value).trim();
  if (!raw) return '';
  if (/^data:image\//i.test(raw)) {
    if (raw.length > MAX_IMAGE_DATA_URL_LENGTH) return '';
    return RASTER_DATA_URL_PATTERN.test(raw) ? raw : '';
  }
  const url = asText(raw, 2000);
  if (!url) return '';
  if (/^https:\/\//i.test(url)) return url;
  if (/^blob:/i.test(url)) return url;
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  return '';
}

export function safeMediaUrl(value) {
  const url = asText(value, 2000);
  if (!url) return '';
  if (/^https:\/\//i.test(url)) return url;
  if (/^blob:/i.test(url)) return url;
  if (/^\//.test(url) && !url.startsWith('//')) return url;
  return '';
}

const AUDIO_EXTENSIONS = /\.(mp3|m4a|aac|wav|flac|ogg|oga|opus|weba|webm|aiff?)$/i;
const VIDEO_EXTENSIONS = /\.(mp4|m4v|mov|webm|ogv|mkv|avi)$/i;

/* Detect audio/video from a File-like object's MIME type or filename. */
export function mediaTypeFromFile(file) {
  const mime = asText(file && (file.type || file.mime), 120).toLowerCase();
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  const name = asText(file && (file.name || file.fileName), 260);
  if (AUDIO_EXTENSIONS.test(name)) return 'audio';
  if (VIDEO_EXTENSIONS.test(name)) return 'video';
  return '';
}

/* Turn a media filename into a clean artist/title pair without guessing.
 * "Artist - Title.mp3" -> { artist: 'Artist', title: 'Title' }. Anything else
 * uses the filename as the title and leaves the artist unknown. */
export function parseMediaFileName(fileName) {
  const raw = asText(fileName, 260).split(/[\\/]/).pop() || '';
  const base = raw.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  if (!base) return { artist: 'Unknown artist', title: 'Untitled' };
  const match = base.match(/^(.{1,120}?)\s+[-\u2013\u2014]\s+(.{1,160})$/);
  if (match) {
    return { artist: match[1].trim(), title: match[2].trim() };
  }
  return { artist: 'Unknown artist', title: base.slice(0, 200) };
}

/* Resolve the stored File/Blob for a track record. */
export function fileBlobForTrack(track, filesMap) {
  if (!track || !filesMap) return null;
  const raw = track.raw && typeof track.raw === 'object' ? track.raw : track;
  const candidates = [track.fileId, raw.fileId, raw.file_id, track.id, raw.id];
  for (const key of candidates) {
    if (key === null || key === undefined || key === '') continue;
    const entry = filesMap.get(String(key));
    if (!entry) continue;
    const blob = entry.blob || entry.data || entry.file || entry;
    if (blob && typeof blob === 'object' && typeof blob.size === 'number' && blob.size > 0) return blob;
    if (blob && typeof blob === 'object' && typeof blob.type === 'string' && blob.type) return blob;
  }
  return null;
}

export function fileMapFromRecords(files) {
  const map = new Map();
  if (!Array.isArray(files)) return map;
  files.forEach((record) => {
    if (!record || typeof record !== 'object') return;
    const id = record.id ?? record.fileId ?? record.trackId;
    if (id === null || id === undefined) return;
    map.set(String(id), record);
    if (record.trackId !== undefined) map.set(String(record.trackId), record);
  });
  return map;
}

function isVideoRecord(record) {
  const kind = asText(record.mediaType || record.mediaKind || record.kind || record.type || record.category, 40).toLowerCase();
  return kind === 'video' || kind === 'videos' || kind === 'movie' || kind === 'film';
}

export function normalizeTrack(record, fallbackId = '') {
  if (!record || typeof record !== 'object') return null;
  const id = asText(record.id ?? record.trackId ?? record.key ?? record.uuid ?? fallbackId, 160);
  const title = asText(record.title ?? record.name ?? record.fileName ?? record.filename ?? record.label, 200);
  const artist = asText(
    record.artist ?? record.albumArtist ?? record.creator ?? record.uploader ?? record.channel ?? record.author,
    200
  );
  if (!title && !artist) return null;
  return {
    id: id || `${normalizeName(artist)}-${normalizeName(title)}`,
    title: title || 'Untitled',
    artist: artist || 'Unknown artist',
    album: asText(record.album ?? record.collection ?? record.release, 200),
    artwork: safeImageUrl(record.artwork ?? record.cover ?? record.coverUrl ?? record.thumbnail ?? record.image ?? record.artworkUrl),
    duration: asNumber(record.duration ?? record.length ?? record.seconds),
    isVideo: isVideoRecord(record),
    mediaType: isVideoRecord(record) ? 'video' : 'audio',
    fileId: asText(record.fileId ?? record.file_id, 160),
    fileName: asText(record.fileName ?? record.filename, 260),
    mime: asText(record.mime ?? record.mimeType, 120),
    size: asNumber(record.size ?? record.fileSize ?? record.bytes),
    src: safeMediaUrl(record.src ?? record.url),
    addedAt: asNumber(record.addedAt ?? record.createdAt ?? record.importedAt ?? record.dateAdded),
    lastPlayedAt: asNumber(record.lastPlayedAt ?? record.playedAt ?? record.lastPlayed ?? record.updatedAt),
    raw: record,
  };
}

function historyTimestamp(entry, index) {
  const value = entry.playedAt ?? entry.timestamp ?? entry.lastPlayedAt ?? entry.lastPlayed ?? entry.played ?? entry.date ?? entry.updatedAt ?? entry.time;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.getTime();
  return index;
}

function normalizeHistory(snapshot) {
  const events = [];
  const rawHistory = Array.isArray(snapshot.playHistory) ? snapshot.playHistory : [];
  rawHistory.forEach((record, index) => {
    if (!record || typeof record !== 'object') return;
    if (valueIsMapRecord(record)) {
      // Handle an object map stored as a single record: { [trackId]: { ... } }.
      Object.entries(record).forEach(([key, value]) => {
        if (!value || typeof value !== 'object' || key === 'id' || key === 'trackId') return;
        events.push({ ...value, trackId: value.trackId ?? key });
      });
      return;
    }
    events.push({ ...record, __index: index });
  });

  if (rawHistory.length === 1 && rawHistory[0] && typeof rawHistory[0] === 'object') {
    const single = rawHistory[0];
    const keys = Object.keys(single);
    const looksLikeCollection = keys.length > 0 && keys.every((key) => single[key] && typeof single[key] === 'object' && !Array.isArray(single[key]) && !/play|time|count|id|name|artist|title/i.test(key));
    if (looksLikeCollection && !single.trackId && !single.id) {
      events.length = 0;
      keys.forEach((key) => events.push({ ...single[key], trackId: single[key].trackId ?? key }));
    }
  }

  return events.map((entry, index) => {
    const timestamp = historyTimestamp(entry, Number.isFinite(entry.__index) ? entry.__index : index);
    return {
      trackId: asText(entry.trackId ?? entry.mediaId ?? entry.id ?? entry.key ?? entry.uuid, 160),
      title: asText(entry.title ?? entry.trackTitle ?? entry.name, 200),
      artist: asText(entry.artist ?? entry.albumArtist ?? entry.creator, 200),
      artwork: safeImageUrl(entry.artwork ?? entry.cover ?? entry.coverUrl ?? entry.thumbnail ?? entry.image),
      playedAt: timestamp,
      playCount: asNumber(entry.playCount ?? entry.count ?? entry.plays ?? entry.play_count),
      order: index,
    };
  });
}

function valueIsMapRecord(record) {
  const keys = Object.keys(record);
  return keys.length > 0 && !keys.some((key) => /^(id|trackId|title|artist|playedAt|timestamp|count|playCount|plays|name|time|played)$/i.test(key));
}

/* Build the compact, privacy-preserving Discover profile:
 * up to 8 seed artists, at most 2 sample tracks per seed, at most 40 known
 * library artist names, and coarse play/library counts. */
export function buildDiscoverProfile(snapshot = {}) {
  const tracks = Array.isArray(snapshot.tracks) ? snapshot.tracks : [];
  const history = normalizeHistory(snapshot);
  const artists = new Map();
  const known = new Set();

  const ensure = (name) => {
    const clean = asText(name, 200);
    const key = normalizeName(clean);
    if (!key) return null;
    if (!artists.has(key)) {
      artists.set(key, {
        name: clean,
        play_count: 0,
        library_count: 0,
        recent_rank: null,
        sample_tracks: [],
        latest: 0,
      });
    }
    known.add(clean);
    return artists.get(key);
  };

  tracks.forEach((raw, index) => {
    const track = normalizeTrack(raw, String(index));
    if (!track || track.isVideo || track.artist === 'Unknown artist') return;
    const entry = ensure(track.artist);
    if (!entry) return;
    entry.library_count += 1;
    if (track.title && entry.sample_tracks.length < DISCOVER_SAMPLE_TRACK_LIMIT && !entry.sample_tracks.includes(track.title)) {
      entry.sample_tracks.push(track.title);
    }
  });

  const sortedHistory = history.slice().sort((a, b) => b.playedAt - a.playedAt || b.order - a.order);
  const trackById = new Map();
  tracks.forEach((raw, index) => {
    const track = normalizeTrack(raw, String(index));
    if (track) trackById.set(track.id, track);
  });
  const recentByKey = new Map();
  sortedHistory.forEach((event) => {
    const track = event.trackId ? trackById.get(event.trackId) : null;
    const artistName = event.artist || (track && track.artist) || '';
    if (!artistName || artistName === 'Unknown artist') return;
    const key = normalizeName(artistName);
    const existing = recentByKey.get(key);
    if (!existing) recentByKey.set(key, { name: artistName, latest: event.playedAt });
    const entry = ensure(artistName);
    if (!entry) return;
    entry.play_count += Math.max(1, event.playCount || 1);
    const title = event.title || (track && track.title) || '';
    if (title && entry.sample_tracks.length < DISCOVER_SAMPLE_TRACK_LIMIT && !entry.sample_tracks.includes(title)) {
      entry.sample_tracks.push(title);
    }
    entry.latest = Math.max(entry.latest, event.playedAt);
  });

  // Also consider tracks with a last-played timestamp but no history entry.
  tracks.forEach((raw, index) => {
    const track = normalizeTrack(raw, String(index));
    if (!track || track.isVideo || track.artist === 'Unknown artist' || !track.lastPlayedAt) return;
    const entry = ensure(track.artist);
    if (!entry) return;
    entry.play_count += 1;
    entry.latest = Math.max(entry.latest, track.lastPlayedAt);
    if (track.title && entry.sample_tracks.length < DISCOVER_SAMPLE_TRACK_LIMIT && !entry.sample_tracks.includes(track.title)) {
      entry.sample_tracks.push(track.title);
    }
  });

  const recentOrder = new Map(Array.from(recentByKey.values()).map((item, index) => [normalizeName(item.name), index]));
  const entries = Array.from(artists.values()).sort((a, b) => {
    const scoreA = a.library_count * 2 + Math.log1p(a.play_count) * 3 + (a.latest > 0 ? 2 : 0) - (recentOrder.get(normalizeName(a.name)) ?? 99) * 0.1;
    const scoreB = b.library_count * 2 + Math.log1p(b.play_count) * 3 + (b.latest > 0 ? 2 : 0) - (recentOrder.get(normalizeName(b.name)) ?? 99) * 0.1;
    return scoreB - scoreA || a.name.localeCompare(b.name);
  });

  const seeds = entries.slice(0, DISCOVER_SEED_LIMIT).map((entry, index) => {
    const recentRank = entry.latest > 0 ? index : undefined;
    const seed = {
      name: entry.name,
      play_count: Math.min(entry.play_count, 1000000),
      library_count: Math.min(entry.library_count, 100000),
      sample_tracks: entry.sample_tracks.slice(0, DISCOVER_SAMPLE_TRACK_LIMIT),
    };
    if (recentRank !== undefined) seed.recent_rank = recentRank;
    return seed;
  });

  const knownArtists = Array.from(known).slice(0, DISCOVER_KNOWN_LIMIT);
  return { seeds, known_artists: knownArtists };
}

export function profileFingerprint(profile = {}) {
  const seeds = Array.isArray(profile.seeds) ? profile.seeds : [];
  const known = Array.isArray(profile.known_artists) ? profile.known_artists : [];
  return JSON.stringify({
    seeds: seeds.map((seed) => [normalizeName(seed.name), seed.play_count || 0, seed.library_count || 0, seed.sample_tracks || []]),
    known: known.map((name) => normalizeName(name)).sort(),
  });
}

/* Recently played tracks for Home: history first, then track lastPlayedAt,
 * deduped by track id, newest first. */
export function buildRecentlyPlayed(snapshot = {}, limit = 12) {
  const tracks = Array.isArray(snapshot.tracks) ? snapshot.tracks : [];
  const normalized = tracks.map((raw, index) => normalizeTrack(raw, String(index))).filter(Boolean);
  const byId = new Map(normalized.map((track) => [track.id, track]));
  const history = normalizeHistory(snapshot);
  const items = [];
  const seen = new Set();

  const pushItem = (item) => {
    if (!item) return;
    const key = item.id || `${normalizeName(item.artist)}|${normalizeName(item.title)}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  history.slice().sort((a, b) => b.playedAt - a.playedAt || b.order - a.order).forEach((event) => {
    const track = event.trackId ? byId.get(event.trackId) : null;
    if (track && track.isVideo) return;
    if (track) {
      pushItem({
        id: track.id,
        title: track.title,
        artist: track.artist,
        artwork: track.artwork,
        playedAt: event.playedAt,
      });
      return;
    }
    if (event.title || event.artist) {
      pushItem({
        id: event.trackId || `${normalizeName(event.artist)}|${normalizeName(event.title)}`,
        title: event.title || 'Untitled',
        artist: event.artist || 'Unknown artist',
        artwork: event.artwork,
        playedAt: event.playedAt,
      });
    }
  });

  normalized
    .filter((track) => !track.isVideo && track.lastPlayedAt > 0)
    .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)
    .forEach((track) => pushItem({
      id: track.id,
      title: track.title,
      artist: track.artist,
      artwork: track.artwork,
      playedAt: track.lastPlayedAt,
    }));

  return items.slice(0, limit);
}

export function normalizePlaylist(record, index = 0) {
  if (!record || typeof record !== 'object') return null;
  const name = asText(record.name ?? record.title ?? record.label, 160);
  if (!name) return null;
  const id = asText(record.id ?? record.playlistId ?? record.key ?? record.uuid ?? index, 160);
  const trackIds = Array.isArray(record.trackIds)
    ? record.trackIds
    : Array.isArray(record.tracks)
      ? record.tracks.map((item) => (item && typeof item === 'object' ? item.id ?? item.trackId : item))
      : Array.isArray(record.items)
        ? record.items.map((item) => (item && typeof item === 'object' ? item.id ?? item.trackId : item))
        : [];
  const artwork = safeImageUrl(record.artwork ?? record.cover ?? record.coverUrl ?? record.image);
  return {
    id: id || `playlist-${index}`,
    name,
    description: asText(record.description, 200),
    trackIds: trackIds.filter((value) => value !== null && value !== undefined),
    trackCount: Math.max(trackIds.length, asNumber(record.trackCount ?? record.count ?? record.length)),
    artwork,
    pinned: Boolean(record.pinned ?? record.isPinned ?? record.favorite),
    createdAt: asNumber(record.createdAt ?? record.addedAt),
  };
}

export function buildQuickPlayPlaylists(snapshot = {}, limit = 12) {
  const playlists = Array.isArray(snapshot.playlists) ? snapshot.playlists : [];
  return playlists
    .map((record, index) => normalizePlaylist(record, index))
    .filter(Boolean)
    .map((playlist, index) => ({ ...playlist, order: index }))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return a.order - b.order;
    })
    .map(({ order, ...playlist }) => playlist)
    .slice(0, limit);
}
