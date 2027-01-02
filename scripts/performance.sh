#!/usr/bin/env bash
set -euo pipefail
export HMTP_TEST_PORT="${HMTP_TEST_PORT:-4590}"
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port "$HMTP_TEST_PORT" --strictPort &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for attempt in {1..50}; do
  kill -0 "$pid"
  if curl -fs "http://127.0.0.1:$HMTP_TEST_PORT/login/" >/dev/null; then break; fi
  sleep 0.2
done
kill -0 "$pid"
python3 -u scripts/performance.py
