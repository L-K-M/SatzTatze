# SatzTatze 爪爪读德语

打开书，点一句德语，就能看到中文。再点一次，译文就会收起来。

- **导入 EPUB** 可以一次选多本书。也可以把文件拖到电脑窗口里。
- 在 **书架** 上按书名或作者查找。第一次来，可以先读《小狐狸》。
- 点译文旁的喇叭听德语。点星星把句子放进 **收藏**。点收藏的句子就能回到原文。
- 点书名选章节或跳到某一页。点 **Aa** 改字号或字体。点 **朗读** 听这一页。
- 书、收藏和进度保存在这台设备上。导入的书使用机器翻译，偶尔会译错。
- 默认使用离线翻译。家长可点右上角的齿轮打开 **翻译设置**，开启 **智能翻译与讲解**，选择服务商，填写模型和 API 密钥。点 **测试连接** 后再 **保存**。
- 开启后，点句子看译文，点 **讲解** 学词语和语法。打开一本书后，可以在翻译设置里填写这本书的人物译名和故事备注。请勿填写个人信息。
- 智能翻译和讲解会把选中的句子、前后各两句、书名、作者、章节和备注发给所选服务。服务可能收费。关闭功能并保存即可删除密钥。

![Reading a German story with one Chinese translation open](docs/reader.png)

## Reading and privacy

Select one or more DRM-free, text-based EPUB files with **导入 EPUB**. The Mac app also supports drag and drop and Command-O. Use the left and right arrow keys to turn pages. Tap a sentence for its Simplified Chinese translation. Four original illustrated stories include sentence-aligned translations so a child can try the reader before importing a book.

