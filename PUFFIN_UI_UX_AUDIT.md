# Puffin | Release readiness audit

## 1. Executive summary

**Hold release.** F-01 can acknowledge a download without durable storage. F-02–F-07 concern audible output, playback truth, accessibility, settings and offline availability. These matter more than retuning the shell. The working tree contains all nine phase surfaces, not all promised outcomes. One P0, six P1, three P2, one P3.

## 2. Method and evidence boundary

Local working tree `/Users/aarav/Desktop/puffin`, not just HEAD. Reviewed supplied AGENTS rules, DESIGN, project skill and reference CSS, README, plan status/scopes and selected completion notes, package/Vite configuration, active HTML, CSS, appearance bootstrap, targeted paths across all 20 JS modules, manifest, SVG equality and desktop packaging reference. Traced dispatch → consumer → persistence, calculated sRGB contrast and ran local tests/build. Source references below are root-relative; in tables `src/` means `web/src/`, HTML lines mean `web/index.html`.

No deployed Puffin evidence. A root screenshot was opened contrary to scope and excluded. No local browser run: no local app runner available in this session; publishing was out of scope. Matrix describes implementation, not rendered observations. Verified means directly established in source or by calculation, not necessarily reproduced on hardware. No phase status changes. Priority weights irreversible loss first, then recurring core-task and accessibility impact, then narrower or uncertain improvements. Complexity includes tests and migration risk.

## 3. Research applied

External references reviewed separately from Puffin. Dates as displayed where available; undated guidance is not a standard.

