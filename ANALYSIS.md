# SatzTatze development backlog

The reader should let a learner follow a story, understand one sentence and immediately return to the next. Preserve the illustrations, generous margins, in-place translation and separate speech control. Keep sentence taps distinct from page gestures. Opening a menu, navigating, searching or following a bookmark must never send a passage to a provider. Use synthetic books and mocked services for tests.

## Reading positions and data integrity

### Reopen a saved scan when recognition changes

`src/Favorites.tsx` links to a page and a numeric line index. In `src/Reader.tsx` the star checks the recognized text, but the initial selection still uses that index. Engines on two devices can split the same image differently.

- Extend `tests/image-pages.mjs` with two recognition replies for one image. Insert a line before a saved sentence, then try a missing line and a repeated sentence.
- Compare the original saved text with the recognized line. If it moved, focus a unique normalized text match on the same page. If uncertain, show the saved excerpt and its translation with an option to locate it on the original image.
- Pass when the wrong sentence cannot be silently translated, overwritten or starred. Preserve the old record and its language pair. Test offline and after folder sync.

### Keep recognized scan text available after leaving the image

Recognition is cached by page picture in `src/ocr.ts`, but `Reader` only keeps the current page's `recognized` state. After turning away and back, “点译/Scan page” has to locate and tap the image again before the recognized text view returns; there is no direct way to revisit a recognized page as text from the dock or contents.

- Remember recognized pages per book session (or use a small bounded cache keyed by book and page) without re-running OCR.
- Offer the text view directly when returning to an already-recognized page, and keep the original-image toggle working.
- Verify with a scanned book, page turns, font changes, language-pair changes and the progress dialog cancel path.

### Preserve positions when improving EPUB extraction

`src/epub.worker.ts` walks ruby pronunciation annotations and fallback parentheses like ordinary text. Japanese prose can contain a word followed by its reading twice over. Changes to extraction or sentence splitting can shift indices for the same EPUB on another device.

- Add fixtures for ruby with and without fallback parentheses, hidden headings, images embedded mid-paragraph and mixed scripts to `tests/epub.mjs`. Snapshot chapter titles, sentences and page boundaries.
- Compare two imports of the same bytes under old and revised rules. Specify a versioned locator using chapter identity, a normalized excerpt and adjacent context. Reuse the saved-scan matching rules where possible. Keep old positional links readable.
- Only then change extraction to retain base text and separate pronunciation. Verify read-aloud, translation context and saved links. Ambiguous matches must preserve the old excerpt and ask the reader to locate it. Never rewrite all existing books at startup.
- Also cover the small heading quirk: a chapter whose only body line repeats its title keeps a duplicate title line (`lines.length > 1` guard in `epub.worker.ts`), and spine raster files can also become `entry.cover`. Snapshot both when changing titles or covers.

### Recover from partially saved settings

`AISettings.submit` writes book notes, provider settings, language preferences and the book override separately. A failed late write can leave a different configuration on disk from the one the reader is using.

- In `tests/languages.mjs`, make each storage write fail in turn, including when changing a custom endpoint. Observe the open reader, a second tab and a reload.
- Stage and validate changes before publishing them. Restore only values this edit wrote if a later step fails. Preserve newer changes from another tab. Retain the draft and identify the failed field or storage operation.
- Verify cancel, retry and reload. An old credential must remain bound to its original endpoint. Raw browser keys must never enter persistent storage, logs or the shared folder.
- While touching the dialog, make provider switching/cancel predictable: switching provider currently clears the endpoint URL immediately, and cancel relies on the parent remounting the sheet rather than restoring a snapshot. Keep the saved configuration intact on cancel and show clearly when a field was only edited in the draft.
- Show the book-language override for any imported entry even if its resolved code is temporarily missing (`AISettings` currently gates the select on `bookLang` being truthy), defaulting to `bookLanguage(entry)`.

### Give a clear behaviour when saving a changed translation

`Answer`'s star calls `toggle(star ?? newRecord)`. If a sentence was saved with an offline translation and smart translation later produces a different answer, the star still points at the old record: tapping it removes the saved sentence instead of updating it, with no indication that the saved copy differs.

