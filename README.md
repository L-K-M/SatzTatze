# SatzTatze 爪爪读外语

打开书，点一句外语，就能看到母语。再点一次，译文就会收起来。默认是德语原文配简体中文，可在 **翻译设置 → 语言** 里改用任意已支持的语言组合。

- **导入 EPUB** 可以一次选多本书。也可以把文件拖到电脑窗口里。
- 在扫描页上，直接点图片里的句子。第一次会弹出文字识别进度，点 **取消** 可以停止。识别后，句子会标成黄色，同时显示译文。再点一次收起译文。也可以点右下角的 **点译** 看整页文字，点 **原图** 回到图片。手写字和插图附近的文字可能认错。内置的文字识别模型支持德语、英语、简体中文、法语、西班牙语、意大利语、葡萄牙语、荷兰语、俄语和日语。
- 在 **书架** 上按书名或作者查找。第一次来，可以先读《小狐狸》。
- 在 iPhone 或 iPad 上，也可以在“文件”或“邮件”中分享 EPUB，选择 **SatzTatze**，点 **完成**，再打开应用。
- 要自动导入新书，点 **书架 → 连接图书文件夹 → 选择文件夹**，选一个 iCloud 云盘文件夹。把 EPUB 直接放在这个文件夹里。打开应用或回到应用时，书架会自动更新。
- 点译文旁的喇叭听学习语言的发音，使用设备已安装的对应语音。点星星收藏句子，点 **菜单 → 添加书签** 记下这一页。两者都可以在 **收藏** 里找到。
- 点译文下方的 **复制** 按钮可以复制这句原文和译文。
- 点句子下方的 **添加单词**，选词或输入短语，确认词义后点 **保存学习卡**。点 **菜单 → 学习卡** 练习。先回想词义，再看答案，按实际情况选择难度。每练习一张到期卡获得一个爪印，五个升一级。
- 学习卡、例句和练习记录只保存在本机，不会随阅读数据同步。删除书籍后仍可复习。点学习卡列表中的词可以修改词义或删除卡片。
- 左右滑动或点底部的箭头翻页。用键盘时，按左右方向键或空格键翻页，按上下方向键逐句看译文。点页码选章节，或跳到某一页。点小狐狸旁的 **菜单 → 阅读设置** 改字号、字体或外观（自动、浅色、暖纸、深色）。点 **朗读** 从这一页听下去，**阅读设置** 里可以改朗读速度。
- 默认只在本机保存阅读数据。在多台设备上选择同一个文件夹，开启 **同步阅读数据**，即可同步进度、书签、收藏和缓存的译文与讲解。能打开文件夹的人也能看到这些内容。
- 在 **菜单 → 翻译设置 → 语言** 里选择 **母语**、**默认学习语言** 和 **界面语言**。译文和讲解使用母语；导入的 EPUB 会尝试从书籍信息识别语言，打开的书可以在同一处更正 **本书语言**。界面提供简体中文和 English。
- 默认使用离线翻译，目前内置德语→英语、英语→简体中文和德语→简体中文。家长可开启 **智能翻译与讲解**，选择服务商并填写 API 密钥，即可用于其他语言组合。点 **加载模型**，从列表中选择模型，也可以手动输入模型名称。点 **测试连接** 后再 **保存**。
- 开启后，点句子看译文，点 **讲解** 学词语和语法。打开一本书后，可以在翻译设置里填写这本书的人物译名和故事备注。请勿填写个人信息。
- 智能翻译和讲解会把选中的句子、前后各两句、书名、作者、章节和备注发给所选服务。服务可能收费。关闭功能并保存即可删除密钥。机器翻译和讲解都可能出错。四个内置小故事只提供德语原文和简体中文译文，只在对应语言组合下显示。

![Reading a German story with one Chinese translation open](docs/reader.png)

## Reading and privacy

