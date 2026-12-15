#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"

if ! command -v node >/dev/null || ! command -v npm >/dev/null ||
   ! node -e 'if (!globalThis.crypto?.subtle || !globalThis.fetch) process.exit(1)'; then
  echo "请安装 Node.js 22 或更高版本（含 npm），再双击此文件。"
  exit 1
fi

echo "正在准备远程浏览器，请保持此窗口打开。"
if [[ ! -x node_modules/.bin/playwright ]]; then
  echo "首次启动，正在安装运行组件…"
  npm install --include=dev --ignore-scripts --no-audit --no-fund
fi

browser_path=$(node --input-type=module -e 'import { browserPath } from "./scripts/remote/browser.mjs"; process.stdout.write(browserPath() || "")')
if [[ -z "$browser_path" ]]; then
  node_modules/.bin/playwright install chromium --only-shell
elif [[ ! -x "$browser_path" ]]; then
  echo "找不到可运行的 Chrome，请检查 SMC_REMOTE_CHROME 设置。"
  exit 1
fi

exec npm run remote:host -- --quick
