#!/usr/bin/env bash
# Test the built site in a real browser. Needs agent-browser: npm install -g agent-browser
# On a computer with a graphics chip, GPU=1 lets the browser use it, which is much faster.
# Set SITE to test a site that is already online.
cd "$(dirname "$0")/.." || exit 1
port=${PORT:-4181}
site=${SITE:-http://localhost:$port/}
out=$(mktemp -d)
if [ -z "$SITE" ]; then
  pnpm exec vite preview --port "$port" --strictPort > "$out/server" 2>&1 &
  server=$!
  for _ in {1..50}; do curl -s -o /dev/null "$site" && break; sleep 0.2; done
fi
trap '[ -n "$server" ] && kill "$server" 2>/dev/null; rm -rf "$out"' EXIT
curl -fs -o /dev/null "$site" || { echo "FAIL $site did not open"; grep -i error "$out/server" 2>/dev/null; exit 1; }

args="--autoplay-policy=no-user-gesture-required${GPU:+,--enable-gpu,--use-gl=angle,--use-angle=gl-egl,--ignore-gpu-blocklist}"
ab() { timeout 60 agent-browser "$@"; }
# page <name> <width> <height> <script> [what to run before loading the page again]
page() {
  export AGENT_BROWSER_SESSION="kiln-$1-$$"
  ab --args "$args" open "$site" > /dev/null 2>&1
  ab set viewport "$2" "$3" > /dev/null
  ab eval "localStorage.clear(); $5" > /dev/null; ab reload > /dev/null
  # One call may last only 30 seconds, so start the script, then keep asking for its answer.
  ab eval "window.answer = ''; var job = $(cat "test/$4"); job.then((r) => (window.answer = r), (e) => (window.answer = 'FAIL ' + e)); 0" > /dev/null
  local answer='""'
  for _ in {1..120}; do
    answer=$(ab eval 'window.answer')
    [ "$answer" != '""' ] && break
    sleep 1
  done
  { sed 's/\\n/\n/g; s/^"//; s/"$//' <<< "$answer"
    ab errors | sed 's/^/FAIL page error: /'; } > "$out/$1" 2>&1
  ab close > /dev/null 2>&1
}

pots='const pot = (w, height, clay, more) => ({ widths: Array(48).fill(w), height, clay, glaze: 1, seed: 3, ...more }); localStorage.setItem("kiln-shelf", JSON.stringify([pot(1.1, 2, 0), pot(0.3, 0.6, 0), pot(1.1, 2, 2), pot(0.5, 1, 9), pot(9, 1, 0), pot(0.5, 1, 0, { widths: [1] }), null, 7]))'
page throwing 1000 700 throwing.js & jobs=($!)
page shelf 1000 700 shelf.js "$pots" & jobs+=($!)
page carving 1000 700 carving.js 'localStorage.setItem("kiln-gifts", JSON.stringify({ dry: 4, found: [2] }))' & jobs+=($!)
page phone 360 740 shelf.js "$pots" & jobs+=($!)
page links 1000 700 links.js "$pots" & jobs+=($!)
page files 1000 700 files.js "$pots" & jobs+=($!)
page mending 390 844 mending.js "$pots" & jobs+=($!)
wait "${jobs[@]}"
failed=0
for part in throwing carving shelf phone links files mending; do
  echo "== $part"
  cat "$out/$part"
  grep -q '^PASS' "$out/$part" && ! grep -q '^FAIL' "$out/$part" || failed=1
done
exit $failed
