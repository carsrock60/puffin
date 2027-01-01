import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';
import {
  initDownload,
  readDownloadPreferences,
  writeDownloadPreferences,
  normalizePiAddress,
  qualityLabel,
  isAllowedYouTubeUrl,
  QUALITY_OPTIONS,
  DOWNLOAD_PREFERENCES_KEY,
  LEGACY_PI_ADDRESS_KEY,
} from '../src/download.js';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
const active = [];

const flush = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

function createDownload(window, options = {}) {
  const { document } = window;
  const api = initDownload(document, window, options);
  const env = { window, document, api };
  active.push(env);
  return env;
}

function createDom({ seedStorage } = {}) {
  const dom = new JSDOM(indexHtml, { url: 'http://localhost/', runScripts: 'outside-only', pretendToBeVisual: true });
  const { window } = dom;
  if (seedStorage) {
    Object.entries(seedStorage).forEach(([key, value]) => window.localStorage.setItem(key, value));
  }
  active.push({ dom, window });
  return window;
}

afterEach(() => {
  while (active.length) {
    const env = active.pop();
    if (env.api && typeof env.api.destroy === 'function') env.api.destroy();
    if (env.dom) env.dom.window.close();
    else if (env.window && env.window.close) env.window.close();
  }
});

describe('Download helpers & preferences', () => {
  it('normalizes Pi addresses, quality labels and allowed YouTube URLs', () => {
    expect(normalizePiAddress('https://pi.example.ts.net/')).toBe('https://pi.example.ts.net');
    expect(normalizePiAddress('http://localhost:8080/api/')).toBe('http://localhost:8080/api');
    expect(normalizePiAddress('http://example.com')).toBe('');
    expect(normalizePiAddress('https://user:pass@example.com')).toBe('');
    expect(qualityLabel(240)).toBe('240p');
    expect(qualityLabel(2160)).toBe('4K');
    expect(QUALITY_OPTIONS).toEqual([240, 360, 480, 720, 1080, 1440, 2160]);
    expect(isAllowedYouTubeUrl('https://www.youtube.com/watch?v=abc123')).toBe(true);
    expect(isAllowedYouTubeUrl('https://youtu.be/abc123')).toBe(true);
    expect(isAllowedYouTubeUrl('http://www.youtube.com/watch?v=abc123')).toBe(false);
    expect(isAllowedYouTubeUrl('https://example.com/watch?v=abc123')).toBe(false);
  });

  it('persists preferences and falls back to the legacy Pi address key', () => {
    const window = createDom({
      seedStorage: { [LEGACY_PI_ADDRESS_KEY]: 'https://legacy-pi.ts.net/' },
    });
    const prefs = readDownloadPreferences(window);
    expect(prefs.piAddress).toBe('https://legacy-pi.ts.net');
    expect(prefs.format).toBe('audio');
    expect(prefs.quality).toBe(720);
    expect(prefs.source).toBe('link');

    writeDownloadPreferences(window, {
      piAddress: 'https://new-pi.ts.net/',
      format: 'video',
      quality: 1080,
      source: 'search',
    });
    const saved = JSON.parse(window.localStorage.getItem(DOWNLOAD_PREFERENCES_KEY));
    expect(saved).toMatchObject({
      piAddress: 'https://new-pi.ts.net',
      format: 'video',
      quality: 1080,
      source: 'search',
    });
    expect(readDownloadPreferences(window).piAddress).toBe('https://new-pi.ts.net');
  });
});

