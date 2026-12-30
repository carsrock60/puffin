import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const indexHtml = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');

const mockState = {
  instances: [],
  shouldThrow: false,
  handleRemovals: 0,
};

vi.mock('@daniluk/liquid-glass/browser', () => {
  class MockLiquidGlass {
    constructor(options) {
      if (mockState.shouldThrow) throw new Error('WebGL unavailable');
      this.options = options;
      this.added = [];
      this.captures = 0;
      this.destroyed = false;
      this.capture = vi.fn(() => { this.captures += 1; });
      this.add = vi.fn((el, opts) => {
        const handle = {
          el,
          opts,
          remove: vi.fn(() => { mockState.handleRemovals += 1; }),
        };
        this.added.push(handle);
        return handle;
      });
      mockState.instances.push(this);
    }
    destroy() {
      this.destroyed = true;
    }
  }
  return { LiquidGlass: MockLiquidGlass };
});

const { initLiquidGlass } = await import('../src/glass.js');

const active = [];

function createEnv({
  reducedSystem = false,
  reducedAttr = false,
  desktop = true,
  finePointer = true,
  dark = false,
} = {}) {
  const dom = new JSDOM(indexHtml, { url: 'http://localhost/', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;

  const media = new Map();
  const makeMql = (query, matches) => {
    const listeners = new Set();
    const mql = {
      matches,
      media: query,
      addEventListener(type, listener) { if (type === 'change') listeners.add(listener); },
      removeEventListener(type, listener) { if (type === 'change') listeners.delete(listener); },
      addListener(listener) { listeners.add(listener); },
      removeListener(listener) { listeners.delete(listener); },
      set(next) {
        mql.matches = next;
        for (const listener of Array.from(listeners)) listener({ matches: next, media: query });
      },
    };
    media.set(query, mql);
    return mql;
  };

  makeMql('(min-width: 1024px)', desktop);
  makeMql('(min-width: 1024px) and (hover: hover) and (pointer: fine)', desktop && finePointer);
  makeMql('(prefers-reduced-motion: reduce)', reducedSystem);
  window.matchMedia = (query) => media.get(query) || makeMql(query, false);
  window.getComputedStyle = () => ({
    getPropertyValue: (name) => (name === '--page' ? (dark ? 'rgb(13, 14, 16)' : 'rgb(250, 250, 250)') : name === '--accent' ? 'rgb(163, 230, 53)' : ''),
  });

  if (reducedAttr) document.documentElement.dataset.reduceMotion = 'true';
  if (dark) document.documentElement.classList.add('dark');

  const api = initLiquidGlass(document, window);
  const env = {
    dom, window, document, api,
    media: (q) => media.get(q),
    destroy() {
      if (api) api.destroy();
      dom.window.close();
    },
  };
  active.push(env);
  return env;
}

afterEach(() => {
  while (active.length) active.pop().destroy();
  mockState.instances.length = 0;
  mockState.shouldThrow = false;
  mockState.handleRemovals = 0;
});

describe('liquid glass material layer', () => {
  it('returns null when the shell landmarks are missing', () => {
    const dom = new JSDOM('<html><body></body></html>', { url: 'http://localhost/' });
    const { window } = dom;
    window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
    expect(initLiquidGlass(window.document, window)).toBeNull();
    dom.window.close();
  });

  it('mounts topbar, desktop sidebar, and nav lens on the stage base', () => {
    const { document, window, api } = createEnv();
    const docEl = document.documentElement;
    expect(docEl.classList.contains('glass-ready')).toBe(true);
    expect(docEl.dataset.glass).toBe('webgl');
    expect(mockState.instances).toHaveLength(1);
    const glass = mockState.instances[0];
    const stage = document.querySelector('.app-stage');

    expect(glass.options.bgElement).toBe(stage);
    expect(glass.options.zIndex).toBe(10);
    expect(typeof glass.options.bgRenderer).toBe('function');
    expect(glass.options.params.bezelWidth).toBe(26);

    const els = glass.added.map((handle) => handle.el);
    expect(els).toContain(document.querySelector('.topbar'));
    expect(els).toContain(document.getElementById('app-sidebar'));
    expect(els).toContain(document.querySelector('.nav-lens'));
    expect(glass.added.every((handle) => handle.opts.locked === true)).toBe(true);

    // bgRenderer paints the flat page tone only (no accent wash).
    const calls = [];
    const ctx = {
      save() {}, restore() {},
      fillRect: (...args) => calls.push(args),
      createRadialGradient: () => ({ addColorStop() {} }),
    };
    glass.options.bgRenderer(ctx, 800, 600);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toEqual([0, 0, 800, 600]);

    // Tab changes trigger a recapture.
    const before = glass.captures;
    document.dispatchEvent(new window.CustomEvent('puffin:tab-changed'));
    return new Promise((resolve) => {
      setTimeout(() => {
        expect(glass.captures).toBeGreaterThan(before);
        expect(api.isActive()).toBe(true);
        resolve();
      }, 900);
    });
  }, 4000);

  it('skips WebGL and uses the reduced fallback when motion is reduced', () => {
    const { document, api } = createEnv({ reducedSystem: true });
    expect(mockState.instances).toHaveLength(0);
    expect(document.documentElement.classList.contains('glass-ready')).toBe(false);
    expect(document.documentElement.dataset.glass).toBe('reduced');
    expect(api.isActive()).toBe(false);
  });

  it('respects the persisted data-reduce-motion attribute and toggles back', () => {
    const { document } = createEnv({ reducedAttr: true });
    const docEl = document.documentElement;
    expect(docEl.dataset.glass).toBe('reduced');
    expect(mockState.instances).toHaveLength(0);

    docEl.dataset.reduceMotion = 'false';
    return new Promise((resolve) => {
      setTimeout(() => {
        expect(docEl.dataset.glass).toBe('webgl');
        expect(mockState.instances).toHaveLength(1);
        // Back to reduced tears the shader down.
        docEl.dataset.reduceMotion = 'true';
        setTimeout(() => {
          expect(docEl.dataset.glass).toBe('reduced');
          expect(docEl.classList.contains('glass-ready')).toBe(false);
          expect(mockState.instances[0].destroyed).toBe(true);
          resolve();
        }, 30);
      }, 30);
    });
  });

  it('falls back to CSS glass when the shader cannot initialize', () => {
    mockState.shouldThrow = true;
    const { document, api } = createEnv();
    expect(document.documentElement.classList.contains('glass-ready')).toBe(false);
    expect(document.documentElement.dataset.glass).toBe('fallback');
    expect(api.isActive()).toBe(false);
  });

  it('omits desktop-only glass layers below the desktop breakpoint', () => {
    const { document, media, window } = createEnv({ desktop: false });
    const glass = mockState.instances[0];
    let els = glass.added.map((handle) => handle.el);
    expect(els).toEqual([document.querySelector('.topbar')]);
    expect(document.documentElement.dataset.glass).toBe('webgl');

    media('(min-width: 1024px)').set(true);
    els = glass.added.map((handle) => handle.el);
    expect(els).toContain(document.getElementById('app-sidebar'));
    expect(els).toContain(document.querySelector('.nav-lens'));

    media('(min-width: 1024px)').set(false);
    window.document.dispatchEvent(new window.Event('resize'));
    expect(mockState.handleRemovals).toBeGreaterThanOrEqual(2);
  });

  it('cleans up the canvas, state, and observers on destroy', () => {
    const { document, api } = createEnv();
    const docEl = document.documentElement;
    api.destroy();
    expect(mockState.instances[0].destroyed).toBe(true);
    expect(docEl.classList.contains('glass-ready')).toBe(false);
    expect(docEl.dataset.glass).toBeUndefined();
    expect(api.isActive()).toBe(false);
  });
});
