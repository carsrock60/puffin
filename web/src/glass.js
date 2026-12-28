/* Liquid glass material layer (@daniluk/liquid-glass).
 * Renders the floating sidebar slab, topbar island, and active-nav lens with
 * a WebGL shader that refracts the live .app-stage behind them. Falls back to
 * the CSS glass material when WebGL is unavailable or motion is reduced. */
import { LiquidGlass } from '@daniluk/liquid-glass/browser';

export const GLASS_DESKTOP_QUERY = '(min-width: 1024px)';
export const GLASS_FINE_POINTER_QUERY = '(min-width: 1024px) and (hover: hover) and (pointer: fine)';
export const GLASS_MAX_ELEMENTS = 16;

function getMedia(win, query) {
  if (!win || typeof win.matchMedia !== 'function') return null;
  try {
    return win.matchMedia(query);
  } catch (error) {
    return null;
  }
}

function addMediaListener(media, listener) {
  if (!media) return;
  if (typeof media.addEventListener === 'function') media.addEventListener('change', listener);
  else if (typeof media.addListener === 'function') media.addListener(listener);
}

function removeMediaListener(media, listener) {
  if (!media) return;
  if (typeof media.removeEventListener === 'function') media.removeEventListener('change', listener);
  else if (typeof media.removeListener === 'function') media.removeListener(listener);
}

function prefersReducedMotion(doc, win) {
  if (doc && doc.documentElement && doc.documentElement.dataset.reduceMotion === 'true') return true;
  const media = getMedia(win, '(prefers-reduced-motion: reduce)');
  return Boolean(media && media.matches);
}