- Decide and implement one clear rule: either save/update the displayed translation while keeping one record, or show that the sentence is saved and keep the old answer until the reader explicitly replaces it.
- Make the button label/title reflect update versus unsave, and test offline-to-AI transitions, language-pair switches and undo.

### Make duplicate-import feedback understandable

Book identity is the SHA-256 of the file bytes, so repacked copies of the same title silently become separate books while only byte-identical copies report “already in your library”.

- Consider warning when an import matches an existing title and author (without blocking repacked editions that may contain fixes).
- Keep exact-byte deduplication and the existing per-file error dialog intact.

### Keep explicit sentence routes and progress timestamps covered

- A route naming a sentence (`#read/<id>/<page>/<index>`) is an explicit translation request; keep the regression test in `tests/lessons.mjs` when touching `Reader`'s `tapped` state.
- `progress()` stores `read-at-<id> = 1` for an automatic first-launch page 0 so it cannot replace a paired device's later timestamp. Keep a regression test if the sync merge rules or `progress()` change.

## Reader interface and accessibility

### Give the translation bubble more room on narrow screens

At 390 px, and especially 320 px, the speaker and star targets squeeze the meaning text into awkward wraps (for example “一天早上，他看见了一只黄色 / 的蝴蝶。”). The explanation panel and add-word chip also have to fit below it.

- Try placing the actions at the end of the text flow on narrow widths, or reducing the bubble's inline padding/icon footprint without shrinking the 48 px targets.
- Test 320 px with long German/Chinese sentences, explanations open, the add-word chip, RTL target languages and large font sizes; keep the bubble above the dock.

### Make the first-launch hint match the sample state

On a fresh install the first page opens with sentence index 1 already translated while the hint still says “Tap a sentence for 中文; tap again to hide”. Either suppress the hint when an answer is already open, start with sentence 0, or change the hint to acknowledge the open example.

### Simplify read-aloud cancellation

`audio.ts`'s `say()` cancel path calls `resolve(false)` and then `done(true)`, resolving twice and incrementing the sequence in a confusing way. It works today but is easy to break when touching TTS.

- Use a single settle path, ensure the 70 s timeout and native `speechFinished` events cannot race, and test rapid play/stop/play and page turns on web, Mac and mobile bridges.

### Add a keyboard-shortcuts help sheet

The reader now supports arrows, Space and Page Up/Down for page turns, plus Escape, Cmd+O and Cmd+1–4 on Mac. A small `?`/menu “Keyboard shortcuts” sheet would make these discoverable and give the app a more native feel. List the shortcuts in the active interface language and return focus to the opening control.

## Performance

### Measure the cost of a family folder during reading

`src/FolderControl.tsx` schedules checks 1.2 seconds after reading changes. `src/sync.ts` walks the lesson store and encodes snapshots up to 8 MiB. A refresh also loads the shelf and covers again.

- Extend the simulated folder in `tests/sync.mjs` to 500 synthetic books and several near-limit snapshots. Compare 30 page turns with sync off, sync on and one peer writing changes. Measure long tasks, turn latency, bytes read, writes and cover reloads on a phone.
- If repeated decoding dominates, cache validated peer data by folder identity and reliable file metadata. Bypass the cache for missing or zero stamps and manual checks. Invalidate it on relinking or a change to the set of allowed books.
- Also avoid reading the EPUB list or refreshing the shelf on a check triggered only by local progress changes: `check('auto')` currently lists files and re-scans metadata even when the only work is writing this device's snapshot. Consider skipping unchanged `pages`/`last` writes in `Reader` (`write('pages-'+id, ...)` and `write('last', ...)` run on every turn even when identical), and coalescing progress-triggered checks more aggressively.
- Compare before and after on the same fixture. Test deletion, undo, foregrounding and a peer update during a check. Require identical merged records and no extra writes when idle.

### Keep the Contents list responsive for many-chapter books

The Contents sheet maps over every chapter and renders all buttons at once; a 1200-chapter book creates 1200 buttons. In-book search now covers finding a passage, but the contents list still needs filtering or windowing for large books.

