import './styles.css';
import { initShell } from './shell.js';
import { initDesktop } from './desktop.js';
import { initAmbientGlow } from './ambient.js';
import { initLiquidGlass } from './glass.js';
import { initPlayer } from './player.js';
import { initDiscover } from './discover.js';
import { initHome } from './home.js';
import { initLibrary } from './library.js';
import { initListen } from './listen.js';
import { initWatch } from './watch.js';
import { initDownload } from './download.js';
import { initEdit } from './edit.js';
import { initUtilityDialogs } from './dialogs.js';
import { initStats } from './stats.js';
import { initSettings } from './settings.js';
import { createLibraryStore } from './library-store.js';

/* Stable storage key for player preferences (volume, mute, speed, shuffle, repeat). */
export const PLAYER_STATE_KEY = 'puffin.player.v1';

/* Phase 1 app shell + Phase 2 player dock + Phase 3 Discover & Home bootstrap.
 * The appearance contract (public/appearance.js) initializes itself from <head>
 * so theme, accent, density, and reduced motion apply before first paint. */
if (typeof document !== 'undefined') {
  initAmbientGlow(document);
  initShell(document, window);
  initDesktop(document, window);
  initLiquidGlass(document, window);
  const player = initPlayer(document, window, { storageKey: PLAYER_STATE_KEY });
  const store = createLibraryStore(window);
  const readSnapshot = () => store.readSnapshot();

  /* Cards and media rows request audio playback through a DOM event so each
   * view stays decoupled from the player module. */
  document.addEventListener('puffin:play', (event) => {
    const detail = event && event.detail ? event.detail : {};
    if (!player || typeof player.setQueue !== 'function') return;
    if (!Array.isArray(detail.tracks) || !detail.tracks.length) return;
    const startIndex = Number(detail.startIndex);
    const index = Number.isFinite(startIndex) && startIndex > 0 ? Math.min(startIndex, detail.tracks.length - 1) : 0;
    player.setQueue(detail.tracks, {
      startIndex: index,
      autoplay: detail.autoplay !== false,
    });
    const played = detail.tracks[index];
    if (played && typeof store.recordPlay === 'function') {
      try {
        const result = store.recordPlay(played);
        if (result && typeof result.catch === 'function') result.catch(() => {});
      } catch (error) { /* history is best-effort */ }
    }
  });

  initDiscover(document, window);
  const viewOptions = { store, readSnapshot };
  initUtilityDialogs(document, window, viewOptions);
  initHome(document, window, viewOptions);
  initListen(document, window, viewOptions);
  initWatch(document, window, viewOptions);
  initLibrary(document, window, viewOptions);
  initDownload(document, window, viewOptions);
  initEdit(document, window, viewOptions);
  initStats(document, window, viewOptions);
  initSettings(document, window, viewOptions);
}
