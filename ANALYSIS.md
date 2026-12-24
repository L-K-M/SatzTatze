# SatzTatze development backlog

The reader should let a learner follow a story, understand one sentence and immediately return to the next. Preserve the illustrations, generous margins, in-place translation and separate speech control. Keep sentence taps distinct from page gestures. Opening a menu, navigating, searching or following a bookmark must never send a passage to a provider. Use synthetic books and mocked services for tests.

## Reading positions and data integrity

### Reopen a saved scan when recognition changes

`src/Favorites.tsx` links to a page and a numeric line index. In `src/Reader.tsx` the star checks the recognized text, but the initial selection still uses that index. Engines on two devices can split the same image differently.

- Extend `tests/image-pages.mjs` with two recognition replies for one image. Insert a line before a saved sentence, then try a missing line and a repeated sentence.
- Compare the original saved text with the recognized line. If it moved, focus a unique normalized text match on the same page. If uncertain, show the saved excerpt and its translation with an option to locate it on the original image.
- Pass when the wrong sentence cannot be silently translated, overwritten or starred. Preserve the old record and its language pair. Test offline and after folder sync.

### Preserve positions when improving EPUB extraction

`src/epub.worker.ts` walks ruby pronunciation annotations and fallback parentheses like ordinary text. Japanese prose can contain a word followed by its reading twice over. Changes to extraction or sentence splitting can shift indices for the same EPUB on another device.

- Add fixtures for ruby with and without fallback parentheses, hidden headings, images embedded mid-paragraph and mixed scripts to `tests/epub.mjs`. Snapshot chapter titles, sentences and page boundaries.
- Compare two imports of the same bytes under old and revised rules. Specify a versioned locator using chapter identity, a normalized excerpt and adjacent context. Reuse the saved-scan matching rules where possible. Keep old positional links readable.
- Only then change extraction to retain base text and separate pronunciation. Verify read-aloud, translation context and saved links. Ambiguous matches must preserve the old excerpt and ask the reader to locate it. Never rewrite all existing books at startup.

### Recover from partially saved settings

`AISettings.submit` writes book notes, provider settings, language preferences and the book override separately. A failed late write can leave a different configuration on disk from the one the reader is using.

- In `tests/languages.mjs`, make each storage write fail in turn, including when changing a custom endpoint. Observe the open reader, a second tab and a reload.
- Stage and validate changes before publishing them. Restore only values this edit wrote if a later step fails. Preserve newer changes from another tab. Retain the draft and identify the failed field or storage operation.
- Verify cancel, retry and reload. An old credential must remain bound to its original endpoint. Raw browser keys must never enter persistent storage, logs or the shared folder.

## Performance

### Measure the cost of a family folder during reading

`src/FolderControl.tsx` schedules checks 1.2 seconds after reading changes. `src/sync.ts` walks the lesson store and encodes snapshots up to 8 MiB. A refresh also loads the shelf and covers again.

- Extend the simulated folder in `tests/sync.mjs` to 500 synthetic books and several near-limit snapshots. Compare 30 page turns with sync off, sync on and one peer writing changes. Measure long tasks, turn latency, bytes read, writes and cover reloads on a phone.
- If repeated decoding dominates, cache validated peer data by folder identity and reliable file metadata. Bypass the cache for missing or zero stamps and manual checks. Invalidate it on relinking or a change to the set of allowed books.
- Compare before and after on the same fixture. Test deletion, undo, foregrounding and a peer update during a check. Require identical merged records and no extra writes when idle.

## Learning and Mac interaction

### Revisit a word in an earlier scene

Prototype a small paw action on a flashcard that reveals the word in a second sentence from the learner’s own reading. In `src/AddWord.tsx` and `src/cards.ts`, plan an optional source location for new cards. Old cards must remain usable.

- Start with a local prototype in `src/Flashcards.tsx` using a known story and a recorded page. Only offer the action for a distinct, earlier example in the same book and language. Exclude later chapters, missing books and ambiguous locations.
- Try the clue before and after revealing the meaning with a learner. Check that opening it has no effect on due dates, grades, paws, progress or sync. Give the icon a localized accessible name and preserve keyboard focus.

### Test how learners retrieve saved passages

Seed `src/Favorites.tsx` with 100 bookmarks and translated excerpts from several books. Compare finding a word in either language with narrowing the list by book. Include two titles with the same opening words, Arabic text and a phrase remembered only in translation.

Keep the active pair and bookmark rules intact. Test zero results, clear, removal and undo, then open an excerpt and come back. Restore the filter, list position and focus. Compare task completion on a 320 px phone and a Mac before choosing which controls to keep.

### Put frequent reading commands in the Mac menu

Use `mac/main.cjs`, `mac/preload.cjs` and the reader’s existing handlers. Prototype Command-comma for settings, a bookmark toggle that reflects the current page and a read/stop command that follows playback. Keep both menu languages in sync with the interface.

Extend `tests/mac.mjs` to switch books and languages and invoke commands while a text field, an OCR sheet and a confirmation are active. Preserve standard editing shortcuts. Verify menu enablement, inactive windows, VoiceOver names and focus return. Avoid adding another permanent toolbar above the story.

### Check page counts and long labels across languages

An English one-page import displays “1 / 1 pages” on the shelf. The Contents count in `src/i18n.ts` also always uses the plural. Test one, two and six-digit totals in English and Simplified Chinese, including a 320 px viewport and enlarged text. Check `pageOf`, `ofPages`, the visible page indicator and its accessible name together. Use “1 of 1” or “1 page” in English where appropriate. Confirm that neither page control crowds out a turn button and that a long title remains distinguishable from other editions.
