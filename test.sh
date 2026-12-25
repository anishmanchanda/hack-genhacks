#!/bin/sh
# Installs the test tools inside this folder, then runs every automated test. Exits non-zero if any fails.
# The checks and the browser tests don't depend on each other, so they run side by side.
set -eu
cd "$(dirname "$0")"
command -v node >/dev/null && command -v python3 >/dev/null || { echo "The tests need Node 20 or newer and Python 3.10 or newer."; exit 1; }
export PIP_CACHE_DIR="$PWD/.cache/pip" npm_config_cache="$PWD/.cache/npm" PIP_DISABLE_PIP_VERSION_CHECK=1
mkdir -p .cache/logs
[ -d node_modules/flash-guard ] || npm ci --no-audit --no-fund
if ! cmp -s requirements-test.txt .venv/installed.txt; then
  [ -x .venv/bin/python ] || python3 -m venv .venv
  .venv/bin/python -m pip install -q --only-binary :all: -r requirements-test.txt
  cp requirements-test.txt .venv/installed.txt
fi
.venv/bin/python test/browser.py storm boss bad > .cache/logs/browser1.log 2>&1 & a=$!
.venv/bin/python test/browser.py alarm red gif slow edge > .cache/logs/browser2.log 2>&1 & b=$!
.venv/bin/python test/browser.py extension strobe60 lamp sunset loop loopgif > .cache/logs/browser3.log 2>&1 & c=$!
code=0
node --test test/flash.test.js test/random.test.js || code=1
for job in "$a 1" "$b 2" "$c 3"; do
  wait "${job% *}" || code=1
  grep -E '^(ok|FAIL)' ".cache/logs/browser${job#* }.log" || { code=1; tail -20 ".cache/logs/browser${job#* }.log"; }
done
[ $code = 0 ] && echo "All tests passed." || echo "Some tests failed."
exit $code
