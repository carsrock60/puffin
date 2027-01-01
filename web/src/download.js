/* Puffin Phase 5 — Download workspace.
 * Integrates the private Pi downloader contract (health, search, job create,
 * poll, file download, complete, cancel) with the device library. Preferences
 * persist under puffin.downloadPreferences with the legacy puffin-pi-address
 * fallback. All DOM writes use textContent/attributes. */

import {
  fileBlobForTrack,
} from './library-data.js';
import {
  el,
  svgIcon,
  populateArtwork,
  formatDuration,
  hashString,
  fireEvent,
} from './media-ui.js';

export const DOWNLOAD_PREFERENCES_KEY = 'puffin.downloadPreferences';
export const LEGACY_PI_ADDRESS_KEY = 'puffin-pi-address';
export const QUALITY_OPTIONS = Object.freeze([240, 360, 480, 720, 1080, 1440, 2160]);
export const DEFAULT_QUALITY = 720;
export const TAB_CHANGE_EVENT = 'puffin:tab-changed';

const SOURCES = new Set(['link', 'search']);
const FORMATS = new Set(['audio', 'video']);
const POLL_INTERVAL_MS = 900;
const REQUEST_TIMEOUT_MS = 15000;

const STAGE_LABELS = {
  queued: 'Queued',
  starting: 'Starting',
  preparing: 'Preparing',
  resolving: 'Finding media',
  downloading: 'Downloading',
  converting: 'Converting',
  processing: 'Converting',
  completed: 'Ready',
  ready: 'Ready',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

const AUDIO_FORMAT_MIMES = {
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg; codecs="opus"',
  wav: 'audio/wav',
  webm: 'audio/webm',
};

function safeJsonParse(text, fallback = null) {
  try {
    return JSON.parse(text);
  } catch (error) {
    return fallback;
  }
}

export function normalizePiAddress(value) {
  const raw = String(value === null || value === undefined ? '' : value).trim();
  if (!raw) return '';
  let url;
  try {
    url = new URL(raw);
  } catch (error) {
    return '';
  }
  if (url.username || url.password) return '';
  const protocol = url.protocol.toLowerCase();
  const host = url.hostname.toLowerCase();
  const local = host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
  if (protocol !== 'https:' && !(protocol === 'http:' && local)) return '';
  if (url.search || url.hash) {
    url.search = '';
    url.hash = '';
  }
  return url.origin + url.pathname.replace(/\/+$/, '');
}

export function qualityLabel(height) {
  const value = Number(height);
  if (value >= 2160) return '4K';
  return `${Math.round(value)}p`;
}

export function formatBytes(bytes) {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value <= 0) return '\u2014';
  if (value < 1024) return `${Math.round(value)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let size = value;
  let unit = '';
  for (const candidate of units) {
    size /= 1024;
    unit = candidate;
    if (size < 1024) break;
  }
  const digits = size >= 100 ? 0 : size >= 10 ? 1 : 2;
  return `${size.toFixed(digits)} ${unit}`;
}

export function readDownloadPreferences(win = globalThis) {
  const defaults = {
    piAddress: '',
    format: 'audio',
    quality: DEFAULT_QUALITY,
    source: 'link',
  };
  if (!win || !win.localStorage) return defaults;
  let parsed = null;
  try {
    const raw = win.localStorage.getItem(DOWNLOAD_PREFERENCES_KEY);
    if (raw) parsed = safeJsonParse(raw, null);
    if (typeof parsed === 'string') {
      // Tolerate an older plain-string address.
      parsed = { piAddress: parsed };
    }
  } catch (error) {
    parsed = null;
  }
  const prefs = { ...defaults };
  if (parsed && typeof parsed === 'object') {
    const address = normalizePiAddress(parsed.piAddress ?? parsed.address ?? parsed.pi_address ?? '');
    if (address) prefs.piAddress = address;
    if (FORMATS.has(parsed.format)) prefs.format = parsed.format;
    if (Number.isFinite(Number(parsed.quality)) && QUALITY_OPTIONS.includes(Number(parsed.quality))) {
      prefs.quality = Number(parsed.quality);
    }
    if (SOURCES.has(parsed.source)) prefs.source = parsed.source;
  }
  if (!prefs.piAddress) {
    try {
      const legacy = win.localStorage.getItem(LEGACY_PI_ADDRESS_KEY);
      const address = normalizePiAddress(legacy || '');
      if (address) prefs.piAddress = address;
    } catch (error) {
      /* ignore */
    }
  }
  return prefs;
}

export function writeDownloadPreferences(win, prefs = {}) {
  if (!win || !win.localStorage) return;
  const payload = {
    piAddress: normalizePiAddress(prefs.piAddress || '') || String(prefs.piAddress || '').trim(),
    format: FORMATS.has(prefs.format) ? prefs.format : 'audio',
    quality: QUALITY_OPTIONS.includes(Number(prefs.quality)) ? Number(prefs.quality) : DEFAULT_QUALITY,
    source: SOURCES.has(prefs.source) ? prefs.source : 'link',
  };
  try {
    win.localStorage.setItem(DOWNLOAD_PREFERENCES_KEY, JSON.stringify(payload));
  } catch (error) {
    /* Storage can be unavailable (private mode); session state still applies. */
  }
}

export function detectSupportedAudioFormats(win = globalThis) {
  const doc = win && win.document;
  if (!doc || typeof doc.createElement !== 'function') return ['m4a'];
  let audio;
  try {
    audio = doc.createElement('audio');
  } catch (error) {
    return ['m4a'];
  }
  if (!audio || typeof audio.canPlayType !== 'function') return ['m4a'];
  const supported = [];
  Object.entries(AUDIO_FORMAT_MIMES).forEach(([extension, mime]) => {
    let answer = '';
    try {
      answer = audio.canPlayType(mime);
    } catch (error) {
      answer = '';
    }
    if (answer && answer !== 'no') supported.push(extension);
  });
  if (!supported.includes('m4a')) supported.unshift('m4a');
  return supported;
}

export function isAllowedYouTubeUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return false;
  let url;
  try {
    url = new URL(raw);
  } catch (error) {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  const host = url.hostname.toLowerCase();
  return [
    'youtube.com',
    'www.youtube.com',
    'm.youtube.com',
    'music.youtube.com',
    'youtu.be',
    'www.youtu.be',
  ].includes(host);
}

function watchUrlFor(video) {
  if (!video || typeof video !== 'object') return '';
  const id = typeof video.id === 'string' ? video.id.trim() : '';
  if (/^[A-Za-z0-9_-]{6,20}$/.test(id)) {
    return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
  }
  const url = typeof video.url === 'string' ? video.url.trim() : '';
  return isAllowedYouTubeUrl(url) ? url : '';
}

function preferredSubtitleLanguage(win) {
  const lang = win && win.navigator ? String(win.navigator.language || 'en') : 'en';
  const cleaned = lang.replace(/[^A-Za-z-]/g, '').slice(0, 20);
  return cleaned || 'en';
}

function getFetch(win, options = {}) {
  if (typeof options.fetchImpl === 'function') return options.fetchImpl;
  if (win && typeof win.fetch === 'function') return win.fetch.bind(win);
  if (typeof fetch === 'function') return fetch;
  return null;
}

async function readError(response, fallback) {
  if (!response) return fallback;
  try {
    if (typeof response.json === 'function') {
      const data = await response.json();
      if (data && typeof data.error === 'string' && data.error.trim()) return data.error.trim();
      if (data && typeof data.detail === 'string' && data.detail.trim()) return data.detail.trim();
    }
  } catch (error) {
    /* ignore parse failures */
  }
  return fallback;
}

export function initDownload(doc = document, win = window, options = {}) {
  const panel = doc.getElementById('download-panel');
  if (!panel) return null;

  const form = doc.getElementById('download-form');
  const sourceRadios = Array.from(doc.querySelectorAll('input[name="download-source"]'));
  const piSummary = doc.getElementById('download-pi-summary');
  const piSummaryAddress = doc.getElementById('download-pi-summary-address');
  const piChange = doc.getElementById('download-pi-change');
  const piField = panel.querySelector('.download-pi-field');
  const piInput = doc.getElementById('download-pi-address');
  const piTest = doc.getElementById('download-pi-test');
  const piStatus = doc.getElementById('download-pi-status');
  const qualityField = panel.querySelector('.download-quality-field');
  const formatHint = doc.getElementById('download-format-hint');
  const formActions = panel.querySelector('.download-form-actions');
  const progressMeta = panel.querySelector('.download-progress-meta');
  const engineNote = doc.getElementById('download-engine-note');
  const engineStatus = doc.getElementById('download-engine-status');
  const queryInput = doc.getElementById('download-query');
  const queryLabel = doc.getElementById('download-query-label');
  const queryHint = doc.getElementById('download-query-hint');
  const formatSelect = doc.getElementById('download-format');
  const qualityInput = doc.getElementById('download-quality');
  const qualityValue = doc.getElementById('download-quality-value');
  const qualityHint = doc.getElementById('download-quality-hint');
  const submitButton = doc.getElementById('download-submit');
  const cancelButton = doc.getElementById('download-cancel');
  const selectedSection = doc.getElementById('download-selected');
  const selectedTitle = selectedSection ? selectedSection.querySelector('.download-selected-title') : null;
  const selectedMeta = selectedSection ? selectedSection.querySelector('.download-selected-meta') : null;
  const startSelectedButton = doc.getElementById('download-start-selected');
  const clearSelectedButton = doc.getElementById('download-clear-selected');
  const resultsSection = doc.getElementById('download-results-section');
  const resultsStatus = doc.getElementById('download-results-status');
  const resultsList = doc.getElementById('download-results');
  const transferSection = doc.getElementById('download-transfer');
  const stageEl = doc.getElementById('download-stage');
  const progressEl = doc.getElementById('download-progress');
  const progressLabel = doc.getElementById('download-progress-label');
  const progressBytes = doc.getElementById('download-progress-bytes');
  const currentName = doc.getElementById('download-current-name');
  const detailStage = doc.getElementById('download-detail-stage');
  const detailProgress = doc.getElementById('download-detail-progress');
  const detailSpeed = doc.getElementById('download-detail-speed');
  const detailEta = doc.getElementById('download-detail-eta');
  const detailSize = doc.getElementById('download-detail-size');
  const detailFile = doc.getElementById('download-detail-file');
  const statusEl = doc.getElementById('download-status');
  const liveEl = doc.getElementById('download-live');

  if (!form || !queryInput || !formatSelect || !qualityInput || !submitButton) return null;

  const store = options.store || null;
  const fetchImpl = getFetch(win, options);
  const prefs = readDownloadPreferences(win);
  const desktopApp = options.desktopBridge !== undefined
    ? options.desktopBridge
    : (win && win.puffinDesktop && win.puffinDesktop.isDesktop === true ? win.puffinDesktop : null);
  const bridge = options.downloadsBridge || (desktopApp && desktopApp.downloads) || null;
  const useDesktop = Boolean(
    bridge
    && typeof bridge.search === 'function'
    && typeof bridge.start === 'function'
    && typeof bridge.getStatus === 'function'
    && typeof bridge.complete === 'function'
    && typeof bridge.cancel === 'function',
  );

  const state = {
    piAddress: prefs.piAddress,
    piCollapsed: Boolean(prefs.piAddress),
    format: prefs.format,
    quality: prefs.quality,
    source: prefs.source,
    status: 'idle',
    jobId: null,
    job: null,
    results: [],
    selectedResult: null,
    requestToken: 0,
    pollTimer: null,
    abortController: null,
    lastAnnouncedStage: '',
    unsubscribeProgress: null,
    destroyed: false,
  };

  if (panel.hasAttribute('aria-busy')) panel.setAttribute('aria-busy', 'false');

  function persist() {
    writeDownloadPreferences(win, {
      piAddress: state.piAddress,
      format: state.format,
      quality: state.quality,
      source: state.source,
    });
  }

  function announce(message) {
    if (!liveEl) return;
    liveEl.textContent = '';
    if (typeof win.setTimeout === 'function') {
      win.setTimeout(() => {
        if (!state.destroyed) liveEl.textContent = message;
      }, 0);
    } else {
      liveEl.textContent = message;
    }
  }

  function setStatus(message, tone = '') {
    if (!statusEl) return;
    statusEl.hidden = !message;
    statusEl.textContent = message || '';
    if (tone) statusEl.dataset.tone = tone;
    else delete statusEl.dataset.tone;
  }

  function setPiStatus(message, stateName = '') {
    const target = useDesktop ? engineStatus : piStatus;
    if (!target) return;
    target.textContent = message;
    if (stateName) target.dataset.state = stateName;
    else delete target.dataset.state;
  }

  function isBusy() {
    return state.status === 'searching' || state.status === 'downloading' || state.status === 'saving';
  }

  function syncPiSetupUi() {
    if (useDesktop) {
      if (piSummary) piSummary.hidden = true;
      if (piField) piField.hidden = true;
      if (piStatus) piStatus.hidden = true;
      return;
    }
    const collapsed = state.piCollapsed && Boolean(state.piAddress);
    if (piStatus) piStatus.hidden = false;
    if (piSummary) {
      piSummary.hidden = !collapsed;
      if (piSummaryAddress) piSummaryAddress.textContent = state.piAddress;
    }
    if (piField) piField.hidden = collapsed;
  }

  function placeCancel(target) {
    if (!cancelButton) return;
    const host = target === 'form' ? formActions : progressMeta;
    if (host && cancelButton.parentElement !== host) host.appendChild(cancelButton);
  }

  function currentAddress() {
    return normalizePiAddress(piInput ? piInput.value : state.piAddress);
  }

  function ensureAddress() {
    if (useDesktop) return 'desktop';
    const address = currentAddress();
    if (address) {
      state.piAddress = address;
      if (piInput && piInput.value.trim() !== address) piInput.value = address;
      persist();
      return address;
    }
    setPiStatus('Enter an HTTPS Pi address, such as your Tailscale URL.', 'error');
    if (piInput && typeof piInput.focus === 'function') piInput.focus();
    return '';
  }

  function syncQualityUi() {
    const index = Math.max(0, QUALITY_OPTIONS.indexOf(Number(state.quality)));
    const label = qualityLabel(state.quality);
    if (Number(qualityInput.value) !== index) qualityInput.value = String(index);
    if (qualityValue) qualityValue.textContent = label;
    qualityInput.setAttribute('aria-valuetext', label);
    qualityInput.style.setProperty('--range-progress', `${(index / (QUALITY_OPTIONS.length - 1)) * 100}%`);
    const audioOnly = state.format !== 'video';
    if (qualityField) qualityField.hidden = audioOnly;
    qualityInput.disabled = audioOnly || isBusy();
    qualityInput.setAttribute('aria-disabled', audioOnly ? 'true' : 'false');
    if (qualityHint) {
      qualityHint.textContent = audioOnly
        ? 'Audio downloads keep the source format where your browser supports it.'
        : 'Video downloads stay at or below this height.';
    }
    if (formatHint) {
      formatHint.textContent = audioOnly
        ? 'Audio downloads keep the source format where your browser supports it.'
        : 'Video downloads use the resolution below.';
    }
    if (formatSelect) formatSelect.value = state.format;
  }

  function syncSourceUi() {
    sourceRadios.forEach((radio) => {
      radio.checked = radio.value === state.source;
    });
    const search = state.source === 'search';
    if (queryLabel) queryLabel.textContent = search ? 'Search YouTube' : 'YouTube link';
    if (queryHint) {
      queryHint.textContent = search
        ? (useDesktop
          ? 'Search titles, channels, and durations on YouTube.'
          : 'Search titles, channels, and durations from the Pi.')
        : 'Paste an HTTPS YouTube link.';
    }
    if (queryInput) {
      queryInput.type = search ? 'search' : 'url';
      queryInput.inputMode = search ? 'search' : 'url';
      queryInput.placeholder = search
        ? 'Artist, song, or video title'
        : 'https://www.youtube.com/watch?v=...';
    }
    if (submitButton) submitButton.textContent = search ? 'Search YouTube' : 'Download';
  }

  function syncDisabledUi() {
    const busy = isBusy();
    const controls = [
      piInput,
      piTest,
      piChange,
      queryInput,
      formatSelect,
      submitButton,
      startSelectedButton,
      clearSelectedButton,
    ];
    controls.forEach((control) => {
      if (control) control.disabled = busy || (control === startSelectedButton && !state.selectedResult);
    });
    sourceRadios.forEach((radio) => { radio.disabled = busy; });
    if (cancelButton) {
      cancelButton.hidden = !busy;
      cancelButton.disabled = false;
    }
    syncQualityUi();
    if (resultsList) {
      resultsList.querySelectorAll('button, a').forEach((control) => {
        if (control.tagName === 'BUTTON') control.disabled = busy;
        else control.setAttribute('aria-disabled', busy ? 'true' : 'false');
      });
    }
    if (resultsSection) resultsSection.dataset.busy = busy ? 'true' : 'false';
  }

  function setProgressUi(job, stageOverride = '', progressOverride = null) {
    if (!transferSection) return;
    transferSection.hidden = false;
    const progressRaw = progressOverride !== null
      ? progressOverride
      : job && Number.isFinite(Number(job.progress)) ? Number(job.progress) : 0;
    const progress = Math.max(0, Math.min(100, Math.round(progressRaw)));
    if (progressEl) {
      progressEl.value = progress;
      progressEl.textContent = `${progress}%`;
      progressEl.setAttribute('aria-valuetext', `${progress}%`);
    }
    if (progressLabel) progressLabel.textContent = `${progress}%`;
    if (progressBytes) {
      const total = job && Number(job.size) > 0 ? Number(job.size) : 0;
      progressBytes.textContent = total ? `${formatBytes(total * (progress / 100))} of ${formatBytes(total)}` : '';
    }
    if (detailProgress) detailProgress.textContent = `${progress}%`;

    const stage = stageOverride || (job ? STAGE_LABELS[job.stage] || STAGE_LABELS[job.status] || 'Working' : 'Preparing');
    if (stageEl) stageEl.textContent = stage;
    if (detailStage) detailStage.textContent = stage;

    const filename = job && job.filename ? String(job.filename) : '';
    if (detailFile) detailFile.textContent = filename || '\u2014';
    if (currentName) currentName.textContent = filename;
    if (detailSpeed) detailSpeed.textContent = job && job.speed ? String(job.speed) : '\u2014';
    if (detailEta) detailEta.textContent = job && job.eta ? String(job.eta) : '\u2014';
    if (detailSize) detailSize.textContent = job && job.size ? formatBytes(job.size) : '\u2014';

    if (job && stage !== state.lastAnnouncedStage) {
      state.lastAnnouncedStage = stage;
      if (stage === 'Downloading') announce(useDesktop ? 'Downloading on this device' : 'Downloading from the Pi');
      else if (stage === 'Converting') announce(useDesktop ? 'Converting the download on this device' : 'Converting the download on the Pi');
      else if (stage === 'Preparing' || stage === 'Queued' || stage === 'Starting' || stage === 'Finding media') {
        announce(useDesktop ? 'Preparing the download on this device' : 'Preparing the download on the Pi');
      }
    }
  }

  function resetTransferUi() {
    if (transferSection) transferSection.hidden = true;
    if (progressEl) {
      progressEl.value = 0;
      progressEl.textContent = '0%';
      progressEl.removeAttribute('aria-valuetext');
    }
    if (progressLabel) progressLabel.textContent = '0%';
    if (progressBytes) progressBytes.textContent = '';
    if (currentName) currentName.textContent = '';
    if (detailStage) detailStage.textContent = 'Preparing';
    if (detailProgress) detailProgress.textContent = '0%';
    if (detailSpeed) detailSpeed.textContent = '\u2014';
    if (detailEta) detailEta.textContent = '\u2014';
    if (detailSize) detailSize.textContent = '\u2014';
    if (detailFile) detailFile.textContent = '\u2014';
    state.lastAnnouncedStage = '';
  }

  function stopPolling() {
    if (state.pollTimer && typeof win.clearTimeout === 'function') {
      win.clearTimeout(state.pollTimer);
    }
    state.pollTimer = null;
  }

  function abortRequest() {
    if (state.abortController) {
      try {
        state.abortController.abort();
      } catch (error) { /* ignore */ }
      state.abortController = null;
    }
  }

  function newAbortController() {
    if (win && typeof win.AbortController === 'function') return new win.AbortController();
    if (typeof AbortController === 'function') return new AbortController();
    return null;
  }

  function resetToIdle() {
    stopPolling();
    abortRequest();
    state.status = 'idle';
    state.jobId = null;
    state.job = null;
    syncDisabledUi();
  }

  async function requestJson(address, path, init = {}) {
    if (!fetchImpl) throw new Error('Network requests are unavailable in this browser.');
    const controller = newAbortController();
    if (controller) {
      state.abortController = controller;
      if (typeof win.setTimeout === 'function' && !init.keepController) {
        const timeout = win.setTimeout(() => {
          try { controller.abort(); } catch (error) { /* ignore */ }
        }, REQUEST_TIMEOUT_MS);
        controller.__timeout = timeout;
      }
    }
    const requestInit = {
      method: init.method || 'GET',
      headers: init.headers || undefined,
      body: init.body,
      signal: controller ? controller.signal : undefined,
    };
    try {
      return await fetchImpl(`${address}${path}`, requestInit);
    } finally {
      if (controller && controller.__timeout && typeof win.clearTimeout === 'function') {
        win.clearTimeout(controller.__timeout);
      }
      if (controller && !init.keepController && state.abortController === controller) {
        state.abortController = null;
      }
    }
  }

  async function testConnection() {
    if (isBusy()) return;
    if (useDesktop) {
      setPiStatus('Checking the download engine…', 'pending');
      if (piTest) piTest.disabled = true;
      try {
        const info = typeof bridge.getInfo === 'function' ? await bridge.getInfo() : null;
        if (state.destroyed) return;
        const engine = info && info.engine ? String(info.engine) : 'yt-dlp';
        const ffmpegNote = info && info.ffmpeg === false ? ' Some video formats need ffmpeg, which is missing.' : '';
        setPiStatus(`Ready on this device · ${engine}.${ffmpegNote}`, 'online');
        announce('Desktop downloader ready');
      } catch (error) {
        if (state.destroyed) return;
        setPiStatus(error && error.message ? error.message : 'Could not start the desktop download engine.', 'error');
        announce('Desktop downloader unavailable');
      } finally {
        if (piTest) piTest.disabled = isBusy();
      }
      return;
    }
    const address = ensureAddress();
    if (!address) return;
    setPiStatus('Checking the Pi…', 'pending');
    if (piTest) piTest.disabled = true;
    try {
      const response = await requestJson(address, '/api/health');
      if (!response.ok) {
        const message = await readError(response, 'The Pi answered with an error.');
        throw new Error(message);
      }
      const data = typeof response.json === 'function' ? await response.json() : null;
      if (!data || data.ok !== true) throw new Error('The Pi did not confirm the downloader service.');
      setPiStatus('Connected to the Puffin downloader.', 'online');
      announce('Pi downloader connected');
    } catch (error) {
      if (error && error.name === 'AbortError') {
        setPiStatus('The Pi did not respond in time. Check Tailscale and the address.', 'error');
      } else {
        setPiStatus(error && error.message ? error.message : 'Could not reach the Pi. Check the address and Tailscale.', 'error');
      }
    } finally {
      if (piTest) piTest.disabled = isBusy();
    }
  }

  function renderResults() {
    if (!resultsList) return;
    resultsList.textContent = '';
    state.results.forEach((video) => {
      const item = el(doc, 'li', 'download-result');
      item.dataset.videoId = String(video.id || '');
      if (state.selectedResult && String(state.selectedResult.id) === String(video.id)) {
        item.dataset.selected = 'true';
      }

      const thumb = el(doc, 'div', 'download-result-thumb');
      safePopulateThumb(thumb, video);
      item.appendChild(thumb);

      const main = el(doc, 'div', 'download-result-main');
      const title = el(doc, 'h3', 'download-result-title', String(video.title || 'Untitled video'));
      const meta = el(doc, 'p', 'download-result-meta type-secondary');
      const channel = el(doc, 'span', 'download-result-channel', String(video.channel || 'Unknown channel'));
      const dot = el(doc, 'span', 'download-result-dot', ' \u00b7 ');
      dot.setAttribute('aria-hidden', 'true');
      const duration = el(doc, 'span', 'download-result-duration tabular', formatDuration(video.duration));
      meta.append(channel, dot, duration);
      main.append(title, meta);
      item.appendChild(main);

      const actions = el(doc, 'div', 'download-result-actions');
      const watchUrl = watchUrlFor(video);
      if (watchUrl) {
        const preview = doc.createElement('a');
        preview.className = 'secondary-button download-result-preview';
        preview.textContent = 'Preview';
        preview.href = watchUrl;
        preview.target = '_blank';
        preview.rel = 'noopener noreferrer';
        preview.setAttribute('aria-label', `Preview ${video.title || 'video'} on YouTube`);
        actions.appendChild(preview);
      }
      const select = doc.createElement('button');
      select.type = 'button';
      select.className = 'secondary-button download-result-select';
      select.textContent = state.selectedResult && String(state.selectedResult.id) === String(video.id) ? 'Selected' : 'Select';
      select.setAttribute('aria-pressed', state.selectedResult && String(state.selectedResult.id) === String(video.id) ? 'true' : 'false');
      select.dataset.selectVideoId = String(video.id || '');
      select.setAttribute('aria-label', `Select ${video.title || 'video'} for download`);
      actions.appendChild(select);
      item.appendChild(actions);

      resultsList.appendChild(item);
    });
  }

  function safePopulateThumb(frame, video) {
    const url = video && typeof video.thumbnail === 'string' ? video.thumbnail.trim() : '';
    const mainTitle = String(video && video.title ? video.title : 'Video');
    let safe = '';
    if (/^https:\/\//i.test(url)) safe = url;
    else if (/^data:image\//i.test(url)) safe = url;
    else if (/^blob:/i.test(url)) safe = url;
    frame.dataset.tone = String(hashString(mainTitle) % 5);
    if (!safe) {
      const monogram = el(doc, 'span', 'artwork-monogram', mainTitle.trim().slice(0, 2).toUpperCase() || '?');
      monogram.setAttribute('aria-hidden', 'true');
      frame.appendChild(monogram);
      return;
    }
    const img = doc.createElement('img');
    img.className = 'download-result-image';
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.width = 320;
    img.height = 180;
    img.addEventListener('error', () => {
      img.remove();
      if (!frame.querySelector('.artwork-monogram')) {
        const monogram = el(doc, 'span', 'artwork-monogram', mainTitle.trim().slice(0, 2).toUpperCase() || '?');
        monogram.setAttribute('aria-hidden', 'true');
        frame.appendChild(monogram);
      }
    });
    img.src = safe;
    frame.appendChild(img);
  }

  function syncSelectedUi() {
    const video = state.selectedResult;
    if (selectedSection) selectedSection.hidden = !video;
    if (selectedTitle) selectedTitle.textContent = video ? String(video.title || 'Untitled video') : '';
    if (selectedMeta) {
      selectedMeta.textContent = video
        ? `${video.channel || 'Unknown channel'} \u00b7 ${formatDuration(video.duration)}`
        : '';
    }
    if (startSelectedButton) startSelectedButton.disabled = !video || isBusy();
    if (resultsList) {
      resultsList.querySelectorAll('.download-result').forEach((row) => {
        const id = row.dataset.videoId;
        const active = video && String(video.id) === String(id);
        row.dataset.selected = active ? 'true' : 'false';
        const button = row.querySelector('.download-result-select');
        if (button) {
          button.setAttribute('aria-pressed', active ? 'true' : 'false');
          button.textContent = active ? 'Selected' : 'Select';
        }
      });
    }
    syncDisabledUi();
  }

  function selectResult(video) {
    if (isBusy()) return;
    state.selectedResult = video;
    syncSelectedUi();
    if (video) announce(`Selected ${video.title || 'video'}`);
  }

  async function searchYouTube(rawQuery) {
    const query = String(rawQuery || '').trim();
    if (!query) {
      setStatus('Enter something to search for.', 'error');
      if (typeof queryInput.focus === 'function') queryInput.focus();
      return;
    }
    if (query.length > 200) {
      setStatus('Keep the search under 200 characters.', 'error');
      return;
    }
    const address = ensureAddress();
    if (!address) return;

    const token = state.requestToken + 1;
    state.requestToken = token;
    abortRequest();
    stopPolling();
    state.status = 'searching';
    state.jobId = null;
    state.results = [];
    state.selectedResult = null;
    state.job = null;
    resetTransferUi();
    placeCancel('form');
    setStatus('');
    syncSelectedUi();
    syncDisabledUi();
    if (resultsSection) resultsSection.hidden = false;
    if (resultsList) resultsList.textContent = '';
    if (resultsStatus) resultsStatus.textContent = 'Searching YouTube\u2026';
    announce('Searching YouTube');

    try {
      let rawVideos;
      if (useDesktop) {
        const data = await bridge.search(query);
        if (state.destroyed || token !== state.requestToken) return;
        rawVideos = Array.isArray(data) ? data : data && Array.isArray(data.videos) ? data.videos : [];
      } else {
        const response = await requestJson(address, `/api/search?q=${encodeURIComponent(query)}`);
        if (state.destroyed || token !== state.requestToken) return;
        if (!response.ok) {
          const message = await readError(response, 'YouTube search failed. Check the Pi connection and try again.');
          throw new Error(message);
        }
        const data = typeof response.json === 'function' ? await response.json() : null;
        if (state.destroyed || token !== state.requestToken) return;
        rawVideos = data && Array.isArray(data.videos) ? data.videos : [];
      }
      const videos = rawVideos.filter((video) => video && typeof video === 'object' && video.id);
      state.results = videos;
      state.status = 'idle';
      renderResults();
      syncSelectedUi();
      if (resultsStatus) {
        resultsStatus.textContent = videos.length
          ? `${videos.length} ${videos.length === 1 ? 'result' : 'results'}`
          : 'No videos matched that search.';
      }
      announce(videos.length ? `Found ${videos.length} ${videos.length === 1 ? 'video' : 'videos'}` : 'No videos found');
      if (!videos.length) setStatus('No YouTube results matched that search.', '');
    } catch (error) {
      if (state.destroyed || token !== state.requestToken) return;
      state.status = 'idle';
      const aborted = error && error.name === 'AbortError';
      const message = aborted
        ? 'The search timed out. Check your connection and try again.'
        : error && error.message
          ? error.message
          : (useDesktop
            ? 'YouTube search failed. Check your internet connection and try again.'
            : 'YouTube search failed. Check the Pi connection and try again.');
      if (resultsStatus) resultsStatus.textContent = 'Search did not finish.';
      setStatus(message, 'error');
      announce('Search failed');
    } finally {
      if (!state.destroyed && token === state.requestToken) {
        state.status = 'idle';
        placeCancel('transfer');
        syncSelectedUi();
      }
    }
  }

  function normalizeBridgeJob(job, fallbackId) {
    if (!job || typeof job !== 'object') return job;
    const id = job.id || job.jobId || fallbackId || '';
    return {
      ...job,
      id,
      jobId: job.jobId || id,
      mime_type: job.mime_type || job.mime || '',
    };
  }

  async function pollJob(token) {
    if (state.destroyed || token !== state.requestToken) return;
    const jobId = state.jobId;
    if (!jobId) return;
    const address = useDesktop ? 'desktop' : currentAddress();
    if (!address) return;
    try {
      let job;
      if (useDesktop) {
        const payload = await bridge.getStatus(jobId);
        if (state.destroyed || token !== state.requestToken) return;
        if (!payload || typeof payload !== 'object') {
          throw new Error('The desktop downloader returned an unexpected response.');
        }
        job = normalizeBridgeJob(payload, jobId);
      } else {
        const response = await requestJson(address, `/api/downloads/${encodeURIComponent(jobId)}`, { keepController: true });
        if (state.destroyed || token !== state.requestToken) return;
        if (!response.ok) {
          const message = await readError(response, 'The Pi could not report the download status.');
          throw new Error(message);
        }
        job = typeof response.json === 'function' ? await response.json() : null;
        if (state.destroyed || token !== state.requestToken) return;
        if (!job || typeof job !== 'object') throw new Error('The Pi returned an unexpected response.');
      }
      state.job = job;
      if (job.status === 'ready') {
        setProgressUi(job, stageLabel(job), 100);
        await finishReadyJob(job, token, address);
        return;
      }
      if (job.status === 'failed') {
        setProgressUi(job, 'Failed');
        failDownload(job.error ? String(job.error) : 'The download failed on the Pi.');
        return;
      }
      if (job.status === 'cancelled') {
        resetAfterCancel('Download cancelled.');
        return;
      }
      setProgressUi(job);
      state.pollTimer = win.setTimeout(() => pollJob(token), POLL_INTERVAL_MS);
    } catch (error) {
      if (state.destroyed || token !== state.requestToken) return;
      if (error && error.name === 'AbortError') {
        // Aborted because the user cancelled or a newer request started.
        return;
      }
      stopPolling();
      state.status = 'error';
      setStatus(
        error && error.message
          ? error.message
          : (useDesktop
            ? 'Lost connection to the desktop downloader. The download may still be running.'
            : 'Lost connection to the Pi downloader. The download may still be running on the Pi.'),
        'error',
      );
      announce('Download connection lost');
      syncDisabledUi();
      if (cancelButton) cancelButton.hidden = !state.jobId;
    }
  }

  function stageLabel(job) {
    if (!job) return 'Preparing';
    if (job.status === 'ready') return 'Ready';
    return STAGE_LABELS[job.stage] || STAGE_LABELS[job.status] || 'Working';
  }

  function failDownload(message) {
    stopPolling();
    abortRequest();
    state.status = 'error';
    setStatus(message, 'error');
    announce(`Download failed. ${message}`);
    syncDisabledUi();
    if (cancelButton) cancelButton.hidden = !state.jobId;
  }

  function filenameFromDisposition(headerValue) {
    const raw = String(headerValue || '');
    if (!raw) return '';
    const extended = /filename\*=UTF-8''([^;]+)/i.exec(raw);
    if (extended && extended[1]) {
      try { return decodeURIComponent(extended[1].trim()); } catch (error) { return extended[1].trim(); }
    }
    const plain = /filename="([^"]+)"/i.exec(raw);
    return plain && plain[1] ? plain[1] : '';
  }

  async function finishReadyJob(job, token, address) {
    state.status = 'saving';
    syncDisabledUi();
    setProgressUi(job, 'Saving to your library', 100);
    announce('Download ready. Saving to your library.');
    const jobId = job.id || job.jobId || state.jobId;
    try {
      if (!store || typeof store.importFiles !== 'function') {
        throw new Error('Local library storage is unavailable, so the download was not saved.');
      }
      let blob;
      let headerName = '';
      if (useDesktop) {
        if (!fetchImpl) throw new Error('Network requests are unavailable in this app.');
        const controller = newAbortController();
        if (controller) state.abortController = controller;
        let fileResponse;
        try {
          fileResponse = await fetchImpl(
            `puffin-media://download/${encodeURIComponent(jobId)}`,
            controller ? { signal: controller.signal } : undefined,
          );
        } finally {
          if (state.abortController === controller) state.abortController = null;
        }
        if (state.destroyed || token !== state.requestToken) return;
        if (!fileResponse || !fileResponse.ok) {
          throw new Error('The desktop downloader could not transfer the completed file.');
        }
        blob = await fileResponse.blob();
        if (state.destroyed || token !== state.requestToken) return;
        const disposition = fileResponse.headers && typeof fileResponse.headers.get === 'function'
          ? fileResponse.headers.get('Content-Disposition')
          : '';
        headerName = filenameFromDisposition(disposition);
      } else {
        const fileResponse = await requestJson(address, `/api/downloads/${encodeURIComponent(jobId)}/file`, { keepController: true });
        if (state.destroyed || token !== state.requestToken) return;
        if (!fileResponse.ok) {
          const message = await readError(fileResponse, 'The Pi could not transfer the completed file.');
          throw new Error(message);
        }
        blob = await fileResponse.blob();
        if (state.destroyed || token !== state.requestToken) return;
        const nameHeader = fileResponse.headers && typeof fileResponse.headers.get === 'function'
          ? fileResponse.headers.get('X-Download-Name')
          : '';
        if (nameHeader) {
          try { headerName = decodeURIComponent(nameHeader); } catch (error) { headerName = nameHeader; }
        }
      }
      let filename = job.filename || '';
      if (headerName) filename = headerName;
      filename = String(filename || 'download').replace(/[\\/]/g, '_');
      const mime = (blob && blob.type) || job.mime || job.mime_type || '';
      let file;
      try {
        file = typeof win.File === 'function'
          ? new win.File([blob], filename, { type: mime })
          : Object.assign(blob, { name: filename });
      } catch (error) {
        file = Object.assign(blob, { name: filename });
      }
      const result = await store.importFiles([file]);
      if (state.destroyed || token !== state.requestToken) return;
      if (!result || !Array.isArray(result.tracks) || !result.tracks.length) {
        throw new Error(useDesktop
          ? 'The downloaded file could not be saved to your library.'
          : 'The downloaded file could not be saved to your library. The Pi kept its copy.');
      }
      // Confirm local save so the downloader can delete its temporary copy.
      try {
        if (useDesktop) {
          await bridge.complete(jobId);
        } else {
          await requestJson(address, `/api/downloads/${encodeURIComponent(jobId)}/complete`, { method: 'POST', body: '{}' });
        }
      } catch (error) {
        /* The file is saved locally; unconfirmed temporary files are cleaned up later. */
      }
      if (state.destroyed || token !== state.requestToken) return;
      state.status = 'idle';
      state.jobId = null;
      state.job = null;
      setProgressUi({ ...job, filename }, 'Saved to library', 100);
      setStatus(`Saved ${filename} to your library.`, 'success');
      announce(`Saved ${filename} to your library`);
      syncDisabledUi();
      fireEvent(win, doc, 'puffin:download-saved', { filename });
    } catch (error) {
      if (state.destroyed || token !== state.requestToken) return;
      if (error && error.name === 'AbortError') return;
      state.status = 'error';
      setStatus(error && error.message ? error.message : 'The download could not be saved.', 'error');
      announce('Download could not be saved');
      syncDisabledUi();
      if (cancelButton) cancelButton.hidden = !state.jobId;
    }
  }

  async function startDownload(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!isAllowedYouTubeUrl(url)) {
      setStatus('Enter an HTTPS YouTube link, or switch to Browse YouTube.', 'error');
      if (typeof queryInput.focus === 'function') queryInput.focus();
      return;
    }
    const address = ensureAddress();
    if (!address) return;

    const token = state.requestToken + 1;
    state.requestToken = token;
    abortRequest();
    stopPolling();
    state.status = 'downloading';
    state.job = null;
    state.jobId = null;
    state.lastAnnouncedStage = '';
    setStatus('');
    resetTransferUi();
    placeCancel('transfer');
    setProgressUi(null, 'Preparing', 0);
    syncDisabledUi();
    if (cancelButton) cancelButton.hidden = false;
    announce(useDesktop ? 'Starting download on this device' : 'Starting download on the Pi');

    const body = {
      url,
      kind: state.format,
      supported_audio_formats: detectSupportedAudioFormats(win),
      preferred_subtitle_language: preferredSubtitleLanguage(win),
      video_height: Number(state.quality),
    };

    try {
      let job;
      if (useDesktop) {
        const started = await bridge.start({
          target: url,
          kind: state.format,
          videoHeight: Number(state.quality),
          subtitleLanguage: preferredSubtitleLanguage(win),
        });
        if (state.destroyed || token !== state.requestToken) return;
        if (!started || !started.jobId) throw new Error('Puffin returned an unexpected download job.');
        job = normalizeBridgeJob({
          jobId: started.jobId,
          status: 'queued',
          stage: 'preparing',
          progress: 0,
          filename: '',
          speed: '',
          eta: '',
          size: 0,
        }, started.jobId);
      } else {
        const response = await requestJson(address, '/api/downloads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          keepController: true,
        });
        if (state.destroyed || token !== state.requestToken) return;
        if (!response.ok) {
          const message = await readError(response, 'The Pi could not start the download.');
          throw new Error(message);
        }
        job = typeof response.json === 'function' ? await response.json() : null;
        if (state.destroyed || token !== state.requestToken) return;
        if (!job || !job.id) throw new Error('The Pi returned an unexpected download job.');
      }
      state.job = job;
      state.jobId = job.id;
      setProgressUi(job);
      syncDisabledUi();
      state.pollTimer = win.setTimeout(() => pollJob(token), 200);
    } catch (error) {
      if (state.destroyed || token !== state.requestToken) return;
      if (error && error.name === 'AbortError') return;
      state.status = 'idle';
      setStatus(
        error && error.message
          ? error.message
          : (useDesktop
            ? 'Could not start the download on this device.'
            : 'Could not reach the Pi downloader. Check the address and Tailscale.'),
        'error',
      );
      resetTransferUi();
      announce('Download could not start');
      syncDisabledUi();
    }
  }

  function resetAfterCancel(message) {
    stopPolling();
    abortRequest();
    state.requestToken += 1;
    state.status = 'idle';
    state.jobId = null;
    state.job = null;
    resetTransferUi();
    syncDisabledUi();
    if (message) setStatus(message, '');
  }

  async function cancelActive() {
    if (!isBusy() && !state.jobId) return;
    const address = state.piAddress;
    const jobId = state.jobId;
    const wasSearching = state.status === 'searching';
    const wasSaving = state.status === 'saving';

    stopPolling();
    abortRequest();
    state.requestToken += 1;

    if (wasSearching) {
      state.status = 'idle';
      if (resultsStatus) resultsStatus.textContent = state.results.length ? `${state.results.length} results` : '';
      setStatus('Search cancelled.', '');
      announce('Search cancelled');
      placeCancel('transfer');
      syncDisabledUi();
      return;
    }

    if (jobId && useDesktop) {
      try {
        await bridge.cancel(jobId);
        if (state.job && state.job.status === 'ready' && typeof bridge.complete === 'function') {
          await bridge.complete(jobId);
        }
      } catch (error) {
        /* Even if the bridge call fails, the local UI returns to a clean state. */
      }
    } else if (jobId && address) {
      try {
        await requestJson(address, `/api/downloads/${encodeURIComponent(jobId)}`, { method: 'DELETE' });
      } catch (error) {
        /* Even if the Pi is unreachable, the local UI returns to a clean state. */
      }
    }
    resetAfterCancel(wasSaving ? 'Download cancelled. The local save did not finish.' : 'Download cancelled.');
    announce('Download cancelled');
  }

  function onQualityInput() {
    const index = Math.max(0, Math.min(QUALITY_OPTIONS.length - 1, Number(qualityInput.value) || 0));
    state.quality = QUALITY_OPTIONS[index];
    persist();
    syncQualityUi();
  }

  function onFormatChange() {
    state.format = formatSelect.value === 'video' ? 'video' : 'audio';
    persist();
    syncQualityUi();
  }

  function onSourceChange(event) {
    const value = event && event.target ? event.target.value : state.source;
    if (!SOURCES.has(value)) return;
    state.source = value;
    persist();
    syncSourceUi();
    if (state.source === 'link') {
      // Keep results visible but clear the search selection to avoid confusion.
      state.selectedResult = null;
      syncSelectedUi();
    }
  }

  function onPiInputChange() {
    const address = normalizePiAddress(piInput.value);
    if (address) {
      state.piAddress = address;
      state.piCollapsed = true;
      persist();
      setPiStatus('Saved. Test the connection before downloading.', '');
    } else if (!piInput.value.trim()) {
      state.piAddress = '';
      state.piCollapsed = false;
      persist();
      setPiStatus('Downloads need Tailscale connected on the Pi and this device.', '');
    } else {
      state.piCollapsed = false;
      setPiStatus('Use an HTTPS address, or http://localhost for local testing.', 'error');
    }
    syncPiSetupUi();
  }

  function onChangePiClick() {
    state.piCollapsed = false;
    syncPiSetupUi();
    if (piInput && typeof piInput.focus === 'function') piInput.focus();
  }

  function onFormSubmit(event) {
    event.preventDefault();
    if (isBusy()) return;
    if (state.source === 'search') {
      searchYouTube(queryInput.value);
    } else {
      startDownload(queryInput.value);
    }
  }

  function onResultsClick(event) {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    const button = target.closest('.download-result-select');
    if (!button) return;
    const id = button.dataset.selectVideoId;
    const video = state.results.find((item) => String(item.id) === String(id));
    if (!video) return;
    if (state.selectedResult && String(state.selectedResult.id) === String(video.id)) {
      selectResult(null);
    } else {
      selectResult(video);
    }
  }

  function onStartSelected() {
    if (!state.selectedResult || isBusy()) return;
    const url = watchUrlFor(state.selectedResult);
    startDownload(url);
  }

  function onClearSelected() {
    if (isBusy()) return;
    selectResult(null);
  }

  function onTabChanged(event) {
    const detail = event && event.detail ? event.detail : {};
    const view = detail.tab || detail.view;
    if (view !== 'download') return;
    if (!isBusy() && !state.jobId && state.status !== 'error') {
      syncPiSetupUi();
      syncQualityUi();
      syncSourceUi();
      syncSelectedUi();
    }
  }

  // ---- initial render ------------------------------------------------------
  syncPiSetupUi();
  if (useDesktop) {
    if (engineNote) engineNote.hidden = false;
    if (engineStatus) {
      engineStatus.textContent = 'Downloads run on this device. The engine installs automatically the first time you download.';
    }
    if (typeof bridge.onProgress === 'function') {
      try {
        const unsubscribe = bridge.onProgress((payload) => {
          if (state.destroyed || !payload || typeof payload !== 'object') return;
          if (!state.jobId || String(payload.jobId || '') !== String(state.jobId)) return;
          if (payload.status === 'ready' || payload.status === 'failed' || payload.status === 'cancelled') return;
          state.job = normalizeBridgeJob(payload, state.jobId);
          setProgressUi(state.job);
        });
        if (typeof unsubscribe === 'function') state.unsubscribeProgress = unsubscribe;
      } catch (error) {
        /* Progress polling remains available if the subscription cannot be created. */
      }
    }
  } else if (engineNote) {
    engineNote.hidden = true;
  }
  if (piInput) piInput.value = state.piAddress;
  if (piTest) piTest.addEventListener('click', testConnection);
  if (piChange) piChange.addEventListener('click', onChangePiClick);
  if (piInput) piInput.addEventListener('change', onPiInputChange);
  sourceRadios.forEach((radio) => radio.addEventListener('change', onSourceChange));
  formatSelect.addEventListener('change', onFormatChange);
  qualityInput.addEventListener('input', onQualityInput);
  form.addEventListener('submit', onFormSubmit);
  if (cancelButton) cancelButton.addEventListener('click', cancelActive);
  if (startSelectedButton) startSelectedButton.addEventListener('click', onStartSelected);
  if (clearSelectedButton) clearSelectedButton.addEventListener('click', onClearSelected);
  if (resultsList) resultsList.addEventListener('click', onResultsClick);
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener(TAB_CHANGE_EVENT, onTabChanged);
  }

  syncSourceUi();
  syncQualityUi();
  syncSelectedUi();
  syncDisabledUi();

  return {
    getState: () => ({
      source: state.source,
      format: state.format,
      quality: state.quality,
      status: state.status,
      jobId: state.jobId,
      results: state.results.slice(),
      selectedResult: state.selectedResult,
      piAddress: state.piAddress,
    }),
    setSource: (source) => {
      if (!SOURCES.has(source) || isBusy()) return;
      state.source = source;
      persist();
      syncSourceUi();
    },
    setQuality: (height) => {
      if (!QUALITY_OPTIONS.includes(Number(height)) || isBusy()) return;
      state.quality = Number(height);
      persist();
      syncQualityUi();
    },
    search: (query) => searchYouTube(query),
    startDownload: (url) => startDownload(url),
    cancel: () => cancelActive(),
    testConnection: () => testConnection(),
    destroy() {
      if (state.destroyed) return;
      state.destroyed = true;
      state.requestToken += 1;
      stopPolling();
      abortRequest();
      if (piTest) piTest.removeEventListener('click', testConnection);
      if (piChange) piChange.removeEventListener('click', onChangePiClick);
      if (piInput) piInput.removeEventListener('change', onPiInputChange);
      sourceRadios.forEach((radio) => radio.removeEventListener('change', onSourceChange));
      formatSelect.removeEventListener('change', onFormatChange);
      qualityInput.removeEventListener('input', onQualityInput);
      form.removeEventListener('submit', onFormSubmit);
      if (cancelButton) cancelButton.removeEventListener('click', cancelActive);
      if (startSelectedButton) startSelectedButton.removeEventListener('click', onStartSelected);
      if (clearSelectedButton) clearSelectedButton.removeEventListener('click', onClearSelected);
      if (resultsList) resultsList.removeEventListener('click', onResultsClick);
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener(TAB_CHANGE_EVENT, onTabChanged);
      }
      if (typeof state.unsubscribeProgress === 'function') {
        try { state.unsubscribeProgress(); } catch (error) { /* already released */ }
        state.unsubscribeProgress = null;
      }
    },
  };
}
