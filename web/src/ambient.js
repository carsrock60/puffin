/* Desktop/laptop-only ambient hover glow.
 * Artwork images and accent option labels opt in with [data-ambient-source];
 * buttons, chips, dots, and other colored controls never trigger it.
 * Each source exposes one curated dominant tone token. */

export const DESKTOP_GLOW_QUERY = '(min-width: 1024px) and (hover: hover) and (pointer: fine)';

export function initAmbientGlow(root = document) {
  const glow = root.querySelector('.ambient-glow');
  const docEl = root.documentElement;
  if (!glow || !docEl) return null;
  const sources = Array.from(root.querySelectorAll('[data-ambient-source]'));
  if (sources.length === 0) return null;

  const view = typeof window !== 'undefined' ? window : null;
  const media = view && typeof view.matchMedia === 'function'
    ? view.matchMedia(DESKTOP_GLOW_QUERY)
    : null;
  let activeSource = null;
  let clearTimer = null;

  const enabled = () => !media || media.matches;

  function colorFor(source) {
    if (!source) return '';
    const styles = getComputedStyle(docEl);
    if (source.dataset.ambientTone) {
      return styles.getPropertyValue(`--glow-${source.dataset.ambientTone}`).trim();
    }
    if (source.dataset.accentValue) {
      return styles.getPropertyValue(`--accent-${source.dataset.accentValue}`).trim();
    }
    return '';
  }

  function apply(source) {
    const color = colorFor(source);
    if (!color) return;
    docEl.style.setProperty('--ambient-color', color);
    glow.dataset.active = 'true';
  }

  function show(source) {
    if (!enabled()) return;
    if (clearTimer) {
      clearTimeout(clearTimer);
      clearTimer = null;
    }
    activeSource = source;
    apply(source);
  }

  function hide(source) {
    if (source && source !== activeSource) return;
    if (clearTimer) clearTimeout(clearTimer);
    clearTimer = setTimeout(() => {
      clearTimer = null;
      if (!activeSource) return;
      activeSource = null;
      glow.dataset.active = 'false';
    }, 60);
  }

  function deactivate() {
    if (clearTimer) {
      clearTimeout(clearTimer);
      clearTimer = null;
    }
    activeSource = null;
    glow.dataset.active = 'false';
  }

  for (const source of sources) {
    source.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      show(source);
    });
    source.addEventListener('pointerleave', () => hide(source));
  }

  if (media) {
    const onChange = () => {
      if (!media.matches) deactivate();
    };
    if (typeof media.addEventListener === 'function') media.addEventListener('change', onChange);
    else if (typeof media.addListener === 'function') media.addListener(onChange);
  }

  if (typeof root.addEventListener === 'function') {
    root.addEventListener('pointerleave', deactivate);
  }

  return {
    refresh() {
      if (activeSource && enabled()) apply(activeSource);
    },
    deactivate,
    getActiveColor: () => docEl.style.getPropertyValue('--ambient-color').trim(),
  };
}