|Ref|Source|Principle → application|
|---|---|---|
|R1|[W3C WCAG 2.2](https://www.w3.org/TR/2024/REC-WCAG22-20241212/), 12 Dec 2024|1.4.3, 1.4.11, 2.4.7/11, 2.5.8, 4.1.3 → caption contrast, visible focus above dock, targets and announcements|
|R2|[WAI APG Button](https://www.w3.org/WAI/ARIA/apg/patterns/button/)|Stable toggle name or changing action name → F-09; return focus after dialogs|
|R3|[MDN play()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play), 18 Sep 2025|Playback may be deferred or rejected → F-03|
|R4|[MDN offline operation](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Offline_and_background_operation), 13 Sep 2026|Explicit fetch/cache strategy → F-07|
|R5|[web.dev code splitting](https://web.dev/articles/reduce-javascript-payloads-with-code-splitting), 5 Nov 2018|Defer noninitial code; distinguish chart chunk from startup cost|
|R6|[NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), reviewed 30 Jan 2024|Status, error prevention, recognition and minimalism → storage, Smart Fill, empty states, search|
|R7|[Anthropic frontend design guidance](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md)|Predictable containers, decorative labels and indiscriminate motion are prompts for critique, not proof of origin|
|R8|[Spotify Play Queue](https://support.spotify.com/us/article/play-queue/), [Apple Music queue](https://support.apple.com/guide/music/queue-your-songs-musb1e6d1c76/mac)|Separate temporary listening order from saved playlists → F-11|

## 4. Product quality and phase reconciliation

|Phase|Implementation check|Disposition|
|---|---|---|
|0|Master SVG byte matches public copy; `src/styles.css:1–200` disables stock themes and maps semantic colors; manifest provides standalone icons|Foundation present; F-04 concerns usage|
|1|`src/shell.js:229–363,435–457` drawer focus, current destination, hash/history; `src/glass.js:33–38,328–356` motion gate and listeners|Present; compositing unverified|
|2|`src/player.js:438–528,667–715,1032–1089` audio, queue, pane switching; simulated samples remain alongside real sources|Partial behavioral fidelity F-02/03/09|
|3|HTML 306–443,1353–1392; `src/discover.js:940–946,1056–1059` search and profile cache; `src/home.js:129–139,285,322` source and playlist handoff|Present; recommendation service not exercised|
|4|HTML 446–770; `src/library-store.js:327–393`, `src/watch.js:952–1018`, `src/listen.js:172–209`|Media and playlist surfaces present; F-01/03/04/06/10|
|5|HTML 773–997,1393–1412; `src/download.js:981–1025`, `src/edit.js:214–225,303–329,936`|Transfer and review paths present; README fingerprinting incomplete F-05|
|6|HTML 1286–1324,1413–1546; `src/dialogs.js:47–88,321–342`, `src/watch.js:545–594,870–907`|Dialog and caption paths present; DSP incomplete F-02|
|7|HTML 1000–1145,1547 onward; `src/settings.js:187–284,400–465`, `src/stats.js:227,555`|Settings and chart implemented; F-05/06/08|
|8|`desktop/package.json:42` packages `../web/dist`; `src/desktop.js:394–483` updater/menu; archive absent from root listing|Integration present; native release gates not certified. F-07 is a web product gap, not proof of missed archive cleanup|

## 5. Brand and visual distinction

The strongest identifying combination without the bird is the restrained olive selection against paper, a moving navigation lens and the change of scale from sleeve to track list. Charcoal and lime alone are not distinctive. `src/ambient.js:6–31,73–91` restricts color to opted-in sources and fine pointers. `src/media-ui.js:41–70` provides monograms and bounded images rather than invented covers. This matters most for imports: the audio probe returns duration but empty artwork (`src/library-store.js:219–223`); test an uncurated library before judging recognition from sample covers. Spotify makes the queue editable from playback; Apple distinguishes the beginning and end of the queue. Puffin's equivalent should favor temporary local listening order over more persistent navigation (F-11).

## 6. Screen matrix

Responsive column identifies rules or specific review targets, not viewport passes. A dash means no substantiated fix in that row.

|Screen|Visual structure|UX|Functional evidence|Accessibility|Responsive check|Fix|
|---|---|---|---|---|---|---|
|Shell/topbar|Floating frame|Grouped destinations|Hash routing|Current page, drawer trap|1023/1024 drawer switch|F-07|
|Discover|Artist and album groups|Refresh, empty next step|Profile cache|Status/live regions|Explore horizontal rail|—|
|Artist profile|Portrait and catalog|Library/search handoff|Dialog actions|Named dialog|Long bio + footer reach|—|
|Home|Two rails|Recent vs quick play|Playlist handoff|Carousel keys|Touch rail ends|F-03|
|Library|Rows and scope pane|Import, sort, search|Blob writes|Status region|720px stacking|F-01/06|
|Playlists|Counts beside names|Select or edit|Creation, pinned field|Current styling|Long names at 390px|F-04|
|Listen|Sleeve and metadata|Search and play|Rebuilt grid|Live grid|Compact two-column captions|F-03/04/10|
|Watch|Wide frames, progress|Resume and filter|Video source + history|Named play buttons|Grid vs continue rail|F-03/04/10|
|Dock|Three control groups|Persistent transport|Audio plus preview|Changing toggle name|102/140/216px tiers|F-03/09|
|Fullscreen/lyrics/queue|Current row and time|Select track or pane|Queue replacement|Pane pressed state|Short-height pane scroll|F-09/11|
|Download|Form then transfer|Link/search and cancel|Completion handshake|URL error focus, live result|Stack at 720px|F-01/06|
|Edit|Batch grid and rows|Selection and masks|Catalog lookup|Selection feedback check|Row labels at 420px|F-05|
|Smart Fill|Review diff|Confirm before write|Lexical fallback|Named, described modal|Before/after wrapping|F-05|
|EQ|Band rack and preamp|Presets and custom save|State only|dB value text|Horizontal rack hint|F-02|
|Theater|Video overlays|CC, speed, seek|Cue cleanup|Play action label|Safe area + captions|F-03|
|Playlist/details/artwork dialogs|Shared utility shell|Edit/inspect/enlarge|Modal controller|Explicit initial focus|Nested close restoration|—|
|Stats|KPIs then chart and ranks|Range and reset|History aggregation|Live text, chart AT pending|Four KPIs from 1024px|F-08|
|Settings: Home, Account, Appearance, Playback|Section rail|Local preferences|Appearance bootstrap|Radio focus via label|Narrow rail reach|F-05|
|Settings: Files, Downloads, Privacy, About|Meter and prose|Limit and connection|Persisted settings|Meter value text|Warning wrap|F-06|
|Electron controls|Window chrome|Update menu|Bridge hooks|Escape handler|Traffic-light clearance pending|F-01|

## 7. Category assessment

- **Hierarchy and density:** `styles.css:15–40` separates 700-weight display intent from 15px body, 13px secondary and 12px caption tiers. Preserve native fonts and 4px spacing; loss of legibility here is primarily color (F-04), not a reason to enlarge every row. Check long titles at increased text spacing before tightening tracking.
- **Layout and responsiveness:** `styles.css:2428–2516,2651–2658,4874,6238,7337,8435–8483` changes dock, tool and grid layouts at different widths. At 640–720px check the intermediate dock with stacked tools, especially focused last rows. Safe-area insets exist; no overlap asserted.
- **Navigation and onboarding:** Discover's no-recommendations state and Home's no-history state address different tasks. Test whether first-time users can reach import without interpreting Download as mandatory. Settings and playlist dialogs deserve separate return-focus tests from hash navigation.
- **Media and feedback:** F-02/03/08/11. Distinguish preview, selected, requested and actually playing; only the last justifies listening telemetry.
- **Motion:** `styles.css:52–56,350,2867–2912` and `carousel.js:9` provide timing tiers and reduced paths. Compare repeated route changes with motion off; no timing defect inferred from declared duration alone.
- **Search and interaction:** F-10. Keep native controls and separate result count feedback from the media DOM. Verify hover-only play cues also appear with keyboard and coarse pointers.

## 8. Generic-design assessment

R6/R7 are useful where ornament competes with the task. A KPI strip belongs in Stats, not above every collection. The wide Watch frame, square Listen sleeve and Edit table solve different scanning problems; shared radii do not make them the same dashboard. The largest credibility cost is controls and precise-looking metrics without the promised effect (F-02/05/08). A system font serves offline use. A decorative gradient, extra badges or repeated introductory copy would not resolve those gaps. No inference about authorship.

## 9. Accessibility assessment

F-04 fails R1 on specified opaque surfaces. F-09 is a pattern inconsistency, not a demonstrated screen-reader failure. F-10 needs AT testing. `styles.css:304–316` covers focus and radio-label proxies; `shell.js:335–363`, `carousel.js:165–189`, `dialogs.js:47–88` provide keyboard infrastructure, not evidence every path works. Test R1's 24px minimum with exceptions separately from Puffin's stricter 44px touch goal. Disabled controls are exempt from AA contrast, not from Puffin's legibility goal. Verify 3:1 where boundaries convey essential state, not on decorative hairlines.

## 10. Frontend engineering and performance

Vite 8.4.6: HTML 116.04 kB, CSS 239.60 kB (37.11 gzip), entry JS 552.52 kB (168.94 gzip), ApexCharts 566.64 kB (152.49 gzip). Both JS chunks exceed 500 kB minified. `src/stats.js:555` already uses dynamic import; don't add chart bytes to initial transfer without a waterfall. `src/main.js:1–17,25–65` eagerly wires views. Profile before splitting (R5); preserving early custom-event subscriptions matters more than suppressing the warning. `media-ui.js:134–168` provides revocation, `watch.js:1252–1285` removes listeners. No measured leak, CLS, INP or GPU regression. F-10 is a bounded experiment.

## 11. Security and reliability boundary

Defensive implementation observations only; no vulnerability discovery, secret search or exploit assessment. Preserve text-node rendering (`media-ui.js:9–13`), image fallback, URL validation (`download.js:1018–1025`), server-side provider configuration and Vite policy headers. Keep private user data out of shell caches and error text. F-01/03/05/06/07/08 are reliability or product-contract issues, not security claims.

## 12. Detailed fixes

All changes below are proposals. Preserve Vanilla JS, existing HTML IDs, appearance attributes, localStorage keys and aliases, IndexedDB `puffin-library` v4 stores, `puffin:tab-changed`, backend and desktop contracts. New identifiers in examples are proposed, not existing APIs.

### F-01 Volatile imports can acknowledge durable saves

**Category:** Functionality  
**Severity:** Critical  
**Confidence:** Verified — source defect, conditional on absent IndexedDB  
**Affected location:** `web/src/library-store.js:55–56,372–393`, `web/src/download.js:981–1006`, `web/src/library.js:633`  
**Evidence:** With no IDB API the fallback pushes into memory but returns imported tracks. A nonempty result permits bridge or Pi completion and “Saved to library.”  
**What is wrong:** Session data satisfies the same success condition as a committed write.  
**Why it matters:** Reload loses that copy after temporary-file cleanup has been authorized. This is not the ordinary IDB abort path.  
**Recommended fix:** Require persistent storage for real imports and fail before transfer where possible (R6).  
**Implementation specification:** Expose availability from the store; check at import and download start. Return a positive persistence flag only after `withDb` resolves on transaction completion (line 122); keep transient stores explicitly test-only. On failure keep the job retryable, announce “Couldn’t save on this device. Enable browser storage and retry,” and never send completion.  
**Example implementation:** At the save boundary, before either completion branch:
```js
if (result?.persisted !== true || !result.tracks?.length) {
  throw new Error('Not saved. Check device storage and retry.');
}
```
**Expected result:** Missing API, abort and quota errors never produce saved status; successful saves survive reload.  
**Regression risks:** Update injected test stores and desktop success fixtures; preserve partial batch results and cancellation token checks.

### F-02 Equalizer changes controls but not sound

**Category:** Functionality  
**Severity:** High  
**Confidence:** Verified — implementation gap  
**Affected location:** `web/index.html:1286–1312`, `web/src/player.js:438–461,1281–1321,1442–1466`  
**Evidence:** EQ stores enabled, bands and preamp. Real audio receives volume, mute and rate; no Web Audio context, gain or biquad creation exists in the active frontend.  
**What is wrong:** “Enable equalizer” and the clipping hint imply processing not connected to playback.  
**Why it matters:** Users may rely on inaudible gain adjustments to manage loudness.  
**Recommended fix:** Connect real local audio to one reusable native graph; otherwise report unavailable rather than enabled (R3/R6).  
**Implementation specification:** On user activation resume an AudioContext and create one media-element source per audio element. Route through preamp then ten peaking filters at existing labeled frequencies, Q 1.4, then destination. Update on preset, enable, slider and restored state; bypass with unity gain and zero band gains. Avoid routing unsupported cross-origin sources, keep native playback on setup failure and disconnect on destroy.  
**Example implementation:** For initialized nodes, with `t = context.currentTime`:
```js
const eq = state.eq;
preamp.gain.setTargetAtTime(eq.enabled ? 10 ** (eq.preamp / 20) : 1, t, .015);
filters.forEach((node, i) => node.gain.setTargetAtTime(eq.enabled ? eq.bands[i] : 0, t, .015));
```
**Expected result:** Flat bypass preserves output; −6 dB preamp approximately halves amplitude.  
**Regression risks:** Double routing, suspended iOS audio, clipping, preview simulation and persisted custom presets.

### F-03 Playback requests count as successful plays

**Category:** Functionality  
**Severity:** High  
**Confidence:** Verified — source defect  
**Affected location:** `web/src/main.js:36–52`, `web/src/player.js:444–448,489–502,873–918,1508–1526`, `web/src/watch.js:973–980`, `web/src/listen.js:252`  
**Evidence:** Queue assignment records the initial item regardless of autoplay; Watch records before `video.play()`. Player sets playing optimistically, and internal advances do not pass through the main history writer.  
**What is wrong:** Requested, rejected and actually started media are conflated.  
**Why it matters:** Failed starts can appear in Home while later queue tracks go missing. Late promise rejection can also reset a newer request.  
**Recommended fix:** Build one confirmed-start path for audio and video (R3).  
**Implementation specification:** Remove both request-time writes. Inject a record callback from main into player; reuse it for Watch. Allocate a generation per new selection or intentional replay, invalidate on replacement, ignore stale rejections, and record once on matching `playing`. Pause/resume and buffering keep the generation; preview never records. Use pending status until confirmed and set autoplay explicitly on queue replacement.  
**Example implementation:** Inside the proposed per-session handler:
```js
if (session !== activeSession || media.paused || session.logged) return;
session.logged = true;
void store.recordPlay(session.track).catch(reportHistoryFailure);
```
**Expected result:** Failed or paused loads record zero; A → B records both once, including auto-advance.  
**Regression risks:** Repeat-one, interrupted starts, overlapping video and audio, delayed status announcements and duplicate library refreshes.

### F-04 Useful captions use decorative contrast

**Category:** Accessibility  
**Severity:** High  
**Confidence:** Verified — token-pair failure  
**Affected location:** `web/src/styles.css:69–76,155–162,4157–4160,4291–4298`; `web/src/listen.js:186`, `web/src/watch.js:287–293`, `web/src/library.js:276,301`  
**Evidence:** 12px album, duration, watched state and inactive counts use `--text-subtle`. Against page/surface respectively: light 3.96/4.13:1, dark 4.27/3.97:1.  
**What is wrong:** Both base pairs fall short of 4.5:1 for normal text (R1 1.4.3). DESIGN's subtle-caption allowance conflicts with its AA requirement here.  
**Why it matters:** Playback progress and collection size are information, not decoration.  
**Recommended fix:** Reserve subtle color for nonessential marks.  
**Implementation specification:** Replace only the two color declarations with `--muted`; retain current-item override, caption sizing and tabular figures at both densities.  
**Example implementation:**
```css
.media-card-secondary, .playlist-select-count { color: var(--muted); }
```
**Expected result:** At least 5.7:1 on the four base pairs; separately verify tinted hover states.  
**Regression risks:** Selected count must retain accent; verify composited surfaces with all palettes.

### F-05 Smart Fill advertises unused fingerprinting

**Category:** UX  
**Severity:** High  
**Confidence:** Verified — product mismatch  
**Affected location:** `web/index.html:1579–1581`, `web/src/settings.js:187,400–404`, `web/src/edit.js:214–225,303–329,936`; README:61  
**Evidence:** Settings reads and saves an AcoustID preference. Edit builds a MusicBrainz query and ranks candidates without reading this preference or generating an audio fingerprint.  
**What is wrong:** The hint promises an alternate matching path that is absent.  
**Why it matters:** Users may approve ambiguous edits assuming the recording was acoustically verified.  
**Recommended fix:** Withdraw the unavailable option until implemented; identify actual evidence in review (R6).  
**Implementation specification:** Keep the field ID and existing stored values, hide the entry group for new users, preserve existing preferences on unrelated saves and allow explicit removal of a previously saved value. Label review “Matched by title and artist”; retain lexical fallback qualification and manual confirmation.  
**Example implementation:** Replace the hint with “Audio fingerprinting is unavailable. Smart Fill uses title and artist.”  
**Expected result:** No new setup request for an unused option; no claim of acoustic confirmation.  
**Regression risks:** Legacy preference aliases and settings form submissions; align README in a separately approved change.

### F-06 Storage limit is only a meter

**Category:** Functionality  
**Severity:** High  
**Confidence:** Verified — source defect  
**Affected location:** `web/src/settings.js:17–18,250–276,448–465`, `web/src/library-store.js:327–393`, `web/src/download.js:981`  
**Evidence:** Only Settings reads the configured limit. The warning says imports require raising it or removing files, but the shared write loop checks media type and writes without that budget.  
**What is wrong:** The user's limit does not constrain incoming bytes.  
**Why it matters:** Large videos can consume space deliberately reserved for other uses.  
**Recommended fix:** Make the shared importer authoritative, distinct from browser quota (R6).  
**Implementation specification:** Move the existing reader/default to a shared storage helper and re-export from Settings. Inside the serialized tracks/files write transaction total existing file sizes once per file ID and compare before both puts; stop over-budget writes, return a reason per skipped item, surface required additional bytes and a Files & Storage action. Never purge on lowering the limit.  
**Example implementation:** `if (file.size > limitBytes - usedBytes) return { saved: false, reason: 'limit' };` Handle this result before appending to `imported`.  
**Expected result:** Exact fit succeeds; one extra byte fails without download confirmation.  
**Regression risks:** Concurrent tabs, legacy missing sizes, large batch scans and quota errors below the configured ceiling.

### F-07 Offline launch lacks a managed shell

**Category:** Engineering  
**Severity:** High  
**Confidence:** Strongly supported — product gap, cold failure not reproduced  
**Affected location:** `web/public/manifest.webmanifest`, `web/src/main.js:25–66`, `web/vite.config.js`, README:47–49  
**Evidence:** Standalone manifest and stored blobs exist; no service-worker registration or shell precache in the active web build path.  
**What is wrong:** Access after closing the app relies on ordinary browser caching.  
**Why it matters:** Persisted tracks alone cannot render the library offline.  
**Recommended fix:** Provide a production web-only versioned shell cache (R4).  
**Implementation specification:** Generate a same-origin asset list from Vite output including HTML, appearance script, icons, CSS, entry and required lazy chunks. Install atomically, serve matching versioned assets and scoped navigations from that release, update only after old clients close, and remove only Puffin-owned obsolete caches. Exclude API, media, Pi and third-party requests; do not register in Electron or dev.  
**Example implementation:** Gate registration with `import.meta.env.PROD && location.protocol === 'https:' && 'serviceWorker' in navigator` plus the existing desktop-shell exclusion. Catch failures and report offline readiness unavailable.  
**Expected result:** After successful installation, cold offline launch reaches saved media without a network request dependency.  
**Regression risks:** Mixed-version chunks, cache eviction, stale HTML and offline updates; never clear IndexedDB during cache rotation.

### F-08 Listening time credits full durations

**Category:** UX  
**Severity:** Medium  
**Confidence:** Verified — metric mismatch  
**Affected location:** `web/src/stats.js:93–109,227`, `web/src/library-store.js:462–474`, `web/index.html:1048–1050`  
**Evidence:** The KPI sums count × track duration; play history stores no elapsed time.  
**What is wrong:** A brief start earns the full duration.  
**Why it matters:** Skipping a long item can dominate the reported period.  
**Recommended fix:** Identify the estimate now; measure actual time only after F-03.  
**Implementation specification:** Use “Estimated play time” with “Based on full track lengths” in the KPI metadata alongside range. Later accumulate monotonic playing intervals excluding stalls, seeks and pauses into optional `listenedSeconds` on the same history record; distinguish older estimated periods.  
**Example implementation:** Use `event.listenedSeconds ?? event.count * event.duration` after normalization, retaining measured zero.  
**Expected result:** Historical data remains interpretable without presenting estimates as measured minutes.  
**Regression risks:** Double-counting resumes, speed changes, reset during playback and mixed historical ranges.

### F-09 Play and Pause mix two button conventions

**Category:** Accessibility  
**Severity:** Medium  
**Confidence:** Strongly supported — pattern issue  
**Affected location:** `web/index.html:1195,1336`, `web/src/player.js:605–608`, `web/src/styles.css:1758–1762`  
**Evidence:** Both names change while `aria-pressed` controls glyph visibility. Theater uses action labels (`web/src/watch.js:521–526`).  
**What is wrong:** “Pause, pressed” can imply playback is paused.  
**Why it matters:** The same action has different state semantics across players.  
**Recommended fix:** Use changing command names without pressed state (R2).  
**Implementation specification:** Remove initial pressed attributes on these two buttons only, update both CSS selectors to `[data-playing="true"]` on `.player-play-button`, keep native keyboard activation and focus.  
**Example implementation:** `button.dataset.playing = String(state.playing); button.setAttribute('aria-label', label);`  
**Expected result:** One next action is spoken and the correct glyph appears in both players.  
**Regression risks:** Tests tied to pressed attributes; leave Shuffle and pane toggles unchanged.

### F-10 Search replaces entire live grids

**Category:** Performance  
**Severity:** Medium  
**Confidence:** Requires further testing — hypothesis  
**Affected location:** `web/index.html:507,610`, `web/src/listen.js:172–189,271–277,314`, `web/src/watch.js:272–297,1048–1054,1183`  
**Evidence:** Each input clears a polite live grid and rebuilds matching cards.  
**What is wrong:** Work scales with results, and assistive technology may receive a subtree instead of a count.  
**Why it matters:** Broad searches on large libraries may interrupt typing or speech; neither delay nor speech volume was measured.  
**Recommended fix:** Profile first; separate count announcements from rendering (R1/R6).  
**Implementation specification:** Remove grid live attributes; use existing `#listen-live` and `#watch-live` for one count after 250ms idle. If traces show long tasks, reuse cards by track ID, update changed metadata and order, cancel stale batches on input or navigation.  
**Example implementation:** Announce “12 of 84 videos” rather than card titles; clear pending timer on explicit search reset.  
**Expected result:** Current results only, stable input focus and one summary per settled query.  
**Regression risks:** Stale thumbnails, reordered playback indices, duplicate clear announcements and IME composition.

### F-11 Queue selection lacks temporary ordering controls

**Category:** UX  
**Severity:** Low  
**Confidence:** Strongly supported — design opportunity, not missing phase scope  
**Affected location:** `web/src/player.js:667–715,1508–1528`, `web/src/main.js:36–45`  
**Evidence:** Queue rows select entries; the shared play route replaces the queue.  
**What is wrong:** Selecting a future item and scheduling it next are different intentions, but the latter lacks a direct row action.  
**Why it matters:** Listeners must interrupt playback or remember the desired next track.  
**Recommended fix:** Test a single “Play next” action before adding drag handles or another menu (R8).  
**Implementation specification:** Add a sibling native button to future rows, 44px touch minimum, hidden for the immediate successor. Move the selected occurrence after current without resetting audio; use a one-shot next override under shuffle, announce the move and restore focus to the moved row.  
**Example implementation:** For a future index only, `const [item] = state.tracks.splice(index, 1); state.tracks.splice(state.index + 1, 0, item);`  
**Expected result:** The next selection changes without modifying a playlist or restarting the current track.  
**Regression risks:** Duplicate IDs, repeat-one precedence, narrow rows and shuffle history.

## 13. Master fix register

|ID|Priority|Category|Screen/component|Exact issue|Specific fix|Complexity|
|---|---|---|---|---|---|---|
|[F-01](#f-01-volatile-imports-can-acknowledge-durable-saves)|P0|Functionality|Import/download|Memory counts as saved|Require committed receipt|Medium|
|[F-02](#f-02-equalizer-changes-controls-but-not-sound)|P1|Functionality|EQ|No DSP|Reusable audio graph|Large|
|[F-03](#f-03-playback-requests-count-as-successful-plays)|P1|Functionality|Audio/video|Premature history|Confirmed session starts|Large|
|[F-04](#f-04-useful-captions-use-decorative-contrast)|P1|Accessibility|Cards/counts|Below AA|Use muted|Small|
|[F-05](#f-05-smart-fill-advertises-unused-fingerprinting)|P1|UX|Settings/Edit|Unused preference|Withdraw setup|Small|
|[F-06](#f-06-storage-limit-is-only-a-meter)|P1|Functionality|Storage|No write budget|Transactional check|Medium|
|[F-07](#f-07-offline-launch-lacks-a-managed-shell)|P1|Engineering|PWA|No reliable cold start|Version shell|Large|
|[F-08](#f-08-listening-time-credits-full-durations)|P2|UX|Stats|Unmarked estimate|Label then measure|Medium|
|[F-09](#f-09-play-and-pause-mix-two-button-conventions)|P2|Accessibility|Transport|Ambiguous pressed name|Command semantics|Small|
|[F-10](#f-10-search-replaces-entire-live-grids)|P2|Performance|Search|Unbounded replacements|Profile and isolate status|Medium|
|[F-11](#f-11-queue-selection-lacks-temporary-ordering-controls)|P3|UX|Queue|No next intent|Sibling action|Medium|

## 14. Roadmap

1. **Durability:** F-01 before F-06; gate both Pi and bridge completion on identical tests.
2. **Trust and access:** F-04/05 and F-08 label independently. F-03 establishes session ownership before F-02, F-09 and measured F-08.
3. **Distribution:** F-07 after the build asset graph settles; cold-launch and upgrade gates before public release.
4. **Evidence-led refinements:** F-10 trace before optimization; F-11 prototype after F-03, only if listening tests justify added row width.

## 15. Verification

Executed `cd web && npm test`: exit 0, 181 tests in 22 files. `cd web && npm run build`: exit 0 with chunk-size warning (§10). Master/public SVG comparison matched. These are not visual, audio or service acceptance tests.

- Add deterministic cases for absent IDB, abort after request success, quota, exact fit, concurrent imports, cancelled transfer and retry. Assert completion count and reopen the database in an isolated browser profile.
- Use local authorized fixtures: rejected A then successful B, natural advance, repeat, seek, reload, captions, theater exit and EQ bypass. Compare measured output level, history rows and dock status. Exercise single/batch edit, mask conversion, review cancel and confirm against a disposable library.
- Check 1280×800, 1024, 768, 721/720, 640/639, 390×844 and 320 CSS px; test portrait/landscape, 200% zoom, long titles, populated and empty lists. Cross light/dark, lime/violet and both densities; sample remaining accents and OS/app motion independently. Verify persistence after reload.
- Keyboard: skip link → drawer → carousel arrows/Home/End → menu → nested dialogs → Escape → trigger. Check focus above dock, slider arrows, disabled states, inline validation, VoiceOver names and result counts. Exercise offline/unconfigured Discover, retained mix, failed save and retry.
- Trace cold boot, glass fallback and 100/1,000/10,000-item searches on lower-power hardware; compare mutation counts, long tasks and speech output before accepting F-10.

## 16. Remaining uncertainty

No rendered viewport, browser accessibility tree, real playback, native Electron window, live provider, Pi, installed PWA, upgrade or device-performance verification. No exhaustive line-by-line or backend review. Test whether new users distinguish Home, Discover and Listen; ask returning listeners to find a partially watched item and schedule a track without interrupting audio. Record wrong turns, completion and spoken feedback before changing navigation. Recheck phase sign-off against these results, not the completion table alone.
