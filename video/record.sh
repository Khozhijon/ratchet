#!/bin/bash
# Records the terminal scenes of the demo video as asciinema casts: real `ratchet` commands
# against the local Meko, in a throwaway copy of the demo project. No coding agents, no credits.
#   video/record.sh            -> video/build/s1.cast s3.cast
# The commands are typed by a helper so the viewer can read them; the output is the real output.
set -e
R="$(cd "$(dirname "$0")/.." && pwd)"
B="$R/video/build"; mkdir -p "$B"
DEMO=/tmp/ratchet-demo
export MEKO_HOME="$R/.meko"
export GOMAXPROCS=3 OMP_NUM_THREADS=3 ORT_NUM_THREADS=3 UV_THREADPOOL_SIZE=3

if [ "$1" != "--scene" ]; then
  # These are a few short commands; SKIP_LOAD_WAIT=1 runs them (still niced) on a busy machine.
  until [ -n "$SKIP_LOAD_WAIT" ] || [ "$(python3 -c 'import os;print(int(os.getloadavg()[1] < 15))')" = 1 ]; do echo "load high, waiting"; sleep 120; done
  curl -fsS -o /dev/null http://127.0.0.1:7777/ 2>/dev/null || (cd "$R/vendor" && nice -n 19 ./meko-1.20261126.1/bin/meko start)
  rm -rf "$DEMO"; mkdir -p "$DEMO/silo" "$DEMO/app"
  cp -R "$R/demo/tiny-ledger/." "$DEMO/silo/"; cat "$R"/demo/tiny-ledger/standards/*.md > "$DEMO/silo/CLAUDE.md"; cp "$R/demo/silo/AGENTS.md" "$DEMO/silo/"
  cp -R "$R/demo/tiny-ledger/." "$DEMO/app/"; ln -s "$R/video" "$DEMO/video"
  (cd "$DEMO/app" && git init -q && git add -A && git -c user.name=demo -c user.email=demo@example.invalid commit -qm "tiny-ledger")
  for s in s1 s3; do
    asciinema rec -q --overwrite --cols 104 --rows 30 -c "bash $0 --scene $s" "$B/$s.cast"
  done
  echo "RECORDED: $(ls "$B"/*.cast | wc -l) casts"
  exit 0
fi

ratchet() { nice -n 19 node "$R/bin/ratchet.js" "$@"; }
t() { # type a command, then run it (or run $2 instead, when the shown command is a shorthand)
  printf '\033[1;32m$\033[0m '
  for ((i = 0; i < ${#1}; i++)); do printf '%s' "${1:i:1}"; sleep 0.025; done
  printf '\n'; sleep 0.4; eval "${2:-$1}" || true; sleep 1.6
}
say() { printf '\033[2m# %s\033[0m\n' "$1"; sleep 0.8; }
clear
case "$2" in
s1)
  cd "$DEMO/silo"
  say "Before: each agent has its own rules file."
  t "ratchet drift"
  t "grep -A1 '### R6' AGENTS.md"
  sleep 2 ;;
s3)
  cd "$DEMO/app"
  say "Setup, in a fresh project: the team's standards and ADRs go into one Meko datapack."
  t "ls standards"
  PROJECT="tiny-ledger-$(date +%H%M)"
  t "ratchet init --project $PROJECT --agents claude,kiro"
  git add -A >/dev/null; git -c user.name=demo -c user.email=demo@example.invalid commit -qm "ratchet init" >/dev/null
  t "head -12 CLAUDE.md"
  sleep 2 ;;
esac
