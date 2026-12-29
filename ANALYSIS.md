# SatzTatze development backlog

The reader should let a learner follow a story, understand one sentence and immediately return to the next. Preserve the illustrations, generous margins, in-place translation and separate speech control. Keep sentence taps distinct from page gestures. Opening a menu, navigating, searching or following a bookmark must never send a passage to a provider. Use synthetic books and mocked services for tests.

## Review of 28–29 December 2026

On 29 December, [#84](https://github.com/L-K-M/SatzTatze/pull/84) was on `main` and the other 29 proposals in this review were open. Check their current state before starting the related work below. The older table and its merge notes are historical.

| Area | Work under review | What still needs checking |
| --- | --- | --- |
| Reader controls | [#73](https://github.com/L-K-M/SatzTatze/pull/73) matches the bookmark label to the action. [#74](https://github.com/L-K-M/SatzTatze/pull/74) links the expanded sentence to its answer. [#81](https://github.com/L-K-M/SatzTatze/pull/81) hides the hint when the example is open. [#90](https://github.com/L-K-M/SatzTatze/pull/90) instead explains how to close it or choose another sentence. | Choose one first-launch hint. Test voice control, screen reader announcements and keyboard focus with a real reader. |
| Books and scans | [#85](https://github.com/L-K-M/SatzTatze/pull/85) falls back to a line box when a recognized sentence has no matching word boxes. [#88](https://github.com/L-K-M/SatzTatze/pull/88) offers a route back to the shelf from an empty book and reuses pagination across page turns. | Verify a saved scan after recognition changes the text or order. Keep the A3 and scan-position work below. |
| Translation | [#87](https://github.com/L-K-M/SatzTatze/pull/87) gives the text the full width of the bubble. [#89](https://github.com/L-K-M/SatzTatze/pull/89) links missing-key and unsupported-pair notices to settings. [#98](https://github.com/L-K-M/SatzTatze/pull/98) builds on [#87](https://github.com/L-K-M/SatzTatze/pull/87) and copies the source and translation together. [#86](https://github.com/L-K-M/SatzTatze/pull/86) is an alternative that also copies the source alone. | Choose one Copy action. Test the settings button, answer ID, Copy and the mirrored pointer together on a narrow screen. Text selection and sharing remain open. |
| Navigation | [#93](https://github.com/L-K-M/SatzTatze/pull/93) keeps the chapter title visible on later text pages. [#94](https://github.com/L-K-M/SatzTatze/pull/94) mirrors page turns, gestures and progress in right-to-left books. [#100](https://github.com/L-K-M/SatzTatze/pull/100) filters Contents by chapter title and translation for books with more than ten chapters. | Check mixed-direction text, long titles and large type. [#100](https://github.com/L-K-M/SatzTatze/pull/100) exercises 1,200 chapters but still renders all rows for an empty query. Profile before adding virtualization. |
| Library | [#91](https://github.com/L-K-M/SatzTatze/pull/91) keeps the current page open after import. [#96](https://github.com/L-K-M/SatzTatze/pull/96) generates shelf thumbnails up to 540 × 720 for new imports where supported. [#97](https://github.com/L-K-M/SatzTatze/pull/97) ignores case and accents in titles and authors. | Compare memory and scrolling on phones with 200 books. Older covers still need a lazy migration if the savings justify it. Keep page images at full resolution. |
| Feedback | [#92](https://github.com/L-K-M/SatzTatze/pull/92) shows when a sheet has more content below. [#95](https://github.com/L-K-M/SatzTatze/pull/95) pauses notices while hovered, focused or hidden and gives a replacement its full time. [#80](https://github.com/L-K-M/SatzTatze/pull/80) offers an alternative with twelve seconds for an action. | Choose one timer. Test handoffs between hover and focus, a hidden tab, and two successive Undo notices. |
| Speech and cards | [#71](https://github.com/L-K-M/SatzTatze/pull/71) cleans up cancellation. [#99](https://github.com/L-K-M/SatzTatze/pull/99) adds playback for saved sentences in the book language. | Test rapid stop and restart and the iOS silent switch. Adding words and practising from saved sentences are separate work. |
| Build and delivery | [#72](https://github.com/L-K-M/SatzTatze/pull/72) and [#77](https://github.com/L-K-M/SatzTatze/pull/77) add the same typecheck script. [#76](https://github.com/L-K-M/SatzTatze/pull/76) adds web app metadata. [#79](https://github.com/L-K-M/SatzTatze/pull/79) removes stale model assets during builds. | Keep one typecheck script. For [#79](https://github.com/L-K-M/SatzTatze/pull/79), check every parent directory for links and delete only known generated filenames. An extension alone cannot establish ownership. |

The review log covers [#75](https://github.com/L-K-M/SatzTatze/pull/75), [#78](https://github.com/L-K-M/SatzTatze/pull/78), [#82](https://github.com/L-K-M/SatzTatze/pull/82), [#83](https://github.com/L-K-M/SatzTatze/pull/83) and [#84](https://github.com/L-K-M/SatzTatze/pull/84). On [#99](https://github.com/L-K-M/SatzTatze/pull/99) Maven Central rate-limited the Robolectric download twice. All 29 native Android tests and lint passed offline at `5a9d3ed` using cached dependencies. The release package still needs a successful CI run.

## Earlier PR records and merge notes

**Historical snapshot (2026-12-24):** Last checked 2026-12-24 16:15 UTC against `origin/main` `146562b`, and at 16:33 UTC for the last 18 rows and #63. Every PR below (rows #12–#67) was open and mergeable, with no reviews, comments or checks at that time. Do not reimplement these entries while their PRs are open. “Open” is not “done”: review, device verification and merge are still required. The rows #47 to #67 were checked at 18:25 UTC; #59 and #62 were closed as duplicates of #16 and #35. Some of these PRs may have since been merged or closed; check each PR's current state before acting on these rows.

The 28 December review added [#71](https://github.com/L-K-M/SatzTatze/pull/71) through [#74](https://github.com/L-K-M/SatzTatze/pull/74) against `376a5c1`.

**More rows (2026-12-28, mistral-large-4):** PRs #76, #77, #79, #80, #81 were opened on 2026-12-28 against `origin/main` `a8a1f75`. #77 duplicates #72 (same one-line `typecheck` script) — merge either. #80 touches `src/common.tsx` like #75, in a different region.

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
| [#13](https://github.com/L-K-M/SatzTatze/pull/13) | Sentences: ordinals, initials, `z. B.`, quoted speech, `usw.` at the end | Full tests passed. In *Buddenbrooks*, cut dialogue lines fell from 498 to 23. |
| [#14](https://github.com/L-K-M/SatzTatze/pull/14) | Lost arrow presses; Up/Down through sentences; Space and Page Up/Down | Full tests passed. 20 of 20 quick presses count, up from 4. |
| [#15](https://github.com/L-K-M/SatzTatze/pull/15) | Latin Extended, Vietnamese, Cyrillic and Greek fonts | Narrow, card and language tests passed; a sample was checked by eye. |
| [#16](https://github.com/L-K-M/SatzTatze/pull/16) | Story pictures as WebP, 4.8 MB smaller | Reader and narrow tests passed. The phone and Mac shells were not rebuilt. |
| [#20](https://github.com/L-K-M/SatzTatze/pull/20) | Covers that reload, and sync files reread, after every page turn | Sync and reader tests passed. |
| [#24](https://github.com/L-K-M/SatzTatze/pull/24) | Chapters from the EPUB's own contents; Contents opens at the current chapter | Tests with EPUB 2 and 3 contents and three Gutenberg novels. |
| [#27](https://github.com/L-K-M/SatzTatze/pull/27) | Declared encodings, three-letter language codes, table cells, footnote numbers | Language, reader and image tests passed. |
| [#28](https://github.com/L-K-M/SatzTatze/pull/28) | Several pages in a large window; pagination cached per book | Full tests passed. Text fills 63–89% of the height, up from a median of 34%. |
| [#35](https://github.com/L-K-M/SatzTatze/pull/35) | Mac window position, Open With, menus, title bar, Open Recent | `tests/mac.mjs` passed with a signed build. Overlaps with #21 and #55. A drop on the Dock icon was not tested. |
| [#36](https://github.com/L-K-M/SatzTatze/pull/36) | Whole covers, current book first, false progress after a new import, drop overlay | Full tests passed. |
| [#37](https://github.com/L-K-M/SatzTatze/pull/37) | Newer synced position lost on reload; stars deleted by importing a book again | Sync, reader, lesson, card and language tests passed. |
| [#39](https://github.com/L-K-M/SatzTatze/pull/39) | One failed translation failing others; unchanged settings closing the answer; files dropped during an import; longer import limit | Full tests passed. The limit has no test and touches the same line as #22. |
| [#41](https://github.com/L-K-M/SatzTatze/pull/41) | Alert dialogs, field errors, language tags, singular page counts, clearer removal text | Full tests passed. Not heard with a screen reader. |
| [#43](https://github.com/L-K-M/SatzTatze/pull/43) | Dots under words being learned; practised word in its example | Full tests passed; checked in light and dark. |
| [#46](https://github.com/L-K-M/SatzTatze/pull/46) | Find in book; button back after a jump | Full tests passed. Scanned text is not searched. |
| [#48](https://github.com/L-K-M/SatzTatze/pull/48) | Reading aloud across pages; speaking speed | Full tests passed; speed checked in the Mac shell. Swift and Java compile, but were not run on a device. |
| [#52](https://github.com/L-K-M/SatzTatze/pull/52) | Card backup, restore and Anki export on the Mac and in browsers | Card tests passed; a backup was saved in the Mac shell. Not on phones, see below. |
| [#53](https://github.com/L-K-M/SatzTatze/pull/53) | Fox and chapter gaps on the progress line | Full tests passed. |
| [#47](https://github.com/L-K-M/SatzTatze/pull/47) | Cards badge and Cards tab count every deck that still has cards; the reader menu and the saved chip link to `#cards/<pair>`; an emptied deck leaves the pair list; a remembered deck without cards gives way | Build, `tests/decks.mjs` (Chromium and WebKit), `tests/cards.mjs` and `tests/reader.mjs` passed. Changes `reminder()` in `src/cards.ts` with the same text as #56. |
| [#49](https://github.com/L-K-M/SatzTatze/pull/49) | Importer drops a line break between two Chinese or Japanese characters instead of making it a space; a single space, as in Japanese word spacing, stays | Build, `tests/cjk.mjs` (Chromium and WebKit) and `tests/languages.mjs` passed. Sentence boundaries do not move, so saved positions stay valid. |
| [#51](https://github.com/L-K-M/SatzTatze/pull/51) | Reader hints and scan labels name the native language in the interface language | Build and `tests/hints.mjs` passed. |
| [#56](https://github.com/L-K-M/SatzTatze/pull/56) | Mac: window position, size and full-screen state restored; due cards on the Dock icon (`app.dock.setBadge`, on by default, new `cardsChanged` event); Premium and Enhanced `say` voices preferred (`mac/voices.cjs`) | `tests/mac.mjs` and `tests/mac-voices.mjs` passed with a signed build. The full-screen restore was checked only with a native launch. The window part overlaps #35. |
| [#57](https://github.com/L-K-M/SatzTatze/pull/57) | Offline models load when an imported book with an offline route opens and smart translation is off | Build, `tests/warm.mjs`, reader and language tests passed. First tap afterwards: 80–800 ms on this Mac. |
| [#64](https://github.com/L-K-M/SatzTatze/pull/64) | Cloze switch for cards: the front shows the example sentence with a gap and no speaker, the back shows the word and marks it in the sentence | Build, `tests/cloze.mjs` (Chromium and WebKit) and `tests/cards.mjs` passed. Overlaps #43; scheduled rounds use the same memory for both directions. |
| [#65](https://github.com/L-K-M/SatzTatze/pull/65) | Service worker caches the 38 shell files on install and fetches the 22 large files in the background; `data-offline="partial"` or `"ready"` on `<html>` | Build, `tests/offline.mjs`, reader and lesson tests passed. Overlaps #58 and changes the two tests that waited for `navigator.serviceWorker.ready`. |
| [#66](https://github.com/L-K-M/SatzTatze/pull/66) | A tap on the speaker or the star no longer turns the page: `tapPage` and `swipeStart` read the event's `composedPath()` | Build and `tests/tap.mjs` passed; the test fails on `main`. Merge this first or together with the other reader PRs, since all of them touch `src/Reader.tsx`. |
| [#67](https://github.com/L-K-M/SatzTatze/pull/67) | Web speech waits up to 1.5 s for `voiceschanged` when the voice list is still empty; an error while starting an utterance settles the request | Build, `tests/voices.mjs` and `tests/languages.mjs` passed. |
| [#71](https://github.com/L-K-M/SatzTatze/pull/71) | Fix read-aloud cancellation resolving the promise twice | Single settle path in `say()` cancel: checks sequence, cleans up timer, resolves with false. Addresses "Simplify read-aloud cancellation" below. |
| [#72](https://github.com/L-K-M/SatzTatze/pull/72) | Add `typecheck` script to package.json | Standalone `tsc --noEmit` script so agents and CI can find it. Addresses a small fix listed below. |
| [#73](https://github.com/L-K-M/SatzTatze/pull/73) | Fix bookmark button aria-label to match visible text | The bookmark button showed "Add bookmark"/"Remove bookmark" but had static aria-label "Bookmark". Now matches visible text. Addresses part of "Finish screen reader and keyboard support". |
| [#74](https://github.com/L-K-M/SatzTatze/pull/74) | Add aria-controls to sentence buttons | Sentence button had aria-expanded but no aria-controls. Answer bubble gets an id and the button references it. Addresses part of "Finish screen reader and keyboard support". |
| [#76](https://github.com/L-K-M/SatzTatze/pull/76) | PWA metadata: description in `index.html` and the manifest, `apple-mobile-web-app-*` tags | Build and new `tests/meta.mjs` passed; `web_android` CI green. Addresses a small fix listed below. |
| [#77](https://github.com/L-K-M/SatzTatze/pull/77) | Add `"typecheck": "tsc --noEmit"` script | `npm run typecheck` passed; `web_android` CI green. Duplicate of #72. |
| [#79](https://github.com/L-K-M/SatzTatze/pull/79) | `scripts/models.mjs` clears stale files in `public/models`, `public/engine`, `public/ocr` | Planted stale files removed, pinned sets intact, build passed; `web_android` CI green. Addresses the operations item below. |
| [#80](https://github.com/L-K-M/SatzTatze/pull/80) | Snackbar timer pauses on hover/focus/hidden tab; 12 s with an action (WCAG 2.2.1) | Build, new `tests/snackbar.mjs` and `tests/dialogs.mjs` passed. Addresses a small fix listed below. |
| [#81](https://github.com/L-K-M/SatzTatze/pull/81) | Tap hint hidden while an answer bubble is open | Build, new `tests/hint.mjs`, `tests/reader.mjs`, `tests/lessons.mjs` passed; `web_android` CI green. Settles "Make the first-launch hint match the sample state". |

Overlaps to resolve before merging: **#45** covers the same Android ground as **#38**, **#40** and **#44**
(stream reuse, picker rejection, intent recreation) and adds the inbox directory, the provider MIME type
and an inbox cap; **#50** and **#52** both add card backup. Prefer one of each pair and take the other’s
extra parts rather than merging both.
Also **#39** and **#31** (a failed request ends the offline engine) and **#39** and **#22** (import timeout);
From the `glm/*` rows: **#56** and **#35** (Mac window state), **#64** and **#43** (practised word in its example), **#65** and **#58** (service worker); #47 and #56 carry the same `reminder()` change and, with #64 and #65, all append one test to the `test` script in `package.json`, which conflicts line by line.
**#20** and **#26** (reread sync files); **#35**, **#21** and **#55** (Mac settings item and window).

Notes for merging the last 18 rows of the table (from #13 to #53):

- They change some of the same files, above all `src/Reader.tsx`. Merged one by one in this order, ten go in cleanly and eight need small fixes: #13, #27, #24, #14, #15, #16, #20, #37, #39, #36, #41, #43, #52, #48, #53, #46, #35, #28.
- #28 comes last, because it separates screenfuls from pages in the reader. Positions, bookmarks and links stay page numbers.
- [#63](https://github.com/L-K-M/SatzTatze/pull/63) is a draft with all 18 merged and the conflicts resolved. All ten test files pass on it, and a signed Mac build of it passes `tests/mac.mjs`. Merge either #63 or the single pull requests.
- #13, #24 and #27 change sentences and chapters of newly imported books only. A book on the shelf keeps its old ones. Two devices with different imports of one file then disagree about page numbers, so merge these three close together. See “Bring stored books up to date”.

## Preserve these invariants

- Offline-first reading and translation, with clear disclosure before book text leaves the device.
- Language-pair-scoped books, caches, saved sentences and decks; per-book overrides and RTL metadata.
- Revision-checked flashcard writes, local-only decks, free practice without FSRS changes, and deletion undo.
- Sync deletion tombstones, undo ordering, bounded files, and private notes/keys excluded from shared files.
- Stable page boundaries when text size changes, sequential imports, content-hash deduplication and import limits.
- Native credential sealing, endpoint binding, redirect rejection, response bounds and no general-purpose native fetch bridge.
- A readable reader measure, large touch targets, visible keyboard focus, reduced-motion CSS and useful empty/error states.
- Cards survive book deletion but deliberately do not sync; removing a book keeps the original EPUB; unlinking a folder does not immediately reimport it.
- A tap on a control inside the page never turns the page, even when the control replaces its icon while the click is still being handled (#66, `tests/tap.mjs`). Before it, tapping the speaker turned to the next page on `main`.
- Built-in stories are specific to German → Simplified Chinese. Publisher CSS and fixed-layout reproduction are intentional non-goals unless separately designed.

## Next focused work

### A3. Prevent an OCR text mismatch from deleting a saved sentence

`src/Reader.tsx` hides the star when recognized text differs from the stored text, but the same `toggle` path can still remove the old record through `src/main.tsx`, publishing a tombstone without the Saved screen's undo. The code path is confirmed at `4efc1dd`; the frequency of OCR regrouping is not measured.

- Make removal explicit and conditional on the actual displayed saved record. A mismatched record must never be deleted by a control that appears to be “save”.
- T1 → T2 must leave T1 intact. Offer a non-destructive way to save T2 separately or replace T1 deliberately; consider stable text keys only with a careful migration.
- Add two different OCR texts at one page/index and prove normal star/unstar, language-pair scoping and sync undo still work. Reader work was deferred while concurrent edits were unsettled; rebase and re-check the current code first.
- After sync the opposite also happens: a star from another device shows as empty when its text differs, and tapping it writes a new record under the same key (`saveMark` in `src/storage.ts`). That replaces the old sentence and translation. Refuse to overwrite a record whose text differs.

### A15. Complete the multi-card regression matrix

PR #23 adds a two-card keyboard round, but not the full matrix. Add queue order, progress steps, mid-round level-up, Escape, stale revisions and due-badge wake-up. Treat exact FSRS intervals as dependency-sensitive values, not as a reason to avoid multi-card tests.

### B6. Render a useful error for empty or corrupt books

`paginate` can return `[]` for chapters with no lines and `Reader` can dereference `pages[0]`. No current importer path was proven to create this, but `normalizeBook` accepts missing lines.

- Add a corrupted-record fixture and a renderable empty-book error with a route back to the shelf; do not show a silent blank screen.
- Preserve valid books and existing recovery behavior.

### Give the translation bubble more room on narrow screens

At 390 px, especially 320 px, speaker and star targets squeeze meaning text into awkward wraps. The explanation panel and add-word chip also need to fit.

- Try actions at the end of the text flow or reduce inline padding/icon footprint without shrinking the 48 px targets. Or let the Add word chip share the first row with a short translation (a container query on the bubble); `tests/lessons.mjs` requires at least 180 px for the meaning.
- Test long German/Chinese sentences, explanations open, add-word, RTL targets and large fonts at 320 px; keep the bubble above the dock and retain the existing width assertions in `tests/lessons.mjs`.

### Make the first-launch hint match the sample state

Choose between [#81](https://github.com/L-K-M/SatzTatze/pull/81), which hides the tap hint when the first example is already open, and [#90](https://github.com/L-K-M/SatzTatze/pull/90), which explains how to try another sentence or close this one. Check both interface languages and reload after the first tap.

### Simplify read-aloud cancellation

In `src/audio.ts`, cancellation calls `resolve(false)` and then `done(true)`. A promise ignores the second settlement. [#71](https://github.com/L-K-M/SatzTatze/pull/71) simplifies the cancellation path.

- Use one settle path and prove the 90 s timeout and native `speechFinished` events cannot race.
- Test rapid play/stop/play and page turns on web, Mac and mobile bridges.

### Check long labels across languages

Test one, two and six-digit page totals in English and Simplified Chinese at 320 px and with enlarged text. Check `pageOf`, `ofPages`, the page indicator and its accessible name together. Confirm that neither page control crowds out a turn button and that a long title remains distinguishable from other editions. #41 fixes the singular, and #28 adds ranges such as “2020–2021 / 4806”, which are the longest labels.

### Keep non-Mac import FABs and snackbars from covering shelf items

PR #55 moves only the Mac import action into the toolbar. The fixed FAB and long snackbars can still overlap the last grid row on web/mobile, and a toast can overlap the FAB at 320 px.

- Measure the offset variables at narrow widths and stack or lift them cleanly without reducing touch targets.
- Preserve the Mac toolbar behavior and verify the non-Mac fix independently.

### Give long settings sheets a scroll affordance

At 320×720 the AI switch row can sit at the bottom edge while the privacy paragraph is clipped mid-sentence. Add a subtle fade or sentinel that shows there is more content while preserving keyboard scrolling.

### Keep Contents responsive for many-chapter books

The Contents sheet maps over every page to find the chapters and renders all buttons at once; a 1200-chapter book creates 1200 buttons. #24 raises the number for most novels, because it uses the EPUB's own contents (*Buddenbrooks*: 100 entries).

- Collect the first page of each chapter once in `paginate`.
- Add a filter field to the Contents sheet (title in the book language and translation) or render only the visible part of the list.
- Keep keyboard focus, current-chapter highlighting, the jump-to-page form and the scroll position usable on 320 px and with 1200 entries.

## Interface and accessibility

### Follow-up checks from the December review

- **Keep the first translation visible after fonts load.** In one 320 × 640 run the controls covered the example after the layout shifted. In `Answer`, recheck the bubble after `document.fonts.ready`. Call `reveal` only if the bubble is obscured, still mounted and the reader has not scrolled. Extend `tests/narrow.mjs` at 320 × 568 and 320 × 720 with a delayed font response.
- **Explain same-language taps.** When translation is unnecessary, tell the reader they can listen to the sentence. Check both interface languages with speech available and unavailable.
- **Verify the translation controls together.** Check the tab order from Add word through Explain, speaker, Copy and star. Test both clipboard paths on Android, iPhone and signed macOS builds. Verify the fallback leaves focus in place and does not open a keyboard. For quote cards, render both languages locally and let the reader preview before sharing.
- **Test Contents with a keyboard.** Preserve Escape to close the sheet and use Down to focus the first filtered chapter. Try a query with no matches and clear it without losing focus. In shelf and chapter searches, `ss` matches `ß`. A single `s` need not match it.
- **Profile repeated taps on scans.** Compare a reusable scratch canvas with the allocation in `scanTap`. Measure several taps after zooming and turning pages, and verify the same line is selected. Do not reuse pixels from a previous page.

### Finish screen reader and keyboard support

Checked in the code, not yet with a screen reader. #41 covers the first part.

- A translation that is already there when the bubble opens may not be announced, because a live region reads only changes. Move the focus to the bubble, or add the text after the region is in the page. Test with VoiceOver on the Mac and TalkBack before choosing.
- `.sentence` has `aria-expanded` without `aria-controls`.
- The bookmark button in the reader menu shows “Add bookmark” or “Remove bookmark” but is always called “Bookmark”, so speech input with the visible words fails. Either show “Bookmark” with a filled icon, or drop `aria-label` and `aria-pressed`. Six tests use `.bookmark[aria-pressed=true]`.
- In the Add word sheet, Tab passes every word before it reaches the text fields. Make the words one tab stop with arrow keys, as in `src/ModelPicker.tsx`.
- WebKit does not focus a button on click, so closing a sheet loses the focus (`Dialog` in `src/common.tsx` stores `document.activeElement`). Remember the last pressed button and fall back to the heading.
- With a mouse, sheets should start in their first field (word, page number, meaning). On phones that would open the keyboard, so test `(pointer:fine)`.
- Field errors in `src/AddWord.tsx` and the card editor are not linked to their fields yet. Use `aria-invalid` and `aria-describedby` as in `src/AISettings.tsx` in #41.

### Store no interface text in book data

An EPUB file without a heading gets the title “Chapter 3” or “第 3 章” in the interface language of the import (`src/epub.worker.ts`). It stays in that language and is read with the voice of the book. The same happens to bookmarks on pages without text (`pageFallback` in `src/Reader.tsx`). Store an empty title and create the label when it is shown, in the interface language. Treat stored titles that match either pattern as empty.

### Mirror page turns for right-to-left books

In Arabic, Hebrew and Persian books the left arrow, a swipe to the right and the left page edge should go forward. The progress line and the arrow icons should run from the right. Vertical movement, the menu and the interface stay as they are. `target.dir` in `src/Reader.tsx` has the direction. Test keys, swipes, edge taps and the slide animation with a synthetic Arabic book. The bubble pointer stays on the left for a right-to-left sentence (`.answer::before` in `src/style.css`); mirror it with `[dir=rtl]`.

### Ask for the languages on first launch

The app starts with German → Chinese. A family with another pair first sees stories they cannot use and has to find the settings behind a language icon. Show one small sheet before the first page with “I speak” and “I am learning”, prefilled from `navigator.languages`. Offer the illustrated stories only for their pair and otherwise lead to the import button. Skip the sheet when a book was opened from another app.

### Show chapter titles and use the empty states

[#93](https://github.com/L-K-M/SatzTatze/pull/93) adds a running chapter title after the first page of each chapter. For the Mac window, pass the active chapter to the title logic in `src/main.tsx` so a later book-title update cannot overwrite it. Verify chapter changes, navigation back to the shelf and the existing title assertion in `tests/reader.mjs`.

Saved already uses the fox and Cards has the illustrated trail. At 1440 × 950, compare a centered Cards introduction with a two-column layout. Keep the primary action visible without scrolling and retest at phone width.


## Reading positions and data integrity

### Reopen a saved scan when recognition changes

`src/Favorites.tsx` links to a page and numeric line index. The star checks recognized text, but initial selection still uses that index; engines on two devices can split one image differently.

- Extend `tests/image-pages.mjs` with two recognition replies for one image. Insert a line before a saved sentence, then try a missing line and a repeated sentence.
- Compare the original saved text with the recognized line. If it moved, focus a unique normalized match on the same page. If uncertain, show the saved excerpt and translation with an option to locate it on the original image.
- The wrong sentence must never be silently translated, overwritten or starred. Preserve the old record and pair; test offline and after folder sync.

### Keep recognized scan text available after leaving the image

Recognition is cached per picture in a `WeakMap` in `src/ocr.ts`, and `Reader` only keeps the current page's `recognized` state. After a page turn, “点译/Scan page” has to find the view again. After a restart the whole recognition runs again, which takes seconds on a phone.

- Store the recognized `Scan` (text and boxes, no picture) in a new IndexedDB store with the key book, page and language. Delete it with the book in `removeBook`. Keep it out of folder sync, like the cards.
- Offer the text view directly when returning to a recognized page, and keep the original-image toggle working.
- #42 keeps the recognition worker alive between pages. The size of the page picture is a separate point, see **Recognition bridge** under Android.
- Verify with a scanned book, page turns, font changes, language-pair changes, an app restart, book removal and the cancel path of the progress dialog.

### Preserve positions when improving EPUB extraction

`src/epub.worker.ts` walks ruby annotations and fallback parentheses like ordinary text. Japanese prose can duplicate a word and its reading, and extraction changes can shift saved indices.

- Add ruby with/without fallback parentheses, hidden headings, mid-paragraph images and mixed scripts to `tests/epub.mjs`. Snapshot titles, sentences and page boundaries.
- Compare old and revised imports of identical bytes. Specify a versioned locator using chapter identity, normalized excerpt and adjacent context; reuse saved-scan matching where possible and never rewrite all books at startup.
- Only then retain base text separately from pronunciation. Verify read-aloud, translation context and saved links; ambiguous matches preserve the old excerpt and ask the reader to locate it.
- Also snapshot the duplicate-title quirk when a chapter's only body line repeats its title (`lines.length > 1`) and spine raster files that become `entry.cover`.
- The 500-character limit in `src/sentences.ts` still cuts long sentences at a word boundary. *Buddenbrooks* has more than 300 lines close to the limit. Prefer the last semicolon, colon or comma before the limit, and cut at a word only without one.
- #49 removes a whitespace run that contains a line break between two CJK characters (`compact` in `clean`). It does not move sentence boundaries. The `rt`/`rp` handling above is still open. Also open: line-end hyphenation from PDF-derived EPUBs is kept ("Schmet- terling"); rejoin `letter, newline, lowercase` for hyphenating scripts unless the next word is a conjunction, because German writes "Schmetterlings- und Falterarten".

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

### Bring stored books up to date

`addBook` stores the parsed chapters, so better extraction reaches a book only when the reader removes it and imports it again. That loses the position, bookmarks and stars.

- Store a version number of the extraction with each book. For a book from the linked folder with an older version, read the file again in the background. For a manually imported one, offer “Update this book” with a file picker and accept only the same SHA-256.
- Map the old positions with the sentence text: exact match first, then the nearest page with the most shared words. Rewrite `page-<id>`, the bookmark and star keys (`book/page/index@pair`) and their pages in one transaction. Keep the original record if a match is uncertain.
- Sync still compares page numbers. Add the first 40 characters of the page to each synced position (`pages` in `src/sync.ts`), and let the receiving device find that text near the number. Older versions must ignore the extra field.
- Done when a test imports a book with the old rules, updates it, and finds the same sentence open, bookmarked and starred, on both of two synced devices.

### Keep paragraphs when importing

`src/epub.worker.ts` turns every block into a flat list of sentences, and each becomes its own line. Prose and dialogue lose their paragraphs, which makes a novel look like a list.

- Add an optional `start:true` to the first sentence of each block (`Sentence` in `src/books.ts`). Old books have none and keep their look.
- Try sentences that flow inside a paragraph, with the translation opening below the paragraph's line. Sentences are buttons now, and a `button` cannot wrap like text. Use `role="button"` spans with the same keyboard handling, or keep separate lines and only add space between paragraphs as a first step.
- Check taps at 320 px, focus order, right-to-left text, reading aloud and the estimate in `src/spread.ts` from #28.

### Keep sync working when the data grows

`src/sync.ts` throws when stars, deletions and positions alone exceed 8 MiB. The device then never writes its file again and shows only the general folder error. Deletions (the `removed` store in `src/storage.ts`) are never pruned.

- Drop the oldest deletions first (keep at least 90 days), then the oldest stars that are not bookmarks, and report how many stayed behind. Fail only if positions and bookmarks do not fit.
- A position beyond the last page of this device's copy is stored but never offered. Offer the last page.
- `normalizeSaved` in `src/storage.ts` can compute a key that differs from the stored one when the language pair is no longer known. Such a star cannot be removed. Keep the stored key if it is well-formed.
- Test each case in `tests/sync.mjs` with synthetic snapshots.

## Performance and platform work needing design or device evidence

### B1. Design a sync clock-skew policy

`src/sync.ts` accepts and stores peer timestamps up to 24 hours in the future. A fast-clocked peer can repeatedly overwrite local progress and dominate saved-mark conflicts.

- Do not simply clamp to `Date.now()`: ties and deletion/undo semantics can change.
- Design skew handling, deterministic tie-breaking and migration tests first.
- `decode` skips entries more than a day ahead without counting them, on every device including the one that wrote them. That data never travels and nobody is told. Count them and say “The clock of one device seems to be wrong”.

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
- #20 skips peer files that did not change since the last completed merge, except on a manual check, and keeps the covers on the shelf when nothing changed. #20 and #26 change the same loop in `src/sync.ts`: keep one cache, plus the covers part of #20.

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

- #27 honors declared encodings and has a synthetic Windows-1252 fixture. A real legacy EPUB has not been tried.
- `data.slice()` and the retained unzip map increase peak memory for image-heavy books. Measure on a phone before restructuring; release consumed entries only if image reuse remains correct.

### B10. Verify iOS folder hypotheses on physical devices

- A coordinated read immediately after `startDownloadingUbiquitousItem` may block the `FolderFiles` actor during an iCloud download.
- `.forReplacing` on the first, not-yet-existing state-file write needs verification.

These are hypotheses, not confirmed defects. Record provider, iOS version, file size, eviction state and exact error.

- The iOS call in `src/folders.ts` has no time limit, unlike the Android one. If iCloud hangs, all later checks wait until the app restarts. Use the same limits (60 seconds, 5 minutes for choosing).
- For a book that is still downloading, wait up to 20 seconds for `ubiquitousItemDownloadingStatus`, then try again at the next check without reporting an error.

### Decode pictures only when needed

Covers are stored in full size, up to 10 MB each, and the shelf decodes all of them for small tiles. `Picture` revokes its blob URLs on unmount but loads everything at once.

- Create a cover of 480 px width as WebP or JPEG during import in `src/epub.worker.ts` with `createImageBitmap` and `OffscreenCanvas`. Keep the original only inside the book. Make small covers for existing books when the shelf is idle.
- ~~Add `loading="lazy"` and `decoding="async"` to covers and to illustrations far down a page.~~ Settled by [#75](https://github.com/L-K-M/SatzTatze/pull/75) (open): `Picture` in `src/common.tsx` now sets both attributes on every image.
- Measure memory and scrolling with 200 books on a phone before and after.

## Phone apps

These come from reading the Swift and Java code. None was tried on a device, so reproduce each one first.

### Offer SatzTatze for EPUBs without a type on Android

Some cloud apps hand over an EPUB as `application/octet-stream` with an address that does not end in `.epub`. The filter in `AndroidManifest.xml` needs the ending, so SatzTatze is not offered. Accept the type alone, and let `EpubInbox` check for a ZIP file with the `application/epub+zip` entry. Weigh this against appearing in the list for every unknown file.
Check the ZIP content after the MIME check that #45 adds in `EpubInbox.receive`, because the provider reports the generic type here too.

### Check the back gesture on Android 13 to 15

The manifest has no `android:enableOnBackInvokedCallback`. Without it, the sheet may not shrink during the gesture on these versions. Set it to `true` and test a sheet, a page with history and the first page.

### Play the voice when an iPhone is muted

No code sets an audio session, so the ring switch probably silences reading aloud. Set `AVAudioSession` to `.playback` with `.spokenAudio` before the first sentence, and release it with `.notifyOthersOnDeactivation` afterwards. Finish the current utterance with `ok:false` after an interruption such as a call. Otherwise `src/audio.ts` waits more than a minute for its timeout.

### Save and restore cards on phones

#52 adds backup, restore and Anki export to the Mac app and browsers. The phone shells can neither save a file nor pick one other than an EPUB, so `exchangesFiles` in `src/folders.ts` hides the buttons there. Phones need them most, because removing the app deletes the cards.

- Android, `FolderBridge.java`: add an operation `save` with a name and text. Launch `ActivityResultContracts.CreateDocument("application/json")`, write the text to the returned URI and reply like `choose` does. The file chooser in `MainActivity.java` must take its types from `FileChooserParams.getAcceptTypes()`.
- iOS, `FolderBridge.swift`: for `save`, write a temporary file and present `UIDocumentPickerViewController(forExporting:asCopy:)`. The open panel in `SatzTatzeApp.swift` must accept JSON when the input asks for it.
- Say before saving that the file holds words, meanings and example sentences from the books, because cards never leave the device otherwise.
- Limit names to a fixed pattern and the text to 64 MB. Test a cancelled picker, a full disk and a restore on the other platform.

## Mac work remaining

### Complete keyboard and menu coverage

#21 and #35 both add Settings with ⌘,. #35 also adds Previous and Next Page, Contents, Bookmark, Read Aloud and Open Recent, and disables them while a dialog is open. #46 adds ⌘F for the open book.

- Add **Find in Book…** to the menu once #46 is merged. The page handles the keys itself, so the item only needs a `menuCommand` with `find`. On the shelf, ⌘F should show and focus the search, which is hidden until a book is imported or a query exists.
- Show a check mark on Bookmark for a bookmarked page and change Read Aloud to Stop while it plays. The page reports only whether a book is open (`SatzTatzeShell.reading`), so send the bookmark and playing state as well. Dim Read Aloud on a picture page without recognized text, where it does nothing.
- Add a Help item that leads to the existing help.
- Keep both menu languages synchronized, preserve standard editing shortcuts and avoid a permanent toolbar above the story.
- Extend `tests/mac.mjs` to switch books/languages and invoke commands in text fields, OCR sheets and confirmation alerts. Verify enablement, inactive windows, VoiceOver names and focus return. OCR progress and confirmations should ignore commands for safety; decide separately for non-modal answer bubbles and text fields, then test each.
- Decide whether closing the window should end the app. `window-all-closed` quits now, so the `activate` handler never runs. A reader with one window can do either, but ⌘W should not stop an import.

### Check opening files from Finder and the Dock

#35 registers the EPUB type and `open-file`, and hands the files to the page through `SatzTatzeShell`. `tests/mac.mjs` sends that event to a signed build. **Open With** in Finder, a double-click and a drop on the Dock icon were not tried by hand. Test each once with a signed build: app closed, app open, several files, a file over 64 MB and one that is not an EPUB. #62 was the same feature from another review and was closed as a duplicate of #35.

### Evaluate a native Settings architecture

The current dialog combines languages, provider credentials, book notes and cache management. Evaluate a native-style Settings window/scene with clear categories and immediate application. Do not mix this larger redesign into the Cmd-, fix in PR #21 or create a second divergent settings store.

### Verify appearance integration on a signed app

PR #55 retains brand teal because no reliable system-accent mapping was implemented. Add user-accent support only if light/dark container colors remain readable. Verify the open Mac PRs with a signed Electron build, increased contrast, VoiceOver and real window inactive transitions; unpackaged Electron and Chromium are not proof of final native fidelity.

### Establish the actual theme architecture before adding a shelf shortcut

The shelf shortcut can reuse `storedTheme` and `saveTheme` in `src/theme.ts`. The startup script is `public/theme-init.js`. Test Auto, Light, Sepia and Dark on first paint, after a cross-tab change and when storage writes fail.

### Show due cards on the Dock icon

A small number on the Dock icon reminds without a notification. Send the count from `src/DueBadge.tsx` through the preload to `app.setBadgeCount`. Update it after a review and when the next card becomes due. Offer a switch, and default to off, because some people dislike badges. [#56](https://github.com/L-K-M/SatzTatze/pull/56) implements it with `app.dock.setBadge`, always on and without a switch; the switch and the default-off decision are still open.
### Prefer the best installed voice and finish the app menu

PR #56 makes `say` prefer a Premium voice, then an Enhanced one, then the standard voice (`mac/voices.cjs`, checked by `tests/mac-voices.mjs`). Before, `voiceFor` in `mac/main.cjs` skipped every name with parentheses, so the voices a user downloads in System Settings were never used. Still open: an About panel with the version and a localized Help item; and, if #35 does not already do it, ⌘+ / ⌘− / ⌘0 should change the reader's text size instead of zooming the whole window (`src/Reader.tsx` size level 0–3).

## Native shells, web platform and small fixes

### Android

- **Inbox hardening** (partly in PR #45): `EpubInbox.receive` trusted the MIME type the calling app
  declared, so any app could make the bridge copy an arbitrary document into the inbox. It now prefers
  `resolver.getType(uri)` and caps the inbox at 8 files and 192 MB. The cap still shows the generic "could
  not read this book" toast and deserves its own message.
- **Background work:** `MainActivity` has no `onPause`/`onResume` and never calls `web.onPause()`, so the
  45-second folder check, the recognition worker, translation and queued syncs keep running in the background.
  Add `web.onPause()`/`onResume()` and stop the interval while hidden, but let a running folder write finish.
  #48 already stops the voice.
- **Recognition bridge:** `OcrBridge` builds a full hOCR string only to trigger recognition and then
  discards it; `getUTF8Text()` is cheaper, but confirm the typed iterator still works. `src/ocr.ts` also
  encodes a full-page PNG data URL on the main thread for every page and passes it through the bridge; a JPEG at about 0.9
  quality would be several times smaller, and the bridge validates `image/png` today, so both sides change
  together.
- **Sync file writes** are truncate-in-place; see B3 above.

### iOS

- PR #60 covers the response reading and the Keychain; PR #61 covers the share sheet and the alert.
- Reading aloud with a muted iPhone, and backup on phones: see “Phone apps” above.
- The folder download race and the first state-file write are still hypotheses; see B10.

### Web and service worker
#65 goes further than #58: install caches only the 38 small shell files; the 22 large files are fetched three at a time when a page asks, with a retry after 30 s or when the network returns; `data-offline` on `<html>` reports `partial` or `ready`, and `tests/reader.mjs` and `tests/lessons.mjs` wait for `ready`. Decide between the two approaches, or merge #58 first and keep its fallback-page guard in `fill()` and in the fetch handler of #65.


PR #58 keeps the offline copy usable when one file cannot be downloaded and refuses to store a single-page
fallback in place of an asset. `skipWaiting()` was deliberately left out: a hash-routed SPA that swaps
versions mid-session can request a lazy chunk (`ocr-*.js`, `epub.worker-*.js`) that the new generation no
longer has. Revisit it with an activate rule that keeps the previous generation until the new one holds
every asset, if update latency ever matters.

### Small fixes worth one PR each
- [#91](https://github.com/L-K-M/SatzTatze/pull/91) keeps the current page after an import and offers a route to the shelf. Test the file picker, a drop and a partial import while reading.
- ~~`index.html` and `public/manifest.webmanifest`: no description and no `apple-mobile-web-app-*` meta tags~~ Settled by [#76](https://github.com/L-K-M/SatzTatze/pull/76) (open): description in the document and manifest, Apple home-screen tags added, `tests/meta.mjs` checks them. `apple-touch-icon` still points at the 192 px icon.
- ~~`package.json`: no `typecheck` script~~ Settled by [#77](https://github.com/L-K-M/SatzTatze/pull/77) (open; duplicate of #72).


- ~~`src/common.tsx`: the snackbar timer is not pausable and keeps running while the tab is hidden~~ Choose between [#80](https://github.com/L-K-M/SatzTatze/pull/80) and [#95](https://github.com/L-K-M/SatzTatze/pull/95). [#80](https://github.com/L-K-M/SatzTatze/pull/80) allows 12 seconds for an action. [#95](https://github.com/L-K-M/SatzTatze/pull/95) tracks focus and pointer separately and gives replacement notices their full duration. Undo
  is still the only recovery path for a deleted card or an un-starred sentence (WCAG 2.2.1).
- `src/sync.ts`: the in-function `!syncing()` guard never fires because the only caller already guards the
  call. Either remove it or make `syncReading` safe to call unguarded.
- `src/ocr.ts`: `nativeScan` resolves `null` for both "native engine unavailable" and "cancelled", so a
  cancelled Android scan falls through to the WebAssembly path. Return a discriminated result.
- `src/scan.ts`: a recognised sentence can end up with `boxes: []` when Tesseract's line text does not
  contain its own words verbatim, and such a sentence can never be selected. Fall back to the union box of
  its source lines. This is a suspicion that needs real Tesseract output to confirm.
- `src/scan.ts`: `scanTap` allocates a canvas and reads pixels on every tap on a scan page.
- `src/main.tsx`: the `storage` event handler closes the settings dialog on any settings change, including
  one made by the same app in another tab.
- `src/languages.ts`: `chi`, `zho` and `cmn` (#27) always mean Simplified Chinese, so a Traditional book is read and
  translated with the wrong setting. Compare a sample of the text with characters that exist in only one script.
- `src/style.css`: on a scanned page, the floating “Back to page” button (#46) covers the top of the picture for up to
  four page turns. Let the reader dismiss it.
- ~~`src/Flashcards.tsx`: `Review` re-registers its `keydown` handler on every render (no dependency array).~~ Settled by [#78](https://github.com/L-K-M/SatzTatze/pull/78) (open): the listener attaches once on mount and always calls the latest handler through a ref.
- `src/translate.ts`: a model download of up to 85 MB blocks the first translation with only "Translating…"
  dots. Add streaming progress and a "prepare models" action; PR #57 warms the models when a supported book
  opens.
- `src/i18n.ts` and `src/languages.ts`: `messages()`, `uiLocale()` and `cardText()` parse `localStorage` on
  every call, and `BookTile` calls them per tile. Cache per render pass and invalidate on the `storage`
  event.
- `mac/ai.cjs` allows a 32 768-character request body where iOS and Android allow 65 536. Unreachable today
  (a full-context translation request is about 6–8 KB) but worth aligning.
- ~~`src/common.tsx`: `docked()` and `reduced()` call `matchMedia()` on every invocation, allocating a new
  MediaQueryList each time. `docked()` runs on every pointerdown on a sheet header.~~ Settled by
  [#75](https://github.com/L-K-M/SatzTatze/pull/75) (open): both MediaQueryLists are cached at module level.
- [#82](https://github.com/L-K-M/SatzTatze/pull/82) caches learning highlights by language pair. Page-level listeners invalidate old entries on `cardsChanged` and `focus` even while the reader is closed. A mounted reader also refreshes immediately and removes its own listeners on unmount.
- ~~`src/Library.tsx`: `BookTile` does three synchronous localStorage reads per tile per render (`page-<id>`,
  `read-at-<id>`, `pages-<id>` via `pageCount`). With 200 books that is 600 reads per shelf render.~~ Settled
  by [#83](https://github.com/L-K-M/SatzTatze/pull/83) (open): progress is batched once in `Library` via
  `useMemo` and passed to each `BookTile` as a prop.
- ~~`src/Find.tsx`: the flattened `lines` array is rebuilt on every Find mount. Since `Reader` remounts on
  every page turn (route key), opening Find after each turn recomputes ~50,000 entries for large books.~~
  Settled by [#84](https://github.com/L-K-M/SatzTatze/pull/84), merged at `f54ca4d`. The `WeakMap` is keyed by the
  `pages` array identity.
- `src/Reader.tsx`: three `useLayoutEffect` calls have no or incomplete dependency arrays — the keydown
  handler (no deps), the menuCommand handler (no deps), and the Cmd+F handler (only `[busy]`). Listeners
  re-register on every render; rapid keypresses during a re-render window can be dropped. Not attempted:
  three concurrent PRs (#73, #74, #81) already touch `src/Reader.tsx`. Use the ref pattern from #78.
- `src/main.tsx`: the `recent` useMemo has `route` in its dependency array, so the shelf re-sorts on every
  page turn even when the shelf is not visible. `route` serves as a proxy for localStorage reading-position
  changes; removing it breaks the re-sort when returning to the shelf (verified by `tests/reader.mjs`).
  Proper fix: move the computation into `Library` so it only runs when the shelf is displayed, or introduce
  a reactive state variable for reading positions.
- `src/Answer.tsx`: the main translation `useEffect` declares only `[retry]` as dependency but reads `item`,
  `saved`, `ai`, `pair`, `tapped`, `entry`, `chapter` from the closure. Currently masked by the component
  being keyed by `key+'/'+pair.key` in Reader.tsx. If the keying ever changes, stale translations could
  persist. Add all read values to the deps array or document why the keying makes this safe.

## Feature backlog

### Import and library organization

- **Import recovery and control:** cancel a batch while keeping completed books; show exact duplicates separately as “Already in library” with Open instead of grouping them with failures. Consider a non-blocking title/author warning for repacked copies while preserving exact-byte deduplication and allowing corrected editions.
- **Sort, filter and describe the shelf:** #36 puts the current book first. Filter by Reading, Finished and language, and sort by title, author, last read or progress. Show the filters only above about ten imported books. Consider small DE/FR-style language tags when there is more than one language. Add virtualization only after measuring a genuinely large shelf.
- **Language-pack manager:** show download sizes and let users choose OCR/translation languages instead of always precaching roughly 125 MB. Preserve offline use after selection and provide clear update/delete controls. The section on more offline pairs below has the translation part.

### Saved items and flashcards

- **Saved-item utility:** search/filter bookmarks and sentences by book/language/text, export a documented local backup, and add copy-to-clipboard with an async fallback and snackbar. Preserve pair scoping, removal and undo.
- **Retrieval test before choosing controls:** seed 100 bookmarks/excerpts across books, including two titles with the same opening, Arabic text and a phrase remembered only in translation. Test zero results, clear, removal/undo, opening an excerpt and returning with filter, position and focus restored at 320 px and on Mac.
- **Manual card creation:** add a Cards-screen action for word, meaning, optional example and source title. Reuse `WordPicker`/`word-form`, `keyFor` normalization, validation, duplicate checks and `saveCard`; adapt suggestion buttons when no source sentence exists and preserve deck isolation, due rules, undo and focus.
- **Card backup and sharing:** #50 exports a deck as CSV or an Anki tab-separated file and imports pasted text of either format through `saveCard`, without review history. #52 saves and restores a JSON file with all decks, review history and paws, and exports to Anki. Still open: a privacy warning before saving, copy-to-clipboard for notes apps, a documented file format, a single file for Anki that also fits the two fields of its Basic note (sentence and book need a note type with four), and phones (see “Save and restore cards on phones”).
- **Source context and earlier scenes:** store optional book/page/sentence metadata for new cards while retaining text when the book is gone. Prototype a paw action showing a distinct earlier example in the same book/pair; exclude later chapters, missing books and ambiguous locations, and prove due dates, grades, paws, progress and sync are unaffected. Consider multiple examples instead of rejecting every duplicate.
- **Review flexibility:** trouble-card/leech handling and adjustable retention/learning steps for advanced users. Keep the simple five-card round as default. Recall in the other direction is described under “Practise in both directions”.
- **Word-list utility:** search word/meaning, filter New/Learning/Known and sort by due date, alphabet or recently added. Preserve `known()`, due updates and edit/delete flows at 320 px and by keyboard. `src/Flashcards.tsx` sorts and renders every row at least once a minute, so compute rows once per deck change and check with 5,000 cards.
- **Pronunciation in more places:** add speaker actions to the Add-word sheet and word list using deck language settings; stop playback when the sheet closes.
- **Cross-tab due badges:** IndexedDB card changes do not emit `storage` events. Use a small card-change broadcast so other open tabs update due counts immediately.

### Reading and language support

- **Keyboard-shortcuts help:** add a localized `?`/menu sheet, with focus returned to the opening control. Shortcuts: arrows, Space, Page Up/Down, Escape, Cmd+O and Cmd+1–4, Up and Down for sentences (#14), ⌘F or Ctrl-F (#46), and ⌘, ⌘] ⌘[ ⌘T ⌘D ⇧⌘R on the Mac (#35).
- **Private reading statistics:** consider local-only today/week pages, listening time, reviews and books finished. Track meaningful events, honor reduced motion, and avoid public scores or punitive streaks.
- **Folder reassurance:** show subtle sync status or last-check time on the linked-folder chip, keeping details in the existing dialog and avoiding noisy notifications.
- **Auto-pronounce cards:** speak the word of a card when it appears, as a switch beside the sound switch; with cloze cards only after the reveal.
- **Due nudge:** a Mac notification (Electron `Notification`) and an iOS badge count when cards become due, with quiet hours. The Dock badge in #56 is the first half.
- **Vocabulary coverage per book:** exact counts only, for example "12 of the 214 different words in this book are in your cards" (`Intl.Segmenter`, case-insensitive, no claims about lemmas), in the reader menu and as one line on a shelf tile. It helps a parent pick a book that is not too hard; do not show a percentage of tokens, which would be wrong without lemmatisation.


### Explain one word at a tap

To look up one word, a learner has to translate the sentence, open **Add word** and pick the word again.

- Long-press or right-click a word (or click it again while its sentence is open) to show a small bubble with its meaning, a speaker and **Save card**. A tap on the sentence keeps its present meaning.
- `wordParts` in `src/cards.ts` (#43) splits a sentence into words. Use `document.caretPositionFromPoint` with the `caretRangeFromPoint` fallback to find the word without one element per word.
- Single-word machine translation is often wrong without context. Consider a small bundled frequency dictionary per offline route and prefer it here.
- Use the bundled models only. Never send a word to a service without the **Smart translation** button.
- For a word that has a card, show the meaning from the card. Test 320 px, touch, right-to-left text and languages without spaces.

### Copy and share a sentence or card

Every sentence is a button, so its text cannot be selected. There is no copy, no macOS Look Up and no way into a note app.

- First step: a copy action beside the star in `src/Answer.tsx` for the sentence and its translation, with a short confirmation. Use `navigator.clipboard` with an `execCommand('copy')` fallback, because the Android page may not have clipboard access.
- On the Mac, add a context menu on a sentence with Copy, Look Up (`webContents.showDefinitionForSelection()` needs a selection), Add Word and Read Aloud.
- Second step: allow selection in the page. A drag of more than a few pixels selects, a tap still translates. Test with touch, where a swipe turns the page.

### Recognize other forms of a word

#43 marks only the exact form, so “Hund” does not mark “Hunde”. Start with German and English and a small list of endings, and accept a match only if the stem has at least four letters. Compare against a list of false matches before shipping. Card keys must not change. The `gap()` in `src/cards.ts` from #64 also matches the exact form only.

### Practise in both directions

Cards always ask for the meaning. Add these modes to free practice first, so that the review dates stay untouched:

- Gap: the example sentence without the word.
- Reverse: the meaning is shown, the word is recalled.
- Listening: only the voice, then the word.

Give each direction its own `memory` before it counts for reviews. Otherwise an easy direction would hide a weak one.

[#64](https://github.com/L-K-M/SatzTatze/pull/64) adds the gap direction as a switch (`card-cloze`) for scheduled rounds and free practice and keeps one memory per card. If a separate memory per direction is wanted, extend #64 instead of building a second mode.

### Translate a whole page for reading together

A parent reading with a child has to open every sentence, and each one closes the last. Add “Show all translations” to the reading settings, off by default and kept per book. Prewritten and cached translations appear at once. Offline ones follow one after the other. With **Smart translation** on, ask once per book before sending whole pages.

### Listen to and practise saved sentences

Rows in `src/Favorites.tsx` only link back to the page, and starred sentences are never reviewed.

- Add a speaker for the sentence and **Add word** with the saved sentence as its example, both in the language pair of the book.
- Generate sentence cards with a gap (cloze) from `saved` rows and schedule them with the same FSRS scheduler. Keep the existing pair scoping and undo.

### Mark a phrase and add a note

A star keeps the whole sentence. After "Copy and share a sentence or card" allows selection, let the reader mark a few words and add a short note. Store start, end and text with the star, show the mark in the page with the CSS Custom Highlight API as #46 does, and make notes editable in Saved. A colour per star, a marker in the margin and a list in a side panel can follow. The star stays the quick action. Sync needs the new fields in `decode`.

### Repeat after the voice

On a card or a sentence, record the learner with `MediaRecorder`, then play the device voice and the recording one after the other. Keep recordings on the device, only until the page changes. Ask for the microphone at the first use and hide the button after a refusal. The Mac app needs `NSMicrophoneUsageDescription` and a permission exception in `mac/main.cjs`, which denies everything now.

### Novel touches

- **Fox word of the day:** a dismissible offline shelf card featuring one local saved word or phrase, or a sentence from the current book with a tap to open it in context.
- **Completion and journey:** a quiet shelf Finished state, an accessible fox-paw/star completion stamp, and optional fox-trail landmarks tied to real books finished as well as reviews. Respect reduced motion and avoid decorative telemetry or punitive daily goals.
- **Cover decoration:** imported books already receive deterministic tones and titles. Consider a subtle language ribbon or pattern while keeping titles legible in every supported appearance.
- **Fox companion in the reader:** #53 lets the fox walk along the progress line. It could also perk its ears when a sentence is tapped, sleep after a minute of idle reading and hop on a page turn. Cheap, and it makes the app memorable.
- **Peek translation on hover (desktop):** hovering a sentence for about 400 ms shows its translation in a floating card without opening the bubble and without disturbing the layout.
- **Quote cards:** turn a starred sentence into a shareable image with the fox, the book title and both languages.
- **Word trail:** every word added to the deck plants a tree on the existing trail banner, and known words bloom.
- **Bedtime mode:** dim the page, read the chapter aloud with the page turns from #48, fade out at the end and leave the fox asleep.
- **Page-turn and translate sounds:** soft sounds from the existing chime code, following the card sound toggle.
- **Chapter and book endings:** after a chapter, show the tapped words sized by how often they were looked up, with a one-tap “practise these”. After the last page, show the same for the book, and the next unread one. The completion stamp above fits here.
- **Readers of one family:** two people on one tablet share a position, stars and cards. Local names with a picture, without accounts, could separate `page-<id>`, `last`, stars, languages and decks. This touches every storage key and sync, so write the migration first.
- **Parent lock:** an optional number for the translation settings, against accidental taps on the key, the provider and the cache. Say clearly that it is no real protection.

### Larger additions

- **Free-book browser.** List public-domain titles for the book's language (Gutendex or an OPDS catalogue) and import the EPUB URL through the existing worker. Needs a clear disclosure that this leaves the device.
- **Book metadata editing.** Filename titles and wrong languages are common; allow editing title and author inline next to the existing per-book language override.
- **Pre-translate a chapter offline.** A "Prepare this chapter" action fills the `lessons` cache for the next N sentences with progress, removing the wait on each tap for supported pairs.
- **Reader ergonomics.** Line spacing and column width controls, and a bubble pointer that follows a multi-line sentence instead of assuming a single line.
- **Side panel on wide windows.** Contents, bookmarks, saved sentences and the word list beside the page, toggleable. #28 fills a wide window with several pages, so let the panel take the place of one column.

## Language and documentation
### Offer a German interface

`src/i18n.ts` and `src/cardText.ts` hold every string in Simplified Chinese and English tables. A German-speaking parent has no native interface. It is data work plus a third option in the interface-language select in `src/AISettings.tsx`; keep the native names of the languages in `src/languages.ts`.



### Document bundled OCR coverage clearly

`languages.ts` carries OCR codes for many languages, with `ocrBundled` derived from `src/ocr-models.json`. The current ten bundled models are German, English, Simplified Chinese, French, Spanish, Italian, Portuguese, Dutch, Russian and Japanese. Keep the README list, `src/ocr-models.json`, `public/ocr/*.traineddata` and Android Tesseract packs synchronized when adding a language, and test the unavailable-language message.

### Offer more offline language pairs

Only German → English, English → Chinese and German → Chinese work offline. Every other pair needs a paid service. Mozilla publishes more Bergamot models for the same engine. Check their size, licence and quality per direction first. The two bundled ones take 37 MB (German–English) and 52 MB (English–Chinese).

- Let the reader download a pair in the translation settings, with its size, progress and a delete button. Store the files in the Cache API and check their SHA-256 against a list in the app.
- Build routes through English from the installed directions in `src/translate.ts`. Say in the settings which pair is still missing a part.
- The download is the only new connection. Name the server in the privacy text. Reading never sends text.

## Operations, packaging and test gaps

- `scripts/mac.mjs` signs with a development identity: no hardened runtime, no notarisation, no
  entitlements. That is documented as a local build, but the `.app` cannot be shipped. Add a release path
  and verify the open Mac PRs with a signed build.
- [#79](https://github.com/L-K-M/SatzTatze/pull/79) proposes cleanup in `scripts/models.mjs` before builds. Test a symlink at `public/` as well as each child, and prove that an unrelated file with a known extension survives. Keep a manifest of generated outputs so only stale generated files are removed.
- **Correction (2026-12-28):** there is CI on PRs. `.github/workflows/release.yml` runs the `web_android` job (npm ci, build, Android unit tests, lint, assembleRelease) on every `pull_request`; the `apple` job runs only on tags and `workflow_dispatch` (PR #70). What a PR still lacks is `npm test` (needs a built `dist` and Playwright Chromium) and `tests/screen.mjs`.
- Test gaps (#35 adds the Mac menu commands and `open-file` to `tests/mac.mjs`): OCR cancel, a very large book (import time and page-turn cost), an accessibility audit
  (axe-core), the Mac menu commands and `open-file`, and the service-worker update path.
- Development builds in `artifacts/` can include large macOS and iOS app bundles. Remove only disposable outputs from your own finished builds.
- The source is dense (several statements per line, 150-column lines) and consistent with itself. A repository-wide reformat would conflict with every open PR; if it is wanted, do it once when the tree is quiet.
- `src/sentences.ts`, `src/books.ts` (`paginate`), `src/scan.ts` (`sentenceAt`), `src/sync.ts` (`decode`) and `src/languages.ts` are covered only through the interface tests. Small Node tests with fixtures would make the importer and sync rewrites in this backlog safer.

## Verified notes and corrections

- `spaced` in `cards.ts` starts false, becomes true after long-term recall and is reset by Again; `known()` also applies recall and stability thresholds, matching the README description.
- OCR `recognizePage` checks its per-blob `WeakMap` cache before rasterising; the 160 ms progress delay avoids flashing on cached hits. Only the current Reader mount loses view state, as described above.
- Translation bubble/explanation width assertions exist in `tests/lessons.mjs`; retain them during narrow-layout work. Keep the existing search-feature TOC coverage when changing Contents.
- **Correction:** an earlier note said `paginate(book)` was already cached per book object. On main it is memoized per Reader mount at `Reader.tsx:35`. #28 caches it per book across page turns (`layout` in `src/spread.ts`). An audit measured a median turn of 33 ms and a maximum of 50 ms with 40,000 synthetic sentences on 8,000 pages. If #28 is not merged, cache `paginate` in a `WeakMap` by book: identical pages and recovery behavior, one run per new or updated book, and the route remounts that reset transient reading state stay.
- **Correction:** an earlier note said theme tokens were consolidated under `data-theme` with early `src/theme-init.js`. Those files and that boot path are absent at `4efc1dd` and `6827f3a`; do not treat the claim as verified.
- **Service worker hazard:** a server with a single-page fallback answers a missing asset with `index.html` and a **200**, so `cache.addAll` stores a web page under a model name and every later offline translation aborts inside the engine with `Aborted()`. PR #58 refuses such responses; keep the guard when touching the worker.
- **Correction:** `syncReading`'s own `!syncing()` guard never fires, because the only caller already guards the call. The real cost was the missing change detection, which PR #26 adds.
- **Measured:** page turns stay inside one frame on desktop Chromium even for a 300-chapter book, so the route-keyed reader remount is a state-loss and architecture problem rather than a visible stutter today; #28 caches the pagination.
- **Measured:** `messages()`, `uiLocale()` and `cardText()` cost about 0.2 µs per `localStorage` read, so caching them is a tidiness fix, not a performance one.
- **Measured:** in a book with 4,828 pages a turn takes 1.3 ms, and about 7 ms with a six times slower processor (2026-12-24).
- Because the reader is new for each page, listeners must be attached in `useLayoutEffect`. In `useEffect` they miss events right after a turn.
- iOS has no `.withSecurityScope` bookmark option. `.minimalBookmark` in `FolderFiles.swift` is right for a folder from the document picker.
- iOS `ReaderAssets.swift` refuses file types it does not know. Add new ones there, in `mac/main.cjs` and in `MainActivity.java`.
- The Mac command for importing clicks the first `input[type=file]` in the page. Create other file inputs only when they are used.
- A swipe sets a guard against a following click, but the guard is lost when the page turns. Browsers send no click after a touch swipe, so this has no effect today.
- **Confirmed on `main` (glm review, 2026-12-24):** tapping the speaker beside a translation turned the page. The click handler swapped the icon, the clicked `<svg>` was detached before `tapPage` ran, `closest()` found nothing and the tap counted as blank paper in the right quarter. Fixed in #66.
- **Confirmed:** with reading sync on and three peer files of about 4.2 MB, every page turn read 13 MB in 52 bridge chunks (ten turns: 131 MB), and each foreground repeated it. This is the cost that #20 and #26 remove.
- **Measured on desktop Chromium:** first offline translation of an imported book 426 ms at 1× CPU and 602 ms at 6×, later taps about 80 ms; the model files are about 38 MB (German → English) and 87 MB (German → Chinese). #57 moves that load to the moment the book opens.
- **Measured:** a 15 000-sentence EPUB with 60 illustrations imports in 183 ms, opens in 107 ms and turns a page in 19 ms to the second frame without a long task (10 MB heap). Text-heavy books are not where the reader is slow.
- **Measured:** `fox.png` and `stories.png` were 2.7 MB and 2.8 MB; as WebP at quality 90 they are 357 KB and 366 KB (35 and 37 dB PSNR), which #16 ships.
- **Confirmed:** the packaged Mac app follows dark mode when it is launched by hand. Under the Playwright Electron launcher the page stays light because the launcher emulates `prefers-color-scheme: light`; do not read that as a theme bug.


## Audit evidence and limits

The detailed audit used isolated checkout `4efc1dd`; its baseline `npm run build && npm test` passed. Reader and shelf were rendered at 320, 390, 768 and 1440 px in light and dark without observed horizontal overflow. A real overlapping-dialog accessibility-tree case was inspected, and the 40,000-sentence pagination and 8 MiB base64 measurements are recorded above.

Physical iPhone/iPad and Android behavior, VoiceOver, TalkBack, iCloud eviction, non-seekable SAF providers and a signed Electron app were not verified in the audit. Subsequent PR-specific host tests and unpackaged Electron renders do not remove those limits; consult each PR body for its exact verification.

## Review log 2026-12-28 (mistral-large-4, against `origin/main` `a8a1f75`)

Full read of `src/`, `index.html`, the manifest, `scripts/`, `tests/`, `mac/`, `ios/`, `android/` and the workflow. Baseline `npm run build` and `tests/tap.mjs` passed; the five PRs above were each verified with a build plus their targeted tests (`tests/meta.mjs`, `tests/snackbar.mjs` + `tests/dialogs.mjs`, `tests/hint.mjs` + `tests/reader.mjs` + `tests/lessons.mjs`) and green `web_android` CI.

- The status table above is historical. Verified with `gh pr list --state all` on 2026-12-28: of PRs #12–#67, 42 are merged and 14 are closed without merging (#19, #21, #22, #26, #30, #31, #45, #50, #51, #55, #56, #58, #59, #62). PR state alone says nothing about the underlying work; check the current code before acting on any row. Open PRs at that time: draft #69 plus the 2026-12-28 rows.
- Re-verified as still open in the code: empty/corrupt stored book crashes the reader (B6: `spreads[0]` of an empty array), RTL page turns/progress/bubble pointer not mirrored, Contents renders every chapter at once, settings sheets lack a scroll affordance, FAB/snackbar overlap on the narrow shelf, `nativeScan` `null` ambiguity, `scan.ts` `boxes: []` sentences, `scanTap` per-tap canvas, OCR results lost after a page turn (WeakMap only), Bergamot work not cancelled when its bubble closes (B8), full-size cover decode on the shelf, unstaged settings writes, interface text stored in book data (`numbered()`, `pageFallback`), `mac/ai.cjs` 32 768 vs 65 536 body limit, A3 OCR-mismatch deletion path, sync future-entry silence and unpruned deletions.
- Do not duplicate the open 2026-12-28 PRs of other reviews: #71 (audio double resolve), #72 (typecheck script — duplicate of #77), #73 (bookmark aria-label), #74 (sentence aria-controls), #75 (`docked()` MediaQueryList cache + lazy images in `src/common.tsx`), #78 (Review keydown deps), #69 (repeated-sentence positions test).
- Not reachable from this Mac: physical iPhone/iPad/Android behavior, VoiceOver/TalkBack, iCloud eviction, non-seekable SAF providers, a signed Mac app, real OCR output on scans.

## Review log 2026-12-28 (mistral-5-flash, against `origin/main` `a8a1f75`)

Read all of `src/` (45 files, ~5,900 lines), the full existing ANALYSIS.md, and the test suite structure. Baseline `npm run build` and `npm test` (29 files) passed before any changes.

Five PRs opened, each verified with `npm run build` + targeted tests:

- **#75** `src/common.tsx`: Cache `matchMedia` results for `prefers-reduced-motion` and `max-width: 839px` at module level (was allocating a new MediaQueryList on every call; `docked()` runs on every pointerdown on a sheet header). Add `loading="lazy"` and `decoding="async"` to `Picture` images. All 29 test files pass.
- **#78** `src/Flashcards.tsx`: Fix `Review` keydown handler re-registering on every render (no dependency array). Uses the ref pattern: listener attaches once, always calls the latest handler. All 29 test files pass.
- [#82](https://github.com/L-K-M/SatzTatze/pull/82) at `3adf58c` refreshes highlights after a deck changes while the reader is unmounted. The new `tests/learning-cache.mjs` reproduced the stale result on the first revision and passed on the second, along with cards, reader, decks and cloze.
- **#83** `src/Library.tsx`: Batch three synchronous localStorage reads per `BookTile` per render (600 reads for 200 books) into a single `useMemo` in `Library`, passed down as props. All 29 test files pass.
- **#84** `src/Find.tsx`: Cache the flattened search `lines` array in a `WeakMap` keyed by the `pages` array identity. Since `Reader` remounts on every page turn, opening Find after each turn was rebuilding ~50,000 entries for large books. `tests/reader.mjs` and `tests/contents.mjs` pass; full `npm test` timed out due to serialization with concurrent agents.

Findings not implemented (with reasons):

- **`src/Reader.tsx` event listener deps** (keydown, menuCommand, Cmd+F handlers re-register on every render): Skipped because three concurrent PRs (#73, #74, #81) already touch `src/Reader.tsx`. The ref pattern from #78 applies directly.
- **`src/main.tsx` `recent` useMemo `route` dep**: Attempted, reverted. `route` serves as a proxy for localStorage reading-position changes; removing it breaks the shelf re-sort when returning from the reader (caught by `tests/reader.mjs`). Proper fix requires moving the computation into `Library` or introducing reactive state for reading positions.
- **`src/Answer.tsx` translation effect incomplete deps**: Not attempted. Currently masked by component keying; low immediate risk.

Potential conflicts with other open PRs:
- #75 (`src/common.tsx`) vs #80 (`src/common.tsx` Snackbar): different functions, no overlap expected.
- #83 (`src/Library.tsx`): no other open PR touches this file.
- #84 (`src/Find.tsx`): no other open PR touches this file.
- #82 (`src/Words.tsx`): no other open PR touches this file.
- #78 (`src/Flashcards.tsx`): no other open PR touches this file.

## Review log for 29 December 2026

SWE-2.1 tested reader navigation, scanned text, imports and covers with synthetic books. Its baseline suite reached the time limit during the theme tests. Theme, voices and warm-up passed separately. In [#88](https://github.com/L-K-M/SatzTatze/pull/88), two page turns initially caused three pagination passes in total. The revised test counts one per open book and verifies that switching books refreshes the pages.

GLM 5.4 ran 29 test files on the baseline and 38 on a local combination of its nine PRs. That combination includes a manual conflict resolution for [#89](https://github.com/L-K-M/SatzTatze/pull/89). The result covers those nine changes together. Individual branches received targeted checks. Physical-device behavior, assistive technology, signed Mac builds and cloud folders remain unverified.

GLM’s browser measurements give reference points for future profiling. In phone emulation at 4× CPU slowdown, a 48,000-sentence fixture imported in 1.28 s, opened in 112 ms and turned pages in 91–114 ms to the second frame. Find opened in about 250 ms. In separate probes, [#100](https://github.com/L-K-M/SatzTatze/pull/100) opened 1,200 chapters in about 60 ms and filtered them in 6 ms. At 320 px, [#87](https://github.com/L-K-M/SatzTatze/pull/87) increased the width available for translation from 180 to 278 px. Importing 80 books with 600 × 800 covers took 1.6 s. Scrolling the resulting shelf produced no long task. Chromium OCR took about one second for a 960 × 1200 image on the test Mac.
