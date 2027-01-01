/* Puffin Phase 4 — IndexedDB puffin-library v4 data layer.
 * Creates/upgrades the documented stores (tracks, files, playlists,
 * playHistory, analytics) and stores video progress under the analytics
 * "video-progress" key. When IndexedDB is unavailable (private embeds,
 * minimal test DOMs) operations fall back to an in-memory library on the
 * window so the UI keeps working for the session. */

import {
  LIBRARY_DB_NAME,
  LIBRARY_DB_VERSION,
  LIBRARY_STORES,
  readLibrarySnapshot,
  normalizePlaylist,
  normalizeTrack,
  parseMediaFileName,
  mediaTypeFromFile,
  fileMapFromRecords,
  safeMediaUrl,
  safeImageUrl,
} from './library-data.js';

export const VIDEO_PROGRESS_KEY = 'video-progress';
export const MEMORY_LIBRARY_KEY = '__puffinMemoryLibrary';
export const LIBRARY_CHANGED_EVENT = 'puffin:library-changed';

const ALL_STORES = Object.freeze([...LIBRARY_STORES]);

function emptyMemory() {
  return {
    tracks: [],
    files: [],
    playlists: [],
    playHistory: [],
    analytics: [],
  };
}

function memoryFor(win) {
  if (!win) return emptyMemory();
  if (!win[MEMORY_LIBRARY_KEY] || typeof win[MEMORY_LIBRARY_KEY] !== 'object') {
    try {
      win[MEMORY_LIBRARY_KEY] = emptyMemory();
    } catch (error) {
      return emptyMemory();
    }
  }
  return win[MEMORY_LIBRARY_KEY];
}

function makeId(prefix) {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

function hasIdb(win) {
  return Boolean(win && win.indexedDB && typeof win.indexedDB.open === 'function');
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
  });
}

export function ensureLibrarySchema(db) {
  const names = ALL_STORES;
  names.forEach((name) => {
    if (!db.objectStoreNames.contains(name)) {
      db.createObjectStore(name, { keyPath: 'id' });
    }
  });
  return db;
}

