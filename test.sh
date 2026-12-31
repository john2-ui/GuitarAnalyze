#!/bin/bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd -P)"
site="${1:-$here/site}"
export TEST_SCRIPT="${2:-$here/test/smoke.js}"
case "$(basename "$TEST_SCRIPT")" in
  verify.js|positions.js|hands.js|canon-*.js) export TEST_SONG=canon ;;
  rehearsal.js) export TEST_SONG=hotel TEST_RESET=1 ;;
  resume.js) export TEST_SONG=hotel ;;
  hotel-*.js) export TEST_SONG=hotel ;;
  merry-*.js) export TEST_SONG=merry ;;
esac
case "$(basename "$TEST_SCRIPT")" in
  study.js|loop-resize.js|chords.js|lessons.js|visual.js|practice.js|verify.js|switch.js|triple.js) export TEST_FRESH=1 ;;
esac
export TEST_WIDTH="${3:-1440}"
export TEST_HEIGHT="${4:-900}"
export TEST_SNAPSHOT="${TEST_SNAPSHOT:-$here/test/snapshot.png}"
export XIANPAI_TEST_BUILD=1
app="$here/test/Test.app"
"$here/build.sh" "$site" "$app"
"$app/Contents/MacOS/Xianpai"
if [ -z "${2:-}" ]; then
  unset TEST_SNAPSHOT
  export TEST_SCRIPT="$here/test/storage.js"
  "$app/Contents/MacOS/Xianpai"
fi
