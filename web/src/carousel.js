/* Shared horizontal carousel behavior for Discover Explore artists and
 * Home Recently Played / Quick Play. Uses native CSS scroll snap for layout
 * and a tiny amount of JS for accessible keyboard and button navigation. */

export const CAROUSEL_ITEM_SELECTOR = '[data-carousel-item]';
export const CAROUSEL_TRIGGER_SELECTOR = '[data-carousel-trigger]';

function prefersReducedMotion(doc, win) {
  if (doc.documentElement.dataset.reduceMotion === 'true') return true;
  try {
    return Boolean(win && typeof win.matchMedia === 'function' && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  } catch (error) {
    return false;
  }
}

function focusableIn(root) {
  if (!root) return null;
  const trigger = root.matches && root.matches(CAROUSEL_TRIGGER_SELECTOR)
    ? root
    : root.querySelector(CAROUSEL_TRIGGER_SELECTOR);
  if (trigger && !trigger.disabled && !trigger.hidden) return trigger;
  return root.querySelector('button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])');
}

export function attachCarousel(track, win, options = {}) {
  const doc = track.ownerDocument;
  const prev = options.prev || null;
  const next = options.next || null;
  let raf = 0;
  let destroyed = false;
  let observer = null;

  const items = () => Array.from(track.querySelectorAll(CAROUSEL_ITEM_SELECTOR));

  function updateButtons() {
    const max = Math.max(0, track.scrollWidth - track.clientWidth);
    const atStart = track.scrollLeft <= 1;
    const atEnd = max <= 1 || track.scrollLeft >= max - 1;
    if (prev) prev.disabled = atStart;
    if (next) next.disabled = atEnd;
  }

  function scheduleUpdate() {
    if (destroyed) return;
    updateButtons();
    if (raf || typeof win.requestAnimationFrame !== 'function') return;
    raf = win.requestAnimationFrame(() => {
      raf = 0;
      if (!destroyed) updateButtons();
    });
  }

  function targetLeftFor(item) {
    const trackRect = track.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    if (itemRect.width && trackRect.width) {
      return Math.max(0, track.scrollLeft + (itemRect.left - trackRect.left) - (track.clientWidth - itemRect.width) / 2);
    }
    const index = items().indexOf(item);
    return Math.max(0, index * (item.offsetWidth || 180));
  }

  function scrollToItem(item, { focus = true } = {}) {
    if (!item) return;
    const behavior = prefersReducedMotion(doc, win) ? 'auto' : 'smooth';
    const left = targetLeftFor(item);
    if (typeof track.scrollTo === 'function') {
      try {
        track.scrollTo({ left, behavior });
      } catch (error) {
        track.scrollLeft = left;
      }
    } else {
      track.scrollLeft = left;
    }
    if (focus) {
      const target = focusableIn(item);
      if (target && typeof target.focus === 'function') target.focus();
    }
    scheduleUpdate();
  }

  function currentIndex() {
    const list = items();
    if (!list.length) return -1;
    const active = doc.activeElement;
    if (active && typeof active.closest === 'function') {
      const item = active.closest(CAROUSEL_ITEM_SELECTOR);
      if (item && track.contains(item)) {
        const index = list.indexOf(item);
        if (index !== -1) return index;
      }
    }
    const trackRect = track.getBoundingClientRect();
    if (!trackRect.width) return 0;
    let best = 0;
    let bestDelta = Infinity;
    list.forEach((item, index) => {
      const rect = item.getBoundingClientRect();
      const delta = Math.abs(rect.left - trackRect.left);
      if (delta < bestDelta) {
        bestDelta = delta;
        best = index;
      }
    });
    return best;
  }

  function itemStep() {
    const list = items();
    const first = list[0];
    if (!first) return 180;
    const firstRect = first.getBoundingClientRect();
    if (!firstRect.width) return 180;
    const second = list[1];
    const secondRect = second ? second.getBoundingClientRect() : null;
    const gap = secondRect && secondRect.left > firstRect.left
      ? Math.max(0, secondRect.left - firstRect.right)
      : 0;
    return Math.max(120, Math.round(firstRect.width + gap));
  }

  function scrollByStep(direction) {
    // Buttons advance by a card step regardless of which cards are already
    // visible; centering the next card would leave Next inert on wide screens.
    const step = itemStep() * direction;
    const max = Math.max(0, track.scrollWidth - track.clientWidth);
    const left = Math.max(0, Math.min(max, Math.round(track.scrollLeft + step)));
    const behavior = prefersReducedMotion(doc, win) ? 'auto' : 'smooth';
    if (typeof track.scrollTo === 'function') {
      try {
        track.scrollTo({ left, behavior });
      } catch (error) {
        track.scrollLeft = left;
      }
    } else {
      track.scrollLeft = left;
    }
    scheduleUpdate();
  }

  function onKeydown(event) {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const target = event.target;
    if (target && typeof target.closest === 'function' && target.closest('input, textarea, select')) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const list = items();
    if (!list.length) return;
    event.preventDefault();
    const index = currentIndex();
    let targetIndex = index;
    if (event.key === 'ArrowLeft') targetIndex = Math.max(0, index - 1);
    if (event.key === 'ArrowRight') targetIndex = Math.min(list.length - 1, index + 1);
    if (event.key === 'Home') targetIndex = 0;
    if (event.key === 'End') targetIndex = list.length - 1;
    scrollToItem(list[targetIndex], { focus: true });
  }

  const onPrevClick = () => scrollByStep(-1);
  const onNextClick = () => scrollByStep(1);
  const onScroll = () => scheduleUpdate();

  track.addEventListener('keydown', onKeydown);
  track.addEventListener('scroll', onScroll, { passive: true });
  if (prev) prev.addEventListener('click', onPrevClick);
  if (next) next.addEventListener('click', onNextClick);

  if (typeof win.ResizeObserver === 'function') {
    observer = new win.ResizeObserver(() => scheduleUpdate());
    try { observer.observe(track); } catch (error) { /* ignore */ }
  }

  updateButtons();

  return {
    update: scheduleUpdate,
    scrollToItem,
    scrollByStep,
    destroy() {
      destroyed = true;
      if (raf && typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(raf);
      raf = 0;
      if (observer) {
        observer.disconnect();
        observer = null;
      }
      track.removeEventListener('keydown', onKeydown);
      track.removeEventListener('scroll', onScroll);
      if (prev) prev.removeEventListener('click', onPrevClick);
      if (next) next.removeEventListener('click', onNextClick);
    },
  };
}
