import { describe, it, expect, afterEach } from 'vitest';
import { JSDOM } from 'jsdom';
import { attachCarousel } from '../src/carousel.js';

const active = [];
afterEach(() => {
  while (active.length) active.pop().window.close();
});

function createCarousel(items = 4) {
  const dom = new JSDOM(`<!doctype html><html><body>
    <button id="prev" type="button">Prev</button>
    <button id="next" type="button">Next</button>
    <div id="track" tabindex="0">
      ${Array.from({ length: items }, (_, index) => `<article data-carousel-item><button type="button" data-carousel-trigger id="item-${index}">Item ${index}</button></article>`).join('')}
    </div>
  </body></html>`, { url: 'http://localhost/', pretendToBeVisual: true });
  const { window } = dom;
  const { document } = window;
  const track = document.getElementById('track');
  Object.defineProperty(track, 'scrollWidth', { configurable: true, get: () => 1000 });
  Object.defineProperty(track, 'clientWidth', { configurable: true, get: () => 320 });
  track.scrollLeft = 0;
  track.scrollTo = ({ left }) => { track.scrollLeft = left; };
  track.scrollBy = ({ left }) => { track.scrollLeft = Math.max(0, track.scrollLeft + left); };
  const api = attachCarousel(track, window, {
    prev: document.getElementById('prev'),
    next: document.getElementById('next'),
  });
  const env = { dom, window, document, track, api };
  active.push(env);
  return env;
}

function key(window, target, name, init = {}) {
  target.dispatchEvent(new window.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }));
}

describe('carousel helper', () => {
  it('disables scroll buttons at the start and end', () => {
    const { document, window, track } = createCarousel();
    const prev = document.getElementById('prev');
    const next = document.getElementById('next');
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);

    track.scrollLeft = 680;
    track.dispatchEvent(new window.Event('scroll'));
    expect(prev.disabled).toBe(false);
    expect(next.disabled).toBe(true);
  });

  it('moves focus and scroll position with ArrowLeft, ArrowRight, Home, and End', () => {
    const { document, window, track } = createCarousel(4);
    key(window, track, 'ArrowRight');
    expect(document.activeElement.id).toBe('item-1');
    expect(track.scrollLeft).toBe(180);

    key(window, document.activeElement, 'End');
    expect(document.activeElement.id).toBe('item-3');
    expect(track.scrollLeft).toBe(540);

    key(window, document.activeElement, 'ArrowLeft');
    expect(document.activeElement.id).toBe('item-2');
    expect(track.scrollLeft).toBe(360);

    key(window, document.activeElement, 'Home');
    expect(document.activeElement.id).toBe('item-0');
    expect(track.scrollLeft).toBe(0);
  });

  it('scrolls with the prev and next buttons', () => {
    const { document, window, track } = createCarousel(4);
    document.getElementById('next').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    expect(track.scrollLeft).toBe(180);
    document.getElementById('prev').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    expect(track.scrollLeft).toBe(0);
  });

  it('advances by a measured card step even when the next card is already visible', () => {
    const { document, window, track } = createCarousel(4);
    const items = Array.from(track.querySelectorAll('[data-carousel-item]'));
    items.forEach((item, index) => {
      item.getBoundingClientRect = () => ({
        left: index * 218,
        right: index * 218 + 200,
        width: 200,
        height: 180,
        top: 0,
        bottom: 180,
      });
    });
    document.getElementById('next').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    expect(track.scrollLeft).toBe(218);
    document.getElementById('next').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    expect(track.scrollLeft).toBe(436);
    document.getElementById('prev').dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
    expect(track.scrollLeft).toBe(218);
  });
});
