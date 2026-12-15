#!/bin/zsh
set -e
cd "$(dirname "$0")"
if [[ ! -d node_modules/playwright || ! -d node_modules/ws ]]; then
  npm install --include=dev --ignore-scripts
fi
if [[ -z "$SMC_REMOTE_CHROME" && ! -x "$HOME/Tools/playwright/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" ]]; then
  npx playwright install chromium --only-shell
fi
npm run remote:host -- --quick
