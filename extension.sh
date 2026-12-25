#!/bin/sh
# Puts the checker page and the extension files together in dist/extension, ready for "Load unpacked".
set -eu
cd "$(dirname "$0")"
rm -rf dist/extension
mkdir -p dist/extension
cp -R extension/ dist/extension/
cp -R src style.css dist/extension/
sed 's#</html>#<script type="module" src="bridge.js"></script>\n</html>#' index.html > dist/extension/index.html
grep -q bridge.js dist/extension/index.html
echo "Built dist/extension"