/* Open (and create/upgrade) the puffin-library v4 database. */
export function openLibraryDb(win = globalThis) {
  if (!hasIdb(win)) return Promise.reject(new Error('IndexedDB unavailable'));
  return new Promise((resolve, reject) => {
    let request;
    try {
      request = win.indexedDB.open(LIBRARY_DB_NAME, LIBRARY_DB_VERSION);
    } catch (error) {
      reject(error);
      return;
    }
    request.onupgradeneeded = (event) => {
      const db = request.result || (event && event.target && event.target.result);
      if (db) ensureLibrarySchema(db);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open library'));
    request.onblocked = () => reject(new Error('Library database is blocked'));
  });
}

async function withDb(win, storeNames, mode, callback) {
  const db = await openLibraryDb(win);
  try {
    const names = Array.isArray(storeNames) ? storeNames : [storeNames];
    const available = names.filter((name) => db.objectStoreNames.contains(name));
    if (!available.length) throw new Error('Library stores unavailable');
    return await new Promise((resolve, reject) => {
      let result;
      let transaction;
      try {
        transaction = db.transaction(available, mode);
        const stores = available.map((name) => transaction.objectStore(name));
        const maybe = callback(stores.length === 1 ? stores[0] : stores, transaction);
        if (maybe && typeof maybe.then === 'function') {
          maybe.then((value) => { result = value; }).catch((error) => {
            try { transaction.abort(); } catch (abortError) { /* ignore */ }
            reject(error);
          });
        } else {
          result = maybe;
        }
      } catch (error) {
        reject(error);
        return;
      }
      transaction.oncomplete = () => resolve(result);
      transaction.onerror = () => reject(transaction.error || new Error('Library transaction failed'));
      transaction.onabort = () => reject(transaction.error || new Error('Library transaction aborted'));
    });
  } finally {
    try { db.close(); } catch (error) { /* ignore */ }
  }
}

function idbGetAll(store) {
  return requestResult(store.getAll());
}

function idbPut(store, record) {
  return new Promise((resolve, reject) => {
    const request = store.put(record);
    request.onsuccess = () => resolve(record);
    request.onerror = () => reject(request.error || new Error('Could not save record'));
  });
}

function idbDelete(store, key) {
  return new Promise((resolve, reject) => {
    const request = store.delete(key);
    request.onsuccess = () => resolve(true);
    request.onerror = () => reject(request.error || new Error('Could not delete record'));
  });
}

function idbGet(store, key) {
  return requestResult(store.get(key));
}

function notifyChanged(win) {
  if (!win) return;
  try {
    const doc = win.document;
    if (!doc || typeof doc.dispatchEvent !== 'function') return;
    let event;
    if (typeof win.CustomEvent === 'function') {
      event = new win.CustomEvent(LIBRARY_CHANGED_EVENT, { detail: { at: Date.now() } });
    } else if (typeof doc.createEvent === 'function') {
      event = doc.createEvent('CustomEvent');
      event.initCustomEvent(LIBRARY_CHANGED_EVENT, false, false, { at: Date.now() });
    }
    if (event) doc.dispatchEvent(event);
  } catch (error) {
    /* Notifications are best-effort. */
  }
}

function probeFallback() {
  return Promise.resolve({ duration: 0, artwork: '' });
}

function defaultProbe(win, file, mediaType) {
  const urlApi = win && win.URL;
  const doc = win && win.document;
  if (!urlApi || typeof urlApi.createObjectURL !== 'function') return probeFallback();
  let url;
  try {
    url = urlApi.createObjectURL(file);
  } catch (error) {
    return probeFallback();
  }
  const revoke = () => {
    try {
      if (typeof urlApi.revokeObjectURL === 'function') urlApi.revokeObjectURL(url);
    } catch (error) { /* ignore */ }
  };
  if (!doc || typeof doc.createElement !== 'function') {
    revoke();
    return probeFallback();
  }
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer && typeof win.clearTimeout === 'function') win.clearTimeout(timer);
      revoke();
      resolve(result || { duration: 0, artwork: '' });
    };
    if (typeof win.setTimeout === 'function') {
      timer = win.setTimeout(() => finish({ duration: 0, artwork: '' }), 3500);
    }
    try {
      if (mediaType === 'audio') {
        const AudioCtor = win.Audio || win.HTMLAudioElement;
        if (!AudioCtor) {
          finish({ duration: 0, artwork: '' });
          return;
        }
        const audio = new AudioCtor();
        audio.preload = 'metadata';
        audio.addEventListener('loadedmetadata', () => {
          const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
          finish({ duration, artwork: '' });
        });
        audio.addEventListener('error', () => finish({ duration: 0, artwork: '' }));
        audio.src = url;
        return;
      }
      const video = doc.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      let duration = 0;
      let captured = false;
      const capture = () => {
        if (captured) return;
        captured = true;
        let artwork = '';
        try {
          if (video.videoWidth && video.videoHeight) {
            const canvas = doc.createElement('canvas');
            const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
            canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
            canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
            const context = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
            if (context) {
              context.drawImage(video, 0, 0, canvas.width, canvas.height);
              artwork = canvas.toDataURL('image/jpeg', 0.72);
              if (!/^data:image\//.test(artwork)) artwork = '';
            }
          }
        } catch (error) {
          artwork = '';
        }
        finish({ duration, artwork });
      };
      video.addEventListener('loadedmetadata', () => {
        if (Number.isFinite(video.duration) && video.duration > 0) duration = video.duration;
        try {
          if (Number.isFinite(video.duration) && video.duration > 0.2) video.currentTime = Math.min(0.15, video.duration / 10);
        } catch (error) { /* ignore */ }
      });
      video.addEventListener('loadeddata', capture);
      video.addEventListener('seeked', capture);
      video.addEventListener('error', () => finish({ duration, artwork: '' }));
      video.src = url;
    } catch (error) {
      finish({ duration: 0, artwork: '' });
    }
  });
}

