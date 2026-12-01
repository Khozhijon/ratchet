# Ratchet: demo video script (under 5 minutes)

The narration is the Chatterbox default male voice (scripts in `LocationKH/qnx/notes/video/`, `narrate-chatterbox.sh`); no voice cloning.
About 660 spoken words at about 140 words a minute, so roughly 4:35.
The numbers are from `results/report.json` (1 Dec 2026). If the benchmark is re-run, re-check them.
Each `## Scene` is one narration file (`narration/NN.txt`). The screen notes say what to record.

---

## Scene 1: The problem (0:00–0:35)

**Screen:** two editor panes side by side: `CLAUDE.md` and `AGENTS.md`. Then the terminal runs `ratchet drift`; R6 is shown highlighted.

> A team using two coding agents keeps two rules files. One for Claude Code, one for Kiro.
> They start as copies, and then they drift.
> On our demo team, six of the ten rules in Claude's file are missing from the file Kiro reads,
> and one rule says the opposite.
> Worse, when the tech lead tells one agent "from now on, do it this way",
> that decision lives in one session. The other agent never hears it.

## Scene 2: The idea (0:35–1:05)

**Screen:** the README architecture diagram, then the Meko web UI showing the `ratchet/tiny-ledger` datapack.

> Ratchet keeps all of it in one Meko datapack: the standards, the architecture decisions,
> and every decision learned along the way.
> Claude Code and Kiro both read and write it over MCP.
> A review agent checks every change against the same memory.
> Teach a standard once, and every coding agent follows it.

## Scene 3: Codify (1:05–1:40)

**Screen:** `ratchet init --project tiny-ledger` → upload log → the Meko knowledge base listing three documents → the new `CLAUDE.md`, a ten-line pointer.

> First, codify. Ratchet init creates the datapack and uploads the style guide,
> the ADRs and the API conventions into Meko's knowledge base.
> Each agent gets a short pointer file instead of a rulebook:
> where the standards live, and to search them before coding.
> Nothing is copied, so nothing can drift.
> Every rule is plain text with one machine-checkable line,
> and that line travels with it through chunks, memories and promotion.

## Scene 4: Learn once, follow everywhere (1:40–2:40)

**Screen:** `ratchet learn` saves D1 as a memory attributed to Claude Code; `ratchet pending`; `ratchet approve` promotes it and rebuilds the decision log. Then `video/show-search.js` makes Kiro's first call, `context_search "team decision log"`, and D1 comes back. Last, the evidence card from the benchmark: Kiro paginated Expenses on the first try in 0 of 3 runs with a rules file, 0 of 3 with 0.1, 3 of 3 with 0.2.

> Here's the loop that matters.
> Claude Code builds the members endpoint. The tech lead says: from now on, list endpoints paginate.
> That decision is saved to Meko as a memory, attributed to Claude's session,
> and a person approves it. Memory promote makes it shared knowledge,
> and Ratchet rebuilds the team decision log.
> Next task, a different agent. Kiro builds expenses.
> Before it writes a line, it fetches the decision log, and D1 is there.
> Kiro's list comes back with a next cursor. Nobody told Kiro.

## Scene 5: Review and decision trace (2:40–3:25)

**Screen:** `ratchet review` on a new members module with `console.log`, no test and an unpaginated list; the review blocks, citing R2 and R7 to knowledge chunks and D1 to the promoted memory. Then `ratchet trace <id>`: the reasoning, the plan, the Meko calls.

> Before merge, the review agent asks Meko which rules apply to the files that changed,
> with narrow queries: one per folder, and one for the names the change calls.
> It runs each rule's check on the added lines.
> Every finding cites the knowledge chunk or memory it came from.
> The review is saved back to Meko: a conversation turn with its reasoning and plan,
> and the report as an artifact the next agent can fetch.
> That's the decision trace: which standard or memory was used, for every call.
> It exits non-zero on a broken approved rule, so it drops into CI.

## Scene 6: Before vs after, including what failed (3:25–4:20)

**Screen:** the results page tiles (17 · 15 · 2), then the per-task tables. Highlight the T2/T4/T6 rows.

> Does it work? Our first answer was no.
> We ran six features three times, alternating Claude Code and Kiro, with three decisions each told to one agent only.
> A ground-truth checker scores every run, and it never asks Meko.
> With a rules file per tool, the other agent broke the decision seventeen times out of twenty-one.
> With the first Ratchet, fifteen. No real difference.
> The trace showed why. The agents did search Meko, but with generic questions,
> and a decision added last week never ranks for a generic question.
> So Ratchet now rebuilds one team decision log in Meko on every approval,
> and every agent fetches it first.
> Two out of twenty-one. Rework rounds went from twelve to four.
> It costs about fifteen percent more tokens, and every run, including the failures, is in the repo.

## Scene 7: Close (4:20–4:40)

**Screen:** the repo README, the `npm test` pass line, the credit line.

> Ratchet is open source and runs at zero cost on local Meko,
> or on Meko Cloud, where datapacks live in YugabyteDB, by changing one URL.
> One memory. Every coding agent.
> Lead developer: Khozhijon, who directed an AI pair programmer, Claude Code,
> and reviewed and tested the code.

---

## Recording checklist

- Recordings are 1920×1080, with the terminal at 18 pt or larger and a dark theme. The Meko UI runs at `http://127.0.0.1:7777`.
- Terminal scenes are real `ratchet` runs on local Meko in a throwaway copy of the demo project (`video/record.sh`), typed by a helper; no coding agent runs during recording. Agent results come from the saved benchmark JSON.
- Build: `video/narrate.sh` (Chatterbox default voice), `node scripts/render-slides.cjs --png video/build/stills`, `video/record.sh`, then `nice -n 19 python3 video/build.py`.
- The video contains no email address, token or home path. `client.token` must never appear on screen.
- Final length is checked with `ffprobe` and must be under 5:00.
- The video is uploaded as unlisted by the user only (#195).
