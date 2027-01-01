/* Puffin Phase 5 — Edit workspace, mask conversion and Smart Fill preview.
 * Keeps tag edits local-first in the IndexedDB puffin-library store, uses
 * MusicBrainz for catalog lookup and the groq-service /api/smart-fill/rank
 * endpoint for AI ranking. Falls back honestly to lexical catalog matching
 * when AI is not configured or unreachable. */

import { normalizeName, normalizeTrack } from './library-data.js';
import { el } from './media-ui.js';

export const TAB_CHANGE_EVENT = 'puffin:tab-changed';
export const LIBRARY_CHANGED_EVENT = 'puffin:library-changed';
export const SMART_FILL_API_BASE = '/api/smart-fill';
export const MUSICBRAINZ_API_BASE = 'https://musicbrainz.org/ws/2/recording';

export const MASK_TOKEN_FIELDS = Object.freeze({
  artist: 'artist',
  title: 'title',
  album: 'album',
  albumartist: 'albumArtist',
  genre: 'genre',
  year: 'year',
  track: 'trackNumber',
});

const TOKEN_PATTERN = /\{(artist|title|album|albumartist|genre|year|track)\}/gi;
const FIELD_LABELS = Object.freeze({
  title: 'Title',
  artist: 'Artist',
  album: 'Album',
  albumArtist: 'Album artist',
  genre: 'Genre',
  year: 'Year',
  trackNumber: 'Track number',
});
const SMART_FILL_FIELDS = Object.freeze(['title', 'artist', 'album', 'albumArtist', 'year']);
const TEXT_CASE_FIELDS = Object.freeze(['title', 'artist', 'album', 'albumArtist', 'genre']);
const SMALL_TITLE_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into',
  'nor', 'of', 'on', 'onto', 'or', 'over', 'per', 'the', 'to', 'up', 'via',
  'vs', 'with', 'yet',
]);

function asText(value, limit = 260) {
  if (value === null || value === undefined) return '';
  return String(value).replace(/\s+/g, ' ').trim().slice(0, limit);
}

function isValidUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(value || ''));
}

function extensionOf(fileName) {
  const match = String(fileName || '').match(/(\.[A-Za-z0-9]{2,5})$/);
  return match ? match[1] : '';
}

function stemOfFileName(fileName) {
  const base = String(fileName || '').split(/[\\/]/).pop() || '';
  return base.replace(/\.[A-Za-z0-9]{2,5}$/, '');
}

function fieldValueForToken(track, token) {
  if (!track || typeof track !== 'object') return '';
  const key = token.toLowerCase();
  let value = '';
  if (key === 'albumartist') {
    value = track.albumArtist ?? track.album_artist ?? track.albumartist ?? '';
  } else if (key === 'track') {
    value = track.trackNumber ?? track.track_number ?? track.track ?? '';
  } else if (key === 'title') {
    value = track.title ?? '';
  } else if (key === 'artist') {
    value = track.artist ?? '';
  } else if (key === 'album') {
    value = track.album ?? '';
  } else if (key === 'genre') {
    value = track.genre ?? '';
  } else if (key === 'year') {
    value = track.year ?? '';
  }
  return asText(value, 200);
}

function sanitizeFilenameStem(value) {
  let stem = String(value || '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  stem = stem.replace(/^[\s\-_.]+/, '').replace(/[\s\-_.]+$/, '');
  if (!stem) stem = 'Untitled';
  return stem.slice(0, 180).trim() || 'Untitled';
}

/* Build a safe filename from a mask such as "{artist} - {title}", preserving
 * the original extension so the stored file stays playable. */
export function filenameFromMask(track, mask = '{artist} - {title}') {
  const template = asText(mask, 180) || '{artist} - {title}';
  const originalName = asText(
    track && (track.fileName ?? track.filename ?? (track.raw && track.raw.fileName)) || '',
    260,
  );
  const extension = extensionOf(originalName);
  const replaced = template.replace(TOKEN_PATTERN, (_match, token) => fieldValueForToken(track, token));
  let stem = sanitizeFilenameStem(replaced);
  if (extension && !stem.toLowerCase().endsWith(extension.toLowerCase())) {
    stem = `${stem}${extension}`;
  }
  return stem;
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/* Parse a filename stem using a mask pattern. Returns an object of tag patches,
 * or null when the mask has no tokens or the filename does not match. */
export function parseFilenameMask(fileName, mask = '{artist} - {title}') {
  const template = asText(mask, 180);
  if (!template) return null;
  const base = stemOfFileName(fileName).trim();
  if (!base) return null;

  const parts = [];
  let lastIndex = 0;
  let match;
  const tokenRegex = new RegExp(TOKEN_PATTERN.source, 'gi');
  while ((match = tokenRegex.exec(template)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ literal: template.slice(lastIndex, match.index) });
    }
    parts.push({ token: match[1].toLowerCase() });
    lastIndex = tokenRegex.lastIndex;
  }
  if (lastIndex < template.length) {
    parts.push({ literal: template.slice(lastIndex) });
  }
  const groups = [];
  let pattern = '^';
  parts.forEach((part) => {
    if (part.token) {
      pattern += '(.+?)';
      groups.push(part.token);
    } else {
      const literal = escapeRegExp(part.literal).replace(/\s+/g, '\\s+');
      pattern += literal;
    }
  });
  pattern += '$';
  if (!groups.length) return null;

  let result;
  try {
    result = new RegExp(pattern, 'i').exec(base);
  } catch (error) {
    return null;
  }
  if (!result) return null;

  const patch = {};
  const valuesByToken = {};
  const fields = {};
  groups.forEach((token, index) => {
    const rawValue = asText(result[index + 1], 200);
    if (token in valuesByToken) return;
    valuesByToken[token] = rawValue;
    const field = MASK_TOKEN_FIELDS[token];
    if (!field || !rawValue) return;
    if (field === 'year') {
      const numeric = Number(rawValue);
      fields[field] = Number.isFinite(numeric) && numeric >= 1000 && numeric <= 2999 ? String(Math.round(numeric)) : rawValue;
    } else if (field === 'trackNumber') {
      const numeric = Number(rawValue);
      fields[field] = Number.isFinite(numeric) && numeric > 0 && numeric <= 999 ? String(Math.round(numeric)) : rawValue;
    } else {
      fields[field] = rawValue;
    }
  });
  MASK_TOKEN_FIELDS_ORDER.forEach((field) => {
    if (Object.prototype.hasOwnProperty.call(fields, field)) patch[field] = fields[field];
  });
  return Object.keys(patch).length ? patch : null;
}

const MASK_TOKEN_FIELDS_ORDER = Object.freeze([
  'title', 'artist', 'album', 'albumArtist', 'genre', 'year', 'trackNumber',
]);

export function applyCase(value, mode) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  if (mode === 'lower') return text.toLowerCase();
  if (mode === 'upper') return text.toUpperCase();
  if (mode !== 'title') return text;
  const wordRegex = /[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F'’]*(?:-[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F'’]*)*/g;
  const matches = text.match(wordRegex) || [];
  const total = matches.length;
  let index = 0;
  return text.toLowerCase().replace(wordRegex, (word) => {
    const position = index;
    index += 1;
    const lower = word.toLowerCase();
    if (position > 0 && position < total - 1 && SMALL_TITLE_WORDS.has(lower)) return lower;
    return lower
      .split('-')
      .map((segment) => (segment ? segment.charAt(0).toUpperCase() + segment.slice(1) : segment))
      .join('-');
  });
}

function escapeLucene(value) {
  return String(value || '').replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
}