export function createLibraryStore(win = globalThis, options = {}) {
  const probeMedia = typeof options.probeMedia === 'function' ? options.probeMedia : (file, mediaType) => defaultProbe(win, file, mediaType);

  async function snapshot() {
    const base = await readLibrarySnapshot(win);
    if (hasIdb(win)) return base;
    const memory = memoryFor(win);
    return {
      tracks: memory.tracks.map((item) => ({ ...item })),
      files: memory.files.slice(),
      playlists: memory.playlists.map((item) => ({ ...item, trackIds: (item.trackIds || []).slice() })),
      playHistory: memory.playHistory.slice(),
      analytics: memory.analytics.slice(),
    };
  }

  async function put(storeName, record) {
    if (!hasIdb(win)) {
      const memory = memoryFor(win);
      const list = memory[storeName] || (memory[storeName] = []);
      const index = list.findIndex((item) => item && item.id === record.id);
      if (index >= 0) list[index] = record;
      else list.push(record);
      notifyChanged(win);
      return record;
    }
    await withDb(win, storeName, 'readwrite', (store) => idbPut(store, record));
    notifyChanged(win);
    return record;
  }

  async function remove(storeName, id) {
    if (!hasIdb(win)) {
      const memory = memoryFor(win);
      const list = memory[storeName] || (memory[storeName] = []);
      const index = list.findIndex((item) => item && item.id === id);
      if (index >= 0) list.splice(index, 1);
      notifyChanged(win);
      return true;
    }
    await withDb(win, storeName, 'readwrite', (store) => idbDelete(store, id));
    notifyChanged(win);
    return true;
  }

  async function getAll(storeName) {
    if (!hasIdb(win)) return (memoryFor(win)[storeName] || []).slice();
    try {
      return await withDb(win, storeName, 'readonly', (store) => idbGetAll(store));
    } catch (error) {
      return [];
    }
  }

  async function importFiles(fileList) {
    const files = Array.from(fileList || []).filter(Boolean);
    const imported = [];
    let skipped = 0;
    const fileRecords = [];
    const now = Date.now();
    for (let index = 0; index < files.length; index += 1) {
      const file = files[index];
      const name = String(file.name || '').trim();
      const mediaType = mediaTypeFromFile(file);
      if (!name || !mediaType) {
        skipped += 1;
        continue;
      }
      const id = makeId('media');
      const fileId = makeId('file');
      const parsed = parseMediaFileName(name);
      let probe = { duration: 0, artwork: '' };
      try {
        probe = (await probeMedia(file, mediaType)) || probe;
      } catch (error) {
        probe = { duration: 0, artwork: '' };
      }
      const duration = Number(probe.duration);
      const track = {
        id,
        title: parsed.title,
        artist: parsed.artist,
        album: '',
        mediaType,
        kind: mediaType,
        fileId,
        fileName: name,
        mime: String(file.type || ''),
        size: Number(file.size) > 0 ? Number(file.size) : 0,
        duration: Number.isFinite(duration) && duration > 0 && mediaType === 'audio' ? Math.round(duration) : Number.isFinite(duration) && duration > 0 ? duration : 0,
        artwork: safeImageUrl(probe.artwork),
        addedAt: now + index,
        lastPlayedAt: 0,
      };
      const fileRecord = {
        id: fileId,
        trackId: id,
        name,
        type: String(file.type || ''),
        size: Number(file.size) > 0 ? Number(file.size) : 0,
        blob: file,
      };
      if (hasIdb(win)) {
        try {
          await withDb(win, ['tracks', 'files'], 'readwrite', (stores) => {
            const [tracksStore, filesStore] = stores;
            const req1 = tracksStore.put(track);
            const req2 = filesStore.put(fileRecord);
            return Promise.all([requestResult(req1), requestResult(req2)]);
          });
        } catch (error) {
          skipped += 1;
          continue;
        }
      } else {
        const memory = memoryFor(win);
        memory.tracks.push(track);
        memory.files.push(fileRecord);
      }
      imported.push(track);
      fileRecords.push(fileRecord);
    }
    if (imported.length) notifyChanged(win);
    return { tracks: imported, skipped, files: fileRecords };
  }

  async function createPlaylist(name) {
    const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!clean) return null;
    const playlist = {
      id: makeId('playlist'),
      name: clean,
      trackIds: [],
      pinned: false,
      createdAt: Date.now(),
    };
    await put('playlists', playlist);
    return playlist;
  }

  async function updatePlaylist(playlist) {
    if (!playlist || !playlist.id) return null;
    const clean = {
      ...playlist,
      name: String(playlist.name || '').replace(/\s+/g, ' ').trim().slice(0, 160) || 'Untitled playlist',
      trackIds: Array.isArray(playlist.trackIds) ? playlist.trackIds.filter((id) => id !== null && id !== undefined).map(String) : [],
      pinned: Boolean(playlist.pinned),
      createdAt: Number(playlist.createdAt) || Date.now(),
    };
    await put('playlists', clean);
    return clean;
  }

  async function renamePlaylist(id, name) {
    const all = await getAll('playlists');
    const current = all.find((item) => item && String(item.id) === String(id));
    if (!current) return null;
    const clean = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!clean) return null;
    return updatePlaylist({ ...current, name: clean });
  }

  async function deletePlaylist(id) {
    return remove('playlists', id);
  }

  async function setPinned(id, pinned) {
    const all = await getAll('playlists');
    const current = all.find((item) => item && String(item.id) === String(id));
    if (!current) return null;
    return updatePlaylist({ ...current, pinned: Boolean(pinned) });
  }

  async function addToPlaylist(playlistId, trackId) {
    const all = await getAll('playlists');
    const current = all.find((item) => item && String(item.id) === String(playlistId));
    if (!current) return null;
    const trackIds = Array.isArray(current.trackIds) ? current.trackIds.map(String) : [];
    const key = String(trackId);
    if (!trackIds.includes(key)) trackIds.push(key);
    return updatePlaylist({ ...current, trackIds });
  }

  async function removeFromPlaylist(playlistId, trackId) {
    const all = await getAll('playlists');
    const current = all.find((item) => item && String(item.id) === String(playlistId));
    if (!current) return null;
    const key = String(trackId);
    const trackIds = (Array.isArray(current.trackIds) ? current.trackIds.map(String) : []).filter((id) => id !== key);
    return updatePlaylist({ ...current, trackIds });
  }

  async function recordPlay(track) {
    if (!track || !track.id) return null;
    const playedAt = Date.now();
    const history = {
      id: makeId('play'),
      trackId: String(track.id),
      title: String(track.title || 'Untitled'),
      artist: String(track.artist || 'Unknown artist'),
      artwork: safeImageUrl(track.artwork) || '',
      playedAt,
      playCount: 1,
    };
    await put('playHistory', history);
    const tracks = await getAll('tracks');
    const current = tracks.find((item) => item && String(item.id) === String(track.id));
    if (current) {
      await put('tracks', { ...current, lastPlayedAt: playedAt });
    }
    return history;
  }

  async function readVideoProgressMap() {
    if (!hasIdb(win)) {
      const record = (memoryFor(win).analytics || []).find((item) => item && item.id === VIDEO_PROGRESS_KEY);
      return record && record.progress && typeof record.progress === 'object' ? record.progress : {};
    }
    try {
      const record = await withDb(win, 'analytics', 'readonly', (store) => idbGet(store, VIDEO_PROGRESS_KEY));
      return record && record.progress && typeof record.progress === 'object' ? record.progress : {};
    } catch (error) {
      return {};
    }
  }

  async function getVideoProgress() {
    const progress = await readVideoProgressMap();
    const out = {};
    Object.entries(progress).forEach(([trackId, value]) => {
      if (!value || typeof value !== 'object') return;
      const position = Number(value.position);
      const duration = Number(value.duration);
      out[trackId] = {
        position: Number.isFinite(position) && position > 0 ? position : 0,
        duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
        updatedAt: Number(value.updatedAt) || 0,
      };
    });
    return out;
  }

  async function saveVideoProgress(trackId, position, duration) {
    if (!trackId) return null;
    const map = await readVideoProgressMap();
    const next = { ...map };
    const pos = Number(position);
    const dur = Number(duration);
    next[String(trackId)] = {
      position: Number.isFinite(pos) && pos > 0 ? pos : 0,
      duration: Number.isFinite(dur) && dur > 0 ? dur : 0,
      updatedAt: Date.now(),
    };
    await put('analytics', { id: VIDEO_PROGRESS_KEY, progress: next });
    return next[String(trackId)];
  }

  return {
    readSnapshot: snapshot,
    importFiles,
    getAll,
    put,
    remove,
    createPlaylist,
    updatePlaylist,
    renamePlaylist,
    deletePlaylist,
    setPinned,
    addToPlaylist,
    removeFromPlaylist,
    recordPlay,
    getVideoProgress,
    saveVideoProgress,
  };
}

/* Normalise a raw snapshot into display-ready track/playlist lists. */
export function buildLibraryModel(snapshot = {}) {
  const rawTracks = Array.isArray(snapshot.tracks) ? snapshot.tracks : [];
  const tracks = rawTracks
    .map((record, index) => normalizeTrack(record, String(index)))
    .filter(Boolean);
  const playlists = (Array.isArray(snapshot.playlists) ? snapshot.playlists : [])
    .map((record, index) => normalizePlaylist(record, index))
    .filter(Boolean);
  const filesMap = fileMapFromRecords(snapshot.files);
  return {
    tracks,
    audio: tracks.filter((track) => !track.isVideo),
    videos: tracks.filter((track) => track.isVideo),
    playlists,
    history: Array.isArray(snapshot.playHistory) ? snapshot.playHistory : [],
    filesMap,
  };
}
