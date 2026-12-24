# SatzTatze development backlog

The reader should let a learner follow a story, understand one sentence and immediately return to the next. Preserve the illustrations, generous margins, in-place translation and separate speech control. Keep sentence taps distinct from page gestures. Opening a menu, navigating, searching or following a bookmark must never send a passage to a provider. Use synthetic books and mocked services for tests.

## Status: implemented but not merged

Last checked 2026-12-24 16:15 UTC against `origin/main` `146562b`. Every PR below was open and mergeable, with no reviews, comments or checks. Do not reimplement these entries while their PRs are open. “Open” is not “done”: review, device verification and merge are still required.

| PR | Implemented work | Verification and remaining limits |
|---|---|---|
| [#12](https://github.com/L-K-M/SatzTatze/pull/12) | Indexed base64 decoding | Build and full tests passed. The audit measured 354–531 ms for 8 MiB with the old mapper versus 11–15 ms with the indexed loop. |
| [#18](https://github.com/L-K-M/SatzTatze/pull/18) | Unique dialog title/description IDs | Build and full tests passed, including stacked accessible names and focus. |
| [#21](https://github.com/L-K-M/SatzTatze/pull/21) | Localized Mac Settings… and Cmd-, | Build and full tests passed with mocked Electron boundaries and the real Preact panel. No signed Electron app was built. |
| [#22](https://github.com/L-K-M/SatzTatze/pull/22) | Distinct import-timeout error | Build and full tests passed with a controlled clock; actual size errors keep their existing copy. |
| [#23](https://github.com/L-K-M/SatzTatze/pull/23) | Card Space behavior and visible keyboard focus | Build and full tests passed, including scrolling, focus and a two-card round. The larger A15 matrix below remains. |
| [#32](https://github.com/L-K-M/SatzTatze/pull/32) | Live FSRS interval previews | Build and full tests passed; a fake-clock test crosses a day boundary and checks the saved schedule independently with FSRS. |
| [#33](https://github.com/L-K-M/SatzTatze/pull/33) | Multiline card-meaning editors | Build and full tests passed; 320 px light/dark captures and 480-character unbroken text were inspected. |
| [#34](https://github.com/L-K-M/SatzTatze/pull/34) | Reuse folder records with missing timestamps | Build and full tests passed. Tradeoff: without a reliable timestamp, automatic detection uses size and same-size changes require **Check now**. |
| [#38](https://github.com/L-K-M/SatzTatze/pull/38) | Sequential Android SAF read sessions | Ten fake-provider tests, web tests, `assembleDebug` and lint passed. The APK is queued, but the phone needs a cable connection after restarting; real SAF providers remain unverified. |
| [#40](https://github.com/L-K-M/SatzTatze/pull/40) | Android folder-picker queue rejection | Web tests, compilation and lint passed. Exactly-once behavior was reviewed in control flow; no physical queue-saturation test was run. |
| [#44](https://github.com/L-K-M/SatzTatze/pull/44) | Android intent recreation and inbox deduplication | Ten Robolectric tests, web tests, compilation and lint passed. No physical-device test or APK was produced for this branch. |
| [#55](https://github.com/L-K-M/SatzTatze/pull/55) | Restrained Mac appearance and window integration | Build and full tests passed. Unpackaged Electron was rendered at 1440/1024/768/380 px in light and dark, plus inactive and reader views; focus and native-theme callbacks were exercised. No signed or notarized app was built. |
| [#26](https://github.com/L-K-M/SatzTatze/pull/26) | Sync merges only when something changed; peer text cached by size and stamp | Build and full tests passed, plus a new `tests/sync-cache.mjs` that counts bridge reads and writes and fails on `main`. Unreliable stamps, manual checks, relinking and a failed merge all bypass the cache; entries expire after 5 minutes and files over 1 MiB are not cached. Not tested against a real cloud provider. |
| [#29](https://github.com/L-K-M/SatzTatze/pull/29) | One date formatter per shape for the card list; memoised sort | Build and `tests/cards.mjs` passed. Measured 15.8 ms per 500 rows before, 0.2 ms after. |
| [#31](https://github.com/L-K-M/SatzTatze/pull/31) | Offline engine survives a failed request | Build and full tests passed. Worker errors, a failed initialisation and the 60 s timeout still end the worker. |
| [#42](https://github.com/L-K-M/SatzTatze/pull/42) | Recognition worker stays alive between scanned pages | Build and full tests passed. The second page of a scanned book makes no further request for the worker, the engine or the language data. Wall-clock per page is unchanged on an M-series Mac with a small page; the win is the removed work on phones and in the WebAssembly fallback. |
| [#45](https://github.com/L-K-M/SatzTatze/pull/45) | Android folder reads reuse one stream; inbox moved to the files directory; launch intent retried; picker rejection answered; provider MIME type and inbox cap | `assembleDebug` and `lintDebug` pass. Not device-tested, and a real DocumentsProvider still needs checking. Overlaps #38, #40 and #44. |
| [#50](https://github.com/L-K-M/SatzTatze/pull/50) | Flashcard export (CSV and Anki) and import | Build, full tests and a new `tests/card-backup.mjs` passed. Review history is not exported. Overlaps #52. |
| [#54](https://github.com/L-K-M/SatzTatze/pull/54) | EPUB import skips fonts, stylesheets, scripts and media | Build and full tests passed, plus `tests/import-skip.mjs` (190 MB of padding that compresses to 3 MB is rejected before and opens after). |
| [#58](https://github.com/L-K-M/SatzTatze/pull/58) | Service worker survives a missing file and refuses a fallback page | Build and full tests passed, plus `tests/offline-install.mjs`. `skipWaiting()` was deliberately left out; see the platform section. |
| [#60](https://github.com/L-K-M/SatzTatze/pull/60) | iOS AI bridge reads bodies without a per-byte loop and off the main actor | Simulator build succeeded. Not run on a device, so the download path and Keychain timing are unverified. |
| [#61](https://github.com/L-K-M/SatzTatze/pull/61) | Native share sheet, alerts and toasts localised (zh-Hans, en) | Simulator build with both `.lproj` folders in the app and in `Share.appex`; Android `assembleDebug` and lint pass. The share sheet was not opened on a device. |

Overlaps to resolve before merging: **#45** covers the same Android ground as **#38**, **#40** and **#44**
(stream reuse, picker rejection, intent recreation) and adds the inbox directory, the provider MIME type
and an inbox cap; **#50** and **#52** both add card backup. Prefer one of each pair and take the other’s
extra parts rather than merging both.

## Preserve these invariants

- Offline-first reading and translation, with clear disclosure before book text leaves the device.
- Language-pair-scoped books, caches, saved sentences and decks; per-book overrides and RTL metadata.
- Revision-checked flashcard writes, local-only decks, free practice without FSRS changes, and deletion undo.
- Sync deletion tombstones, undo ordering, bounded files, and private notes/keys excluded from shared files.
- Stable page boundaries when text size changes, sequential imports, content-hash deduplication and import limits.
- Native credential sealing, endpoint binding, redirect rejection, response bounds and no general-purpose native fetch bridge.
- A readable reader measure, large touch targets, visible keyboard focus, reduced-motion CSS and useful empty/error states.
- Cards survive book deletion but deliberately do not sync; removing a book keeps the original EPUB; unlinking a folder does not immediately reimport it.
- Built-in stories are specific to German → Simplified Chinese. Publisher CSS and fixed-layout reproduction are intentional non-goals unless separately designed.

## Next focused work

### A3. Prevent an OCR text mismatch from deleting a saved sentence

`src/Reader.tsx` hides the star when recognized text differs from the stored text, but the same `toggle` path can still remove the old record through `src/main.tsx`, publishing a tombstone without the Saved screen's undo. The code path is confirmed at `4efc1dd`; the frequency of OCR regrouping is not measured.

- Make removal explicit and conditional on the actual displayed saved record. A mismatched record must never be deleted by a control that appears to be “save”.
- T1 → T2 must leave T1 intact. Offer a non-destructive way to save T2 separately or replace T1 deliberately; consider stable text keys only with a careful migration.
- Add two different OCR texts at one page/index and prove normal star/unstar, language-pair scoping and sync undo still work. Reader work was deferred while concurrent edits were unsettled; rebase and re-check the current code first.

### A7. Cache immutable pagination across page-route remounts

`src/main.tsx` keys `Reader` by the full route and `src/Reader.tsx:35` memoizes `paginate(book)` only for that mount. In the synthetic 40,000-sentence/8,000-page benchmark, median turn time was 33 ms and max 50 ms, with no long task over 50 ms on this Mac. This is avoidable work, not proof of a severe desktop freeze.

- Cache by immutable `Book` identity, for example with a `WeakMap`, or lift pagination above the route-keyed component. Preserve route remounts that reset transient reading state.
- Require identical pages and recovery behavior; repeated turns must not rerun pagination for the same book, and a new/updated book must be paginated once.
- Rerun the synthetic benchmark and report before/after numbers honestly, including a slower-phone profile if available.

### A15. Complete the multi-card regression matrix

PR #23 adds a two-card keyboard round, but not the full matrix. Add queue order, progress steps, mid-round level-up, Escape, stale revisions and due-badge wake-up. Treat exact FSRS intervals as dependency-sensitive values, not as a reason to avoid multi-card tests.

### B6. Render a useful error for empty or corrupt books

`paginate` can return `[]` for chapters with no lines and `Reader` can dereference `pages[0]`. No current importer path was proven to create this, but `normalizeBook` accepts missing lines.

- Add a corrupted-record fixture and a renderable empty-book error with a route back to the shelf; do not show a silent blank screen.
- Preserve valid books and existing recovery behavior.

### Give the translation bubble more room on narrow screens

At 390 px, especially 320 px, speaker and star targets squeeze meaning text into awkward wraps. The explanation panel and add-word chip also need to fit.

- Try actions at the end of the text flow or reduce inline padding/icon footprint without shrinking the 48 px targets.
- Test long German/Chinese sentences, explanations open, add-word, RTL targets and large fonts at 320 px; keep the bubble above the dock and retain the existing width assertions in `tests/lessons.mjs`.

### Make the first-launch hint match the sample state

A fresh install can open with sentence index 1 already translated while the hint still says “Tap a sentence for 中文; tap again to hide”. Suppress the hint when an answer is open, start with sentence 0, or acknowledge the open example.

### Simplify read-aloud cancellation

`audio.ts` currently calls `resolve(false)` and then `done(true)` on cancellation, resolving twice and incrementing the sequence in a confusing way.

- Use one settle path and prove the 70 s timeout and native `speechFinished` events cannot race.
- Test rapid play/stop/play and page turns on web, Mac and mobile bridges.

### Check page counts and long labels across languages

An English one-page import can display “1 / 1 pages”, and the Contents count also always uses the plural.

- Test one, two and six-digit totals in English and Simplified Chinese at 320 px and with enlarged text.
- Check `pageOf`, `ofPages`, the visible indicator and its accessible name together. Use “1 of 1” or “1 page” where appropriate, keep turn buttons clear, and keep long titles distinguishable between editions.

### Keep non-Mac import FABs and snackbars from covering shelf items

PR #55 moves only the Mac import action into the toolbar. The fixed FAB and long snackbars can still overlap the last grid row on web/mobile, and a toast can overlap the FAB at 320 px.

- Measure the offset variables at narrow widths and stack or lift them cleanly without reducing touch targets.
- Preserve the Mac toolbar behavior and verify the non-Mac fix independently.

### Give long settings sheets a scroll affordance

At 320×720 the AI switch row can sit at the bottom edge while the privacy paragraph is clipped mid-sentence. Add a subtle fade or sentinel that shows there is more content while preserving keyboard scrolling.

### Keep Contents responsive for many-chapter books

The Contents sheet renders every chapter button; a 1200-chapter book creates 1200 buttons. In-book search may cover passage finding, but the contents list still needs filtering or windowing.

- Add a filter for title in the book language and translation, or virtualize the list.
- Keep keyboard focus, current-chapter highlighting, jump-to-page and TOC scroll position usable at 320 px with 1200 entries.

## Reading positions and data integrity

### Reopen a saved scan when recognition changes

`src/Favorites.tsx` links to a page and numeric line index. The star checks recognized text, but initial selection still uses that index; engines on two devices can split one image differently.

- Extend `tests/image-pages.mjs` with two recognition replies for one image. Insert a line before a saved sentence, then try a missing line and a repeated sentence.
- Compare the original saved text with the recognized line. If it moved, focus a unique normalized match on the same page. If uncertain, show the saved excerpt and translation with an option to locate it on the original image.
- The wrong sentence must never be silently translated, overwritten or starred. Preserve the old record and pair; test offline and after folder sync.

### Keep recognized scan text available after leaving the image

`src/ocr.ts` caches recognition by page picture, but `Reader` only keeps the current page's `recognized` state. Returning to a page can require locating and tapping the image again before the text view returns.

- Remember recognized pages per book session or in a small bounded book/page cache without rerunning OCR.
- Offer the text view directly when returning to a recognized page and keep the original-image toggle working.
- Verify page turns, font changes, pair changes and progress-dialog cancellation.

### Preserve positions when improving EPUB extraction

`src/epub.worker.ts` walks ruby annotations and fallback parentheses like ordinary text. Japanese prose can duplicate a word and its reading, and extraction changes can shift saved indices.

- Add ruby with/without fallback parentheses, hidden headings, mid-paragraph images and mixed scripts to `tests/epub.mjs`. Snapshot titles, sentences and page boundaries.
- Compare old and revised imports of identical bytes. Specify a versioned locator using chapter identity, normalized excerpt and adjacent context; reuse saved-scan matching where possible and never rewrite all books at startup.
- Only then retain base text separately from pronunciation. Verify read-aloud, translation context and saved links; ambiguous matches preserve the old excerpt and ask the reader to locate it.
- Also snapshot the duplicate-title quirk when a chapter's only body line repeats its title (`lines.length > 1`) and spine raster files that become `entry.cover`.

### Recover from partially saved settings

`AISettings.submit` writes book notes, provider settings, language preferences and the book override separately. A late failure can leave disk different from the active reader configuration.

- In `tests/languages.mjs`, fail each storage write in turn, including a custom endpoint change. Observe the open reader, a second tab and reload.
- Stage and validate before publishing. Roll back only values this edit wrote, preserve newer changes from another tab, retain the draft and identify the failed field/operation.
- Verify cancel, retry and reload. Old credentials must remain bound to their original endpoint; raw browser keys must never enter persistent storage, logs or the shared folder.
- Make provider switching/cancel predictable: switching currently clears the endpoint immediately, and cancel relies on parent remounting rather than restoring a snapshot. Keep the saved configuration intact on cancel and identify draft-only edits.
- Show the book-language override for every imported entry even if its resolved code is temporarily missing; the current `bookLang` truthiness gate should default to `bookLanguage(entry)`.

### Give a clear behavior when saving a changed translation

`Answer`'s star calls `toggle(star ?? newRecord)`. If an offline answer was saved and smart translation later produces different text, the star can point at the old record and remove it instead of updating it.

- Choose one explicit rule: update the displayed translation in one record, or show that the sentence is saved and keep the old answer until deliberate replacement.
- Make the label/title distinguish update from unsave. Test offline-to-AI transitions, pair switches and undo.

### Keep explicit sentence routes and progress timestamps covered

- `#read/<id>/<page>/<index>` is an explicit translation request; retain the `Reader` `tapped` regression in `tests/lessons.mjs`.
- `progress()` stores `read-at-<id> = 1` for automatic first-launch page 0 so it cannot replace a paired device's later timestamp. Keep a regression test when changing sync merge rules or `progress()`.

## Performance and platform work needing design or device evidence

### B1. Design a sync clock-skew policy

`src/sync.ts` accepts and stores peer timestamps up to 24 hours in the future. A fast-clocked peer can repeatedly overwrite local progress and dominate saved-mark conflicts.

- Do not simply clamp to `Date.now()`: ties and deletion/undo semantics can change.
- Design skew handling, deterministic tie-breaking and migration tests first.

### B2. Measure and cache family-folder sync work

PR #26 implements the caching half of this entry: a merge runs only when something local changed or a
peer's size and stamp changed, and a peer's text is reused while its metadata stays the same. The
measurement fixture is `tests/sync-cache.mjs`. The remaining parts are the phone measurement, skipping the
EPUB list and shelf refresh for progress-only checks, and coalescing progress-triggered checks.

Every sync can read and parse every peer state file; available `[stamp,size]` metadata is ignored. `FolderControl` checks about 1.2 seconds after reading changes and every 45 seconds. Files are typically small but can reach 8 MiB each, and a refresh reloads the shelf and covers.

- Extend `tests/sync.mjs` to 500 synthetic books and several near-limit snapshots. Compare 30 page turns with sync off, sync on and a peer writing. Measure long tasks, turn latency, bytes, writes and cover reloads on a phone.
- If decoding dominates, cache validated raw/decoded peer state by folder identity and reliable metadata. Bypass missing/zero stamps and manual checks; invalidate on relinking or allowed-book-set changes.
- Avoid listing EPUBs or refreshing the shelf for checks triggered only by local progress. Consider skipping identical `pages`/`last` writes and coalescing progress-triggered checks.
- Compare identical fixtures before/after. Test deletion, undo, foregrounding and a peer update during a check; require identical merged records and no extra writes when idle.

### B3. Prototype atomic Android sync replacement

`FolderBridge.java` uses mode `wt`, unlike Mac temp+rename and iOS coordination. A crash can leave partial JSON. SAF has no universal atomic-replace operation, and `FileDescriptor.sync()` alone is not atomic replacement.

- Prototype temp/move/delete semantics with real providers before choosing a design; record failure and recovery behavior.

### B4. Add native model-list cancellation

`src/transport.ts` drops `AbortSignal` on native bridges. Editing a provider/key can leave paid requests and Android pool threads running.

- Add cancellation IDs end-to-end or explicitly bound/debounce native catalog work. Do not merely hide the late reply.

### B5. Replace iOS catalog byte-by-byte iteration

PR #60 replaces the loop with a download task whose size is checked before the file is read, and moves the
Keychain work off the main actor. The remaining check is on a device.

`ios/SatzTatze/AIBridge.swift` uses `for try await byte in bytes`, potentially millions of async iterations for a 4 MiB catalog.

- Use bounded chunk accumulation. Switching to unbounded `Data` would weaken the response limit.

### B7. Recover from reading-progress timestamp write failure

`src/storage.ts` ignores failure of the `read-at` write after the page write succeeds.

- Design rollback/recovery and fault-injection tests. Writing the timestamp first can make an old page look newer and is not an automatic fix.

### B8. Bound offline translation work after its bubble closes

Closing an answer marks it inactive but does not cancel Bergamot work; rapid taps can queue stale translations.

- Add latest-request cancellation or worker queue coalescing without repeatedly unloading expensive language models.

### B9. Check EPUB encoding and memory compatibility

PR #54 removes the largest avoidable memory cost: fonts, stylesheets, scripts and media are no longer
inflated, and only entries the reader keeps count towards the expanded limit.

- The importer decodes UTF-8/UTF-16 without honoring other XML encoding declarations. Add a real legacy-encoded EPUB fixture before changing decoding.
- `data.slice()` and the retained unzip map increase peak memory for image-heavy books. Measure on a phone before restructuring; release consumed entries only if image reuse remains correct.

### B10. Verify iOS folder hypotheses on physical devices

- A coordinated read immediately after `startDownloadingUbiquitousItem` may block the `FolderFiles` actor during an iCloud download.
- `.forReplacing` on the first, not-yet-existing state-file write needs verification.

These are hypotheses, not confirmed defects. Record provider, iOS version, file size, eviction state and exact error.

## Mac work remaining

### Complete keyboard and menu coverage

PR #21 covers Settings…. Next consider Cmd-F for shelf search, Previous/Next Page, a Help item linked to existing help, a bookmark toggle reflecting the current page, and read/stop following playback.

- Cmd-F needs an intentional reveal/focus state because search is hidden until an imported book or query exists.
- Keep both menu languages synchronized, preserve standard editing shortcuts and avoid a permanent toolbar above the story.
- Extend `tests/mac.mjs` to switch books/languages and invoke commands in text fields, OCR sheets and confirmation alerts. Verify enablement, inactive windows, VoiceOver names and focus return.
- Define modal intent explicitly: the preload currently ignores Cmd+O and Cmd+1–4 whenever any `<dialog open>` exists. OCR progress and confirmations should ignore commands for safety; decide separately for non-modal answer bubbles and text fields, then test each.

### Open files from Finder and the Dock

`mac/main.cjs` never registers `app.on('open-file')` / `will-finish-launching`, and `scripts/mac.mjs` passes
no `extendInfo`, so Finder's "Open With → SatzTatze", double-clicking an `.epub` and dropping a file on the
Dock icon do nothing. Only drag-and-drop into the window and ⌘O work.

- Register `open-file` before `whenReady`, read the file in the main process and hand it to the renderer
  through a preload hook (for example `SatzTatzeShell.onFiles`) that reuses the existing drop path in
  `src/main.tsx`. Keep the 64 MB limit and reject non-EPUB paths.
- Add `extendInfo.CFBundleDocumentTypes` with `org.idpf.epub-container` to the packager so the app appears
  in "Open With".
- Needs a packaged app to verify; the Electron shell cannot be exercised from the web test suite.

### Evaluate a native Settings architecture

The current dialog combines languages, provider credentials, book notes and cache management. Evaluate a native-style Settings window/scene with clear categories and immediate application. Do not mix this larger redesign into the Cmd-, fix in PR #21 or create a second divergent settings store.

### Verify appearance integration on a signed app

PR #55 retains brand teal because no reliable system-accent mapping was implemented. Add user-accent support only if light/dark container colors remain readable. Verify the open Mac PRs with a signed Electron build, increased contrast, VoiceOver and real window inactive transitions; unpackaged Electron and Chromium are not proof of final native fidelity.

### Establish the actual theme architecture before adding a shelf shortcut

An earlier note proposed a shelf-level Auto/Light/Sepia/Dark shortcut using `src/theme.ts` and `data-theme`. Neither `src/theme.ts` nor `src/theme-init.js` exists in the audited tree or current `6827f3a`, and the audited CSS uses `prefers-color-scheme`. Re-check the current code, then design any shelf control and cross-tab synchronization from the real architecture rather than assuming those files exist.

## Native shells, web platform and small fixes

### Android

- **Inbox hardening** (partly in PR #45): `EpubInbox.receive` trusted the MIME type the calling app
  declared, so any app could make the bridge copy an arbitrary document into the inbox. It now prefers
  `resolver.getType(uri)` and caps the inbox at 8 files and 192 MB. The cap still shows the generic "could
  not read this book" toast and deserves its own message.
- **Background work:** `MainActivity` has no `onPause`/`onResume` and never calls `web.onPause()`, so the
  45-second folder check, the recognition worker and queued syncs keep running in the background. Add
  `web.onPause()`/`onResume()` and stop the interval while hidden.
- **Recognition bridge:** `OcrBridge` builds a full hOCR string only to trigger recognition and then
  discards it; `getUTF8Text()` is cheaper, but confirm the typed iterator still works. `src/ocr.ts` also
  encodes a full-page PNG data URL for every page and passes it through the bridge; a JPEG at about 0.9
  quality would be several times smaller, and the bridge validates `image/png` today, so both sides change
  together.
- **Sync file writes** are truncate-in-place; see B3 above.

### iOS

- PR #60 covers the response reading and the Keychain; PR #61 covers the share sheet and the alert.
- The folder download race and the first state-file write are still hypotheses; see B10.

### Web and service worker

PR #58 keeps the offline copy usable when one file cannot be downloaded and refuses to store a single-page
fallback in place of an asset. `skipWaiting()` was deliberately left out: a hash-routed SPA that swaps
versions mid-session can request a lazy chunk (`ocr-*.js`, `epub.worker-*.js`) that the new generation no
longer has. Revisit it with an activate rule that keeps the previous generation until the new one holds
every asset, if update latency ever matters.

### Small fixes worth one PR each

- `src/common.tsx`: the snackbar timer is not pausable and keeps running while the tab is hidden, and Undo
  is the only recovery path for a deleted card or an un-starred sentence (WCAG 2.2.1). Pause on hover and
  focus and while hidden, and lengthen the timeout when an action is present.
- `src/Answer.tsx`: the `aria-live` region is created together with its text, so a cached, prewritten or
  saved translation is often not announced; `.sentence` has `aria-expanded` without `aria-controls`.
- `src/sync.ts`: the in-function `!syncing()` guard never fires because the only caller already guards the
  call. Either remove it or make `syncReading` safe to call unguarded.
- `src/ocr.ts`: `nativeScan` resolves `null` for both "native engine unavailable" and "cancelled", so a
  cancelled Android scan falls through to the WebAssembly path. Return a discriminated result.
- `src/scan.ts`: a recognised sentence can end up with `boxes: []` when Tesseract's line text does not
  contain its own words verbatim, and such a sentence can never be selected. Fall back to the union box of
  its source lines. This is a suspicion that needs real Tesseract output to confirm.
- `src/scan.ts`: `scanTap` allocates a canvas and reads pixels on every tap on a scan page.
- `src/storage.ts`: the `removed` tombstone store is never pruned.
- `src/main.tsx`: the `storage` event handler closes the settings dialog on any settings change, including
  one made by the same app in another tab.
- `src/Flashcards.tsx`: `Review` re-registers its `keydown` handler on every render (no dependency array).
- `src/translate.ts`: a model download of up to 85 MB blocks the first translation with only "Translating…"
  dots. Add streaming progress and a "prepare models" action; PR #57 warms the models when a supported book
  opens.
- `src/i18n.ts` and `src/languages.ts`: `messages()`, `uiLocale()` and `cardText()` parse `localStorage` on
  every call, and `BookTile` calls them per tile. Cache per render pass and invalidate on the `storage`
  event.
- `mac/ai.cjs` allows a 32 768-character request body where iOS and Android allow 65 536. Unreachable today
  (a full-context translation request is about 6–8 KB) but worth aligning.

## Feature backlog

### Import and library organization

- **Import recovery and control:** cancel a batch while keeping completed books; show exact duplicates separately as “Already in library” with Open instead of grouping them with failures. Consider a non-blocking title/author warning for repacked copies while preserving exact-byte deduplication and allowing corrected editions.
- **Sort, filter and describe the shelf:** sort by title/author/recent/progress, filter by language, and consider small DE/FR-style language tags on imported tiles. Add virtualization only after measuring a genuinely large shelf.
- **Lazy illustrations:** `Picture` already revokes blob URLs. Evaluate `loading="lazy"` and `decoding="async"` for long shelves and illustrations far down a page.
- **Language-pack manager:** show download sizes and let users choose OCR/translation languages instead of always precaching roughly 125 MB. Preserve offline use after selection and provide clear update/delete controls.

### Saved items and flashcards

- **Saved-item utility:** search/filter bookmarks and sentences by book/language/text, export a documented local backup, and add copy-to-clipboard with an async fallback and snackbar. Preserve pair scoping, removal and undo.
- **Retrieval test before choosing controls:** seed 100 bookmarks/excerpts across books, including two titles with the same opening, Arabic text and a phrase remembered only in translation. Test zero results, clear, removal/undo, opening an excerpt and returning with filter, position and focus restored at 320 px and on Mac.
- **Manual card creation:** add a Cards-screen action for word, meaning, optional example and source title. Reuse `WordPicker`/`word-form`, `keyFor` normalization, validation, duplicate checks and `saveCard`; adapt suggestion buttons when no source sentence exists and preserve deck isolation, due rules, undo and focus.
- **Card backup and sharing:** PR #50 exports a deck as CSV or as an Anki tab-separated file and imports
  pasted text of either format through `saveCard`; review history is not exported. PR #52 covers the same
  ground. Still open: an explicit privacy warning, copy-to-clipboard for notes apps, and a documented
  backup format.
- **Source context and earlier scenes:** store optional book/page/sentence metadata for new cards while retaining text when the book is gone. Prototype a paw action showing a distinct earlier example in the same book/pair; exclude later chapters, missing books and ambiguous locations, and prove due dates, grades, paws, progress and sync are unaffected. Consider multiple examples instead of rejecting every duplicate.
- **Review flexibility:** optional native → target recall, trouble-card/leech handling and adjustable retention/learning steps for advanced users. Keep the simple five-card round as default.
- **Word-list utility:** search word/meaning, filter New/Learning/Known and sort by due date, alphabet or recently added. Preserve `known()`, due updates and edit/delete flows at 320 px and by keyboard.
- **Pronunciation in more places:** add speaker actions to the Add-word sheet and word list using deck language settings; stop playback when the sheet closes.
- **Cross-tab due badges:** IndexedDB card changes do not emit `storage` events. Use a small card-change broadcast so other open tabs update due counts immediately.

### Reading and language support

- **Selection and lookup:** allow long-press text selection without also toggling translation. Offer long-press/right-click word lookup that opens Add word with the word preselected, separate from opening the sentence translation.
- **Keyboard-shortcuts help:** add a localized `?`/menu sheet for arrows, Space, Page Up/Down, Escape, Cmd+O and Cmd+1–4, with focus returned to the opening control.
- **Continuous read-aloud:** optionally continue across pages until manual stop or end of book. Preserve the flag across Reader remounts and stop on dialogs, route changes, scan pages and manual stop; test synthetic audio, native bridges, offline mode and rapid turns.
- **Speech speed:** offer a quiet remembered choice using web SpeechSynthesis `rate`, Mac `say -r` and native bridges.
- **Private reading statistics:** consider local-only today/week pages, listening time, reviews and books finished. Track meaningful events, honor reduced motion, and avoid public scores or punitive streaks.
- **Better removal copy:** explicitly tell users that local word cards are kept when deleting a book.
- **Folder reassurance:** show subtle sync status or last-check time on the linked-folder chip, keeping details in the existing dialog and avoiding noisy notifications.

### Novel touches

- **Fox word of the day:** a dismissible offline shelf card featuring one local saved word or phrase.
- **Completion and journey:** a quiet shelf Finished state, an accessible fox-paw/star completion stamp, and optional fox-trail landmarks tied to real books finished as well as reviews. Respect reduced motion and avoid decorative telemetry or punitive daily goals.
- **Cover decoration:** imported books already receive deterministic tones and titles. Consider a subtle language ribbon or pattern while keeping titles legible in every supported appearance.
- **Fox companion in the reader:** the fox sits in the page corner, perks its ears when a sentence is tapped, sleeps after a minute of idle reading and hops on a page turn. Cheap, and it makes the app memorable.
- **Peek translation on hover (desktop):** hovering a sentence for about 400 ms shows its translation in a floating card without opening the bubble and without disturbing the layout.
- **Quote cards:** turn a starred sentence into a shareable image with the fox, the book title and both languages.
- **Word trail:** every word added to the deck plants a tree on the existing trail banner, and known words bloom.
- **Bedtime mode:** dim the page, read the chapter aloud with auto-advance, fade out at the end and leave the fox asleep.
- **New-word cloud per chapter:** after a chapter, show the tapped words sized by how often they were looked up, with a one-tap "practise these".
- **Page-turn and translate sounds:** soft sounds from the existing chime code, following the card sound toggle.
- **Sentence of the day:** a daily sentence from the current book on the shelf, with a tap to open it in context.

### Not yet in the backlog

- **Sentence cards (cloze) from starred sentences.** Starred sentences are collected but never reviewed. Generate cloze cards from `saved` rows and schedule them with the same FSRS scheduler; keep the existing pair scoping and undo.
- **Free-book browser.** List public-domain titles for the book's language (Gutendex or an OPDS catalogue) and import the EPUB URL through the existing worker. Needs a clear disclosure that this leaves the device.
- **Notes and coloured highlights.** `Saved` gains a colour and a note, with a margin marker and a list in a side panel. The star stays the quick action.
- **Book metadata editing.** Filename titles and wrong languages are common; allow editing title and author inline next to the existing per-book language override.
- **Offline dictionary.** Bundle a small frequency dictionary per bundled route and prefer it in the word popover; single-word machine translation is often wrong without context.
- **Pre-translate a chapter offline.** A "Prepare this chapter" action fills the `lessons` cache for the next N sentences with progress, removing the wait on each tap for supported pairs.
- **Reader ergonomics.** Line spacing and column width controls, and a bubble pointer that follows a multi-line sentence instead of assuming a single line.
- **Side panel on wide windows.** Contents, bookmarks, saved sentences and the word list beside the page, toggleable, so a 1440 px window is not a 760 px column in empty space.

## Language and documentation

### Document bundled OCR coverage clearly

`languages.ts` carries OCR codes for many languages, with `ocrBundled` derived from `src/ocr-models.json`. The current ten bundled models are German, English, Simplified Chinese, French, Spanish, Italian, Portuguese, Dutch, Russian and Japanese. Keep the README list, `src/ocr-models.json`, `public/ocr/*.traineddata` and Android Tesseract packs synchronized when adding a language, and test the unavailable-language message.

## Operations, packaging and test gaps

- `scripts/mac.mjs` signs with a development identity: no hardened runtime, no notarisation, no
  entitlements. That is documented as a local build, but the `.app` cannot be shipped. Add a release path
  and verify the open Mac PRs with a signed build.
- `scripts/models.mjs` copies into `public/engine` and `public/ocr` without cleaning, so a file removed
  upstream stays in `dist`, in the service-worker precache and in the iOS bundle. Add a clean step.
- There is no CI workflow. `npm test` needs a built `dist` and Playwright Chromium, so nothing runs on a
  PR. A GitHub Actions job (build, `npm test`, `node tests/screen.mjs`) would catch most regressions.
- Test gaps: OCR cancel, a very large book (import time and page-turn cost), an accessibility audit
  (axe-core), the Mac menu commands and `open-file`, and the service-worker update path.
- `artifacts/` holds a full macOS `.app` and an iOS `.app` (hundreds of MB). They are gitignored, but
  working copies should prune them.

## Verified notes and corrections

- `spaced` in `cards.ts` starts false, becomes true after long-term recall and is reset by Again; `known()` also applies recall and stability thresholds, matching the README description.
- OCR `recognizePage` checks its per-blob `WeakMap` cache before rasterising; the 160 ms progress delay avoids flashing on cached hits. Only the current Reader mount loses view state, as described above.
- Translation bubble/explanation width assertions exist in `tests/lessons.mjs`; retain them during narrow-layout work. Keep the existing search-feature TOC coverage when changing Contents.
- **Correction:** an earlier note said `paginate(book)` was already cached per book object. It is memoized per Reader mount at `Reader.tsx:35`; A7 therefore remains open with the measured evidence above.
- **Correction:** an earlier note said theme tokens were consolidated under `data-theme` with early `src/theme-init.js`. Those files and that boot path are absent at `4efc1dd` and `6827f3a`; do not treat the claim as verified.
- **Service worker hazard:** a server with a single-page fallback answers a missing asset with `index.html` and a **200**, so `cache.addAll` stores a web page under a model name and every later offline translation aborts inside the engine with `Aborted()`. PR #58 refuses such responses; keep the guard when touching the worker.
- **Correction:** `syncReading`'s own `!syncing()` guard never fires, because the only caller already guards the call. The real cost was the missing change detection, which PR #26 adds.
- **Measured:** page turns stay inside one frame on desktop Chromium even for a 300-chapter book, so the route-keyed reader remount is a state-loss and architecture problem rather than a visible stutter today (see A7).
- **Measured:** `messages()`, `uiLocale()` and `cardText()` cost about 0.2 µs per `localStorage` read, so caching them is a tidiness fix, not a performance one.

## Audit evidence and limits

The detailed audit used isolated checkout `4efc1dd`; its baseline `npm run build && npm test` passed. Reader and shelf were rendered at 320, 390, 768 and 1440 px in light and dark without observed horizontal overflow. A real overlapping-dialog accessibility-tree case was inspected, and the 40,000-sentence pagination and 8 MiB base64 measurements are recorded above.

Physical iPhone/iPad and Android behavior, VoiceOver, TalkBack, iCloud eviction, non-seekable SAF providers and a signed Electron app were not verified in the audit. Subsequent PR-specific host tests and unpackaged Electron renders do not remove those limits; consult each PR body for its exact verification.