export function buildMusicBrainzUrl(track) {
  const title = escapeLucene(track && track.title);
  const artist = escapeLucene(track && track.artist);
  const unknownArtist = !artist || normalizeName(artist) === 'unknown artist';
  const clauses = [];
  if (title) clauses.push(`recording:"${title}"`);
  if (!unknownArtist) clauses.push(`artist:"${artist}"`);
  const query = clauses.length ? clauses.join(' AND ') : `${title} ${artist}`.trim();
  return `${MUSICBRAINZ_API_BASE}?fmt=json&limit=5&query=${encodeURIComponent(query)}`;
}

export function parseMusicBrainzCandidates(payload) {
  const recordings = Array.isArray(payload && payload.recordings) ? payload.recordings : [];
  const seen = new Set();
  const list = [];
  for (const record of recordings) {
    if (!record || typeof record !== 'object') continue;
    const id = String(record.id || '').trim();
    if (!isValidUuid(id) || seen.has(id)) continue;
    const title = asText(record.title, 240);
    if (!title) continue;

    let artist = '';
    if (Array.isArray(record['artist-credit'])) {
      artist = record['artist-credit']
        .map((credit) => {
          if (!credit || typeof credit !== 'object') return '';
          const name = credit.name ?? (credit.artist && credit.artist.name) ?? '';
          const phrase = credit.joinphrase ?? '';
          return `${name}${phrase}`;
        })
        .join('');
    }
    artist = asText(artist, 240);

    let duration = null;
    const lengthMs = Number(record.length);
    if (Number.isFinite(lengthMs) && lengthMs > 0) {
      duration = Math.round(lengthMs / 100) / 10;
    }

    let searchScore = null;
    const score = Number(record.score);
    if (Number.isFinite(score)) {
      searchScore = Math.max(0, Math.min(1, Math.round(score) / 100));
    }

    const release = Array.isArray(record.releases) && record.releases[0] && typeof record.releases[0] === 'object'
      ? record.releases[0]
      : null;
    const releaseTitle = release ? asText(release.title, 200) : '';
    const date = asText(record['first-release-date'] || (release && release.date) || '', 40);
    const yearMatch = date.match(/^\d{4}/);
    const year = yearMatch ? yearMatch[0] : '';

    seen.add(id);
    list.push({
      id,
      title,
      artist,
      duration,
      search_score: searchScore,
      album: releaseTitle,
      year,
    });
    if (list.length >= 8) break;
  }
  return list;
}

function tokensOf(value) {
  const normalized = normalizeName(value);
  return normalized ? normalized.split(' ').filter(Boolean) : [];
}

function tokenSimilarity(a, b) {
  if (!a.length || !b.length) return 0;
  const joinedA = a.join(' ');
  const joinedB = b.join(' ');
  if (joinedA === joinedB) return 1;
  const setA = new Set(a);
  const setB = new Set(b);
  let overlap = 0;
  setA.forEach((token) => {
    if (setB.has(token)) overlap += 1;
  });
  return overlap / Math.max(setA.size, setB.size);
}

/* Honest fallback ranking when Smart Fill AI is unavailable: local lexical
 * comparison only, with no claim of AI confidence. */
export function rankCandidatesLexically(track, candidates) {
  const list = Array.isArray(candidates) ? candidates : [];
  const trackTitle = tokensOf(track && track.title);
  const trackArtist = tokensOf(track && track.artist);
  const hasArtist = trackArtist.length > 0 && trackArtist.join(' ') !== 'unknown artist';
  const trackDuration = Number(track && track.duration);
  const ranked = list.map((candidate) => {
    const titleSim = tokenSimilarity(trackTitle, tokensOf(candidate.title));
    const artistSim = hasArtist ? tokenSimilarity(trackArtist, tokensOf(candidate.artist)) : 0;
    let score = hasArtist ? titleSim * 0.72 + artistSim * 0.28 : titleSim;
    const candidateDuration = Number(candidate.duration);
    if (trackDuration > 0 && candidateDuration > 0) {
      const difference = Math.abs(trackDuration - candidateDuration);
      if (difference <= 3) score += 0.08;
      else if (difference <= 12) score += 0.04;
    }
    score = Math.max(0, Math.min(1, score));
    const rounded = Math.round(score * 1000) / 1000;
    const searchRelevance = Number.isFinite(Number(candidate.search_score))
      ? Math.round(Number(candidate.search_score) * 100)
      : Math.round(rounded * 100);
    return {
      id: candidate.id,
      score: rounded,
      reason: `MusicBrainz catalog match · lexical only (${searchRelevance}% search relevance). Verify before applying.`,
    };
  });
  ranked.sort((left, right) => right.score - left.score);
  return ranked;
}

function candidateForApi(candidate) {
  const payload = {
    id: candidate.id,
    title: asText(candidate.title, 240) || 'Untitled',
    artist: asText(candidate.artist, 240),
  };
  const duration = Number(candidate.duration);
  if (Number.isFinite(duration) && duration > 0 && duration <= 86400) payload.duration = duration;
  const searchScore = Number(candidate.search_score);
  if (Number.isFinite(searchScore)) payload.search_score = Math.max(0, Math.min(1, searchScore));
  return payload;
}

function getFetch(win, options) {
  if (typeof options.fetchImpl === 'function') return options.fetchImpl;
  if (win && typeof win.fetch === 'function') return win.fetch.bind(win);
  if (typeof fetch === 'function') return fetch;
  return null;
}

