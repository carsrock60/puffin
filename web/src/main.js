import './styles.css';
import { initShell } from './shell.js';
import { initAmbientGlow } from './ambient.js';
import { initLiquidGlass } from './glass.js';

/* Phase 1 app shell bootstrap.
 * The appearance contract (public/appearance.js) initializes itself from <head>
 * so theme, accent, density, and reduced motion apply before first paint. */
if (typeof document !== 'undefined') {
  initAmbientGlow(document);
  initShell(document, window);
  initLiquidGlass(document, window);
}
