import './styles.css';
import { initShell } from './shell.js';
import { initAmbientGlow } from './ambient.js';
import { initLiquidGlass } from './glass.js';
import { initPlayer } from './player.js';
import { initDiscover } from './discover.js';
import { initHome } from './home.js';

/* Stable storage key for player preferences (volume, mute, speed, shuffle, repeat). */
export const PLAYER_STATE_KEY = 'puffin.player.v1';

/* Phase 1 app shell + Phase 2 player dock + Phase 3 Discover & Home bootstrap.
 * The appearance contract (public/appearance.js) initializes itself from <head>
 * so theme, accent, density, and reduced motion apply before first paint. */
if (typeof document !== 'undefined') {
  initAmbientGlow(document);
  initShell(document, window);
  initLiquidGlass(document, window);
  const player = initPlayer(document, window, { storageKey: PLAYER_STATE_KEY });

  /* Home cards request playback through a DOM event so later phases can extend
   * the same contract without importing the player module. */
  document.addEventListener('puffin:play', (event) => {
    const detail = event && event.detail ? event.detail : {};
    if (!player || typeof player.setQueue !== 'function') return;
    if (!Array.isArray(detail.tracks) || !detail.tracks.length) return;
    const startIndex = Number(detail.startIndex);
    player.setQueue(detail.tracks, {
      startIndex: Number.isFinite(startIndex) && startIndex > 0 ? startIndex : 0,
      autoplay: detail.autoplay !== false,
    });
  });

  initDiscover(document, window);
  initHome(document, window);
}
