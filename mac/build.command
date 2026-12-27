#!/bin/zsh
set -eu
cd "${0:A:h}/.."
app="$PWD/mac/build/SMC Share.app"
mkdir -p "$app/Contents/"{MacOS,Resources}
export MACOSX_DEPLOYMENT_TARGET=15.2
xcrun swiftc -swift-version 5 -O -module-cache-path "$PWD/mac/build/swift-cache" mac/*.swift -o "$app/Contents/MacOS/Share"
cp mac/Info.plist "$app/Contents/"
{
  echo '(() => {'
  sed -E '/^import /d;s/^export //' public/remote/{channel,live,host,file-limits,files}.mjs
  cat mac/Host.js
  echo '})();'
} > "$app/Contents/Resources/Host.js"
node --check "$app/Contents/Resources/Host.js"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
echo "$app"