describe('Download workspace interactions', () => {
  it('switches source, maps the resolution slider and persists choices', async () => {
    const window = createDom();
    const { document, api } = createDownload(window);

    expect(api.getState().source).toBe('link');
    expect(document.getElementById('download-submit').textContent).toBe('Download');
    expect(document.getElementById('download-quality').disabled).toBe(true);
    expect(document.getElementById('download-quality-value').textContent).toBe('720p');
    expect(document.querySelector('.download-quality-field').hidden).toBe(true);
    expect(document.getElementById('download-format-hint').textContent).toContain('source format');

    const searchRadio = document.querySelector('input[name="download-source"][value="search"]');
    searchRadio.checked = true;
    change(window, searchRadio);
    expect(api.getState().source).toBe('search');
    expect(document.getElementById('download-query-label').textContent).toBe('Search YouTube');
    expect(document.getElementById('download-query').type).toBe('search');
    expect(document.getElementById('download-submit').textContent).toBe('Search YouTube');

    const format = document.getElementById('download-format');
    change(window, format, 'video');
    expect(api.getState().format).toBe('video');
    expect(document.querySelector('.download-quality-field').hidden).toBe(false);
    expect(document.getElementById('download-format-hint').textContent).toContain('resolution');
    const quality = document.getElementById('download-quality');
    expect(quality.disabled).toBe(false);
    expect(quality.getAttribute('aria-disabled')).toBe('false');
    expect(quality.getAttribute('aria-valuetext')).toBe('720p');

    quality.value = '6';
    quality.dispatchEvent(new window.Event('input', { bubbles: true }));
    expect(api.getState().quality).toBe(2160);
    expect(document.getElementById('download-quality-value').textContent).toBe('4K');
    expect(quality.getAttribute('aria-valuetext')).toBe('4K');
    expect(quality.style.getPropertyValue('--range-progress')).toBe('100%');

    const stored = JSON.parse(window.localStorage.getItem(DOWNLOAD_PREFERENCES_KEY));
    expect(stored).toMatchObject({ source: 'search', format: 'video', quality: 2160 });

    // Audio format hides the resolution group again while retaining its value.
    change(window, format, 'audio');
    expect(quality.disabled).toBe(true);
    expect(document.querySelector('.download-quality-field').hidden).toBe(true);
    expect(api.getState().quality).toBe(2160);
  });

  it('collapses a configured Pi setup into a summary and expands it on Change', () => {
    const window = createDom();
    const { document } = createDownload(window);
    document.getElementById('download-panel').hidden = false;
    const input = document.getElementById('download-pi-address');
    const field = document.querySelector('.download-pi-field');
    const summary = document.getElementById('download-pi-summary');
    expect(field.hidden).toBe(false);
    expect(summary.hidden).toBe(true);

    input.value = 'https://pi.example.ts.net/';
    change(window, input);
    expect(summary.hidden).toBe(false);
    expect(field.hidden).toBe(true);
    expect(document.getElementById('download-pi-summary-address').textContent).toBe('https://pi.example.ts.net');
    expect(document.getElementById('download-pi-status').hidden).toBe(false);
    expect(document.getElementById('download-pi-status').closest('.download-pi-field')).toBeNull();

    click(window, document.getElementById('download-pi-change'));
    expect(field.hidden).toBe(false);
    expect(summary.hidden).toBe(true);
    expect(document.activeElement).toBe(input);

    input.value = '';
    change(window, input);
    expect(field.hidden).toBe(false);
    expect(summary.hidden).toBe(true);
  });

  it('keeps search cancel reachable and places transfer cancel below the bar', async () => {
    const window = createDom();
    let resolveSearch;
    const fetchImpl = async (url) => {
      if (url.includes('/api/search')) {
        return new Promise((resolve) => {
          resolveSearch = () => resolve(jsonResponse({ videos: [] }));
        });
      }
      if (url.endsWith('/api/downloads') && (url.includes('downloads'))) {
        return jsonResponse({ id: 'job-3', status: 'downloading', stage: 'downloading', progress: 40, size: 2048, filename: 'Song.m4a' });
      }
      if (url.endsWith('/api/downloads/job-3') && !url.includes('file')) {
        return jsonResponse({ id: 'job-3', status: 'downloading', stage: 'downloading', progress: 40, size: 2048, filename: 'Song.m4a' });
      }
      return jsonResponse({});
    };
    const { document, api } = createDownload(window, {
      fetchImpl,
      store: { importFiles: async () => ({ tracks: [] }) },
    });
    const piInput = document.getElementById('download-pi-address');
    piInput.value = 'https://pi.example.ts.net';
    change(window, piInput);

    const cancel = document.getElementById('download-cancel');
    api.setSource('search');
    const searchPromise = api.search('Harbor');
    expect(cancel.parentElement.classList.contains('download-form-actions')).toBe(true);
    expect(cancel.hidden).toBe(false);
    click(window, cancel);
    await flush();
    expect(api.getState().status).toBe('idle');
    resolveSearch();
    await searchPromise;
    await flush();

    await api.startDownload('https://www.youtube.com/watch?v=vid12345678');
    expect(document.getElementById('download-transfer').hidden).toBe(false);
    expect(cancel.parentElement.classList.contains('download-progress-meta')).toBe(true);
    const name = document.getElementById('download-current-name');
    const bar = document.getElementById('download-progress');
    expect(name.compareDocumentPosition(bar) & window.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.getElementById('download-progress-bytes').textContent).toContain('of 2.00 KB');
    await api.cancel();
  });

  it('searches YouTube, selects a result and downloads it into the library', async () => {
    const window = createDom();
    const calls = [];
    const imported = [];
    let jobPolls = 0;
    const fetchImpl = async (url, init = {}) => {
      const method = (init.method || 'GET').toUpperCase();
      calls.push({ url, method, body: init.body ? JSON.parse(init.body) : null });
      if (url.endsWith('/api/search?q=Harbor')) {
        return jsonResponse({
          videos: [
            { id: 'vid12345678', title: 'Harbor Lights', channel: 'Coastal Static', duration: 222, thumbnail: 'https://i.ytimg.com/vi/vid12345678/hq.jpg' },
            { id: 'vid87654321', title: 'Other Song', channel: 'Someone', duration: 100, thumbnail: '' },
          ],
        });
      }
      if (url.endsWith('/api/downloads') && method === 'POST') {
        return jsonResponse({ id: 'job-1', status: 'queued', stage: 'queued', progress: 0 });
      }
      if (url.endsWith('/api/downloads/job-1') && method === 'GET') {
        jobPolls += 1;
        return jsonResponse({ id: 'job-1', status: 'ready', stage: 'ready', progress: 100, filename: 'Harbor Lights.m4a', size: 2048, speed: '1.2 MB/s', eta: '0s' });
      }
      if (url.endsWith('/api/downloads/job-1/file')) {
        const blob = new window.Blob(['audio-bytes'], { type: 'audio/mp4' });
        return {
          ok: true,
          blob: async () => blob,
          headers: { get: (name) => (name.toLowerCase() === 'x-download-name' ? encodeURIComponent('Harbor Lights.m4a') : null) },
        };
      }
      if (url.endsWith('/api/downloads/job-1/complete')) {
        return jsonResponse({ ok: true });
      }
      return jsonResponse({ detail: 'not found' }, { ok: false, status: 404 });
    };
    const store = {
      importFiles: async (files) => {
        imported.push(...files);
        return { tracks: [{ id: 't-new', title: 'Harbor Lights' }], skipped: 0 };
      },
    };
    const { document } = createDownload(window, { fetchImpl, store });

    const piInput = document.getElementById('download-pi-address');
    piInput.value = 'https://pi.example.ts.net';
    change(window, piInput);

    const searchRadio = document.querySelector('input[name="download-source"][value="search"]');
    searchRadio.checked = true;
    change(window, searchRadio);
    document.getElementById('download-query').value = 'Harbor';
    submit(window, document.getElementById('download-form'));
    await flush();

    const results = document.querySelectorAll('#download-results .download-result');
    expect(results).toHaveLength(2);
    expect(document.getElementById('download-results-section').hidden).toBe(false);
    expect(document.getElementById('download-results-status').textContent).toBe('2 results');
    const preview = results[0].querySelector('.download-result-preview');
    expect(preview.href).toBe('https://www.youtube.com/watch?v=vid12345678');

    const selectButton = results[0].querySelector('.download-result-select');
    click(window, selectButton);
    expect(selectButton.getAttribute('aria-pressed')).toBe('true');
    expect(document.getElementById('download-selected').hidden).toBe(false);
    expect(document.querySelector('#download-selected .download-selected-title').textContent).toBe('Harbor Lights');

    click(window, document.getElementById('download-start-selected'));
    await sleep(320);
    await flush();

    const createCall = calls.find((call) => call.url.endsWith('/api/downloads') && call.method === 'POST');
    expect(createCall).toBeTruthy();
    expect(createCall.body.url).toBe('https://www.youtube.com/watch?v=vid12345678');
    expect(createCall.body.kind).toBe('audio');
    expect(createCall.body.video_height).toBe(720);
    expect(Array.isArray(createCall.body.supported_audio_formats)).toBe(true);
    expect(jobPolls).toBeGreaterThanOrEqual(1);
    expect(calls.some((call) => call.url.endsWith('/api/downloads/job-1/file'))).toBe(true);
    expect(calls.some((call) => call.url.endsWith('/api/downloads/job-1/complete') && call.method === 'POST')).toBe(true);
    expect(imported).toHaveLength(1);
    expect(imported[0].name).toBe('Harbor Lights.m4a');
    expect(document.getElementById('download-status').textContent).toContain('Saved Harbor Lights.m4a');
    expect(document.getElementById('download-detail-stage').textContent).toBe('Saved to library');
  });

  it('cancels an active download, resets the UI and calls DELETE', async () => {
    const window = createDom();
    const calls = [];
    const fetchImpl = async (url, init = {}) => {
      const method = (init.method || 'GET').toUpperCase();
      calls.push({ url, method });
      if (url.endsWith('/api/downloads') && method === 'POST') {
        return jsonResponse({ id: 'job-2', status: 'queued', stage: 'queued', progress: 0 });
      }
      if (url.endsWith('/api/downloads/job-2') && method === 'DELETE') {
        return jsonResponse({ ok: true });
      }
      if (url.endsWith('/api/downloads/job-2') && method === 'GET') {
        return jsonResponse({ id: 'job-2', status: 'downloading', stage: 'downloading', progress: 40, filename: 'Song.m4a' });
      }
      return jsonResponse({ detail: 'not found' }, { ok: false, status: 404 });
    };
    const { document, api } = createDownload(window, { fetchImpl, store: { importFiles: async () => ({ tracks: [] }) } });

    const piInput = document.getElementById('download-pi-address');
    piInput.value = 'https://pi.example.ts.net';
    change(window, piInput);

    await api.startDownload('https://www.youtube.com/watch?v=vid12345678');
    expect(api.getState().status).toBe('downloading');
    expect(document.getElementById('download-transfer').hidden).toBe(false);
    const cancel = document.getElementById('download-cancel');
    expect(cancel.hidden).toBe(false);
    expect(cancel.closest('.download-progress-meta')).toBeTruthy();

    click(window, cancel);
    await flush();
    expect(calls.some((call) => call.url.endsWith('/api/downloads/job-2') && call.method === 'DELETE')).toBe(true);
    expect(api.getState().status).toBe('idle');
    expect(api.getState().jobId).toBeNull();
    expect(document.getElementById('download-transfer').hidden).toBe(true);
    expect(document.getElementById('download-progress').value).toBe(0);
    expect(document.getElementById('download-progress-label').textContent).toBe('0%');
    expect(cancel.hidden).toBe(true);
    expect(document.getElementById('download-status').textContent).toBe('Download cancelled.');
    expect(document.getElementById('download-query').disabled).toBe(false);

    await sleep(280);
    expect(api.getState().status).toBe('idle');
  });

  it('tests the Pi connection and reports failures', async () => {
    const window = createDom();
    let healthOk = true;
    const fetchImpl = async (url) => {
      if (url.endsWith('/api/health')) {
        return healthOk ? jsonResponse({ ok: true }) : jsonResponse({ detail: 'Pi unavailable' }, { ok: false, status: 503 });
      }
      return jsonResponse({}, { ok: false });
    };
    const { document } = createDownload(window, { fetchImpl });
    document.getElementById('download-pi-address').value = 'https://pi.example.ts.net';
    click(window, document.getElementById('download-pi-test'));
    await flush();
    expect(document.getElementById('download-pi-status').textContent).toContain('Connected');
    expect(document.getElementById('download-pi-status').dataset.state).toBe('online');

    healthOk = false;
    click(window, document.getElementById('download-pi-test'));
    await flush();
    expect(document.getElementById('download-pi-status').textContent).toBe('Pi unavailable');
    expect(document.getElementById('download-pi-status').dataset.state).toBe('error');
  });
});
describe('Desktop downloader bridge', () => {
  it('hides the Pi address field and downloads through the Electron bridge', async () => {
    const window = createDom();
    const calls = { getInfo: 0, search: [], start: [], getStatus: [], complete: [], cancel: [], fetch: [] };
    const imported = [];
    let progressListener = null;
    let unsubscribed = false;
    const bridge = {
      isDesktop: true,
      downloads: {
        getInfo: async () => {
          calls.getInfo += 1;
          return { engine: 'yt-dlp 2026.01.01', installed: true, ffmpeg: true };
        },
        search: async (query) => {
          calls.search.push(query);
          return {
            videos: [
              { id: 'vid12345678', title: 'Harbor Lights', channel: 'Coastal Static', duration: 222, thumbnail: '' },
            ],
          };
        },
        start: async (options) => {
          calls.start.push(options);
          return { jobId: 'd1' };
        },
        getStatus: async (jobId) => {
          calls.getStatus.push(jobId);
          return {
            jobId,
            status: 'ready',
            stage: 'completed',
            progress: 100,
            filename: 'Harbor Lights.m4a',
            size: 2048,
            mime: 'audio/mp4',
          };
        },
        complete: async (jobId) => {
          calls.complete.push(jobId);
          return true;
        },
        cancel: async (jobId) => {
          calls.cancel.push(jobId);
          return true;
        },
        onProgress: (listener) => {
          progressListener = listener;
          return () => {
            unsubscribed = true;
            progressListener = null;
          };
        },
      },
    };
    window.puffinDesktop = bridge;
    const fetchImpl = async (url, init) => {
      calls.fetch.push({ url, hasSignal: Boolean(init && init.signal) });
      const blob = new window.Blob(['audio-bytes'], { type: 'audio/mp4' });
      return {
        ok: true,
        blob: async () => blob,
        headers: {
          get: (name) => (name.toLowerCase() === 'content-disposition'
            ? "attachment; filename*=UTF-8''Harbor%20Lights.m4a"
            : null),
        },
      };
    };
    const store = {
      importFiles: async (files) => {
        imported.push(...files);
        return { tracks: [{ id: 't-new', title: 'Harbor Lights' }], skipped: 0 };
      },
    };
    const { document, api } = createDownload(window, { fetchImpl, store });

    expect(document.querySelector('.download-pi-field').hidden).toBe(true);
    expect(document.getElementById('download-engine-note').hidden).toBe(false);
    expect(typeof progressListener).toBe('function');

    click(window, document.getElementById('download-pi-test'));
    await flush();
    expect(calls.getInfo).toBe(1);
    const engineStatus = document.getElementById('download-engine-status');
    expect(engineStatus.dataset.state).toBe('online');
    expect(engineStatus.textContent).toContain('Ready on this device');
    expect(engineStatus.textContent).toContain('yt-dlp 2026.01.01');

    const searchRadio = document.querySelector('input[name="download-source"][value="search"]');
    searchRadio.checked = true;
    change(window, searchRadio);
    document.getElementById('download-query').value = 'Harbor';
    submit(window, document.getElementById('download-form'));
    await flush();

    expect(calls.search).toEqual(['Harbor']);
    const results = document.querySelectorAll('#download-results .download-result');
    expect(results).toHaveLength(1);
    const selectButton = results[0].querySelector('.download-result-select');
    click(window, selectButton);
    click(window, document.getElementById('download-start-selected'));
    await sleep(320);
    await flush();

    expect(calls.start).toHaveLength(1);
    expect(calls.start[0]).toMatchObject({
      target: 'https://www.youtube.com/watch?v=vid12345678',
      kind: 'audio',
      videoHeight: 720,
    });
    expect(typeof calls.start[0].subtitleLanguage).toBe('string');
    expect(calls.fetch).toHaveLength(1);
    expect(calls.fetch[0]).toEqual({ url: 'puffin-media://download/d1', hasSignal: true });
    expect(calls.complete).toEqual(['d1']);
    expect(imported).toHaveLength(1);
    expect(imported[0].name).toBe('Harbor Lights.m4a');
    expect(imported[0].type).toBe('audio/mp4');
    expect(document.getElementById('download-status').textContent).toContain('Saved Harbor Lights.m4a');

    api.destroy();
    expect(unsubscribed).toBe(true);
  });

  it('streams progress events, cancels through the bridge, and reports engine info failures', async () => {
    const window = createDom();
    let progressListener = null;
    const calls = { start: [], getStatus: [], cancel: [] };
    const bridge = {
      isDesktop: true,
      downloads: {
        getInfo: async () => { throw new Error('Engine unavailable'); },
        search: async () => [],
        start: async (options) => {
          calls.start.push(options);
          return { jobId: 'd2' };
        },
        getStatus: async (jobId) => {
          calls.getStatus.push(jobId);
          return {
            jobId,
            status: 'downloading',
            stage: 'downloading',
            progress: 40,
            filename: 'Song.m4a',
            mime: 'audio/mp4',
          };
        },
        complete: async () => true,
        cancel: async (jobId) => {
          calls.cancel.push(jobId);
          return true;
        },
        onProgress: (listener) => {
          progressListener = listener;
          return () => { progressListener = null; };
        },
      },
    };
    window.puffinDesktop = bridge;
    const { document, api } = createDownload(window, {
      fetchImpl: async () => ({ ok: false }),
      store: { importFiles: async () => ({ tracks: [] }) },
    });

    click(window, document.getElementById('download-pi-test'));
    await flush();
    const engineStatus = document.getElementById('download-engine-status');
    expect(engineStatus.dataset.state).toBe('error');
    expect(engineStatus.textContent).toBe('Engine unavailable');

    await api.startDownload('https://www.youtube.com/watch?v=vid12345678');
    expect(calls.start).toHaveLength(1);
    expect(api.getState().status).toBe('downloading');
    expect(document.getElementById('download-transfer').hidden).toBe(false);

    progressListener({ jobId: 'd2', status: 'downloading', stage: 'downloading', progress: 70, filename: 'Song.m4a' });
    expect(document.getElementById('download-progress-label').textContent).toBe('70%');

    // Progress for a different job is ignored.
    progressListener({ jobId: 'other', status: 'downloading', stage: 'downloading', progress: 5 });
    expect(document.getElementById('download-progress-label').textContent).toBe('70%');

    click(window, document.getElementById('download-cancel'));
    await flush();
    expect(calls.cancel).toEqual(['d2']);
    expect(api.getState().status).toBe('idle');
    expect(api.getState().jobId).toBeNull();
    expect(document.getElementById('download-transfer').hidden).toBe(true);
  });
});