Select one or more DRM-free EPUB files with **导入 EPUB**. You can turn scanned pages and pinch to zoom. The Mac app also supports drag and drop and Command-O. Swipe left or right, tap the arrows at the bottom of the page, or use the left and right arrow keys to turn pages. Space and Page Down scroll a long page, then turn it. The up and down arrow keys move through the sentences and show each translation. Escape hides it. Tap the page number to jump to a page or chapter. **Find in book** in the menu, or Command-F or Control-F, searches the whole text and ignores accents. After a jump, a button leads back to the page you came from. **Menu → Reading settings** changes the text size, the font and the appearance (Auto, Light, Sepia or Dark). Tap the fox or the blank middle of the page for the bookshelf, favorites, bookmarks and settings. Tapping empty space at either edge turns the page. On Android, swipe in from a screen edge to reveal the system bars. The back gesture closes an open sheet before it leaves the reader. The copy button below a translation copies the sentence and its translation. Tap a sentence for its translation in your native language. Four original illustrated stories include sentence-aligned Simplified Chinese translations of German text so a child can try the reader before importing a book; they are shown only for German → Simplified Chinese.

By default, translation runs locally with [Bergamot](https://github.com/browsermt/bergamot-translator) and [Mozilla translation models](https://github.com/mozilla/translations). The bundled offline routes are German → English, English → Simplified Chinese and German → Simplified Chinese (via English). Names, idioms and pronouns can change in either step. A machine translation is marked 机器翻译. Opening an imported book loads the offline models for its language pair in the background, so the first tap does not wait for them. Other language pairs use the optional online service and say clearly when offline translation is unavailable. The voice controls use an installed voice for the book's language; audio is independent of translation.

On a scanned page, tap a sentence directly in the picture. The first tap starts text recognition for that page. The progress dialog closes automatically when recognition finishes. Tap **取消** to stop it. The sentence is highlighted in yellow and the translation appears alongside the recognized text. Tap the sentence again to close it, or tap another sentence to translate it. The speaker plays the book's language. To read the whole page as text, tap **点译** at the bottom right. Tap **原图** to return to the picture. The bookmark control is in the fox menu. Handwriting, ruled lines and illustrations can cause recognition errors.

Recognition runs locally using the bundled model for the book's language: German, English, Simplified Chinese, French, Spanish, Italian, Portuguese, Dutch, Russian or Japanese. Other languages show a clear message that their OCR model is not bundled yet. Android uses native Tesseract. Other platforms and the Android fallback use WebAssembly with SIMD acceleration where available. The page image stays on the device. While the book is open, tapping another sentence on a recognized page reuses the text and word positions in memory. If you enable the optional online translation service, tapping a sentence uses the same text and context settings as other books. Saved sentences and translations follow the usual storage and sync settings.

The app stores a reading copy in IndexedDB. It saves the current page per book, display preferences and last book in local storage. Each app, device, user profile and web origin has its own data by default. Keep the original EPUBs. Clearing app or site storage removes local reading copies and saved sentences. Removing an imported book deletes its local reading data and leaves the original file intact.

![Library with four built-in stories](docs/library.png)

## Adding books and reading across devices

**On Android**, open an EPUB in GoodDrive or a file manager and choose **SatzTatze**. The reader imports a local copy and opens it. Opening the same file again resumes your saved page. You don’t need to link a folder.

**For a single book on iPhone or iPad**, share an EPUB from Files or Mail, choose **SatzTatze**, tap **完成** and open the app to finish importing. When iOS offers **Open in SatzTatze**, including for an AirDrop transfer, you can open the EPUB directly. These imports are local copies.

**For a family library**, create a folder such as `SatzTatze` in iCloud Drive and put the EPUBs directly inside it. On each iPhone, iPad or Mac, go to **书架 → 连接图书文件夹 → 选择文件夹** and select that folder. Android and browsers with a directory picker can also link folders. To include them in the same library, use a storage provider that makes the same folder accessible on all devices.

SatzTatze checks for new books when you open or return to the app and about every 45 seconds while it's active. Use **同步文件夹 → 立即检查** for a manual scan. Cloud files may take time to arrive. Subfolders are skipped. The app never moves, deletes or uploads EPUBs. If you remove a reading copy, use **导入 EPUB** to restore it. To make a manually imported book available everywhere, put the original in the linked folder.

**Reading sync is optional.** Turn on **同步阅读数据** on each device to share progress, page bookmarks, starred sentences and cached translations and explanations for the folder's books and the built-in stories. Choose **菜单 → 添加书签** to bookmark a page. The star beside a translation saves a sentence. Both appear under **收藏**. If another device has a newer position while you're reading, tap the prompt to continue there.

Choose a trusted folder. Each device writes a readable `satztatze-<device-id>.json` file. Anyone with folder access can read saved text and answers. API keys, provider settings and the notes field stay out of these files. Progress and bookmarks take priority over older cached answers within the 8 MiB limit per file. A paired device can reuse new answers without a key. **断开连接** stops folder access and keeps imported copies and existing files.

[See the folder settings on a phone](docs/folder-sync.png)

## Languages and interface

Open **翻译设置 → 语言** to choose:

- **Native language** — the language for translations and explanations, and the default interface language when **Interface language** is set to automatic.
- **Default learning language** — used for newly imported books that do not declare a language in their EPUB metadata.
- **Interface language** — 简体中文, English or automatic (Simplified Chinese for Chinese native languages, English otherwise).
- **Language of this book** — shown while reading. The importer reads `dc:language` from the EPUB and stores it with the book; override it here if the metadata is missing or wrong.

Translations, explanations, AI cache entries and synced saved sentences are scoped to the target → native language pair. Changing the pair does not reuse answers from another pair. Each book keeps its own language, so a German book can still be translated to your native language while the default learning language is set to English. Scanned-page OCR follows the book's language, sentence segmentation uses that language's rules, and text direction is set for right-to-left target languages such as Arabic, Hebrew and Persian. A line break between two Chinese or Japanese characters in the book file is formatting and does not become a space. The bundled fonts cover Latin including Vietnamese, Cyrillic and, in the reading font, Greek. Other scripts use installed system fonts.

Saved sentences appear for the current language pair of each book. Switch back to a previous pair to see its sentences again. Page bookmarks stay with the book across language changes.

Built-in illustrated stories are German text with prewritten Simplified Chinese translations and appear only when the pair is German → Simplified Chinese. The interface is available in Simplified Chinese and English. Additional languages can be added in `src/languages.ts` and `src/i18n.ts`.

## Flashcards

[Word list](docs/cards.png) · [Practice round](docs/card-review.png)

Tap a sentence, then **Add word**. Pick a word or enter a phrase. Check the suggested meaning or write your own and tap **Save card**. This works on recognised text in scans too. Offline translation uses the bundled models where available. Only the separate **Smart translation** button in this sheet sends the word and its example sentence to your configured service. The usual sentence translation settings still apply when you tap the original sentence.

Open **Cards** from the reader menu, the navigation bar or with ⌘4 on Mac. Pick a language pair if you have several decks. Each round takes up to five due cards, prioritising previously studied words. Try to recall the meaning, then tap the card or press Space. Rate your recall with **Forgot**, **Hard**, **Good** or **Easy** (keys 1–4). Use **Forgot** if you could not recall it. The time under each answer previews the next wait. Escape ends a round and keeps completed reviews. After the last due card, **Free practice** lets you rehearse without changing the schedule.

**Cloze cards** (the button beside the sound switch) show the example sentence with its word missing and ask for the word itself, so a card can be practised in both directions. Both directions share one review schedule. The pronunciation control appears with the answer, and a card whose sentence does not contain the word keeps its normal form.

While you read, dots mark the words on your cards that you are still learning, wherever they appear again in exactly this form. They disappear once a word counts as **Known**.

Each scheduled answer earns one paw print, regardless of difficulty. Five prints advance the fox to the next level. The music button toggles sound effects separately from pronunciation. Motion follows the system setting. Tap a word in the list to edit its meaning or delete it. The badge on **Cards** counts the due cards of every deck, and the reader's menu opens the deck for the book's language pair. A deck leaves the pair list when its last card is deleted. A card keeps its word, meaning, book title, example and progress on this device even if you remove the book. The shared reading folder excludes flashcards. Clearing the app or site data deletes them. In the Mac app and in browsers, **Save backup** below the word list writes all decks with their review dates to a file, and **Restore backup** adds them again. A card that was reviewed later on this device stays as it is. **Export for Anki** writes the words of the open deck as a text file for Anki, without review dates. **Import word list** adds new cards to the open deck from pasted text: a word and its meaning per line, separated by a tab, semicolon or comma, and optionally an example sentence and a book title. In the Mac app and in browsers it also reads CSV files and lists exported from Anki. Words that already have a card stay as they are.

### Why these intervals?

[Repeated retrieval of foreign vocabulary](https://pubmed.ncbi.nlm.nih.gov/18276894/) improves delayed recall. [Kim and Webb’s meta-analysis of second-language practice](https://onlinelibrary.wiley.com/doi/10.1111/lang.12479) supports spacing practice over time. It found no clear advantage for expanding over equal gaps. [The best gap depends on how long you want to remember](https://pubmed.ncbi.nlm.nih.gov/19076480/).

SatzTatze uses [ts-fsrs](https://github.com/open-spaced-repetition/ts-fsrs) with FSRS-6 baseline parameters. Each rating updates the word’s difficulty and memory stability. The [90% target](https://docs.ankiweb.net/manual/deck-options) is a scheduling default, not a measured score. The two learning steps (2 and 10 minutes) and the 10-minute relearning step are product choices. For example, reviewing on time and consistently choosing **Good** gives gaps of 10 minutes, 2 days and 11 days. Choosing **Forgot** during a long-term review brings the card back in 10 minutes. The app uses the actual time of each review.

**Known** is a working estimate. A card must be in review, with successful recall after a gap of at least 24 hours since entering review, stability of at least seven days and estimated recall of at least 80%. Forgetting it resets that status. The app does not fit separate model parameters to an individual.

## Optional contextual translation

[See a sample translation and explanation on a phone](docs/explanation.png). The example uses a simulated response to show how the surrounding sentences clarify the meaning of *Bank*.

Open **翻译设置** from the bookshelf or the reader’s **菜单**, and enable **智能翻译与讲解**. Select a provider and enter its API key, or leave a saved key in place. Tap **加载模型** to fetch the provider’s list. Search longer lists by model ID, tap a model, then choose **测试连接** and **保存**. The refresh button reloads the list. You can always type the model ID yourself.

[See the model picker](docs/models.png). Loading the list sends a GET request to the provider with no book text, notes or translation prompt. Changing the provider, address or key clears the list. The app filters out models it can identify as unavailable or unsuited to chat. A listed model may still be incompatible with the translation request or require additional permissions. The connection test sends a sample sentence in the default learning language (about a sleeping dog) and may incur a charge. Set spending limits with the provider.

| Provider | Initial model | API |
| --- | --- | --- |
| OpenAI | `gpt-4.1-mini` | [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) |
| Anthropic | `claude-haiku-4-5-20251001` | [Messages](https://platform.claude.com/docs/en/api/messages/create) |
| Mistral | `mistral-small-latest` | [Chat Completions](https://docs.mistral.ai/api/endpoint/chat) |
| Proton Lumo | `lumo-lite` | [Lumo API](https://developer.proton.me/lumo-api/reference/chat-completions) |
| Venice | `qwen3-235b-a22b-instruct-2507` | [Chat Completions](https://docs.venice.ai/api-reference/endpoint/chat/completions) |
| Custom | Enter a model ID | OpenAI-compatible Chat Completions, optional bearer key |

For a custom server, enter the full HTTPS endpoint or a base ending in `/v1`. A bare host uses `/v1/chat/completions`. Mac and web also allow HTTP on `localhost` and `127.0.0.1`, for example `http://127.0.0.1:11434/v1`. Model discovery expects a sibling `/models` endpoint, such as `/v1/models`, that returns an OpenAI-compatible `data` array with model IDs. For other endpoints, enter the model manually. Use a trusted server. Redirects, URL credentials, query strings and fragments in the configured address are blocked.

- **Translation** asks for a translation from the book's language into the selected native language. Tapping **讲解** separately requests a short explanation of one expression or grammar point in the native language. Built-in translations stay intact and those stories support explanations too.
- **Context** includes the sentence, up to two sentences on each side in the same chapter, title, author, chapter heading and any notes entered for that book. Open settings while reading to add names and story notes under **本书的人物和故事备注**. No automatic whole-book preparation runs. The provider receives the excerpts and may retain them under its policies. Only send text you are comfortable sharing.
- **Fallback** starts local translation on failure or after three seconds when an offline model is available. A later reply can be reused on the next tap without replacing the displayed answer. For other pairs the reader waits for the provider and offers a retry on failure. An unavailable explanation leaves the translation in place. Generated answers can be wrong.
- **Storage** keeps translations and explanations in local IndexedDB, separated by book, provider, endpoint, model, task, language pair and context. **管理本机缓存** clears this cache and keeps starred sentences. Deleting an imported book removes its cache, notes and starred sentences.
- **Credentials** are encrypted on native apps using the device's Keychain or Android Keystore. Saved keys are bound to the endpoint. Turn the feature off and save to remove the key. On the web, a key stays only in page memory and must be re-entered after reload. Cached entries remain available offline while the feature is enabled. Web requests need a secure page and a provider that permits cross-origin requests. The native apps use their own network bridges.

## Format and limits

The book importer runs in a worker. It uses the EPUB container, package metadata, manifest and linear spine. The app repaginates EPUB text with up to five sentences per page. A tablet or computer window shows as many of these pages at once as fit without scrolling. Text recognized from a scan stays on its original page and scrolls vertically. Standalone local raster images, including scans referenced by SVG image elements, get their own pages in reading order. A book that previously opened as a single page can recover additional pictures from its local reading copy in the order they were stored. Page numbers belong to this edition. The app does not reproduce publisher CSS, tables, embedded fonts, scripted content, complex fixed layouts or every illustration. DRM and remote catalogs are outside this build.

Each file can be up to 64 MiB compressed and 128 MiB expanded. Individual entries are limited to 24 MiB, markup to 6 MiB per file, and raster pictures to 10 MiB. Imports are sequential. An invalid file is reported separately. Reimporting identical bytes leaves progress intact.

## Development

Use Node 24 and npm. The first build needs curl and network access for pinned model files. Dependencies are locked in package-lock.json. The model fetch script checks the SHA-256 digests in scripts/models.json. Downloaded binaries stay in ignored public/models and public/engine folders; OCR language data is copied from the pinned `@tesseract.js-data` packages into ignored public/ocr. Licenses and notices are in public/notices.

```sh
npm ci
npm run build
npm run preview
```

Run the build before the first development session to populate the translation engine. Use npm run dev after that. Serve dist as a static site over HTTPS or on localhost. The production service worker caches the app shell as soon as it installs and then fetches the roughly 125 MB of translation and OCR data in the background while the app is open, three files at a time. If a file fails, it tries again after 30 seconds, then at growing intervals, and when the network returns. Until that is done the `<html>` element carries `data-offline="partial"`; `data-offline="ready"` means the whole app works offline. An update copies the large files that did not change from the installed version and downloads the others before it takes over, so a failed download leaves the installed version working offline. The packaged iOS, Android and Mac apps include all translation assets.

### iPhone and iPad

The iOS app runs on iOS 18.4 or later. It uses a persistent WebKit library, a multi-book Files picker and the system speech synthesizer in the book's language. It serves the reader, translation models and recognition data from the app bundle. The Share extension passes EPUB copies to the reader through a private App Group inbox. The app remembers access to a separately selected folder using a security-scoped bookmark.

On a Mac with Xcode and XcodeGen, run `npm run build` first. Set `DEVICE` to the paired iPhone UDID shown by `xcrun devicectl list devices` to target it specifically. Set `DERIVED_DATA` to an absolute directory to store build products outside `artifacts/DerivedData`.

```sh
ios/build.sh
```

The script regenerates the Xcode project from `ios/project.yml`. It unsets `XCODE_XCCONFIG_FILE` for the build process and uses automatic signing with Goodvantage team `RY935S6RFA`. It verifies the signature, team and shared group `group.ch.lkmc.satztatze` for the app `ch.lkmc.satztatze` and extension `ch.lkmc.satztatze.share` before printing the signed app path. It does not install the app or modify global signing settings.

### Android

Build the web assets first. Use JDK 21, Android SDK 37 and a current Android System WebView. Gradle fetches [Tesseract4Android](https://github.com/adaptech-cz/Tesseract4Android) from JitPack on the first build. OCR language packs are listed in `src/ocr-models.json`; add the matching `@tesseract.js-data/<language>` dependency and the pack to that list to bundle another recognition language. The WebView loads bundled resources only. The app uses the system document picker and requests Internet permission for the optional HTTPS translation bridge.

```sh
cd android
./gradlew :app:assembleDebug :app:lintDebug
```

The development APK is android/app/build/outputs/apk/debug/app-debug.apk. Keep the same signing key for updates.

With the APK installed, set `ANDROID_SERIAL` to the test device and run `sh tests/android-open.sh` with `adb` on your path. This checks Android’s app chooser matching without opening a book.

### Apple silicon Mac

The Mac build uses Electron. Set SIGN_IDENTITY to the SHA-1 of a valid Apple Development identity and BUILD_TMP to a writable scratch directory. Run npm run mac after npm run build. The signed app is written under artifacts/SatzTatze-darwin-arm64. This is a local development build.

The Mac app reads aloud with an Enhanced or Premium voice for the book's language when one is installed in System Settings. **Show due cards on the Dock icon**, below the word list in **Cards**, is off until you switch it on.

The Mac app remembers its window, opens EPUBs from Finder with **Open With → SatzTatze** or a drop on its Dock icon, and has menu commands for pages, contents, bookmarks and settings.

### Tests

Install Playwright Chromium with npx playwright install chromium or point CHROME at an existing headless Chromium executable. Run npm test after the production build. The test suite generates EPUBs in memory, checks imports, local scan recognition, translation, saved sentences, progress and removal, then opens the app offline in a fresh tab and translates a new sentence. The provider, model picker and lesson tests intercept API calls with synthetic responses. They cover catalog pagination, selection, keyless custom servers and switching providers during a refresh. The language test switches native, target, interface and per-book languages, checks pair-scoped caches and prompts, TTS locale propagation, Chinese OCR assembly and the unsupported-offline message. They verify request formats, timeout behavior, cache reuse and deletion, with no paid keys. node tests/mac-voices.mjs, part of npm test, checks the choice of a Mac voice without starting the app. Run node tests/screen.mjs to check narrow and wide layouts. On a Mac with the app installed in /Applications, or with `SATZTATZE_APP` set to another copy, node tests/mac.mjs opens a disposable profile and exercises the packaged translation engine, the selected voice and an authenticated loopback test server using a disposable key.

The sync test in `npm test` connects two independent browser profiles to a simulated shared folder. It checks automatic imports, progress, bookmarks, stars, keyless cache reuse, privacy, disconnect and an incoming shared book. The Mac test also checks folder access across reloads with a temporary directory.

Run `tests/webkit.sh` on macOS to check the native inbox and folder access, bundled iOS resource handler, illustrated EPUB import, translation and saved sentences in a temporary WebKit profile. Use `BUILD_TMP` to override the system temporary directory. Set `CHECK_PUBLIC_MODELS=1` to also exercise the Swift network bridge with the public Venice text catalog without a key. The native Files picker, Share sheet, iCloud delivery and read-aloud controls still need testing on physical devices.

## Release builds

Pull requests and manual runs build the website, the Android release APK and
the Apple silicon app. They also compile the iOS app for the simulator.
A `vX.Y.Z` tag on main must match the web, Android and iOS versions.
It stages the web archive, unsigned APK, unsigned Mac archive and SHA-256
checksums in a new draft. To retry, select the same tag in **Release packages**.

Use `npm run mac -- --unsigned` only for packaging checks. The regular Mac
build still requires a signing identity. Sign and verify the native apps,
replace the unsigned files and regenerate checksums before publishing.
The iOS check produces no device download.

## License

The original SatzTatze code is released under [the Unlicense](LICENSE). Third-party components retain their own licenses. See the [notices](public/notices/NOTICE.txt) and [license files](public/notices/) for the translation and recognition engines, models, fonts and libraries.