- Add a filter field to the Contents sheet (title in the book language and translation) or virtualise the list.
- Keep keyboard focus, current-chapter highlighting, the jump-to-page form and the TOC scroll position usable on 320 px and with 1200 entries.

### Load inline illustrations lazily

`Picture` already revokes blob URLs on unmount. Consider `loading="lazy"` and `decoding="async"` for larger page collections so covers in a long shelf or illustrations far down a page do not decode eagerly.

## Appearance and shelf polish

### Add a shelf-level appearance shortcut

Reading settings now offers Auto, Light, Sepia and Dark appearances, but the control is only reachable inside a book. A small, quiet appearance toggle in the shelf header (or in the Translation settings sheet) would make themes discoverable without opening a reader. Reuse `src/theme.ts` and keep the current appearance state in sync across tabs.

### Show language tags on imported books

Each tile shows title/author; a small language chip (e.g., DE/FR) on imported tiles would help families with books in several languages, and could complement a future sort/filter.

### Keep the import FAB and snackbars from covering shelf items

The fixed import FAB and long snackbars can overlap the last grid row at some scroll positions on narrow screens, and a toast can overlap the FAB on 320 px. Check the measured offset variables and stack or lift them cleanly; keep touch targets clear.

### Give long settings sheets a scroll affordance

On 320×720 the AI switch row sits at the bottom edge of the scrolling settings body and the privacy paragraph is clipped mid-sentence. A subtle fade/sentinel at the end of the panel body would make it obvious there is more content while preserving keyboard scrolling.

## Learning

### Revisit a word in an earlier scene

Prototype a small paw action on a flashcard that reveals the word in a second sentence from the learner’s own reading. In `src/AddWord.tsx` and `src/cards.ts`, plan an optional source location for new cards. Old cards must remain usable.

- Start with a local prototype in `src/Flashcards.tsx` using a known story and a recorded page. Only offer the action for a distinct, earlier example in the same book and language. Exclude later chapters, missing books and ambiguous locations.
- Try the clue before and after revealing the meaning with a learner. Check that opening it has no effect on due dates, grades, paws, progress or sync. Give the icon a localized accessible name and preserve keyboard focus.

### Test how learners retrieve saved passages

Seed `src/Favorites.tsx` with 100 bookmarks and translated excerpts from several books. Compare finding a word in either language with narrowing the list by book. Include two titles with the same opening words, Arabic text and a phrase remembered only in translation.

Keep the active pair and bookmark rules intact. Test zero results, clear, removal and undo, then open an excerpt and come back. Restore the filter, list position and focus. Compare task completion on a 320 px phone and a Mac before choosing which controls to keep.

### Add a card directly from the Cards screen

Cards can only be created from a selected reading sentence. A manual “Add card” action on `Flashcards` (word, meaning, optional example and source title) would let learners collect words from conversation or another book, reusing the existing validation, duplicate checks and `saveCard` transaction.

- Reuse `WordPicker`/`word-form` patterns and `keyFor` normalisation; hide or adapt offline/smart suggestion buttons when there is no source sentence.
- Keep deck isolation by language pair, due-date rules, undo notifications and keyboard focus on the new row.

### Search, filter and sort the word list

Large decks become long unscannable lists. Add a search field for word/meaning and optionally filter by New / Learning / Known with sort choices (due date, alphabetical, recently added).

- Preserve the current status calculation (`known()`), due-time updates and edit/delete flows.
- Keep the compact mobile row layout at 320 px and make the controls reachable by keyboard.

### Add pronunciation controls in the word picker and word list

Cards review has a speaker button, but the Add-word sheet and the word list do not. Add a small speaker action that speaks the word in the learning language, reusing `say()` and deck language settings without starting playback when the sheet closes.

### Support continuous read-aloud

“Read aloud” reads only the current page and then stops. For language learners, continuing to the next page until the page stops the reader or reaches the end would be valuable.

- Keep a module/persisted “read along” flag across the Reader remount that currently happens on page change; stop on dialogs, route changes, scan pages, end of book and manual stop.
- Make the stop control clear and test with synthetic audio on web, native speech bridges, offline mode and rapid page turns.

### Offer a quiet reading statistics / streak view