export function initLiquidGlass(doc = document, win = window) {
  const docEl = doc.documentElement;
  const stage = doc.querySelector('.app-stage');
  const shellEl = doc.querySelector('.app-shell');
  const sidebar = doc.getElementById('app-sidebar');
  const topbar = doc.querySelector('.topbar');
  const navLens = doc.querySelector('.nav-lens');
  if (!docEl || !stage || !topbar) return null;

  const desktopMedia = getMedia(win, GLASS_DESKTOP_QUERY);
  const fineMedia = getMedia(win, GLASS_FINE_POINTER_QUERY);
  const reduceMedia = getMedia(win, '(prefers-reduced-motion: reduce)');

  const state = {
    glass: null,
    topbarHandle: null,
    sidebarHandle: null,
    lensHandle: null,
    timers: new Set(),
    sheenCleanup: null,
    destroyed: false,
  };

  const isDesktop = () => (desktopMedia ? desktopMedia.matches : false);
  const hasFinePointer = () => (fineMedia ? fineMedia.matches : false);

  /* Base layer for the shader: fills the viewport with the current page tone
     and a faint accent wash so the glass is never empty before a snapshot. */
  function drawStageBase(ctx, width, height) {
    if (!width || !height) return;
    const styles = win.getComputedStyle(docEl);
    const page = styles.getPropertyValue('--page').trim() || 'rgb(250, 250, 250)';
    const accent = styles.getPropertyValue('--accent').trim();
    ctx.save();
    ctx.fillStyle = page;
    ctx.fillRect(0, 0, width, height);
    if (accent) {
      const cx = width * 0.82;
      const cy = height * 0.04;
      const radius = Math.max(width, height) * 0.78;
      const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      gradient.addColorStop(0, accent);
      gradient.addColorStop(1, 'transparent');
      ctx.globalAlpha = docEl.classList.contains('dark') ? 0.1 : 0.08;
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  function scheduleCapture(delay = 90) {
    if (state.destroyed) return;
    const id = win.setTimeout(() => {
      state.timers.delete(id);
      if (state.glass) state.glass.capture();
    }, delay);
    state.timers.add(id);
  }

  function clearScheduledCaptures() {
    for (const id of state.timers) win.clearTimeout(id);
    state.timers.clear();
  }

  function syncDesktopHandles() {
    if (!state.glass) return;
    if (isDesktop()) {
      if (!state.sidebarHandle && sidebar) {
        state.sidebarHandle = state.glass.add(sidebar, {
          layer: 0,
          frost: 0.68,
          thickness: 1,
          locked: true,
        });
      }
      if (!state.lensHandle && navLens) {
        state.lensHandle = state.glass.add(navLens, {
          layer: 1,
          frost: 0.2,
          thickness: 0.5,
          locked: true,
        });
      }
    } else {
      if (state.sidebarHandle) {
        state.sidebarHandle.remove();
        state.sidebarHandle = null;
      }
      if (state.lensHandle) {
        state.lensHandle.remove();
        state.lensHandle = null;
      }
    }
  }

  function teardownSheen() {
    if (state.sheenCleanup) {
      state.sheenCleanup();
      state.sheenCleanup = null;
    }
  }

  function setupSheen() {
    teardownSheen();
    if (!sidebar && !topbar) return;
    const targets = [sidebar, topbar].filter(Boolean);
    const cleanups = [];
    let frame = 0;

    for (const el of targets) {
      let pendingX = 0;
      let pendingY = 0;

      const onMove = (event) => {
        if (state.destroyed || prefersReducedMotion(doc, win) || !hasFinePointer()) return;
        if (event.pointerType === 'touch') return;
        pendingX = event.clientX;
        pendingY = event.clientY;
        if (frame || typeof win.requestAnimationFrame !== 'function') return;
        frame = win.requestAnimationFrame(() => {
          frame = 0;
          if (state.destroyed) return;
          const rect = el.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const x = Math.max(0, Math.min(100, ((pendingX - rect.left) / rect.width) * 100));
          const y = Math.max(0, Math.min(100, ((pendingY - rect.top) / rect.height) * 100));
          el.style.setProperty('--sheen-x', `${x.toFixed(1)}%`);
          el.style.setProperty('--sheen-y', `${y.toFixed(1)}%`);
          el.style.setProperty('--sheen-opacity', '1');
        });
      };

      const onLeave = () => {
        el.style.setProperty('--sheen-opacity', '0');
      };

      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerleave', onLeave);
      el.addEventListener('pointercancel', onLeave);
      cleanups.push(() => {
        el.removeEventListener('pointermove', onMove);
        el.removeEventListener('pointerleave', onLeave);
        el.removeEventListener('pointercancel', onLeave);
        el.style.setProperty('--sheen-opacity', '0');
      });
    }

    state.sheenCleanup = () => {
      if (frame && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(frame);
      for (const cleanup of cleanups) cleanup();
    };
  }

  function setGlassState(mode) {
    if (mode === 'webgl') {
      docEl.classList.add('glass-ready');
      docEl.dataset.glass = 'webgl';
    } else {
      docEl.classList.remove('glass-ready');
      docEl.dataset.glass = mode;
    }
  }

  function teardownGlass() {
    if (state.glass) {
      try {
        state.glass.destroy();
      } catch (error) {
        /* The canvas is removed by the library; nothing else to do. */
      }
      state.glass = null;
      state.topbarHandle = null;
      state.sidebarHandle = null;
      state.lensHandle = null;
    }
    clearScheduledCaptures();
  }

  function enableGlass() {
    if (state.destroyed || state.glass) return;
    if (prefersReducedMotion(doc, win)) {
      teardownGlass();
      setGlassState('reduced');
      teardownSheen();
      return;
    }

    let glass;
    try {
      glass = new LiquidGlass({
        bgElement: stage,
        zIndex: 10,
        bgRenderer: drawStageBase,
        params: {
          blend: 0,
          refr: 2.8,
          bezelWidth: 26,
          dispStr: 0.016,
          aberr: 0,
          edgeBlur: 0.72,
          frostBlur: 18,
          glassBlur: 1.5,
          frost: 0.42,
          specularOpacity: 0.24,
          specularAngle: Math.PI / 4,
          mergeOnOverlap: true,
          bgCaptureInterval: 140,
        },
      });
    } catch (error) {
      setGlassState('fallback');
      return;
    }

    state.glass = glass;
    state.topbarHandle = glass.add(topbar, {
      layer: 0,
      frost: 0.6,
      thickness: 1,
      locked: true,
    });
    syncDesktopHandles();
    setGlassState('webgl');
    scheduleCapture(40);
    scheduleCapture(420);

    if (hasFinePointer()) setupSheen();
    else teardownSheen();
  }

  function syncMotion() {
    if (prefersReducedMotion(doc, win)) {
      teardownGlass();
      teardownSheen();
      setGlassState('reduced');
      return;
    }
    if (!state.glass) enableGlass();
    if (hasFinePointer()) setupSheen();
    else teardownSheen();
  }

  const onReduceChange = () => syncMotion();

  const onDesktopChange = () => {
    syncDesktopHandles();
    scheduleCapture(120);
    scheduleCapture(600);
  };

  const onFinePointerChange = () => {
    if (hasFinePointer() && !prefersReducedMotion(doc, win)) setupSheen();
    else teardownSheen();
  };

  const onTabChanged = () => {
    scheduleCapture(120);
    scheduleCapture(760);
  };

  /* Appearance and shell attribute reactivity. */
  let appearanceObserver = null;
  if (typeof win.MutationObserver === 'function') {
    appearanceObserver = new win.MutationObserver((mutations) => {
      let motionChanged = false;
      for (const mutation of mutations) {
        if (mutation.attributeName === 'data-reduce-motion') motionChanged = true;
      }
      if (motionChanged) {
        syncMotion();
      } else {
        /* Theme, accent, and density change live CSS transitions; recapture
           once immediately and again after the transitions settle. */
        scheduleCapture(140);
        scheduleCapture(440);
        scheduleCapture(820);
      }
    });
    appearanceObserver.observe(docEl, {
      attributes: true,
      attributeFilter: ['class', 'data-accent', 'data-density', 'data-reduce-motion'],
    });
  }

  let shellObserver = null;
  if (shellEl && typeof win.MutationObserver === 'function') {
    shellObserver = new win.MutationObserver(() => {
      scheduleCapture(140);
      scheduleCapture(600);
    });
    shellObserver.observe(shellEl, {
      attributes: true,
      attributeFilter: ['data-sidebar-collapsed', 'data-drawer-open'],
    });
  }

  addMediaListener(desktopMedia, onDesktopChange);
  addMediaListener(fineMedia, onFinePointerChange);
  addMediaListener(reduceMedia, onReduceChange);
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener('puffin:tab-changed', onTabChanged);
  }

  syncMotion();

  return {
    isActive: () => Boolean(state.glass),
    capture() {
      if (state.glass) state.glass.capture();
    },
    refresh() {
      scheduleCapture(0);
    },
    destroy() {
      state.destroyed = true;
      clearScheduledCaptures();
      if (appearanceObserver) {
        appearanceObserver.disconnect();
        appearanceObserver = null;
      }
      if (shellObserver) {
        shellObserver.disconnect();
        shellObserver = null;
      }
      removeMediaListener(desktopMedia, onDesktopChange);
      removeMediaListener(fineMedia, onFinePointerChange);
      removeMediaListener(reduceMedia, onReduceChange);
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('puffin:tab-changed', onTabChanged);
      }
      teardownSheen();
      teardownGlass();
      docEl.classList.remove('glass-ready');
      delete docEl.dataset.glass;
    },
  };
}
