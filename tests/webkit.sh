#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
work=$(mktemp -d "${BUILD_TMP:-${TMPDIR%/}}/satztatze-webkit.XXXXXXXX")
# Persistent storage is needed for EPUB pictures in IndexedDB. Contain the
# profile in this test's private temporary directory.
trap 'node -e "require(\"fs\").rmSync(process.argv[1], {recursive:true})" "$work"' EXIT
node --input-type=module -e 'import {epub} from "./tests/epub.mjs"; process.stdout.write(epub("Ein Tag","Der kleine Hund spielt mit einem roten Ball.").buffer)' > "$work/test.epub"
node --input-type=module -e 'import {scanEpub} from "./tests/epub.mjs";process.stdout.write((await scanEpub()).buffer)' > "$work/scan.bin"
swiftc -parse-as-library -o "$work/test" ios/SatzTatze/ReaderAssets.swift ios/SatzTatze/AIBridge.swift ios/Shared/Inbox.swift ios/SatzTatze/FolderFiles.swift tests/WebKitSmoke.swift
CFFIXED_USER_HOME="$work" "$work/test" "$work/test.epub" "$work/scan.bin"
