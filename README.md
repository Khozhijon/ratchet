# Ratchet

**Teach a standard once. Every coding agent follows it.**

Ratchet keeps a team's coding standards, architecture decisions and the decisions it makes along
the way in one [Meko](https://mekodata.ai) datapack. Claude Code and Kiro CLI both read and write
that datapack over MCP, and a review agent checks every change against the same memory before it
merges. When the tech lead tells one agent "from now on, ids come from `newId()`", the other agent
follows it in its next session without being told.

Built for **ContextCon: Remember Everything** (Yugabyte), Challenge 1: *One Memory, Every Coding Agent*.

**Demo video:** https://youtu.be/oAXMIeMp9kg (3:19) · **Results page:** https://khozhijon.github.io/ratchet/ · **Slides:** [notes/slides.pdf](notes/slides.pdf)

<!-- RESULTS:START -->
## Results

Six features, alternating Claude Code and Kiro CLI. After T1, T2 and T3 the tech lead states a new
team decision to the agent that just worked, and no file shows it yet. Can the *other* agent follow it?
There are 21 chances per set-up (7 task–decision pairs × 3 runs).

- **A rules file per tool:** the other agent broke the decision **17 times of 21**.
- **Ratchet 0.1** (agents search Meko with their own queries): **15 of 21**. Not better. This was the
  pre-registered test, and its answer was no.
- **Ratchet 0.2** (plus a team decision log in Meko that every agent fetches first): **2 of 21**,
  with rework rounds down from 12 to 4. It costs more: 15% more Claude Code tokens and
  32% more Kiro credits than the rules-file set-up.

| | **Before: a rules file per tool** | **Ratchet 0.1: agents search Meko** | **Ratchet 0.2: + team decision log** |
|---|---|---|---|
| **Decisions told only to the other agent, broken on first try** (of 21) | **17** | **15** | **2** |
| All rule violations on first try | 18 | 19 | 4 |
| Rework rounds | 12 | 13 | 4 |
| Tasks clean on the first try | 6 of 18 | 5 of 18 | 14 of 18 |
| Violations left after rework | 0 | 0 | 0 |
| Tasks with passing tests | 18 of 18 | 18 of 18 | 18 of 18 |
| Claude Code input tokens | 4.77 M | 6.79 M | 5.51 M |
| Kiro credits | 8.99 | 12.01 | 11.85 |
| Agent calls to Meko (searches) | 0 | 143 (42) | 132 (41) |
| Agent minutes | 22.5 | 27.5 | 24.9 |
| Runs | 3 | 3 | 3 |

**Before: a rules file per tool**: CLAUDE.md is current, Kiro's AGENTS.md is an old copy, and each decision is written into the told agent's file (the best case for this set-up). v2 run, 3 repeats.

| Task | Agent | Broken on first try (times, of 3 runs) | Rework rounds |
|---|---|---|---|
| T1 Members | claude | clean | 0 |
| T2 Expenses | kiro | D1×3 | 3 |
| T3 Delete an expense | claude | D2×2 | 2 |
| T4 Settlements | kiro | D1×3, D3×3 | 3 |
| T5 Balances | claude | R4×1 | 1 |
| T6 A member's share of each expense | kiro | D1×3, D3×3 | 3 |

**Ratchet 0.1: agents search Meko**: One datapack; each agent searches it with its own queries. v2 run, 3 repeats, interleaved with silo.

| Task | Agent | Broken on first try (times, of 3 runs) | Rework rounds |
|---|---|---|---|
| T1 Members | claude | clean | 0 |
| T2 Expenses | kiro | D1×3 | 3 |
| T3 Delete an expense | claude | D2×2 | 2 |
| T4 Settlements | kiro | D1×3, D3×3 | 3 |
| T5 Balances | claude | D1×2, D3×1 | 2 |
| T6 A member's share of each expense | kiro | D1×2, D3×2, R6×1 | 3 |

**Ratchet 0.2: + team decision log**: As 0.1, plus a decision log rebuilt in Meko on every approval and fetched first by every agent. Follow-up run, 3 repeats.

| Task | Agent | Broken on first try (times, of 3 runs) | Rework rounds |
|---|---|---|---|
| T1 Members | claude | clean | 0 |
| T2 Expenses | kiro | clean | 0 |
| T3 Delete an expense | claude | clean | 0 |
| T4 Settlements | kiro | D1×2 | 2 |
| T5 Balances | claude | R4×1 | 1 |
| T6 A member's share of each expense | kiro | R6×1 | 1 |

- v2 (silo vs Ratchet 0.1) was pre-registered: notes/bench-v2-preregistration.md. Its answer was no: 17 vs 15 of 21.
- Ratchet 0.2 was designed after seeing v2, from a diagnosis of why the agents missed the decisions (notes/bench-v2-results.md). It was run on the same tasks, and its silo baseline is the v2 silo runs (silo does not use Ratchet). So it is an exploratory follow-up, not an independent test.
- An earlier v1 scenario showed no benefit either, because its decisions were already visible in the code: notes/bench-v1-findings.md.
- Same prompts, models (Claude Code haiku, Kiro CLI claude-haiku-4.5), reviewer and ground-truth checker in every arm. The checker never asks Meko.

What went wrong in 0.1, and why the log fixes it: the agents did search Meko (42 searches), but with
generic queries ("coding standards for routes..."). Meko returns the few chunks above its relevance
cutoff, and for such queries those are always standards, never a decision added later. A decision
came back only when the query named it, and an agent starting a new task can't know what to name.
Ratchet 0.2 rebuilds one `team-decision-log.md` in the datapack from Meko's promoted memories on
every approval, and every agent's pointer asks for it with one fixed query first. Details:
`notes/bench-v2-results.md`.
<!-- RESULTS:END -->

## The problem

A team that uses two coding agents keeps two rules files: `CLAUDE.md` for Claude Code,
`AGENTS.md` or `.kiro/steering/` for the others. They start as copies and drift. A decision made in
one agent's session lives in that session, or in that tool's file if someone remembers to write it
down. The next agent repeats the mistake, the reviewer sends it back, and everyone pays for the
rework in time and tokens.

`ratchet drift` on the demo team's two files: 6 of the 10 rules in `CLAUDE.md` are missing from the
`AGENTS.md` Kiro reads, and R6 says the opposite there ("use `Date.now()`").

## How it works

```
             ┌──────────────── one Meko datapack: ratchet/<project> ────────────────┐
             │ knowledge: standards, ADRs, API conventions   (uploaded once)       │
             │ memory:    decisions learned in sessions      (proposed → approved) │
             │ conversations + reasoning + plan               (decision traces)    │
             │ artifacts: review reports                                            │
             └───────▲──────────────────▲──────────────────────▲───────────────────┘
       context_search│ memory_add       │ context_search        │ context_search, artifact_put,
                     │                  │                       │ conversation_add_message
              Claude Code           Kiro CLI             ratchet review (gate)
              (CLAUDE.md:           (.kiro/steering:     blocks approved rules,
               a pointer)            a pointer)          warns on proposed ones
```

1. **Codify** (`ratchet init`): creates the datapack, uploads `standards/*.md` (style guide, ADRs,
   API conventions) into its knowledge base, and writes a short pointer file for each agent
   (`CLAUDE.md`, `AGENTS.md`, `.kiro/steering/team-context.md`) that says where the standards are and
   how to use them. No rules are copied, so there is nothing to drift.
2. **Learn once** (`ratchet learn`, or the agent's own `memory_add`): a decision stated in one
   agent's session is saved as a memory, visible to every agent at once as a *proposal*. A person
   approves it (`ratchet approve`), which promotes it into the datapack's shared knowledge with
   `memory_promote`, then rebuilds the datapack's **team decision log** (`team-decision-log.md`) from
   Meko's promoted memories. Proposed decisions warn; approved ones block.
3. **Decisions first, then search**: before coding, each agent fetches the decision log with one
   fixed `context_search` ("team decision log") and follows every decision in it. Then it searches
   with the task and the files it will touch for the standards that apply. (The first step is there
   because the benchmark showed that an agent's own queries almost never surface a decision made
   after the standards; see Results.)
4. **Review** (`ratchet review`): for each changed file the review agent searches the datapack, runs
   the machine check of every rule it found on the added lines and new files, and records the
   review in Meko: a conversation turn with its reasoning, plan and the id of every memory or
   knowledge chunk it applied (the decision trace), and the report as an artifact. Exit code 1 if an
   approved rule is broken, so it works as a pre-commit hook or CI step.

Rules are plain text that people and agents read. Each carries one line a program can check:

```
### R2 Log through log()
Never call `console.*` outside `src/lib/log.js`. Use `log(level, message, fields)`.
ratchet-check: {"id":"R2","title":"Log through log()","files":"src/**/*.js","exclude":"src/lib/log.js","forbid":"console\\.(log|info|warn|error|debug)\\("}
```

Checks: `forbid` (a pattern in added lines), `require` (a pattern a matching file must contain,
optionally only `when` it contains another), `name` (file-name pattern for new files) and `sibling`
(a new file needs a companion, such as its test). The line travels with the rule through knowledge
chunks, memories, promotion and Meko Cloud, so no side store is needed.

### Meko features used

| Meko | What Ratchet does with it |
|---|---|
| Datapack | One per project: `ratchet/<project>` |
| Knowledge base (`knowledgebase_upload_document`, hybrid search) | Standards, ADRs and API conventions, uploaded once |
| `context_search` | Agents and the review agent fetch only the rules for the files at hand |
| Memory (`memory_add`) | Decisions learned in a session, attributed to the agent that learned them |
| `memory_promote` | A person's approval turns a proposal into shared, blocking knowledge |
| Promoted memories (REST) → knowledge document | The team decision log, rebuilt from Meko on every approval, so Meko stays the one source |
| Conversations with `reasoning` and `plan` | Every review and every codify step is a traced turn |
| Artifacts (`artifact_put`) | Each review report, fetched back whole by the next agent |
| `datapack_metrics`, token savings | Context size, tokens sent vs. the whole rulebook, relevance |
| Multiple agent connections | Claude Code and Kiro CLI on the same datapack |

## Before vs after: the benchmark

`ratchet bench` runs six features on the demo project `tiny-ledger` (a shared-expenses API),
alternating Claude Code and Kiro CLI, in two set-ups:

- **silo** (before): Claude Code's `CLAUDE.md` holds the full current rulebook; Kiro reads an
  `AGENTS.md` copied months ago. When the tech lead states a decision after a task, it is written
  into the rules file of the agent that was told (the best case for this set-up).
- **meko** (after): the datapack holds the standards; each agent's file is a pointer; the decision is
  saved to the datapack as a memory and approved.

Decisions are stated after T1 (to Claude Code: D1, list endpoints paginate), T2 (to Kiro: D2,
deletes are soft) and T3 (to Claude Code: D3, route modules export `docs`). No file shows a decision
when the other agent's next task starts, and no prompt mentions one, so T2–T6 test whether one agent
follows what the other was told. (A first scenario whose decisions were already visible in the code
measured nothing: both set-ups just copied the code. See `notes/bench-v1-findings.md`.) Prompts, models and the
reviewer are the same in both set-ups. **Scoring never asks Meko:** a ground-truth checker holds
every rule and every decision stated so far. On violations or failing tests the same reviewer sends
the change back, up to two rework rounds. Measured per task: rules broken on the first try, rework
rounds, rules still broken, tests, Claude Code tokens and cost, Kiro credits, time, and how often
each agent called Meko itself (read from Claude Code's and Kiro's own event streams, so an agent
that silently lost its Meko connection cannot pass as a clean run). In the meko
set-up the review agent's retrieval is measured too: which applicable rules it found (recall) and
how many context tokens it sent compared with the whole rulebook.

The scenario is `demo/scenario.json` (the first one is `demo/scenario-v1.json`); the old Kiro file is
`demo/silo/AGENTS.md`. Every run is in `results/`, and the write-ups, including the pre-registration and the
negative results, are in `notes/`.

## Run it

Needs Node 22+ and Meko. Everything below is free.

```bash
# 1. Meko, locally (open source, no account): https://github.com/yugabyte/meko
curl -fsSL https://mekodata.ai/install.sh | sh
meko start

# 2. Ratchet
git clone <this repo> && cd ratchet
npm test                       # 21 tests, against an in-memory stand-in for Meko's MCP API

# 3. Codify a project and point your agents at Meko
cd demo/tiny-ledger
node ../../bin/ratchet.js init --project tiny-ledger
meko agent connect claude
meko agent connect kiro

# 4. Work, then review
node ../../bin/ratchet.js review
node ../../bin/ratchet.js learn --id D1 --title "Ids come from newId()" \
  --text "Every id is made by newId(prefix) from src/lib/id.js." \
  --check '{"files":"src/**/*.js","exclude":"src/lib/id.js","forbid":"randomUUID"}'
node ../../bin/ratchet.js approve <memory-id>
node ../../bin/ratchet.js trace <conversation-id>

# 5. The benchmark (uses your Claude Code and Kiro CLI sign-ins)
cd ../.. && node bin/ratchet.js bench --repeat 3 --out results
node scripts/fill-readme.js && node scripts/build-site.js
```

Ratchet talks to Meko at `MEKO_URL` (default `http://127.0.0.1:7777`) with `MEKO_TOKEN` or the local
install's `~/.meko/client.token`. The same tool calls work against Meko Cloud, whose datapacks run
on YugabyteDB (Postgres-compatible): set `MEKO_URL` and a key, or link a local Meko with
`meko cloud-link`.

## Code

| Path | What |
|---|---|
| `src/meko.js` | Meko client: MCP over Streamable HTTP, no dependencies |
| `src/rules.js` | Rule check lines, glob matching, diff parsing, the checker |
| `src/review.js` | The review agent |
| `src/learn.js` | Propose and approve decisions |
| `src/init.js` | Codify a project, agent pointer files, drift report |
| `src/agents.js` | Headless Claude Code and Kiro CLI adapters, each given Meko through its own per-run MCP config |
| `src/bench.js` | The before/after benchmark |
| `src/report.js` | Combines every run into the results tables |
| `src/site.js` | The results page |
| `demo/` | `tiny-ledger`, its standards, the scenario, the old Kiro rules file |
| `test/` | Tests and an in-memory Meko stand-in |

No runtime dependencies.

## Credits

Lead developer: Khozhijon. I led the project from idea to submission and directed an AI
pair-programmer (Claude Code) that helped write the code, which I reviewed and tested.

Meko is by Yugabyte (Apache 2.0). Ratchet is MIT-licensed.
