# Puffin — Visual design and art direction

> **Implementation status (Wed Dec 30 2026): Completed for V1, V2, V3, V4, V5, V6, V7, V8, Download §5.11, Home/Queue P2, V9, and the conditional artist/theater/utility targets.** The P0 fixes (V1 one dock boundary, V2 bounded full-screen player), the P1 work (V3 heading/composition states, V4 feature proportions, V5 artwork survival and intentional no-art states, V6 library collection, V7 stats KPI strip and chart states, V8 proportional Edit/Smart Fill and Settings controls, and §5.11 conditional Download setup/transfer), and the P2 refinements (Home square history covers and horizontal playlist shortcuts, V9 single entrance with retained lens and one-cycle mark, and §5.3/15 conditional dialog/theater targets) have been implemented and verified. Full details and checks are recorded in [`UI_REDESIGN_PLAN.md`](UI_REDESIGN_PLAN.md) under the Phase 2 P0 addendum, the Post-Audit Visual Design Addenda, and the Completed Work Note. All listed P0/P1/P2 roadmap rows are complete.

## 1. Executive visual assessment

**The frame is recognizable. The collection inside it isn't yet.** Mask the bird and the floating top strip, inset rail and low, wide player still make a distinctive silhouette together. Crop out that frame and the first view of Listen could be a contact profile, Stats a storage dashboard, and Discover a service error page. The player looks more finished than the screens it accompanies, yet on mobile it physically covers their content.

The most revealing comparison is the **same recording at three scales**. On dark Listen, a large brown square says LT. Below, the first recent item starts with the same brown surface. The player floating in front shows a different recording, HL, with a preview badge and a bright green play button. The eye has to read initials, headings and two play targets to understand the scene. This is a weak introduction to a product whose strongest possible visual asset is the user's music.

The correction is to let the collection determine the composition. Give real art the largest area, give unillustrated recordings a strong typographic treatment, give video a wide frame and give an empty library one obvious local action. Keep the charcoal, olive, native type and glass perimeter. Avoid a new brand layer on top of the existing one.

## 2. Method, evidence and references

Inspected the running Vite checkout at `http://localhost:5173/` through local browser sessions at **1280×800** and **393×852** CSS pixels. Reviewed desktop light and dark lime, mobile light and dark violet compact, drawer, navigation, keyboard focus attempts, player panes and Settings. Phone appearance overrides were temporary DOM attributes, not a persistence test. Populated Home, Library, Listen, Watch and Edit used the app's own initializers with synthetic in-memory snapshots; no real library was imported. This tests rendering, not normal ingestion or the frequency of missing covers. No previously supplied project screenshots used as evidence.

**Evidence key:** R = rendered empty/default or interactive state; F = rendered fixture; S = source-only assessment or conditional recommendation. Observations describe what was visible; judgments about recognition and genericness are professional assessments, not measured user responses. Sizes proposed below are design targets, not claims about current computed styles. Desktop and phone are browser viewports, not native Electron or physical iOS. Local Discover returned 502; live artist results, actual theater playback/subtitles, transfer results, populated analytics and Smart Fill matches were not verified. Motion analysis uses declared timings and settled frames, not frame-rate traces.

**Screenshot index** — session artifacts outside the repository; links require this chat's scratchpad. The report remains readable without them.

