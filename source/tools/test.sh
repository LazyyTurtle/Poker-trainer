#!/bin/sh
# Build both versions and run every test. Needs Python 3, Node 22+ and Playwright with Chromium installed globally.
set -e
cd "$(dirname "$0")/.."
python3 tools/build.py
python3 tools/pwa.py
node tools/test_logic.js
node tools/ui.js
node tools/fixes_test.js
node tools/pwa_test.js "$@"
node tools/notch_test.js
node tools/backup_test.js
node tools/leaks_test.js
node tools/hands_test.js
node tools/tour_test.js
node tools/more_test.js