By default, translation runs locally with [Bergamot](https://github.com/browsermt/bergamot-translator) and [Mozilla translation models](https://github.com/mozilla/translations), first from German to English, then from English to Simplified Chinese. Names, idioms and pronouns can change in either step. A machine translation is marked 机器翻译. The voice controls use a local German voice if installed. Audio is independent of translation.

The app stores a reading copy in IndexedDB. It saves the current page per book, display preferences and last book in local storage. Each app, device, user profile and web origin has its own data. Keep the original EPUBs. Clearing app or site storage removes the reading copies and saved sentences. Removing an imported book deletes its saved sentences and progress and leaves the original file intact.

![Library with four built-in stories](docs/library.png)

## Optional contextual translation

[See a sample translation and explanation on a phone](docs/explanation.png). The example uses a simulated response to show how the surrounding sentences clarify the meaning of *Bank*.

Open the gear button **翻译设置** and enable **智能翻译与讲解**. A parent can select a provider, change the model, enter an API key, try **测试连接** and choose **保存**. The connection test sends a sample about a sleeping dog. It uses the chosen provider and may incur a charge. The switch is a preference, not an access control. Set spending limits with the provider.

| Provider | Initial model | API |
| --- | --- | --- |
| OpenAI | `gpt-4.1-mini` | [Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) |
| Anthropic | `claude-haiku-4-5-20251001` | [Messages](https://platform.claude.com/docs/en/api/messages/create) |
| Mistral | `mistral-small-latest` | [Chat Completions](https://docs.mistral.ai/api/endpoint/chat) |
| Proton Lumo | `lumo-lite` | [Lumo API](https://developer.proton.me/lumo-api/reference/chat-completions) |
| Venice | `qwen3-235b-a22b-instruct-2507` | [Chat Completions](https://docs.venice.ai/api-reference/endpoint/chat/completions) |
| Custom | Enter a model ID | OpenAI-compatible Chat Completions, optional bearer key |

For a custom server, enter the full HTTPS endpoint or a base ending in `/v1`. A bare host uses `/v1/chat/completions`. Mac and web also allow HTTP on `localhost` and `127.0.0.1`, for example `http://127.0.0.1:11434/v1`. Use a trusted server. Redirects, URL credentials, query strings and fragments are blocked.

- **Translation** asks for a direct German to Simplified Chinese translation. Tapping **讲解** separately requests a short explanation of one expression or grammar point. Built-in translations stay intact and those stories support explanations too.
- **Context** includes the sentence, up to two sentences on each side in the same chapter, title, author, chapter heading and any notes entered for that book. Open settings while reading to add names and story notes under **本书的人物和故事备注**. No automatic whole-book preparation runs. The provider receives the excerpts and may retain them under its policies. Only send text you are comfortable sharing.
- **Fallback** starts local translation on failure or after three seconds. A later reply can be reused on the next tap without replacing the displayed answer. An unavailable explanation leaves the translation in place. Generated answers can be wrong.
- **Storage** keeps translations and explanations in local IndexedDB, separated by book, provider, endpoint, model, task and context. **管理本机缓存** clears this cache and keeps starred sentences. Deleting an imported book removes its cache, notes and starred sentences.
- **Credentials** are encrypted on native apps using the device's Keychain or Android Keystore. Saved keys are bound to the endpoint. Turn the feature off and save to remove the key. On the web, a key stays only in page memory and must be re-entered after reload. Cached entries remain available offline while the feature is enabled. Web requests need a secure page and a provider that permits cross-origin requests. The native apps use their own network bridges.

## Format and limits

The book importer runs in a worker. It uses the EPUB container, package metadata, manifest and linear spine. Each text document becomes a chapter. The app repaginates the text for learning, with up to five sentences on a page. Page numbers belong to this edition. It supports local raster covers and selected inline pictures. It does not reproduce publisher CSS, tables, embedded fonts, scripted content, fixed layouts or every illustration. Scans need a text layer. DRM, OCR, remote catalogs and sync are outside this build.

Each file can be up to 64 MiB compressed and 128 MiB expanded. Individual entries are limited to 24 MiB, markup to 6 MiB per file, and raster pictures to 10 MiB. Imports are sequential. An invalid file is reported separately. Reimporting identical bytes leaves progress intact.

## Development

Use Node 24 and npm. The first build needs curl and network access for pinned model files. Dependencies are locked in package-lock.json. The model fetch script checks the SHA-256 digests in scripts/models.json. Downloaded binaries stay in ignored public/models and public/engine folders. Licenses and notices are in public/notices.

```sh
npm ci
npm run build
npm run preview
```

Run the build before the first development session to populate the translation engine. Use npm run dev after that. Serve dist as a static site over HTTPS or on localhost. The production service worker caches the full app, including roughly 90 MB of language data and runtime. Allow the first download to finish before going offline. The packaged iOS, Android and Mac apps include all translation assets.

### iPhone and iPad

The iOS app runs on iOS 18.4 or later. It uses a persistent WebKit library, a multi-book Files picker and the system German speech synthesizer. It serves the reader and translation models from the app bundle. Select **导入 EPUB** to choose books from Files. Your library stays on this device.

On a Mac with Xcode and XcodeGen, run `npm run build` first. Set `DEVICE` to the paired iPhone UDID shown by `xcrun devicectl list devices` to target it specifically. Set `DERIVED_DATA` to an absolute directory to store build products outside `artifacts/DerivedData`.

```sh
ios/build.sh
```

The script regenerates the Xcode project from `ios/project.yml`. It unsets `XCODE_XCCONFIG_FILE` for the build process and uses automatic signing with Goodvantage team `RY935S6RFA` and bundle ID `ch.lkmc.satztatze`. It verifies the code signature and team before printing the signed app path. It does not install the app or modify global signing settings.

### Android

Build the web assets first. Use JDK 21, Android SDK 37 and a current Android System WebView. The WebView loads bundled resources only. The app uses the system document picker and requests Internet permission for the optional HTTPS translation bridge.

```sh
cd android
./gradlew :app:assembleDebug :app:lintDebug
```

The development APK is android/app/build/outputs/apk/debug/app-debug.apk. Keep the same signing key for updates.

### Apple silicon Mac

The Mac build uses Electron. Set SIGN_IDENTITY to the SHA-1 of a valid Apple Development identity and BUILD_TMP to a writable scratch directory. Run npm run mac after npm run build. The signed app is written under artifacts/SatzTatze-darwin-arm64. This is a local development build.

### Tests

Install Playwright Chromium with npx playwright install chromium or point CHROME at an existing headless Chromium executable. Run npm test after the production build. The test generates EPUBs in memory, checks imports, translation, saved sentences, progress and removal, then opens the app offline in a fresh tab and translates a new sentence. The provider and lesson tests intercept API calls with synthetic responses. They verify request formats, timeout behavior, cache reuse and deletion, with no paid keys. Run node tests/screen.mjs to check narrow and wide layouts. On a Mac with the app installed in /Applications, node tests/mac.mjs opens a disposable profile and exercises the packaged translation engine, German voice and an authenticated loopback test server using a disposable key.

Run `tests/webkit.sh` on macOS to check the bundled iOS resource handler, an illustrated EPUB import, translation and saved sentences in a temporary WebKit profile. Use `BUILD_TMP` to override the system temporary directory. This test uses macOS WebKit and an in-memory EPUB selection. The native Files picker and read-aloud controls need an iPhone for a full interaction test.

## License

The original SatzTatze code is released under [the Unlicense](LICENSE). Third-party components retain their own licenses. See the [notices](public/notices/NOTICE.txt) and [license files](public/notices/) for the translation engine, models, fonts and libraries.