|Scene|Local captures|
|---|---|
|First run|[Discover](freemilk://file?path=/scratchpad/screenshots/initial-view-of-puffin-at-localhost-5173.jpg) · [Stats](freemilk://file?path=/scratchpad/screenshots/stats-route.jpg) · [Library phone](freemilk://file?path=/scratchpad/screenshots/library-screen-dark-violet-compact-phone.jpg)|
|Collection|[Home](freemilk://file?path=/scratchpad/screenshots/home-populated-light-theme-desktop-viewport.jpg) · [Library](freemilk://file?path=/scratchpad/screenshots/library-populated-light-theme-desktop-viewport.jpg) · [Watch](freemilk://file?path=/scratchpad/screenshots/watch-populated-dark-viewport-viewed-now.jpg)|
|Same listening surface|[Light](freemilk://file?path=/scratchpad/screenshots/listen-populated-light-viewport-viewed-now.jpg) · [Dark](freemilk://file?path=/scratchpad/screenshots/listen-populated-dark-viewport-viewed-now.jpg) · [Phone](freemilk://file?path=/scratchpad/screenshots/listen-populated-with-valid-png-artwork-top-viewport.jpg)|
|Layers|[Drawer](freemilk://file?path=/scratchpad/screenshots/navigation-drawer-open-dark-violet-compact-phone.jpg) · [Queue](freemilk://file?path=/scratchpad/screenshots/player-queue-drawer-open.jpg) · [EQ](freemilk://file?path=/scratchpad/screenshots/full-screen-player-queue-tab-light-theme.jpg) (filename notwithstanding, Equalizer is selected)|
|Tools|[Download desktop](freemilk://file?path=/scratchpad/screenshots/download-route.jpg) · [Phone](freemilk://file?path=/scratchpad/screenshots/download-view-scrolled-to-bottom-with-dock-overlay.jpg) · [Appearance](freemilk://file?path=/scratchpad/screenshots/settings-appearance-panel-light-theme.jpg) · [Settings phone](freemilk://file?path=/scratchpad/screenshots/settings-screen-dark-violet-compact-phone.jpg)|

### Comparative research

These are specific relationships drawn from published product images or documentation, not claims that every current build looks the same.

|Reference|What the example establishes|Implication for Puffin|
|---|---|---|
|[Spotify desktop redesign](https://newsroom.spotify.com/2023-06-20/spotify-desktop-experience-redesign-your-library-now-playing-views-customize/), 20 Jun 2023|The compact library rail, browsing grid and much larger Now Playing photograph give three adjacent regions different visual jobs.|Let pins stay dense; give the featured work a different scale from its neighbors. Another large panel isn't necessary.|
|[Apple Music web MiniPlayer](https://support.apple.com/guide/music-web-review/apdm333a63ec/web) and [Apple material rationale](https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/), 9 Jun 2025 for the latter|The playback surface adapts to available space. Material distinguishes controls above content.|A short screen needs fewer simultaneous controls, especially for an idle sample. More blur cannot solve a collision.|
|[TIDAL developer design guidelines](https://developer.tidal.com/documentation/guidelines/guidelines-design-guidelines), v3, 6 May 2024|Partner guidance protects artwork from alteration and keeps accurate metadata attached to it.|Use the intact square and adjacent type as the composition. This is a useful comparison, not a licensing rule for Puffin.|
|[YouTube Music Samples](https://support.google.com/youtubemusic/answer/13468882?hl=en)|The short video segment itself is a discovery unit; previews also have contextual entry points.|Watch should sell a frame and a continuation point, not merely change the Listen heading. No need to import an endless feed.|
|[Plex redesign](https://www.plex.tv/blog/its-go-time-the-new-plex-experience-is-here/), 31 Mar 2025|Published phone imagery gives a single film much more area than navigation; sparse accent links sit around it.|Reserve width for a video still. Keep metadata readable outside the image rather than copying its full-bleed treatment.|
|[Deezer identity](https://newsroom-deezer.com/2023/11/deezer-new-brand-identity-and-logo/), 7 Nov 2023|An expressive heart and illustration system identify the brand beyond its hue. This is identity evidence, not a player benchmark.|Puffin needs a repeatable relationship between sleeve, title and position that survives switching accent. Don't scatter bird marks.|
|[Anthropic frontend design guidance](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md), [NN/g heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/), latter reviewed 30 Jan 2024|The former calls out convergence around prefab layouts; the latter explains why irrelevant information competes with relevant information.|Use repeated styling as a prompt to investigate hierarchy, never as evidence of authorship.|
|[WCAG 2.2](https://www.w3.org/TR/2024/REC-WCAG22-20241212/), 12 Dec 2024|Contrast, reflow, focus visibility and focus not obscured constrain any visual simplification.|Retain readable secondary text, visible keyboard focus and full-size targets even when removing borders.|

## 3. Visual identity

**At thumbnail size:** The inset sidebar and player form an L around an open canvas. The central island aligns with the working area instead of the entire window. That asymmetry is more particular to Puffin than its lime. Preserve the relationship when the sidebar collapses. The 20px line icons fit the rail, and the active bar makes the selected row legible even in violet.

**At reading distance:** The sidebar, island and page each name the same destination. On Download the install control adds another prominent “Download” with a different meaning. Meanwhile the actual form action is almost touching the player. The visual system spends its strongest contrast on identifying the software rather than the work.

**Without artwork:** This is the decisive test for a local-first product. A full-height square containing two letters feels like a missing asset when the same treatment repeats in a rail, a list and a player. The identity should come from a stable arrangement: a sleeve or compact initials tile, a precise title/artist pair, and a narrow position indicator. The proportions should change with the available material. The default preview is the easiest place to demonstrate that intent honestly.

## 4. AI-slop assessment

|Pattern|Verdict and evidence|Correction|
|---|---|---|
|SaaS dashboard|Strongest on empty Stats. Four equal boxes and a large empty graph amplify a single fact. Useful data organization once populated, weak default composition.|V7|
|Component kit rather than whole screen|Strong on EQ and Edit. Inside the player, three individually plausible form wells overrun the transport. In Edit every unchanged field advertises itself as an action.|V2, V8|
|Ceremonial headers|High across empty destinations. Centered route name, gap, short lime line, second headline, sentence, two buttons. Substituting nouns leaves the silhouette unchanged.|V3|
|Roundness and pills|Mixed. An enclosing topbar and circular Play are purposeful. A second outlined install pill within the island plus a separate route dot gives low-priority utilities the weight of a destination.|V3|
|Glass and shadows|Not pervasive glass soup. The problem is priority: a translucent player crossing an open drawer implies the player owns navigation. The EQ collision even happens on opaque white.|V1, V2|
|Generic font|Not a font-family problem. Heavy page nouns beat individual titles; labels with very different importance receive similar emphasis. A fashionable display face would leave the hierarchy unchanged.|V4|
|Gradients and decoration|No persuasive evidence of a persistent neon background problem. Soft monogram gradients are unobjectionable individually, unconvincing as the main visual content of a collection.|V5|
|Artificial copy and motion|“Your listening home starts here” and “Pick up where you left off” compete with headings without identifying a recording. A breathing mark makes a finished empty state resemble waiting.|V3, V9|
|Icons and badges|Standard play, seek, search and settings glyphs aid recognition. Repeated Audio chips or Ready dots encode little in homogeneous lists; a Preview distinction is important and should remain.|V6, V8|

No inference about how Puffin was authored. The diagnostic is whether a visual choice makes the current task or media more apparent. The most template-like state is not the most colorful one; it is the light Stats page with no history.

## 5. Screen-by-screen critique

Paths in this section: HTML = `web/index.html`, CSS = `web/src/styles.css`; JS names live in `web/src/`. Each correction inherits the responsive and accessibility requirements of its referenced V-spec in §12. **Read** describes the current composition, **judgment** explains what to retain and why the remainder looks generic, **change → result** gives the target.

### 5.1 Sidebar, drawer and topbar · R

**Read.** The narrow pin icons and understated labels sit well beneath the main links. The open desktop rail has a comfortable line of sight from Puffin to the selected destination. The island has two green points, a route, Online, install and theme. On the phone the drawer ends visually at Pinned playlists because the player is painted across it.

**Judgment.** The sidebar is the one place where group labels pay for their space. The island looks like an app promotion toolbar when the widest nested button advertises installation. The drawer overlap is an objective layering defect, not a preference about glass.

**Change → result.** HTML 213–259, CSS 687, 795, 1049; V1/V3. Keep the label, lens and 54px shell. Shorten the web install label to “Install app,” remove the inner resting fill and keep its icon. On narrow screens retain its accessible name and 44px target. One uninterrupted drawer and a subordinate toolbar should frame the page.

### 5.2 Discover · R error, S successful feed

**Read.** Refresh is centered beneath Discover; roughly another 90px separates its bottom from the small dash. “Could not load recommendations” is nearly the visual size of the page title. A raw 502 line sits above two equally outlined actions. Online remains green.

**Judgment.** The flat background avoids a melodramatic warning panel. But the failure becomes the feature and recovery is detached from it. The screen resembles a generic service outage even though local media may be available. Connectivity and provider availability are distinct; don't recolor Online to disguise that.

**Change → result.** HTML 306–385, `discover.js`, V3. When no saved mix is available move the existing `#discover-refresh` into the error action group as “Try again”; pair with Open Library and put details behind a text disclosure. Use “Recommendations unavailable” at section size. With saved results use `#discover-status` above the first rail, not a replacement hero. Keep portrait, explore and album sections distinct with a 32px gap and 12px title-to-image gap. The first glance should distinguish unavailable recommendations from an empty collection.

### 5.3 Artist profile · S

**Read.** HTML 1353–1392 and `discover.js:764–800` specify a named profile with bio, links, albums and tracks. No live portrait capture. **Judgment.** Artist context is worth preserving; three equal actions and a tall fallback portrait would risk resembling a profile template. This is a conditional design criterion, not an observed defect.

**Change → result.** In `.artist-dialog` use a 144px desktop portrait beside a `--type-feature` name, 16px gutter and 60ch biography. At ≤720px use an 80px portrait and allow the name to wrap. For missing photos use V5 rather than a larger avatar. Give Find music the sole primary fill; keep the other actions as labeled neutral controls. Albums remain square, tracks flat; the artist, not the link group, opens the dialog.

### 5.4 Home · R/F

**Read.** Empty Home starts with “Your listening home starts here.” Populated Home uses Recently played and Quick play rails; pins also appear in the sidebar. **Judgment.** The rails are more appropriate here than an oversized recommendation hero. But equal treatment makes a history item and a reusable playlist look interchangeable. The generic greeting offers no visual clue about what returns here.

**Change → result.** HTML 388–443, `home.js`, CSS 3311. Set `#recently-played-list` items to 176px square art desktop, 136px phone, 16/12px gaps. Make `#quick-play-list` horizontal playlist rows 240×64px minimum with a 48px sleeve and count; use 216px width on phone. Keep carousel keys and existing triggers. For empty Home use “No recent plays” and one Library action (V3). History reads as covers; shortcuts read as destinations.

### 5.5 Listen · R/F

**Read.** Dark desktop: a 220px LT tile is inset inside a nearly full-width charcoal rectangle. Low Tide, artist, album/time and Play occupy a small block alongside it. The first recent covers show only their upper edges above the dock. At 393px the featured card starts near y187, is ~418px tall and leaves the 220px square at x35, with far more empty space on the right than the left. Play spans the inner width below it.

**Judgment.** Title, artist and duration order is right. The square is smaller than an approximately 230px recent tile but surrounded by a much larger container. The outer card, not the recording, signals importance. The phone looks like a desktop column that lost its neighbor.

**Change → result.** HTML 446–528, `listen.js:172–209`, CSS 3905–3954. V4/V5. Make the feature a sleeve and title on the canvas; use 248–288px real artwork, 112px fallback. On mobile center the sleeve above the title or use the compact fallback row. Remove redundant recent helper text. A complete recording and the beginning of a second choice should be visible before the dock.

### 5.6 Watch and Continue watching · R/F

**Read.** The featured frame is wider than Listen's square, but its surrounding card, title and button have the same visual cadence. In the fallback fixture a wide, nearly blank field is asked to carry the image. Grid cards put progress beneath the frame and percentage/duration in small type.

**Judgment.** The progress baseline is more useful than another status chip. A 280px-wide frame in a wide hero reads as an attachment, not the reason to watch. A generic blank thumbnail does not supply a resumption cue.

**Change → result.** HTML 531–652, `watch.js:264–297`, CSS 3910–3936. Give `#watch-panel .media-hero` a 46% first column capped at 480px, 16:9 and 24px gap. At ≤720px put the frame across the available width. Use a 4px progress line on its lower edge; place “Resume at 12:04” only when backed by a saved position, otherwise “Play.” Keep a video glyph and duration for missing frames. V4/V5. The distinction from Listen should survive grayscale and removal of headings.

### 5.7 Library and Playlists · R/F

**Read.** Empty Library offers Import files, Start a download and Explore Discover; the remote path alone is filled. The populated view has app navigation, a playlist browser and media rows. Repeated type indicators, initials, counts and more buttons create multiple rhythms along each row.

**Judgment.** The list is the correct high-density shape. The second pane looks like another navigation card when it repeats the outer sidebar boundary. The default accent endorses downloading over local ownership. Repeated Audio badges resemble status management rather than a record collection.

**Change → result.** HTML 655–770, `library.js:276–301,633`, CSS 4257–4298. V3/V6. Promote `#library-empty-import`, demote Download and turn Discover into a neutral link. Keep playlist selection at 200px desktop with one end divider; at ≤720px use a labeled disclosure for the existing browser and display the current scope in its trigger. Keep count, pin and playlist name aligned. The main list becomes the dominant object, not a third navigation column.

### 5.8 Player dock · R

**Read.** At 1280px a green circle correctly anchors the center; the timeline gives the bar a horizontal axis. The right side stacks eight utility controls and volume. At 393px the 377×216px bar starts at y628. Hide wraps to its own centered line. The preview has the same prominence while browsing an empty app as active playback.

**Judgment.** The isolated × looks like a detached modal dismissal. The quarter-screen player is especially damaging when nothing real has played. The Preview label is honest; hiding the label while keeping the simulated item would make things worse.

**Change → result.** HTML 1167–1244, CSS 1522–1609, 2507–2584. V1/V5. Retain the three-zone desktop layout. On phones place Hide beside the track and keep the utility row to capacity. Consider launching the idle preview with the existing reveal control rather than an open player, subject to product approval. Real playback must remain persistent. The transport should feel attached to the current track rather than pasted across the app.

### 5.9 Fullscreen, Lyrics and Queue · R, lyric detail S

**Read.** A top-left track title, centered pane selector, close control and large left square establish a recognizable player. In the preview, Harbor Lights also appears beneath HL. Queue entries repeat small monograms. The clean right side gives lyrics room; synchronized playback was not assessed.

**Judgment.** The independent left sleeve and right reading column are worth preserving. With the sample, a huge avatar plus repeated identical title/album makes the left side feel like a placeholder profile. The queue should distinguish what is playing from what is merely available without inventing a card per item.

**Change → result.** HTML 1253–1347, `player.js:587–598,667–715`, CSS 1946–2208. V2/V5. Supply the bundled sample art. Suppress duplicate album text only for identical preview title/album. Queue: 48px art, 12px gap, 56px minimum rows; keep current status text and accent edge. Lyrics: 36ch measure, 16px line gaps, `--type-lyrics-active` versus `--type-lyrics` with muted inactive text. At ≤720px retain a small track header and spend remaining height on the selected pane, not a second large square. The recording remains identifiable while focus follows the selected task.

### 5.10 Equalizer · R

**Read.** The ten vertical faders create the clearest product-specific visual on the site. In the light capture Enable equalizer is unchecked but the lower half of every fader is olive. A boxed preamp and boxed custom preset follow. The transport divider crosses the preset well and Play sits inside its lower outline.

**Judgment.** This is a real collision. The fader rhythm looks like audio equipment; the rest looks like three settings cards assembled independently. Olive implies active processing even in the off state.

**Change → result.** HTML 1286–1324, CSS 2208–2317, 2323, 6510 onward. V2. Keep one rack surface; remove preamp and preset outer fills, use 16px vertical gaps and separate them with one rule. For bypass use muted fills with readable values and the unchecked control; use accent when enabled. On touch keep ≥44px fader lanes and horizontal rack scrolling. A single instrument should finish above a separate transport.

### 5.11 Download · R form, S transfer

**Read.** Desktop title and form are broadly centered on the same axis. The segmented source switch is sensibly aligned to the left field edge. Pi address and test action come before the media link. Audio M4A still leaves a large disabled resolution scale on screen. The desktop submit nearly meets the dock; on phone the dock covers the lower form.

**Judgment.** The issue is vertical allocation, not horizontal centering. A disabled video ruler visually dominates an audio task. The install button above offers another download. This resembles a configuration form before a media tool.

**Change → result.** HTML 773–883, CSS 5136–5144, 6239, `download.js`. V1/V3. Retain the current form width, use 16px field-group gaps, keep setup expanded until configured, then show a 44px connection summary with Change. For audio hide the resolution group, retaining its value, and move the format hint beneath Format. For video restore the scale. At ≤720px stack controls, submit full width. Use one 6px transfer bar, filename above and bytes/cancel below. The source and action become the endpoints of one short scan.

### 5.12 Edit and Smart Fill · R/F editor, S review

**Read.** Centered Edit leads to the batch well and a succession of outlined editable values, Ready indicators and inactive Save controls. Empty Edit repeats the two-action pattern. **Judgment.** Aligned metadata fields and mask conversion are appropriate. Equal-strength outlines make untouched data as conspicuous as a change. A repeating Ready column reads like a job dashboard. A review dialog risks duplicating the same density if unchanged values are repeated.

**Change → result.** HTML 887–997, 1393–1412, CSS 5622, `edit.js:364–389`. V8. Empty state: “No files to edit,” Library primary. In `#smart-fill-diff` show changed fields first with visible Original/Proposed headings, 12px gap, neutral old value and weight 600 proposal. At ≤720px stack labeled pairs with 8px between values, 16px between fields. Keep confidence in text, never just a green badge. The eye should find the exact change before the confirmation control.

### 5.13 Stats · R empty

**Read.** Range at left and Reset at right frame four equal white cards. Tracks 0, Videos 0, Listening time 0m and Library storage 0 B are followed by “No plays yet” and an empty boxed plot that says it again.

**Judgment.** This is the weakest desktop composition. The aligned tabular values will help scanning a real library, but the zero state is a convincing generic analytics template. The biggest object is a blank rectangle. The most isolated button is destructive.

**Change → result.** HTML 1000–1145, `stats.js:422,555`, CSS 7501–7538, 8435. V7. Preserve the four metrics without four competing perimeters. Replace the empty chart well with one short next step, and make Reset a quiet text action with the existing confirmation. Data, when present, earns the space.

### 5.14 Settings · R

**Read.** The modal changes height substantially between Home and Appearance. The dark phone header names Settings, lists its subject matter, then shows a section strip ending in the first letter of Files & Storage. The selected Home label is followed immediately by another Home heading. The violet swatch and selected controls have a clear tonal relationship.

**Judgment.** The desktop sidebar makes a good index. A moving dialog frame makes the same navigation feel unstable. The mobile sliver resembles accidental cropping. The subtitle, selected section and explanatory opener delay the first useful control. Appearance is the panel where repeated color fields actually convey information.

**Change → result.** HTML 1547 onward, `settings.js`, CSS 7865, 7962–7972, 8504–8512. V8. Home: lead with its actual preference, omit the recap of Home. Account: keep factual local status as body text, no large empty account card. Appearance: preserve 64×38 paint chips inside ≥44px labels and a selected ring, no additional tile border. Playback: align labels and values in rows. Files & Storage: put usage immediately over the meter. Downloads: reuse the connection layout from Download. Privacy: group data flows with section headings and 65ch maximum. About: reserve the 56px mark for this panel. On phones use one visible section chooser instead of clipped tabs. The frame remains steady as its purpose changes.

### 5.15 Theater and utility overlays · S

**Read.** HTML 1413–1546 defines separate theater, playlist, details and artwork overlays. No claim of rendered failure. **Judgment.** The theater's dark full-frame surface and subtitle backing are appropriate exceptions to warm-paper styling. Uniform dialog chrome would be a mistake for the artwork viewer, but useful for the two data dialogs.

**Change → result.** Check `#video-theater` against bright and dark footage: 16px side insets plus safe areas, 44px controls and a separate caption band clearing the visible controls by 16px. Keep the three-second fade but show controls while keyboard focus is within them. `#playlist-dialog`: 440px maximum, 24px padding, one primary save. `#media-details-dialog`: 600px maximum, 120px label column and wrapping values. At ≤720px use 16px padding and stack labels. `#artwork-preview`: contain rather than crop within 80dvh, neutral background, outside caption and visible Close. Apply only where current rendering misses these targets. Forms should read as dialogs; the frame and cover should read as the subject.

## 6. Typography and spacing

CSS 15–40 supplies enough range. The problem is assignment. At 1280px `--type-page` caps at 40px while the feature title is roughly 33px. Empty headlines borrow feature scale. A generic page noun gets the loudest voice even on a track-led page. Keep the prescribed centered h1; use the available large scale for a real work, not a larger “Listen.”

|Role|Desktop target|≤720px target|Relationship|
|---|---|---|---|
|Page|Existing `--type-page`, 700/1.12, −.035em|Same clamp|Orientation only; V3 shortens the gap|
|Featured recording|`--type-hero`, capped at 48px, 700/1.05, −.035em|`--type-feature`, 700/1.12|Wrap to two lines before considering truncation; expose full name|
|Empty/status heading|`--type-section`, 650/1.25|Same|Below page title, above body|
|Shelf title|`--type-section`, 650/1.25|Same|12px to art; don't add a subtitle by default|
|Media name / artist|15.2px 600/1.35; 13px 450/1.4|Same|4px apart, one-line list or two-line card|
|Duration and count|12px 500/1.35 tabular|Same|Use `--muted`, not decorative contrast|

Use 4px for related text, 8px for action groups, 12px for art-to-copy, 16px for fields, 24px for dialog structure, 32px for shelves. Keep compact density's 22px section gap and 46px row minimum where it doesn't reduce touch targets. Reduce gaps between a label and its subject before reducing artwork or controls.

## 7. Color, material and depth

Light mode's near-white page and white surface differ so little that repeated gray outlines do most of the separating. That makes Stats and Edit look busier than their contents. Dark mode separates charcoal surfaces more naturally but makes the brightest lime button disproportionately important. Violet is a useful stress test: the dark drawer still communicates selection via the bar, while the preview chip and Play become the most vivid objects over it. Changing the accent does not repair that priority.

Keep `--page`, `--surface`, `--surface-elevated` and the five palettes. Use a transparent base for shelves and list rows, `--surface` for actual inputs and the EQ rack, and elevation for dock/dialogs only. Retain glass on chrome, with the opaque fallback; no new background wash. `--text-subtle` on `--page` gives approximately 3.96:1 light and 4.27:1 dark; `--muted` gives about 6.05 and 6.16. Use the latter on `.media-card-secondary` and inactive `.playlist-select-count` (CSS 4157, 4291). Preserve selected counts. A fully opaque focus ring is not interchangeable with a translucent selection fill.

## 8. Layout and composition

At 393×852 the visible player alone consumes 25.4% of screen height. The topbar occupies 54px more. The mobile Listen feature ends near y605, leaving ~23px before the dock starts. A recent section beginning around y638 cannot introduce its first item. At maximum scroll in the fixture the last row extended to about y804, **176px behind the dock**. Distinguish a normal passing overlap during scroll from this terminal state. The desktop Download button is narrowly clear in the supplied local capture, not demonstrably clipped.

Use one measurement for available bottom space. Compose to the remaining rectangle: interrupted music needs a persistent transport, collection browsing needs visible covers, tools need a reachable final action. Preserve the 1440px maximum and shared centerline. Validate 320, 390/393, 639/640, 720/721, 768, 1023/1024 and 1280 widths, including short landscape. Those additional sizes are proposed checks, not observations.

## 9. Media presentation

The sample player uses initials despite a matching local sleeve. A second, independent cause of missing art is `library-data.js:152–153`: `safeImageUrl` passes values through a 2,000-character text limit. A phone fixture with a long PNG data URL fell back to initials; a small encoded image rendered. This does not establish that every missing cover has that cause. The audio import probe (`library-store.js:219–223`) also returns empty artwork. Don't judge a well-curated library from that test or enlarge small images to compensate.

Art direction should cover three real collection conditions: supplied square art, a frame extracted from video, and nothing but a filename. A high-quality fallback is allowed to take **less** space. Use the same original in feature, row and player. Treat the monogram as an index, not a pretend album. Test with embedded art, missing images, identical album/title, long punctuation-heavy names, portrait footage, and a collection without any artwork.

## 10. Motion and interaction aesthetics

The navigation lens has a meaningful destination; the repeated heading and empty-state entrances have no equivalent spatial information. DESIGN §5 describes a 520ms lens, 620ms panel, 640ms heading and delayed empty reveal. CSS 1300 onward gives the dash a continuous 5.5s cycle. The aesthetic risk is that changing sections feels like replaying a presentation. No measured input lag is claimed. V9 preserves the locating motion and reduces competing entrances.

Retain pointer-only sleeve lift, avoid shifting text baselines, and expose the same play affordance on keyboard focus. A keyboard attempt did not conclusively demonstrate a visible ring on every shell control; this is not proof the CSS rule is missing. Check the 2.5px ring at 2px offset against the nav lens, chip selection and viewport clipping. Verify the disabled video button and inactive carousel arrows on both themes; avoid dimming an entire control group.

## 11. Systemic problems

1. **The player has independent geometry.** Content, drawer and transport each look plausible in isolation. Their overlapping edges prove no single layout owns the available height. V1–V2.
2. **Page identity comes from labels rather than composition.** The system standardizes headers correctly but extends the same emotional scale to errors, absence and featured music. V3–V4.
3. **Every media record is budgeted as if it has a cover.** When artwork is absent, the interface spends more area on less information. V5–V6.
4. **A border often means only “another component.”** On the statistics and editing surfaces, borders do not reliably distinguish editable, grouped, elevated and passive information. V7–V8.
5. **Decorative activity competes with state.** The most useful moving elements are the active location, playhead and selected lyric. V9.

## 12. Implementation specifications

These are proposed changes, not edits. Work in the existing CSS and Vanilla JS renderers. Preserve IDs, data hooks, keyboard order, theme/density/motion preferences, storage, event contracts and desktop drag exclusions. Unless noted, use existing tokens and 44px phone targets. Any change to prescribed timing or default preview visibility needs design-owner approval; collision fixes do not require abandoning the shell.

### V1 — One dock boundary

CSS 63–66, 547–549, 1236–1240, 1522, 2507–2584; `player.js` visibility handlers; `shell.js` drawer state. Inspect computed bottom padding on the active `.view-panel` and its actual scrolling ancestor. Moving a custom property on a descendant does not recompute a dependent value already resolved on an ancestor. Do not assume the nominal bar height equals its painted box.

1. Observe the visible player/reveal border box with `ResizeObserver` and refresh on visibility, resize and orientation changes. Set proposed `--dock-clearance` on the document root to the distance from viewport bottom to the visible control's top plus 20px; zero if neither is visible. Update only on dimension/state changes. Use the declared dock space as pre-measure fallback.
2. Apply once at the end of content; set scroll padding on the scrolling element. Retain the 48px trailing page margin. Suppress the dock while the modal drawer is open without pausing playback or persisting a hidden preference. Restore after drawer close.

```css
.view-panel { padding-block-end: calc(48px + var(--dock-clearance, var(--player-dock-space))); }
html { scroll-padding-block-end: var(--dock-clearance, var(--player-dock-space)); }
@media (max-width: 1023px) {
  html.drawer-open #player-dock { visibility: hidden; pointer-events: none; }
}
```

3. Below 640px relocate the existing `#player-close` to the end of the track zone, keeping one DOM node and restoring its desktop location above the breakpoint. Seven remaining 44px buttons require 308px before gaps. Where inner width is smaller, put secondary actions in a labeled More disclosure with Escape and focus return. Retain the three-row 216px contract as the initial target; no fourth row for ×. At 640–1099px verify the 140px tier. At desktop retain 102px unless text zoom requires more.

**Pass:** drawer bottom is unobstructed; final focused action and final row can scroll entirely above the player. No double bottom reserve when hidden.

### V2 — A bounded fullscreen player

CSS 1946–1958, 2016–2071, 2323–2337. The current minimum-height flex shell allows content to paint through the footer. Use a bounded column grid with one scroll owner for the central region; remove conflicting inner vertical scroll limits where necessary. Retain horizontal rack scrolling.

```css
.player-fullscreen-shell {
  display: grid; block-size: 100dvh; min-block-size: 0;
  grid-template-rows: auto minmax(0, 1fr) auto; gap: var(--space-4);
}
.player-fullscreen-body { min-block-size: 0; overflow-y: auto; padding: var(--space-2); }
.player-fullscreen-transport { position: static; background: var(--page); }
```

At ≤720px keep the existing stacked layout, safe-area bottom inset and compact heading. For very short landscape or high zoom where header plus footer leave less than 160px, allow the whole shell to scroll instead of hiding the center. Keep active lyric scrolling scoped to the pane. **Pass:** a focused Save preset is fully visible with its outline and never shares pixels with Play.

### V3 — Match the heading to the state

CSS 1269–1325, HTML empty groups 379, 399, 522, 646, 763, 898. Preserve the centered h1 and aligned view padding. Add a proposed `data-composition` on `.view-panel` at the same render step that toggles empty/content. Assign `empty`, `media` or `tool`; use `empty` for unrecoverable feed absence, not cached results. Use 24px after a tool header and 32px after media/empty, 20px phone. Set `.empty-state` top padding to 16px, heading to `--type-section`, paragraph to 36ch, gap 12px. Keep one primary and one neutral action; wrap into full-width targets when needed. Reuse one Refresh element rather than cloning its listener. Preserve status semantics and move focus only after explicit actions. **Pass:** error recovery belongs to the message, and the primary action is clear without reading every button.

### V4 — Different feature proportions for sound and picture

CSS 3910–3954 and mobile overrides around 4874. Remove `.media-hero` outer shadow, border, surface and padding; retain art rounding. Use `grid-template-columns: clamp(248px, 22vw, 288px) minmax(0,1fr)` for illustrated audio from 1024px, 200px at tablet, 24px gap. Set `.media-hero-art` max width to match its column; remove the existing 220px audio cap. Apply §5.6 video proportions. For phone audio use a single column, center art at `min(64vw, 248px)`, 12px gap and aligned metadata. Make the title the largest content text (§6), retain full name in accessible text, keep Play 44px high. For fallback use V5 instead. **Pass:** the focal image exceeds neighboring art on desktop, while mobile never leaves an accidental empty half-column.

### V5 — Make supplied art survive; make absence intentional

`player.js:41–46,148–155,587–598`, `library-data.js:152–153`, `media-ui.js:41–70`. Assign the existing `/artwork/harbor-lights.svg` only to the matching preview and map the other bundled sample covers by verified sample ID. Keep Preview visible and avoid attaching sample art to personal files. Preserve valid image data without slicing: separate bounded raster data-URL handling from ordinary URL text limits, accept complete valid supported image values only, reject oversize input whole and use the existing fallback. For large files prefer an existing Blob/object-URL path with cleanup. Test real thumbnails above 2,000 characters, broken images and ordinary URLs.

Expose an explicit no-art state for the feature once missing/error is known, not during decode. Use a 112px square desktop and 80px square phone beside a flexible text column for audio; no gradient enlargement. Ignore leading punctuation when deriving initials and keep the full track label. Reserve the real aspect ratio while loading. Keep the larger player sleeve stable during playback and replace absent art with a centered restrained glyph rather than stretching initials. **Pass:** the same cover is recognizable in all placements and a failed image doesn't become a page-sized avatar.

### V6 — A collection rather than a second sidebar

`#playlist-browser`, `#library-content`, `#media-list`, `library.js`, CSS 4257–4298. Keep one quiet 1px `--border` between browser and list, 16px gutter, no floating shadow. Use 48/34px artwork and 56/46px minimum rows for comfortable/compact; reserve trailing 44px actions on touch. Keep the 3px current marker. In mixed lists retain media type as neutral inline metadata; in homogeneous scopes avoid repeating it visually while retaining accessible names. At ≤720px keep scope above search, fold playlist selection into the existing pane controlled by a button with expanded state, and restore focus when it closes. **Pass:** titles form one uninterrupted vertical edge, durations another, even when only some items are videos.

### V7 — Let a chart earn its height

CSS 7501–7538, 8435–8483; `stats.js` range renderer and `#stats-chart`. Use a single hairline-bounded strip, transparent KPI backgrounds, no individual shadows, 16px internal padding, 4 columns at ≥1024px and 2 below. Drop redundant “Audio in library” under Tracks when the scope is already clear; preserve time range and file count where informative. For a settled zero-play range, show a 96px minimum unboxed message with a 16px inset, not a full plot scaffold. Don't collapse loading or a valid all-zero series prematurely. For populated periods restore the chart with existing dimensions, readable labels and an accessible summary. **Pass:** at 1280×800 the absence of activity is communicated once, above the player.

### V8 — Make controls visible in proportion to their relevance

Edit: preserve `#edit-batch-card` as the single form well; render track groups on the canvas separated by `--border`. Inputs retain boundaries where needed for identification; use flat resting fields with 8px padding, 40px minimum desktop and 44px mobile. Keep a 2.5px focus ring and a textual Changed marker; emphasize Save only for dirty rows. Reserve the same action width to avoid movement. At ≤720px stack labels and inputs, 12px row gaps. Avoid showing every Ready state as a colored badge.

Settings: CSS 7865, 7962–7972, 8504–8512. Use `block-size:min(704px, calc(100dvh - 48px))` desktop with fixed header and independently scrolling content. Keep the left rail in place on section change. At ≤720px use `calc(100dvh - 32px)` maximum height, 16px internal padding, and a 44px native section select synchronized with existing section handlers and `aria-current`. Hide only the redundant rail at this breakpoint, not both controls. Keep Close stable and focused content visible. **Pass:** switching Home → Appearance does not relocate desktop navigation, and all eight mobile destinations are findable without deciphering a clipped letter.

### V9 — Let state own motion

CSS `.view-panel`, `.view-heading`, `.empty-state`, `.empty-state-mark`, `.nav-lens`; `ambient.js:6–31`. Proposed specification adjustment, not a silent override of DESIGN §5: retain the moving lens as the one directional signal, compare a single `--dur-base` 200ms opacity entrance against the current staged rises, remove the delayed second entrance, and let the 34×2px mark settle after one cycle. No new animation on cards or forms. Keep the fine-pointer ambient gate and existing reduced-motion paths for both OS and preference. On touch use immediate pressed feedback. **Pass:** switching rapidly through three sections never leaves labels waiting for decoration, and motion-off preserves selection without movement.

## 13. Prioritized visual improvement roadmap

P0 = observed overlap; P1 = first-impression or media hierarchy; P2 = refinement or conditional proposal. Priorities concern visual quality, not release certification.

| Priority | Screen | Visual problem | Why it fails | Exact proposed correction |
|---|---|---|---|---|
|P0|Drawer, Listen, Download|Player crosses navigation and final content|Two layers claim the same pixels|V1: suppress dock during drawer; measure visible footprint + 20px; move Hide to track row|
|P0|Fullscreen EQ|Transport cuts through preset well|Center content has no effective boundary|V2: 100dvh three-row grid, scrolling center, 16px gaps|
|P1|Preview and library art|Initials substitute for available material|Repeated letters look unfinished|V5: map real sample art, preserve complete thumbnails, 112/80px fallback|
|P1|Listen, Watch|Same feature box regardless of medium|Container carries more emphasis than subject|V4: unbox, 248–288px sleeve or 46% video frame; center phone art|
|P1|Shell, Discover, Home, empty states|Route repetition and competing CTAs|No clear first action|V3: shorter island action, 20–32px header gaps, section-size message, single primary|
|P1|Library, Playlists|Second navigation card and repeated chips|Rows lose scanning priority|V6: 200px pane, one divider, inline type and aligned durations|
|P1|Stats|Four framed zeroes and blank chart|Surface area unrelated to information|V7: one KPI strip, 96px empty message|
|P1|Settings|Jumping sheet and clipped rail|Navigation moves or disappears|V8: stable 704px cap and labeled mobile selector|
|P1|Download|Audio mode dominated by video scale|Unusable option receives more space than active format|§5.11: conditional resolution, 16px gaps, full phone CTA|
|P2|Home, Queue|Rails and rows lack distinct jobs|History and destination look alike|§5.4/9: square history, horizontal playlist shortcuts, flat queue|
|P2|Edit, Smart Fill|Every field claims attention|Changes are hard to spot|V8 and §5.12: one batch well, changed-first diff, labeled pairs|
|P2|All routes|Repeated entrance choreography|Ornament competes with location|V9: compare one 200ms entrance, keep the lens|
|P2|Artist, theater, utility dialogs|Unverified content extremes|No runtime basis for sweeping changes|Check §5.3/15 targets first; change only demonstrated misses|

**Sequence:** Resolve V1/V2 before changing density. Implement V5 before sizing V4 so fallback imagery doesn't drive the real-art design. Apply V3 and V6–V8 on the corrected frame. Compare V9 only after layout settles. Review matched light/dark shots with and without covers, preview hidden and active, compact and comfortable, and long translated labels. At quarter scale, test whether Listen, Watch and Library remain distinguishable with the heading masked. At full scale, verify focus clearance, final actions, artwork fidelity and contrast. A recognition test with unfamiliar listeners is still needed before claiming brand recall.

**Verification performed:** `cd web && npm test` passed 181 tests across 22 files. `cd web && npm run build` passed with the existing chunk-size warning. Neither establishes visual correctness. This is a separate report; no implementation, design specification or phase status changes.
