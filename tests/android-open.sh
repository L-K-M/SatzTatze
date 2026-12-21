#!/bin/sh
# Check the installed manifest without launching the reader or touching books.
set -eu
: "${ANDROID_SERIAL:?Set ANDROID_SERIAL to the device with the APK installed}"

check_open() {
    result=$(adb -s "$ANDROID_SERIAL" shell cmd package query-activities --components \
        -a android.intent.action.VIEW -c android.intent.category.DEFAULT \
        -d "content://ch.goodvantage.gooddrive.fileprovider/downloads/$1" \
        -t "$2" -p ch.lkmc.satztatze)
    case "$result" in
        ch.lkmc.satztatze/*) actual=yes ;;
        "No activities found"*) actual=no ;;
        *) echo "Unexpected Android response for $1 ($2) — $result" >&2; exit 1 ;;
    esac
    if [ "$actual" != "$3" ]; then
        echo "For $1 ($2), expected a match of $3 but got $actual" >&2
        exit 1
    fi
}

check_open 42 application/epub+zip yes
check_open book.epub application/octet-stream yes
check_open book.EPUB application/octet-stream yes
check_open other.bin application/octet-stream no
check_open other.zip application/zip no
check_open other.pdf application/pdf no
echo "Android EPUB resolution passed"
