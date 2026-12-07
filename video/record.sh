#!/bin/bash
# Records the terminal scenes of the demo video as asciinema casts: real `ratchet` commands
# against the local Meko, in a throwaway copy of the demo project. No coding agents, no credits.
#   video/record.sh            -> video/build/s1.cast s3.cast s4.cast s5.cast
# (s4 is not used in the video: it gives this throwaway project the approved decision D1 that s5 shows.)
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
  for s in s1 s3 s4 s5; do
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
  say "Codify: upload the team's standards and ADRs into one Meko datapack."
  t "ls standards"
  t "ratchet init --project tiny-ledger-demo --agents claude,kiro"
  git add -A >/dev/null; git -c user.name=demo -c user.email=demo@example.invalid commit -qm "ratchet init" >/dev/null
  t "cat CLAUDE.md"
  sleep 2 ;;
s4)
  cd "$DEMO/app"
  say "In Claude Code's session the tech lead states a decision. It is saved as a memory."
  CHECK='{"files":"src/routes/*.js","when":"\\bitems\\b","require":"nextCursor"}'
  TEXT='From now on every endpoint that returns a list takes ?limit and ?cursor and answers { items, nextCursor }.'
  L="ratchet learn --agent claude-code --id D1 --title 'List endpoints paginate' --text \"\$TEXT\" --check \"\$CHECK\""
  t "$L" "$L | tee $DEMO/learn.txt"
  t "ratchet pending"
  ID=$(grep -o 'memory [^ .]*' $DEMO/learn.txt | head -1 | cut -d' ' -f2)
  say "A person approves it: memory_promote, then the team decision log is rebuilt."
  t "ratchet approve $ID"
  say "Next task, a different agent. Kiro's first call, from its pointer file:"
  t "node ../video/show-search.js 'team decision log'"
  sleep 2 ;;
s5)
  cd "$DEMO/app"
  cat > src/routes/members.js <<'JS'
import { send } from '../lib/send.js';
import { validate } from '../lib/validate.js';
import { newId } from '../lib/id.js';
import { store } from '../lib/store.js';

export const routes = [
  { method: 'POST', path: '/members', handler: async ({ body }) => {
    const { name } = validate(body, { name: 'string' });
    const member = { id: newId('mem'), name };
    store.members.push(member);
    console.log('member added', member.id);
    return send(201, member);
  } },
  { method: 'GET', path: '/members', handler: async () => send(200, { items: store.members }) },
];
JS
  say "A change written for this demo: a members module with a stray console.log and an unpaginated list."
  t "git status --short"
  t "ratchet review --title 'Add members'"
  CONV=$(ratchet review --title 'Add members (trace)' 2>/dev/null | grep -o 'ratchet trace [^ ]*' | cut -d' ' -f3)
  say "Every finding came from Meko. The review itself is saved back as a decision trace:"
  t "ratchet trace $CONV | head -24"
  sleep 2 ;;
esac
