#!/bin/sh
# Start Meko and the benchmark only while the Mac is cool (coordinator rule, 1 Dec 2026):
# 5-minute load under 15, everything at nice 19. Run from the Terminal panel (the Bash sandbox
# cannot reach 127.0.0.1:7777). Exits 3 without doing anything when the load is too high.
# Must finish before 29 Dec 2026, when the Claude Code CLI sign-in expires.
#   sh scripts/bench-when-cool.sh [--tasks T1] [other ratchet bench flags]
set -e
cd "$(dirname "$0")/.."
LIMIT=${LOAD_LIMIT:-15}
export LOAD_LIMIT=$LIMIT  # bin/ratchet.js also waits between tasks
load=$(python3 -c "import os;print(os.getloadavg()[1])")
# WAIT=1: check every 2 minutes until the load is under the limit, instead of giving up.
while [ "${WAIT:-0}" = 1 ] && ! python3 -c "import sys;sys.exit(0 if $load < $LIMIT else 1)"; do
  echo "$(date +%H:%M) 5-min load $load >= $LIMIT, waiting"; sleep 120
  load=$(python3 -c "import os;print(os.getloadavg()[1])")
done
if python3 -c "import sys;sys.exit(0 if $load < $LIMIT else 1)"; then :; else
  echo "5-min load $load >= $LIMIT: not starting. Queue it and try later."; exit 3
fi
echo "5-min load $load < $LIMIT: starting."
export MEKO_HOME="$PWD/.meko"
# At most 3 threads (coordinator rule): Go runtime, ONNX/OpenMP embeddings, libuv.
export GOMAXPROCS=3 OMP_NUM_THREADS=3 ORT_NUM_THREADS=3 UV_THREADPOOL_SIZE=3
if ! curl -fsS -o /dev/null http://127.0.0.1:7777/ 2>/dev/null; then
  (cd vendor && nice -n 19 ./meko-1.20261126.1/bin/meko start)
fi
mkdir -p results
nice -n 19 node bin/ratchet.js bench --out results "$@" 2>&1 | tee -a "results/bench-$(date +%Y%m%d-%H%M).log"
nice -n 19 node scripts/build-site.js