export function initEdit(doc = document, win = window, options = {}) {
  const panel = doc.getElementById('edit-panel');
  if (!panel) return null;

  const emptyState = doc.getElementById('edit-empty');
  const workspace = doc.getElementById('edit-workspace');
  const selectAll = doc.getElementById('edit-select-all');
  const selectionCount = doc.getElementById('edit-selection-count');
  const smartFillButton = doc.getElementById('edit-smart-fill');
  const batchForm = doc.getElementById('edit-batch-form');
  const batchArtist = doc.getElementById('edit-batch-artist');
  const batchAlbum = doc.getElementById('edit-batch-album');
  const batchAlbumArtist = doc.getElementById('edit-batch-album-artist');
  const batchGenre = doc.getElementById('edit-batch-genre');
  const batchYear = doc.getElementById('edit-batch-year');
  const batchTrackNumber = doc.getElementById('edit-batch-track-number');
  const batchCase = doc.getElementById('edit-batch-case');
  const batchApply = doc.getElementById('edit-batch-apply');
  const maskForm = doc.getElementById('edit-mask-form');
  const maskInput = doc.getElementById('edit-mask-input');
  const maskDirection = doc.getElementById('edit-mask-direction');
  const maskApply = doc.getElementById('edit-mask-apply');
  const trackList = doc.getElementById('edit-track-list');
  const listCount = doc.getElementById('edit-list-count');
  const liveEl = doc.getElementById('edit-live');

  const dialog = doc.getElementById('smart-fill-preview');
  const dialogTitle = doc.getElementById('smart-fill-title');
  const dialogSummary = doc.getElementById('smart-fill-summary');
  const dialogClose = doc.getElementById('smart-fill-close');
  const dialogStatus = doc.getElementById('smart-fill-status');
  const dialogDiff = doc.getElementById('smart-fill-diff');
  const dialogCancel = doc.getElementById('smart-fill-cancel');
  const dialogApply = doc.getElementById('smart-fill-apply');

  if (!workspace || !trackList) return null;

  const store = options.store || null;
  const fetchImpl = getFetch(win, options);
  const apiBase = typeof options.apiBase === 'string'
    ? options.apiBase.replace(/\/+$/, '')
    : (typeof options.smartFillBase === 'string' ? options.smartFillBase.replace(/\/+$/, '') : SMART_FILL_API_BASE);

  const state = {
    models: [],
    selected: new Set(),
    loadToken: 0,
    selfSaves: 0,
    destroyed: false,
    busy: false,
    dialogOpen: false,
    dialogOpener: null,
    smartFill: null,
    lastAnnouncement: '',
  };

  if (panel.hasAttribute('aria-busy')) panel.setAttribute('aria-busy', 'false');

  function announce(message) {
    if (!liveEl) return;
    state.lastAnnouncement = message;
    liveEl.textContent = '';
    if (typeof win.setTimeout === 'function') {
      win.setTimeout(() => {
        if (!state.destroyed) liveEl.textContent = message;
      }, 0);
    } else {
      liveEl.textContent = message;
    }
  }

  function modelFromRaw(raw, index) {
    if (!raw || typeof raw !== 'object') return null;
    const normalized = normalizeTrack(raw, `track-${index}`);
    if (!normalized) return null;
    const id = asText(raw.id ?? raw.trackId ?? raw.uuid ?? normalized.id ?? `track-${index}`, 160);
    const rawWithId = raw.id ? raw : { ...raw, id };
    const model = {
      id,
      raw: rawWithId,
      title: asText(raw.title ?? raw.name ?? normalized.title, 200) || normalized.title,
      artist: asText(raw.artist ?? raw.albumArtist ?? normalized.artist, 200),
      album: asText(raw.album ?? normalized.album, 200),
      albumArtist: asText(raw.albumArtist ?? raw.album_artist ?? raw.albumartist ?? '', 200),
      genre: asText(raw.genre ?? raw.genreName ?? '', 120),
      year: asText(raw.year ?? raw.releaseYear ?? '', 20),
      trackNumber: asText(raw.trackNumber ?? raw.track_number ?? raw.track ?? '', 20),
      fileName: asText(raw.fileName ?? raw.filename ?? normalized.fileName ?? '', 260),
      duration: normalized.duration,
      mediaType: normalized.mediaType,
    };
    return model;
  }

  function applyPatchToModel(model, patch) {
    Object.keys(patch || {}).forEach((key) => {
      if (key in model || key === 'fileName') {
        if (key === 'trackNumber' || key === 'albumArtist') {
          model[key] = asText(patch[key], 200);
        } else if (key === 'year') {
          model[key] = asText(patch[key], 20);
        } else {
          model[key] = asText(patch[key], key === 'fileName' ? 260 : 200);
        }
      }
    });
  }

  async function persistTrack(model, patch) {
    const now = Date.now();
    const merged = { ...model.raw, id: model.id, ...patch, updatedAt: now };
    state.selfSaves += 1;
    try {
      if (store && typeof store.put === 'function') {
        await store.put('tracks', merged);
      }
    } finally {
      state.selfSaves = Math.max(0, state.selfSaves - 1);
    }
    model.raw = merged;
    applyPatchToModel(model, patch);
    return merged;
  }

  async function renameStoredFile(model, fileName) {
    if (!store || typeof store.getAll !== 'function' || typeof store.put !== 'function') return;
    let files = [];
    try {
      files = await store.getAll('files');
    } catch (error) {
      files = [];
    }
    if (!Array.isArray(files)) return;
    const rawFileId = model.raw && (model.raw.fileId ?? model.raw.file_id);
    const targets = files.filter((record) => {
      if (!record || typeof record !== 'object') return false;
      if (String(record.trackId ?? '') === model.id) return true;
      return Boolean(rawFileId) && String(record.id ?? '') === String(rawFileId);
    });
    for (const record of targets) {
      if (record.name === fileName) continue;
      state.selfSaves += 1;
      try {
        await store.put('files', { ...record, name: fileName });
      } finally {
        state.selfSaves = Math.max(0, state.selfSaves - 1);
      }
    }
  }

  function rowStatusFor(model) {
    const source = model.raw && model.raw.metadataSource;
    const confidence = Number(model.raw && model.raw.enrichmentConfidence);
    if (source === 'smart-fill') {
      if (Number.isFinite(confidence) && confidence > 0) {
        return { text: `AI match · ${Math.round(confidence * 100)}%`, tone: 'ai' };
      }
      return { text: 'Smart Fill applied', tone: 'ai' };
    }
    if (source === 'filename-mask') return { text: 'Converted', tone: 'saved' };
    if (source === 'mask') return { text: 'Converted', tone: 'saved' };
    if (model.raw && model.raw.updatedAt) return { text: 'Saved', tone: 'saved' };
    return { text: 'Ready', tone: 'idle' };
  }

  function setRowStatus(row, text, tone = '') {
    const status = row.querySelector('.edit-row-status');
    if (!status) return;
    status.textContent = text;
    status.classList.toggle('visually-hidden', tone === 'idle');
    if (tone) status.dataset.tone = tone;
    else delete status.dataset.tone;
  }

  function selectedModels() {
    return state.models.filter((model) => state.selected.has(model.id));
  }

  function pruneSelection() {
    const valid = new Set(state.models.map((model) => model.id));
    Array.from(state.selected).forEach((id) => {
      if (!valid.has(id)) state.selected.delete(id);
    });
  }

  function syncSelectionUi() {
    const total = state.models.length;
    const count = selectedModels().length;
    if (selectionCount) selectionCount.textContent = `${count} selected`;
    if (selectAll) {
      selectAll.checked = total > 0 && count === total;
      selectAll.indeterminate = count > 0 && count < total;
      selectAll.disabled = total === 0 || state.busy;
    }
    if (smartFillButton) smartFillButton.disabled = count === 0 || state.busy;
    if (batchApply) batchApply.disabled = count === 0 || state.busy;
    if (maskApply) maskApply.disabled = count === 0 || state.busy;
    Array.from(trackList.querySelectorAll('.edit-track-row')).forEach((row) => {
      const checkbox = row.querySelector('input[data-row-select]');
      if (checkbox) checkbox.checked = state.selected.has(row.dataset.trackId);
    });
  }

  function createRow(model, index) {
    const row = el(doc, 'li', 'edit-track-row');
    row.dataset.trackId = model.id;
    const status = rowStatusFor(model);
    if (status.tone && status.tone !== 'idle') row.dataset.status = status.tone;

    const selectLabel = el(doc, 'label', 'edit-row-check');
    const checkbox = doc.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = `edit-select-${index}`;
    checkbox.dataset.rowSelect = 'true';
    checkbox.checked = state.selected.has(model.id);
    checkbox.setAttribute('aria-label', `Select ${model.title || 'track'}`);
    selectLabel.appendChild(checkbox);
    row.appendChild(selectLabel);

    const fields = [
      { key: 'title', max: 200 },
      { key: 'artist', max: 200 },
      { key: 'album', max: 200 },
    ];
    fields.forEach(({ key, max }) => {
      const wrap = el(doc, 'div', `edit-row-field edit-row-field-${key}`);
      const label = el(doc, 'label', 'visually-hidden', FIELD_LABELS[key]);
      const inputId = `edit-${index}-${key}`;
      label.setAttribute('for', inputId);
      const caption = el(doc, 'span', 'edit-field-caption type-caption', FIELD_LABELS[key]);
      caption.setAttribute('aria-hidden', 'true');
      const input = doc.createElement('input');
      input.type = 'text';
      input.id = inputId;
      input.className = 'text-input edit-row-input';
      input.value = model[key] || '';
      input.maxLength = max;
      input.autocomplete = 'off';
      input.dataset.rowField = key;
      input.setAttribute('aria-label', `${FIELD_LABELS[key]} for ${model.title || 'track'}`);
      wrap.append(caption, label, input);
      if (key === 'title') {
        const meta = el(doc, 'span', 'edit-row-file type-caption tabular');
        const fileName = model.fileName || 'No filename';
        const duration = Number.isFinite(model.duration) && model.duration > 0
          ? `${Math.floor(model.duration / 60)}:${String(Math.floor(model.duration % 60)).padStart(2, '0')}`
          : '';
        meta.textContent = duration ? `${fileName} · ${duration}` : fileName;
        meta.title = model.fileName || '';
        wrap.appendChild(meta);
      }
      row.appendChild(wrap);
    });

    const statusEl = el(doc, 'p', `edit-row-status type-caption${status.tone === 'idle' ? ' visually-hidden' : ''}`, status.text);
    if (status.tone) statusEl.dataset.tone = status.tone;
    row.appendChild(statusEl);

    const actions = el(doc, 'div', 'edit-row-actions');
    const save = doc.createElement('button');
    save.type = 'button';
    save.className = 'secondary-button edit-row-save';
    save.textContent = 'Save';
    save.disabled = true;
    save.setAttribute('aria-label', `Save changes to ${model.title || 'track'}`);
    save.dataset.rowSave = 'true';
    actions.appendChild(save);
    row.appendChild(actions);
    return row;
  }

  function renderRows() {
    trackList.textContent = '';
    const fragment = doc.createDocumentFragment();
    state.models.forEach((model, index) => fragment.appendChild(createRow(model, index)));
    trackList.appendChild(fragment);
    if (listCount) {
      const count = state.models.length;
      listCount.textContent = `${count} ${count === 1 ? 'track' : 'tracks'}`;
    }
  }

  function syncVisibility() {
    const hasTracks = state.models.length > 0;
    panel.dataset.composition = hasTracks ? 'tool' : 'empty';
    if (emptyState) emptyState.hidden = hasTracks;
    if (workspace) workspace.hidden = !hasTracks;
    if (selectAll) selectAll.disabled = !hasTracks || state.busy;
  }

  function renderAll() {
    syncVisibility();
    if (state.models.length) renderRows();
    else trackList.textContent = '';
    syncSelectionUi();
  }

  async function loadTracks() {
    const token = state.loadToken + 1;
    state.loadToken = token;
    let snapshot = { tracks: [], files: [] };
    try {
      if (store && typeof store.readSnapshot === 'function') snapshot = await store.readSnapshot();
    } catch (error) {
      snapshot = { tracks: [], files: [] };
    }
    if (state.destroyed || token !== state.loadToken) return;
    const rawTracks = Array.isArray(snapshot && snapshot.tracks) ? snapshot.tracks : [];
    state.models = rawTracks
      .map((raw, index) => modelFromRaw(raw, index))
      .filter(Boolean);
    pruneSelection();
    renderAll();
  }

  function modelForId(id) {
    return state.models.find((model) => model.id === String(id)) || null;
  }

  function validateRowInputs(row) {
    const titleInput = row.querySelector('[data-row-field="title"]');
    const artistInput = row.querySelector('[data-row-field="artist"]');
    const albumInput = row.querySelector('[data-row-field="album"]');
    const patch = {
      title: asText(titleInput ? titleInput.value : '', 200),
      artist: asText(artistInput ? artistInput.value : '', 200),
      album: asText(albumInput ? albumInput.value : '', 200),
    };
    if (!patch.title) {
      return { error: 'Title cannot be blank.', focus: titleInput };
    }
    return { patch };
  }

  async function saveRow(row, { quiet = false } = {}) {
    const model = modelForId(row.dataset.trackId);
    if (!model) return false;
    const validation = validateRowInputs(row);
    if (validation.error) {
      setRowStatus(row, validation.error, 'error');
      if (!quiet) announce(validation.error);
      if (validation.focus && typeof validation.focus.focus === 'function') validation.focus.focus();
      return false;
    }
    const patch = { ...validation.patch };
    const changed = Object.keys(patch).some((key) => patch[key] !== model[key]);
    const saveButton = row.querySelector('[data-row-save]');
    if (saveButton) saveButton.disabled = true;
    setRowStatus(row, 'Saving…', 'pending');
    try {
      if (changed) {
        await persistTrack(model, { ...patch, metadataSource: 'manual' });
      }
      row.dataset.dirty = 'false';
      row.dataset.status = 'saved';
      if (changed) await renameStoredFile(model, model.fileName);
      if (saveButton) saveButton.disabled = true;
      if (changed) setRowStatus(row, 'Saved', 'saved');
      else setRowStatus(row, 'No changes', '');
      if (!quiet) announce(changed ? `Saved ${model.title}` : `No changes to ${model.title}`);
      return true;
    } catch (error) {
      row.dataset.status = 'error';
      setRowStatus(row, 'Could not save', 'error');
      if (saveButton) saveButton.disabled = false;
      if (!quiet) announce(`Could not save ${model.title}. Try again.`);
      return false;
    }
  }

  function readBatchPatch() {
    const patch = {};
    const fields = [
      ['artist', batchArtist],
      ['album', batchAlbum],
      ['albumArtist', batchAlbumArtist],
      ['genre', batchGenre],
      ['year', batchYear],
      ['trackNumber', batchTrackNumber],
    ];
    for (const [field, input] of fields) {
      if (!input) continue;
      const value = asText(input.value, 200);
      if (!value) continue;
      if (field === 'year') {
        const number = Number(value);
        if (!Number.isInteger(number) || number < 1000 || number > 2999) {
          return { error: 'Enter a four-digit year between 1000 and 2999, or leave it blank.' };
        }
        patch.year = String(number);
      } else if (field === 'trackNumber') {
        const number = Number(value);
        if (!Number.isInteger(number) || number < 1 || number > 999) {
          return { error: 'Track number must be a whole number from 1 to 999.' };
        }
        patch.trackNumber = String(number);
      } else {
        patch[field] = value;
      }
    }
    const caseMode = batchCase ? batchCase.value : 'keep';
    if (!['keep', 'title', 'lower', 'upper'].includes(caseMode)) {
      return { error: 'Choose a valid capitalization option.' };
    }
    if (!Object.keys(patch).length && caseMode === 'keep') {
      return { error: 'Fill in at least one field or choose a capitalization option.' };
    }
    return { patch, caseMode };
  }

  async function applyBatch() {
    if (state.busy) return 0;
    const models = selectedModels();
    if (!models.length) {
      announce('Select at least one track first.');
      return 0;
    }
    const parsed = readBatchPatch();
    if (parsed.error) {
      announce(parsed.error);
      return 0;
    }
    state.busy = true;
    syncSelectionUi();
    let updated = 0;
    try {
      for (const model of models) {
        const patch = { ...parsed.patch };
        if (parsed.caseMode !== 'keep') {
          TEXT_CASE_FIELDS.forEach((field) => {
            const baseValue = Object.prototype.hasOwnProperty.call(patch, field) ? patch[field] : model[field];
            if (asText(baseValue)) patch[field] = applyCase(baseValue, parsed.caseMode);
          });
        }
        const changed = Object.keys(patch).some((key) => asText(patch[key]) !== asText(model[key]));
        if (!changed) continue;
        await persistTrack(model, { ...patch, metadataSource: 'batch' });
        updated += 1;
      }
    } catch (error) {
      announce('Some metadata could not be saved. Check storage and try again.');
      state.busy = false;
      syncSelectionUi();
      return updated;
    }
    state.busy = false;
    if (batchForm) batchForm.reset();
    if (batchCase) batchCase.value = 'keep';
    await loadTracks();
    if (updated > 0) {
      announce(`Updated metadata on ${updated} ${updated === 1 ? 'track' : 'tracks'}`);
    } else {
      announce('No metadata changed on the selected tracks');
    }
    return updated;
  }

  async function convertMask() {
    if (state.busy) return 0;
    const models = selectedModels();
    if (!models.length) {
      announce('Select at least one track first.');
      return 0;
    }
    const mask = asText(maskInput ? maskInput.value : '', 180) || '{artist} - {title}';
    if (!/\{(artist|title|album|albumartist|genre|year|track)\}/i.test(mask)) {
      announce('Add at least one token such as {artist} or {title} to the mask.');
      if (maskInput && typeof maskInput.focus === 'function') maskInput.focus();
      return 0;
    }
    const direction = maskDirection ? maskDirection.value : 'tags-to-filename';
    state.busy = true;
    syncSelectionUi();
    let updated = 0;
    let unmatched = 0;
    try {
      for (const model of models) {
        if (direction === 'filename-to-tags') {
          if (!model.fileName) {
            unmatched += 1;
            continue;
          }
          const patch = parseFilenameMask(model.fileName, mask);
          if (!patch) {
            unmatched += 1;
            continue;
          }
          const changed = Object.keys(patch).some((key) => asText(patch[key]) !== asText(model[key]));
          if (!changed) continue;
          await persistTrack(model, { ...patch, metadataSource: 'filename-mask' });
          updated += 1;
        } else {
          const nextName = filenameFromMask(model, mask);
          if (!nextName || nextName === model.fileName) continue;
          await persistTrack(model, { fileName: nextName, metadataSource: 'mask' });
          await renameStoredFile(model, nextName);
          updated += 1;
        }
      }
    } catch (error) {
      announce('The conversion could not be saved. Check storage and try again.');
      state.busy = false;
      syncSelectionUi();
      return updated;
    }
    state.busy = false;
    await loadTracks();
    if (updated > 0) {
      const verb = direction === 'filename-to-tags' ? 'Updated tags on' : 'Renamed';
      announce(`${verb} ${updated} ${updated === 1 ? 'track' : 'tracks'}`);
      if (unmatched > 0) {
        announce(`${verb} ${updated} ${updated === 1 ? 'track' : 'tracks'}; ${unmatched} did not match the mask`);
      }
    } else if (unmatched > 0) {
      announce('Filenames did not match the mask. Check the token order and separators.');
    } else {
      announce(direction === 'filename-to-tags' ? 'No tags changed' : 'Filenames already match the mask');
    }
    return updated;
  }

  // ---- Smart Fill preview dialog --------------------------------------------
  function dialogFocusables() {
    if (!dialog) return [];
    return Array.from(dialog.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )).filter((node) => {
      if (node.hidden || node.closest('[hidden]')) return false;
      if (node.getAttribute('aria-hidden') === 'true') return false;
      if (node.hasAttribute('disabled')) return false;
      return true;
    });
  }

  function setAppInert(inert) {
    const appShell = doc.querySelector('.app-shell');
    if (!appShell) return;
    if (inert) {
      appShell.setAttribute('inert', '');
      appShell.setAttribute('aria-hidden', 'true');
    } else {
      appShell.removeAttribute('inert');
      appShell.removeAttribute('aria-hidden');
    }
  }

  function setDialogStatus(message, tone = '') {
    if (!dialogStatus) return;
    dialogStatus.hidden = !message;
    dialogStatus.textContent = message || '';
    if (tone) dialogStatus.dataset.tone = tone;
    else delete dialogStatus.dataset.tone;
  }

  async function fetchWithTimeout(url, init = {}, timeoutMs = 12000) {
    if (!fetchImpl) throw new Error('Network requests are unavailable in this browser.');
    const controller = win && typeof win.AbortController === 'function' ? new win.AbortController() : null;
    let timer = null;
    if (controller && typeof win.setTimeout === 'function') {
      timer = win.setTimeout(() => {
        try { controller.abort(); } catch (error) { /* ignore */ }
      }, timeoutMs);
    }
    const requestInit = { ...init, signal: controller ? controller.signal : undefined };
    try {
      return await fetchImpl(url, requestInit);
    } finally {
      if (timer && typeof win.clearTimeout === 'function') win.clearTimeout(timer);
    }
  }

  async function readJson(response) {
    if (!response || typeof response.json !== 'function') return null;
    try {
      return await response.json();
    } catch (error) {
      return null;
    }
  }

  async function lookupMusicBrainz(model) {
    try {
      const response = await fetchWithTimeout(buildMusicBrainzUrl(model));
      if (!response || !response.ok) return { candidates: [], lookupError: true };
      const payload = await readJson(response);
      return { candidates: parseMusicBrainzCandidates(payload), lookupError: false };
    } catch (error) {
      return { candidates: [], lookupError: true };
    }
  }

  async function rankWithSmartFill(model, candidates) {
    if (!candidates.length) return { mode: 'none', ranked: [], bestId: null, aiUnavailable: false };
    const trackTitle = asText(model.title, 240) || 'Untitled';
    const payload = {
      title: trackTitle,
      artist: asText(model.artist, 240),
      candidates: candidates.slice(0, 8).map(candidateForApi),
    };
    const duration = Number(model.duration);
    if (Number.isFinite(duration) && duration > 0 && duration <= 86400) payload.duration = duration;

    let ranking = null;
    let aiUnavailable = false;
    try {
      const response = await fetchWithTimeout(`${apiBase}/rank`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }, 14000);
      if (response && response.ok) {
        const data = await readJson(response);
        if (data && Array.isArray(data.ranked_candidates)) {
          ranking = data;
        } else {
          aiUnavailable = true;
        }
      } else {
        aiUnavailable = true;
      }
    } catch (error) {
      aiUnavailable = true;
    }

    const candidateIds = new Set(candidates.map((candidate) => candidate.id));
    if (ranking) {
      const seen = new Set();
      const ranked = [];
      ranking.ranked_candidates.forEach((entry) => {
        if (!entry || !candidateIds.has(entry.id) || seen.has(entry.id)) return;
        seen.add(entry.id);
        const scoreNumber = Number(entry.score);
        ranked.push({
          id: entry.id,
          score: Number.isFinite(scoreNumber) ? Math.max(0, Math.min(1, scoreNumber)) : 0,
          reason: asText(entry.reason, 240),
        });
      });
      const bestId = ranking.best_match_id && candidateIds.has(ranking.best_match_id)
        ? String(ranking.best_match_id)
        : null;
      return { mode: 'ai', ranked, bestId, aiUnavailable: false };
    }

    const ranked = rankCandidatesLexically(model, candidates);
    const bestId = ranked.length && ranked[0].score >= 0.62 ? ranked[0].id : null;
    return { mode: 'catalog', ranked, bestId, aiUnavailable };
  }

  function buildSmartFillItem(model, candidates, ranking, lookupError) {
    const rankedIds = new Set(ranking.ranked.map((entry) => entry.id));
    const orderedCandidates = [];
    ranking.ranked.forEach((entry) => {
      const candidate = candidates.find((item) => item.id === entry.id);
      if (candidate) orderedCandidates.push(candidate);
    });
    candidates.forEach((candidate) => {
      if (!rankedIds.has(candidate.id)) orderedCandidates.push(candidate);
    });

    const rankById = new Map();
    ranking.ranked.forEach((entry, index) => {
      rankById.set(entry.id, { ...entry, order: index });
    });
    const bestEntry = ranking.bestId ? rankById.get(ranking.bestId) : null;

    let cue = 'No confident match';
    let cueTone = 'none';
    let cueScore = null;
    let reason = '';
    if (lookupError) {
      cue = 'Lookup failed';
      cueTone = 'error';
      reason = 'MusicBrainz could not be reached. Try Smart Fill again when you are online.';
    } else if (!candidates.length) {
      cue = 'No confident match';
      cueTone = 'none';
      reason = 'No MusicBrainz catalog recordings matched this title and artist.';
    } else if (ranking.mode === 'ai' && ranking.bestId && bestEntry) {
      cueScore = bestEntry.score;
      cue = `AI match · ${Math.round(bestEntry.score * 100)}%`;
      cueTone = 'ai';
      reason = bestEntry.reason || 'Smart Fill AI ranked this catalog recording as the best match.';
    } else if (ranking.mode === 'catalog' && ranking.bestId && bestEntry) {
      cueScore = bestEntry.score;
      cue = 'Catalog match · lexical only';
      cueTone = 'catalog';
      reason = `${bestEntry.reason}${ranking.aiUnavailable ? ' Smart Fill AI is not configured or unavailable.' : ''}`;
    } else if (ranking.mode === 'ai') {
      cue = 'No confident match';
      cueTone = 'none';
      reason = 'Smart Fill AI did not find a convincing catalog match. Choose an alternative only after checking it.';
    } else {
      cue = 'No confident match';
      cueTone = 'none';
      reason = `${ranking.ranked.length ? ranking.ranked[0].reason : 'Catalog results were not convincing.'}`;
    }

    return {
      id: model.id,
      title: model.title,
      artist: model.artist,
      album: model.album,
      albumArtist: model.albumArtist,
      year: model.year,
      source: model.raw && model.raw.metadataSource ? String(model.raw.metadataSource) : '',
      candidates: orderedCandidates,
      ranked: ranking.ranked,
      rankById,
      bestId: ranking.bestId,
      aiUsed: ranking.mode === 'ai',
      lookupError,
      cue,
      cueTone,
      cueScore,
      reason,
      selectedId: ranking.bestId || '',
    };
  }

  function candidatePatch(item, candidate) {
    if (!candidate) return {};
    const patch = {};
    if (candidate.title && candidate.title !== item.title) patch.title = candidate.title;
    if (candidate.artist && candidate.artist !== item.artist) patch.artist = candidate.artist;
    if (candidate.album && candidate.album !== item.album) patch.album = candidate.album;
    if (candidate.artist && candidate.artist !== item.albumArtist) patch.albumArtist = candidate.artist;
    if (candidate.year && String(candidate.year) !== String(item.year)) patch.year = String(candidate.year);
    return patch;
  }

  function diffValues(item, candidate) {
    const current = {
      title: item.title || '—',
      artist: item.artist || '—',
      album: item.album || '—',
      albumArtist: item.albumArtist || '—',
      year: item.year || '—',
    };
    if (!candidate) return { current, after: { ...current }, changed: {} };
    const after = {
      title: candidate.title || current.title,
      artist: candidate.artist || current.artist,
      album: candidate.album || current.album,
      albumArtist: candidate.artist || current.albumArtist,
      year: candidate.year ? String(candidate.year) : current.year,
    };
    const changed = {};
    SMART_FILL_FIELDS.forEach((field) => {
      changed[field] = after[field] !== current[field];
    });
    return { current, after, changed };
  }

  function renderDiffTable(item, candidate) {
    const { current, after, changed } = diffValues(item, candidate);
    const table = el(doc, 'table', 'smart-fill-diff-table');
    const caption = el(doc, 'caption', 'visually-hidden', `Original and proposed tags for ${item.title || 'track'}`);
    const head = doc.createElement('thead');
    const headRow = doc.createElement('tr');
    ['Field', 'Original', 'Proposed'].forEach((label) => {
      const th = doc.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      headRow.appendChild(th);
    });
    head.appendChild(headRow);
    const body = doc.createElement('tbody');
    const changedFields = SMART_FILL_FIELDS.filter((field) => changed[field]);
    const unchangedFields = SMART_FILL_FIELDS.filter((field) => !changed[field]);
    changedFields.concat(unchangedFields).forEach((field) => {
      const tr = doc.createElement('tr');
      tr.className = `smart-fill-diff-row${changed[field] ? ' is-changed' : ''}`;
      const fieldTh = doc.createElement('th');
      fieldTh.scope = 'row';
      fieldTh.textContent = FIELD_LABELS[field];
      const beforeTd = el(doc, 'td', 'smart-fill-before', current[field]);
      beforeTd.dataset.label = 'Original';
      const afterTd = el(doc, 'td', `smart-fill-after${changed[field] ? ' is-changed' : ''}`, after[field]);
      afterTd.dataset.label = 'Proposed';
      tr.append(fieldTh, beforeTd, afterTd);
      body.appendChild(tr);
    });
    table.append(caption, head, body);
    return table;
  }

  function itemCueScore(item) {
    if (item.selectedId && item.rankById && item.rankById.has(item.selectedId)) {
      return item.rankById.get(item.selectedId).score;
    }
    return null;
  }

  function updateSmartFillApplyState() {
    if (!dialogApply) return;
    const sheet = state.smartFill;
    if (!sheet || sheet.loading || sheet.applying) {
      dialogApply.disabled = true;
      return;
    }
    const hasChange = sheet.items.some((item) => {
      if (!item.selectedId) return false;
      const candidate = item.candidates.find((entry) => entry.id === item.selectedId);
      return Object.keys(candidatePatch(item, candidate)).length > 0;
    });
    dialogApply.disabled = !hasChange;
  }

  function selectSmartFillCandidate(item, selectedId) {
    item.selectedId = selectedId || '';
    if (!dialogDiff) return;
    Array.from(dialogDiff.querySelectorAll('.smart-fill-item')).forEach((node) => {
      if (node.dataset.trackId !== item.id) return;
      const candidate = item.candidates.find((entry) => entry.id === item.selectedId) || null;
      const diffHost = node.querySelector('.smart-fill-diff-host');
      if (diffHost) {
        diffHost.textContent = '';
        diffHost.appendChild(renderDiffTable(item, candidate));
      }
      const reasonEl = node.querySelector('.smart-fill-reason');
      if (reasonEl) {
        const entry = item.selectedId ? item.rankById.get(item.selectedId) : null;
        reasonEl.textContent = entry && entry.reason
          ? entry.reason
          : (item.selectedId ? 'Catalog recording selected manually. Verify the tags before applying.' : item.reason);
      }
      Array.from(node.querySelectorAll('input[type="radio"]')).forEach((radio) => {
        radio.checked = radio.value === item.selectedId;
      });
    });
    updateSmartFillApplyState();
  }

  function renderSmartFillDialog() {
    if (!dialogDiff) return;
    dialogDiff.textContent = '';
    const sheet = state.smartFill;
    if (!sheet) return;
    if (!sheet.items.length) {
      const empty = el(doc, 'p', 'smart-fill-empty type-secondary', 'No matches were found for the selected tracks.');
      dialogDiff.appendChild(empty);
      return;
    }
    sheet.items.forEach((item, itemIndex) => {
      const article = el(doc, 'article', 'smart-fill-item');
      article.dataset.trackId = item.id;

      const header = el(doc, 'header', 'smart-fill-item-head');
      const heading = el(doc, 'div', 'smart-fill-item-heading');
      heading.appendChild(el(doc, 'h3', 'smart-fill-item-title', item.title || 'Untitled'));
      const currentMeta = [item.artist, item.album].filter(Boolean).join(' · ') || 'No artist or album yet';
      heading.appendChild(el(doc, 'p', 'smart-fill-item-meta type-secondary', currentMeta));
      header.appendChild(heading);
      const cue = el(doc, 'span', 'smart-fill-confidence type-caption', item.cue);
      cue.dataset.tone = item.cueTone;
      header.appendChild(cue);
      article.appendChild(header);

      const reason = el(doc, 'p', 'smart-fill-reason type-secondary', item.reason);
      article.appendChild(reason);

      if (item.candidates.length) {
        const fieldset = doc.createElement('fieldset');
        fieldset.className = 'smart-fill-options';
        const legend = el(doc, 'legend', 'visually-hidden', `Matching recordings for ${item.title || 'track'}`);
        fieldset.appendChild(legend);

        const keepLabel = el(doc, 'label', 'smart-fill-option');
        const keepInput = doc.createElement('input');
        keepInput.type = 'radio';
        keepInput.name = `smart-fill-choice-${itemIndex}`;
        keepInput.value = '';
        keepInput.checked = !item.selectedId;
        const keepMain = el(doc, 'span', 'smart-fill-option-main');
        keepMain.appendChild(el(doc, 'strong', 'smart-fill-option-title', 'Keep current tags'));
        keepMain.appendChild(el(doc, 'span', 'smart-fill-option-meta type-caption', 'No changes for this track'));
        keepLabel.append(keepInput, keepMain);
        fieldset.appendChild(keepLabel);

        item.candidates.forEach((candidate) => {
          const label = el(doc, 'label', 'smart-fill-option');
          const radio = doc.createElement('input');
          radio.type = 'radio';
          radio.name = `smart-fill-choice-${itemIndex}`;
          radio.value = candidate.id;
          radio.checked = item.selectedId === candidate.id;
          const main = el(doc, 'span', 'smart-fill-option-main');
          main.appendChild(el(doc, 'strong', 'smart-fill-option-title', candidate.title));
          const metaParts = [candidate.artist, candidate.album, candidate.year].filter(Boolean);
          if (candidate.duration) {
            const seconds = Math.round(Number(candidate.duration));
            metaParts.push(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
          }
          main.appendChild(el(doc, 'span', 'smart-fill-option-meta type-caption tabular', metaParts.join(' · ') || 'MusicBrainz catalog'));
          label.append(radio, main);
          const entry = item.rankById.get(candidate.id);
          const scoreWrap = el(doc, 'span', 'smart-fill-option-score type-caption tabular');
          if (item.bestId === candidate.id) {
            scoreWrap.appendChild(el(doc, 'span', 'smart-fill-best-mark', 'Best match'));
          }
          if (entry && Number.isFinite(entry.score)) {
            scoreWrap.appendChild(el(doc, 'span', 'smart-fill-score', `${Math.round(entry.score * 100)}%`));
          }
          label.appendChild(scoreWrap);
          fieldset.appendChild(label);
        });
        article.appendChild(fieldset);
      }

      const diffHost = el(doc, 'div', 'smart-fill-diff-host');
      const selectedCandidate = item.candidates.find((entry) => entry.id === item.selectedId) || null;
      diffHost.appendChild(renderDiffTable(item, selectedCandidate));
      article.appendChild(diffHost);
      dialogDiff.appendChild(article);
    });
  }

  async function loadSmartFill(models, token) {
    const results = [];
    for (const model of models) {
      if (state.destroyed || !state.dialogOpen || !state.smartFill || state.smartFill.token !== token) return;
      const lookup = await lookupMusicBrainz(model);
      if (state.destroyed || !state.dialogOpen || !state.smartFill || state.smartFill.token !== token) return;
      const ranking = await rankWithSmartFill(model, lookup.candidates);
      if (state.destroyed || !state.dialogOpen || !state.smartFill || state.smartFill.token !== token) return;
      results.push(buildSmartFillItem(model, lookup.candidates, ranking, lookup.lookupError));
    }
    if (state.destroyed || !state.dialogOpen || !state.smartFill || state.smartFill.token !== token) return;
    state.smartFill.loading = false;
    state.smartFill.items = results;
    if (dialogSummary) {
      const count = results.length;
      dialogSummary.textContent = `Review ${count} selected ${count === 1 ? 'track' : 'tracks'} before saving.`;
    }
    setDialogStatus('');
    renderSmartFillDialog();
    updateSmartFillApplyState();
    const matched = results.filter((item) => item.bestId).length;
    announce(`Smart Fill found ${matched} confident ${matched === 1 ? 'match' : 'matches'} for ${results.length} ${results.length === 1 ? 'track' : 'tracks'}`);
  }

  function openSmartFill() {
    if (!dialog || state.busy) return;
    const models = selectedModels();
    if (!models.length) {
      announce('Select at least one track to Smart Fill.');
      return;
    }
    state.dialogOpener = smartFillButton && typeof smartFillButton.focus === 'function'
      ? smartFillButton
      : doc.activeElement;
    const token = (state.smartFill ? state.smartFill.token : 0) + 1;
    state.dialogOpen = true;
    state.smartFill = {
      token,
      loading: true,
      applying: false,
      items: [],
    };

    if (dialogTitle) dialogTitle.textContent = 'Review Smart Fill matches';
    if (dialogSummary) {
      dialogSummary.textContent = `Searching MusicBrainz for ${models.length} selected ${models.length === 1 ? 'track' : 'tracks'}.`;
    }
    if (dialogDiff) {
      dialogDiff.textContent = '';
      const loading = el(doc, 'p', 'smart-fill-loading type-secondary', 'Looking up catalog recordings and ranking matches…');
      dialogDiff.appendChild(loading);
    }
    setDialogStatus('Searching MusicBrainz and Smart Fill…', 'pending');
    if (dialogApply) {
      dialogApply.disabled = true;
      dialogApply.textContent = 'Review selected recordings';
    }
    if (dialogCancel) dialogCancel.disabled = false;

    let shown = false;
    if (typeof dialog.showModal === 'function') {
      try {
        dialog.showModal();
        shown = true;
      } catch (error) {
        shown = false;
      }
    }
    if (!shown) {
      dialog.setAttribute('open', '');
      dialog.dataset.modal = 'manual';
    } else {
      delete dialog.dataset.modal;
    }
    dialog.dataset.open = 'true';
    doc.documentElement.classList.add('smart-fill-open');
    setAppInert(true);
    const focusTarget = dialogClose || dialogFocusables()[0] || dialog;
    if (focusTarget && typeof focusTarget.focus === 'function') focusTarget.focus();
    announce('Smart Fill preview opened');
    loadSmartFill(models, token);
  }

  function closeSmartFill({ restoreFocus = true } = {}) {
    if (!dialog || !state.dialogOpen) return;
    state.dialogOpen = false;
    if (state.smartFill) {
      state.smartFill.token += 1;
      state.smartFill.loading = false;
      state.smartFill.applying = false;
    }
    delete dialog.dataset.open;
    doc.documentElement.classList.remove('smart-fill-open');
    try {
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
    } catch (error) {
      /* ignore */
    }
    dialog.removeAttribute('open');
    delete dialog.dataset.modal;
    setAppInert(false);
    const opener = state.dialogOpener;
    state.dialogOpener = null;
    if (restoreFocus && opener && opener.isConnected !== false && typeof opener.focus === 'function') {
      opener.focus();
    }
    announce('Smart Fill preview closed');
  }

  async function applySmartFill() {
    const sheet = state.smartFill;
    if (!sheet || sheet.loading || sheet.applying || !state.dialogOpen) return 0;
    const token = sheet.token;
    sheet.applying = true;
    if (dialogApply) dialogApply.disabled = true;
    if (dialogCancel) dialogCancel.disabled = true;
    setDialogStatus('Saving selected matches…', 'pending');
    let updated = 0;
    let failed = 0;
    for (const item of sheet.items) {
      if (!state.dialogOpen || !state.smartFill || state.smartFill.token !== token) return 0;
      if (!item.selectedId) continue;
      const candidate = item.candidates.find((entry) => entry.id === item.selectedId);
      if (!candidate) continue;
      const patch = candidatePatch(item, candidate);
      if (!Object.keys(patch).length) continue;
      const model = modelForId(item.id);
      if (!model) continue;
      const score = itemCueScore(item);
      const extra = { metadataSource: 'smart-fill' };
      if (Number.isFinite(score)) extra.enrichmentConfidence = score;
      try {
        await persistTrack(model, { ...patch, ...extra });
        updated += 1;
      } catch (error) {
        failed += 1;
      }
    }
    if (!state.smartFill || state.smartFill.token !== token) return updated;
    sheet.applying = false;
    if (failed > 0 && updated === 0) {
      if (dialogApply) dialogApply.disabled = false;
      if (dialogCancel) dialogCancel.disabled = false;
      setDialogStatus('The selected matches could not be saved. Check storage and try again.', 'error');
      announce('Smart Fill could not save the selected matches');
      return 0;
    }
    closeSmartFill({ restoreFocus: false });
    await loadTracks();
    if (smartFillButton && typeof smartFillButton.focus === 'function') smartFillButton.focus();
    if (failed > 0) {
      announce(`Smart Fill updated ${updated} ${updated === 1 ? 'track' : 'tracks'}; ${failed} could not be saved`);
    } else {
      announce(`Smart Fill updated ${updated} ${updated === 1 ? 'track' : 'tracks'}`);
    }
    return updated;
  }

  // ---- event handlers -------------------------------------------------------
  function onTrackListInput(event) {
    const target = event.target;
    if (!target || !target.dataset || !target.dataset.rowField) return;
    const row = target.closest('.edit-track-row');
    if (!row) return;
    row.dataset.dirty = 'true';
    const save = row.querySelector('[data-row-save]');
    if (save) save.disabled = false;
    setRowStatus(row, 'Changed', 'pending');
  }

  function onTrackListClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const save = target.closest('[data-row-save]');
    if (save) {
      const row = save.closest('.edit-track-row');
      if (row) saveRow(row);
    }
  }

  function onTrackListKeydown(event) {
    if (event.key !== 'Enter') return;
    const target = event.target;
    if (!target || !target.dataset || !target.dataset.rowField) return;
    const row = target.closest('.edit-track-row');
    if (!row) return;
    event.preventDefault();
    saveRow(row);
  }

  function onTrackListChange(event) {
    const target = event.target;
    if (!target) return;
    if (target.dataset && target.dataset.rowSelect) {
      const row = target.closest('.edit-track-row');
      if (!row) return;
      if (target.checked) state.selected.add(row.dataset.trackId);
      else state.selected.delete(row.dataset.trackId);
      syncSelectionUi();
      return;
    }
    if (target.dataset && target.dataset.rowField) {
      onTrackListInput(event);
    }
  }

  function onSelectAllChange() {
    if (!selectAll) return;
    if (selectAll.checked) state.models.forEach((model) => state.selected.add(model.id));
    else state.selected.clear();
    syncSelectionUi();
    const count = selectedModels().length;
    announce(count ? `Selected all ${count} ${count === 1 ? 'track' : 'tracks'}` : 'Selection cleared');
  }

  function onBatchSubmit(event) {
    event.preventDefault();
    applyBatch();
  }

  function onMaskSubmit(event) {
    event.preventDefault();
    convertMask();
  }

  function onLibraryChanged() {
    if (state.destroyed || state.selfSaves > 0) return;
    loadTracks();
  }

  function onTabChanged(event) {
    const detail = event && event.detail ? event.detail : {};
    const view = detail.tab || detail.view;
    if (view !== 'edit') return;
    loadTracks();
  }

  function onDialogKeydown(event) {
    if (!dialog || !state.dialogOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closeSmartFill({ restoreFocus: true });
      return;
    }
    if (event.key !== 'Tab') return;
    const focusables = dialogFocusables();
    if (!focusables.length) {
      event.preventDefault();
      if (typeof dialog.focus === 'function') dialog.focus();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = doc.activeElement;
    if (event.shiftKey) {
      if (active === first || !dialog.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !dialog.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }

  function onDialogCancel(event) {
    event.preventDefault();
    closeSmartFill({ restoreFocus: true });
  }

  function onDialogDiffChange(event) {
    const target = event.target;
    if (!target || target.type !== 'radio' || !state.smartFill) return;
    const article = target.closest('.smart-fill-item');
    if (!article) return;
    const item = state.smartFill.items.find((entry) => entry.id === article.dataset.trackId);
    if (!item) return;
    selectSmartFillCandidate(item, target.value || '');
  }

  function onDialogBackdropClick(event) {
    if (event.target === dialog) closeSmartFill({ restoreFocus: true });
  }

  // ---- wiring & initial load ------------------------------------------------
  if (selectAll) selectAll.addEventListener('change', onSelectAllChange);
  if (smartFillButton) smartFillButton.addEventListener('click', openSmartFill);
  if (batchForm) batchForm.addEventListener('submit', onBatchSubmit);
  if (maskForm) maskForm.addEventListener('submit', onMaskSubmit);
  trackList.addEventListener('input', onTrackListInput);
  trackList.addEventListener('change', onTrackListChange);
  trackList.addEventListener('click', onTrackListClick);
  trackList.addEventListener('keydown', onTrackListKeydown);
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener(TAB_CHANGE_EVENT, onTabChanged);
    doc.addEventListener(LIBRARY_CHANGED_EVENT, onLibraryChanged);
  }
  if (dialog) {
    dialog.addEventListener('keydown', onDialogKeydown);
    dialog.addEventListener('cancel', onDialogCancel);
    dialog.addEventListener('click', onDialogBackdropClick);
    dialog.addEventListener('change', onDialogDiffChange);
  }
  if (dialogClose) dialogClose.addEventListener('click', () => closeSmartFill({ restoreFocus: true }));
  if (dialogCancel) dialogCancel.addEventListener('click', () => closeSmartFill({ restoreFocus: true }));
  if (dialogApply) dialogApply.addEventListener('click', applySmartFill);

  loadTracks();

  return {
    getState: () => ({
      models: state.models.map((model) => ({ ...model })),
      selected: Array.from(state.selected),
      busy: state.busy,
      dialogOpen: state.dialogOpen,
      smartFill: state.smartFill,
    }),
    refresh: () => loadTracks(),
    saveRow: (id) => {
      const row = trackList.querySelector(`.edit-track-row[data-track-id="${id}"]`);
      return row ? saveRow(row) : Promise.resolve(false);
    },
    applyBatch: () => applyBatch(),
    convertMask: () => convertMask(),
    openSmartFill: () => openSmartFill(),
    closeSmartFill: () => closeSmartFill({ restoreFocus: true }),
    applySmartFill: () => applySmartFill(),
    destroy() {
      if (state.destroyed) return;
      state.destroyed = true;
      state.loadToken += 1;
      if (state.smartFill) state.smartFill.token += 1;
      if (selectAll) selectAll.removeEventListener('change', onSelectAllChange);
      if (smartFillButton) smartFillButton.removeEventListener('click', openSmartFill);
      if (batchForm) batchForm.removeEventListener('submit', onBatchSubmit);
      if (maskForm) maskForm.removeEventListener('submit', onMaskSubmit);
      trackList.removeEventListener('input', onTrackListInput);
      trackList.removeEventListener('change', onTrackListChange);
      trackList.removeEventListener('click', onTrackListClick);
      trackList.removeEventListener('keydown', onTrackListKeydown);
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener(TAB_CHANGE_EVENT, onTabChanged);
        doc.removeEventListener(LIBRARY_CHANGED_EVENT, onLibraryChanged);
      }
      if (dialog) {
        dialog.removeEventListener('keydown', onDialogKeydown);
        dialog.removeEventListener('cancel', onDialogCancel);
        dialog.removeEventListener('click', onDialogBackdropClick);
        dialog.removeEventListener('change', onDialogDiffChange);
      }
      if (state.dialogOpen) closeSmartFill({ restoreFocus: false });
    },
  };
}