A small private “today / this week” strip (pages read, listening time, cards reviewed, books finished) could live on the shelf or Cards screen. Keep counters local (not synced), track only meaningful events and honour reduced motion. Avoid competitive pressure or public scores.

### Add card backup and sentence/card sharing

Cards and progress stay local; folder sync deliberately excludes cards. An export/import (JSON or CSV) for cards would protect device migrations. Separately, a copy-to-clipboard action on saved sentences and cards would help note-taking apps; use the existing async clipboard with a fallback and a snackbar confirmation.

### Show sync status and last-check time on the folder chip

The linked-folder chip shows only the folder name. A subtle status indicator or last-sync time could reassure users that sync ran; keep details in the existing folder dialog and avoid noisy notifications on every check.

## Mac interaction

### Put frequent reading commands in the Mac menu

Use `mac/main.cjs`, `mac/preload.cjs` and the reader’s existing handlers. Prototype Command-comma for settings, a bookmark toggle that reflects the current page and a read/stop command that follows playback. Keep both menu languages in sync with the interface.

Extend `tests/mac.mjs` to switch books and languages and invoke commands while a text field, an OCR sheet and a confirmation are active. Preserve standard editing shortcuts. Verify menu enablement, inactive windows, VoiceOver names and focus return. Avoid adding another permanent toolbar above the story.

- Note the current preload behaviour: `readerCommand` ignores Cmd+O and Cmd+1–4 whenever any `<dialog open>` exists. Define intent for the OCR progress sheet and confirmation alerts (safer to ignore) versus non-modal answer bubbles and text fields (Cmd+O should remain available if that is the chosen design), then test each.

## Language and copy

### Check page counts and long labels across languages

An English one-page import displays “1 / 1 pages” on the shelf. The Contents count in `src/i18n.ts` also always uses the plural. Test one, two and six-digit totals in English and Simplified Chinese, including a 320 px viewport and enlarged text. Check `pageOf`, `ofPages`, the visible page indicator and its accessible name together. Use “1 of 1” or “1 page” in English where appropriate. Confirm that neither page control crowds out a turn button and that a long title remains distinguishable from other editions.

### Document bundled OCR coverage clearly

`languages.ts` carries `ocr` codes for many languages, with `ocrBundled` derived from `src/ocr-models.json` (10 bundled models: German, English, Simplified Chinese, French, Spanish, Italian, Portuguese, Dutch, Russian, Japanese). The UI already reports unavailable models; keep the README list, `src/ocr-models.json`, `public/ocr/*.traineddata` and Android Tesseract packs in sync when adding a language, and test the unavailable-language message.

## Novel touches

- **Fox word of the day**: a dismissible shelf card (offline from local cards/saved words) with one saved word or phrase to revisit.
- **Completion stamp**: a tiny accessible fox-paw or star marker on chapter/book finish, respecting reduced motion and consistent with the cards trail.
- **Cover decoration**: imported books without covers already get a deterministic tone and title; add a subtle language ribbon or pattern while keeping titles legible in light, sepia and dark.
- **Long-press word lookup**: long-press/right-click a word in a sentence to open the Add-word sheet with that word preselected, without first opening the sentence translation.
- **Speech speed**: offer a quiet speed choice for read-aloud on each platform (web SpeechSynthesis `rate`, Mac `say -r`, native bridges), remembering the choice per app.

## Verified notes (no action needed)

- `spaced` in `cards.ts` starts false, becomes true after a long-term recall and is reset by Again; `known()` also requires recall and stability thresholds, matching the README description.
- OCR `recognizePage` checks its per-blob WeakMap cache before rasterising the page; the 160 ms progress delay avoids flashing on cached hits. Only the current Reader mount loses the view state (see the recognized-scan entry above).
- The search-feature TOC note and page-turn performance: `paginate(book)` is cached per book object and the reader remounts per route for turn animation; no further pagination work is needed unless profiling shows remount cost.
- Theme tokens were consolidated under `data-theme` with an early `src/theme-init.js` entry; keep the inline-style CSP in mind if adding any new boot script.
- Translation bubble / explanation width assertions exist in `tests/lessons.mjs`; keep them when adjusting the narrow bubble layout.
