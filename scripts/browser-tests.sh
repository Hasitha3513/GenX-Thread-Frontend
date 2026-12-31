#!/usr/bin/env bash
set -euo pipefail
port="${HMTP_TEST_PORT:-4589}"
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$port" --strictPort &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for attempt in {1..50}; do
  kill -0 "$pid"
  if curl -fsS "http://127.0.0.1:$port/login/" >/dev/null 2>&1; then break; fi
  sleep 0.2
done
kill -0 "$pid"
python3 scripts/architecture_journey.py
python3 scripts/access_journey.py
python3 scripts/journeys.py
python3 scripts/tyre_journey.py
python3 scripts/care_journey.py
python3 scripts/hr_journey.py
python3 scripts/subscription_journey.py

python3 scripts/erp_standard_journey.py

python3 scripts/standards_workpaper_journey.py

python3 scripts/standards_operations_journey.py

python3 scripts/standards_assets_journey.py

python3 scripts/standards_recruitment_journey.py

python3 scripts/standards_governance_journey.py
python3 scripts/operations_controls_journey.py
