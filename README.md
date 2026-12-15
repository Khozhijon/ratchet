# Ratchet

**Tell one coding agent. The others get it.**

**In plain words.** [Meko](https://mekodata.ai) is an open-source memory server for AI agents (Yugabyte). Ratchet
puts a team's standards and decisions into one Meko datapack, so every coding agent reads the same
ones, and a program checks each change against them. The honest result: it beats one rules file *per
tool* (17 of 21 broken vs 2 of 21, exploratory), but a single rules file *shared in git* does as well
on one branch. You need Ratchet when agents work on older branches or in several repos, where a
shared file cannot reach them ([when you need it](#when-do-you-need-this)).

For teams that use more than one coding agent. Today each tool has its own rules file, the copies
drift, and a decision you give one agent in a chat never reaches the other. Ratchet keeps the
standards, the architecture decisions and the decisions made along the way in one
[Meko](https://mekodata.ai) datapack:

- **One agent hears it.** It saves the decision to Meko; a person approves it.
- **Every agent gets it.** Claude Code and Kiro CLI fetch the team's decision log before they code.
- **A reviewer holds them to it.** `ratchet review` checks each change against every machine-checkable
  rule in the datapack and records which rule came from where. It is a program, not a model: no tokens, same
  verdict every time.

Measured on a six-feature benchmark: with a rules file per tool, where nothing carries a decision
from one agent to the other, the other agent broke it 17 times of 21; with Ratchet's decision log,
2 of 21 (an exploratory follow-up; the first version did not help, and it is all
[below](#benchmark-results)). Against **one rules file shared in git**, on a single branch, Ratchet
did **not** do better and cost more ([when you need it](#when-do-you-need-this)).

Built for **ContextCon: Remember Everything** (Yugabyte), Challenge 1: *One Memory, Every Coding Agent*.

**Demo video:** https://youtu.be/liU05eMScI0 · **Live page:** https://khozhijon.github.io/ratchet/ · **Slides:** [notes/slides.pdf](notes/slides.pdf)

## One real session

One run of two real agents on a real local Meko ([full log](results/live-session.md)). A script sent
the tech lead's prompts; approve and review were run in a terminal.

| Step | What happened |
|---|---|
| Claude Code builds `members` | Asked for a design note, the code and tests, and told one new decision, D1 (list endpoints paginate). It saved D1 to Meko itself with `memory_add`, with a check line it wrote. |
| Review, merge | `ratchet review` passed the branch (D1 still a proposal). |
| Approve | `ratchet approve` promoted D1 and rebuilt the team decision log. |
| Kiro CLI builds `expenses` | Told nothing about D1, on a branch cut *before* the merge, so no file in its checkout mentions it. Its first search was for the decision log, and its `GET /expenses` came back `{ items, nextCursor }`. |
| Review | Approved, D1 now blocking; the trace is saved in Meko. |
| A change with mistakes | Written on purpose to show a block: a list endpoint without pagination, `console.log`, no test. `ratchet review` requested changes: D1, R2, R7. |
| Kiro CLI fixes it | It read the review report from Meko (`artifact_get`), fixed the three, added the test and logged its own turn. The next review approved. |

It is one run, so it shows the mechanism, not how often it works. That is what the benchmark is for.
It also shows where the review stops: Kiro's fix passed, but its cursor is the id of the *next* item,
not of the last item seen as D1 says. A pattern check cannot tell.

**The review's decision trace, in Meko's own web UI:** which rules were read, which applied, which
were broken, and where each came from.

![A blocked review in Meko: the decision trace names the rules applied and broken](notes/img/meko-review.png)

(The review fetches the rule index and the proposals directly, with `artifact_get` and
Meko's memory listing, not by search.)

**Kiro's turn about the fix, logged by Kiro itself in the same datapack:**

![Kiro's own logged turn in Meko, with its reasoning and plan](notes/img/meko-kiro.png)

<!-- RESULTS:START -->
## Benchmark results

Six features, alternating Claude Code and Kiro CLI. After T1, T2 and T3 the team makes a new
decision that no file in the project shows yet. Does the *other* agent follow it? There are
21 chances per set-up (7 task–decision pairs × 3 runs).

The benchmark script plays the tech lead. In the Ratchet set-ups it saves each decision itself, with
`memory_add` under the told agent's id, and approves it; in the rules-file set-up it writes the
decision into that agent's file. So the benchmark measures whether the other agent *follows* a saved
decision, not whether an agent saves one (the traced session above shows that part once).
In the rules-file set-up nothing carries a decision to the other agent, so its figure is what happens
when decisions do not travel at all. One rules file read by both tools was measured later, on new tasks: see below.

- **A rules file per tool:** the other agent broke the decision **17 times of 21**.
- **Ratchet 0.1** (agents search Meko with their own queries): **15 of 21**. Not better. This was the
  test written down before the run, and its answer was no.
- **Ratchet 0.2** (plus a team decision log in Meko that every agent fetches first): **2 of 21**,
  with rework rounds down from 12 to 4. It costs more: 15% more Claude Code input tokens
  and 32% more Kiro credits than the rules-file set-up. This is an **exploratory** result:
  0.2 was designed after seeing 0.1 fail, on the same tasks.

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
| Agent calls to Meko (searches by Claude Code; Kiro does not name its calls) | 0 | 143 (42) | 132 (41) |
| Agent minutes | 22.5 | 27.5 | 24.9 |
| Runs | 3 | 3 | 3 |

<details>
<summary>Per task, for each set-up</summary>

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

</details>

- The v2 test (silo vs Ratchet 0.1) was written down before it ran: notes/bench-v2-preregistration.md. Nobody else timestamped it (this repo's first commit is later than the runs), so take that on trust. Its answer was no: 17 vs 15 of 21.
- Ratchet 0.2 was designed after seeing v2, from a diagnosis of why the agents missed the decisions (notes/bench-v2-results.md). It was run on the same tasks, and its silo baseline is the v2 silo runs (silo does not use Ratchet). So it is an exploratory follow-up, not an independent test.
- An earlier v1 scenario showed no benefit either, because its decisions were already visible in the code: notes/bench-v1-findings.md.
- Same prompts, models (Claude Code haiku, Kiro CLI claude-haiku-4.5) and ground-truth checker in every arm. The checker holds every rule and decision, never asks Meko, scores the first try and writes the rework feedback.
- Run on 1 Dec 2026 with the code of that day. `ratchet review` ran after each finished task and only recorded its result, so it changed no number in these tables. Since then the review agent was rewritten, as were the pointer paragraph about saving a decision (the benchmark saved decisions itself) and the sentence, in the pointer and the decision log, about a decision that contradicts a standard. The benchmark has not been re-run.

What went wrong in 0.1, and why the log fixes it: the agents did call Meko (Claude Code made
42 searches; Kiro made 67 calls that its event stream does not name), but the
searches we can read were generic ("coding standards for routes..."). Meko returns the few chunks above its relevance
cutoff, and for such queries those were always standards, never a decision added later. A decision
came back only when the query named it, and an agent starting a new task can't know what to name.
Ratchet 0.2 rebuilds one `team-decision-log.md` in the datapack from Meko's promoted memories on
every approval, and every agent's pointer asks for it with one fixed query first. Details:
`notes/bench-v2-results.md` (with one correction in `notes/corrections.md`).

Meko's own dashboard figures for the benchmark datapacks (`datapack_metrics`, six runs) put "context
saved" at 86-91% and "relevant" results at 15-19%. Read them with care: the agents' actual
input tokens went **up** in both Ratchet set-ups. What costs no model tokens is the review itself.
<!-- RESULTS:END -->

### The benchmark's method

`ratchet bench` runs six features on the demo project `tiny-ledger` (a shared-expenses API),
alternating Claude Code and Kiro CLI, in two set-ups:

- **silo** (before): Claude Code's `CLAUDE.md` holds the full current rulebook; Kiro reads an
  `AGENTS.md` copied months ago. A new decision is written into the rules file of the agent that was
  told.
- **meko** (after): the datapack holds the standards, each agent's file is a pointer, and a new
  decision is saved to the datapack as a memory and approved.

Decisions are made after T1 (told to Claude Code: D1, list endpoints paginate), T2 (to Kiro: D2,
deletes are soft) and T3 (to Claude Code: D3, route modules export `docs`). No file shows a decision
when the other agent's next task starts, and no prompt mentions one, so T2–T6 test whether one agent
follows what the other was told. Prompts and models are the same in both set-ups.
**Scoring never asks Meko:** a ground-truth checker holds every rule and every decision made so far.
On violations or failing tests that checker's findings go back to the agent, up to two rework rounds
(`ratchet review` runs afterwards and only records its result). How
often each agent called Meko is read from Claude Code's and Kiro's own event streams, so an agent
that silently lost its Meko connection cannot pass as a clean run.

A third set-up, **shared**, is one current rulebook that both tools read
(`--conditions shared,meko --scenario scenario-v4.json`).

The scenario is `demo/scenario.json`; the old Kiro file is `demo/silo/AGENTS.md`. The runs are in
`results/`, and the write-ups, including the negative results, are in `notes/`.

## When do you need this?

A fair alternative is one rules file in git that every tool reads. We measured it: six new features,
three new decisions, two runs per set-up, planned before the run
([write-up](notes/bench-v4-results.md)).

| Other agent's decision, broken on first try | One shared rules file | Ratchet |
|---|---|---|
| Broken / chances | **0 / 14** | **1 / 12** |

Ratchet also used about 2.5 times the Claude Code input tokens and more Kiro credits (its second run
stopped at the last task, when Kiro's free monthly limit ran out; `node scripts/rescore-v4.mjs`
re-scores the five tasks it finished). So:

| Your situation | Use |
|---|---|
| One repository, one branch, and somebody writes each decision into the file | **The file.** It is simpler and cheaper. |
| An agent is working on a branch cut before the decision | Ratchet: the file reaches it only after a merge and a pull |
| The same decisions must hold in several repositories | Ratchet: another repository copies `.ratchet.json` and runs `ratchet join`. In a staged one D1 blocked in review ([log](results/live-session.md)); no agent was run there |
| Decisions are made in a chat, and should reach the team only once a person agrees | Ratchet: the agent saves a proposal, a person approves it |
| You need to know which rule blocked a change and where it came from | Ratchet: every review leaves a trace in Meko |

The last four rows are how it is built, each shown once or by construction. The benchmark does not
measure them.

## How it works

```
             +---------------- one Meko datapack: ratchet/<project> ----------------+
             | knowledge: standards, ADRs, API conventions, team decision log       |
             | memory:    decisions learned in sessions       (proposed -> approved)|
             | conversations with reasoning and plan          (decision traces)     |
             | artifacts: rule index, review reports                                |
             +-------^------------------^-----------------------^-------------------+
       context_search|                  | context_search        | artifact_get, promoted memories,
       memory_add    |                  | memory_add            | artifact_put, conversation_add_message
                Claude Code          Kiro CLI              ratchet review (gate)
                (CLAUDE.md:          (.kiro/steering:      blocks approved rules,
                 a pointer)           a pointer)           warns on proposed ones
```

1. **Codify** (`ratchet init`): creates the datapack, uploads `standards/*.md` into its knowledge
   base, stores every machine-checkable line as one rule-index artifact, and writes a short pointer
   file for each agent (`CLAUDE.md`, `AGENTS.md`, `.kiro/steering/team-context.md`). No rules are
   copied into the pointers, so there is nothing to drift. Text you already have in those files is kept:
   the pointer is added under it, between two markers.
2. **Learn once** (the agent's own `memory_add`, or `ratchet learn`): a decision is saved as a
   memory, a *proposal*, which reviews warn on. `ratchet pending` shows which files its check would look
   at, which it would skip, and which would fail today. A person approves it (`ratchet approve`), which promotes it with
   `memory_promote` and rebuilds the datapack's **team decision log** (`team-decision-log.md`) from
   Meko's promoted memories.
3. **Decisions first, then search**: before coding, each agent fetches the decision log with one
   fixed `context_search` ("team decision log"), then searches for the standards its task needs.
4. **Review** (`ratchet review`): reads every machine-checkable rule from Meko (rule-index artifact,
   promoted memories, pending proposals), runs each rule's check on the added lines and new files,
   and records the review: a conversation turn with its reasoning and plan, and the report as an
   artifact (`ratchet report <hash>`, or `artifact_get` from an agent). Exit code 1 if an approved
   rule is broken, so it works as a git hook ([examples/pre-push](examples/pre-push)).
5. **Reviews teach**: a blocked review saves one memory per broken rule, and the decision log gains a
   list of the rules reviews have found broken, so the next agent reads them before it starts (whether
   that makes it break them less was not measured). A memory contributes only a rule id; the words come
   from the approved rule.
6. **Rules can go** (`ratchet retire R6`): a person retires a standard that a newer decision replaces,
   and the decision log tells agents not to follow it.
   It is a line in `.ratchet.json`, read from the base commit, so no memory and no change under review
   can switch a rule off.

A staged run of these on a real local Meko: [results/features-live.md](results/features-live.md).

Rules are plain text that people and agents read. Each carries one line a program can check:

```
### R2 Log through log()
Never call `console.*` outside `src/lib/log.js`. Use `log(level, message, fields)`.
ratchet-check: {"id":"R2","title":"Log through log()","files":"src/**/*.js","exclude":"src/lib/log.js","forbid":"console\\.(log|info|warn|error|debug)\\("}
```

Checks: `forbid` (a pattern in added lines), `require` (a pattern a matching file must contain,
optionally only `when` it contains another), `name` (file-name pattern for new files) and `sibling`
(a new file needs a companion, such as its test). The line travels with the rule into memories and
promoted memories, so a decision carries its own check.

## What did not work

- **Search for a merge gate.** The first review agent asked Meko which rules applied to each changed
  file. Over 18 benchmark reviews it retrieved on average 65% of the applicable rules (worst case
  22%; 69% and 33% in the 0.2 runs) and pulled 13,000–47,000 context tokens to do it, although the
  three standards files are only 7 KB. Ranked search is the right tool for an agent looking for
  help and the wrong one for a gate that must not skip a rule. The reviewer now reads the whole rule
  set.
- **Agents searching on their own.** Ratchet 0.1 left it to each agent to query Meko; new decisions
  almost never came back (see below). Hence the fixed query for a decision log.
- **Trusting a list to be complete.** `memory_get_all` returns only the newest 20 memories and takes
  no page (local Meko 1.20261126.1: 20 of 130). `pending` and the lesson counts would have lost the
  rest; Ratchet now pages through the REST listing.
- **A first benchmark that measured nothing.** Its decisions were already visible in the code, so
  both set-ups just copied them (`notes/bench-v1-findings.md`).

## Meko features used

| Meko | What Ratchet does with it |
|---|---|
| Datapack | One per project: `ratchet/<project>` |
| Knowledge base (`knowledgebase_upload_document`) | Standards, ADRs, API conventions, and the team decision log |
| `context_search` | Agents fetch the decision log, then the standards for their task |
| `memory_add` | Decisions learned in a session, attributed to the agent that learned them; one lesson per rule a blocked review found broken |
| `memory_promote` | A person's approval turns a proposal into shared, blocking knowledge |
| Promoted and unpromoted memory listings (REST) | The reviewer reads approved decisions and pending proposals; the decision log is rebuilt from them |
| Artifacts (`artifact_put`, `artifact_get`) | The complete rule index; every review report |
| Conversations with `reasoning` and `plan` | Every review and every codify step is a traced turn (`ratchet trace`) |
| `datapack_metrics` (`ratchet metrics`) | Context size and relevance as Meko reports them |
| Several agent connections | Claude Code and Kiro CLI on the same datapack |

## How it maps to Challenge 1

| Challenge 1 asks for | Ratchet does | Meko used |
|---|---|---|
| Codify team context | `ratchet init` turns standards, ADRs and API conventions into a datapack and a rule index | knowledge base, artifacts |
| One memory, every coding agent | Claude Code and Kiro CLI read the same decision log before they code | `context_search`, agent connections |
| Learn once | An agent saves a decision; a person approves it; every agent gets it | `memory_add`, `memory_promote` |
| Run the lifecycle | Propose, approve, retire, review, trace | memory listings, conversations, `datapack_metrics` |

**Not used, and why.** Only local Meko was run: Meko Cloud and its YugabyteDB/SQL side are untried
(no account or key was available), so there is no Postgres blending. Only Claude Code and Kiro CLI
are tested. For Cursor or Codex, `meko agent connect` is the documented route and `ratchet init
--agents` writes a generic `AGENTS.md` pointer; that is **untested**.

## Run it

Needs Node 22+, git and Meko. Ratchet and local Meko are free; the agent steps use your own Claude
Code and Kiro plans.

```bash
# 1. Meko, locally (open source, no account): https://github.com/yugabyte/meko
curl -fsSL https://mekodata.ai/install.sh | sh
meko start

# 2. Ratchet (`npm install -g github:Khozhijon/ratchet` gives you a `ratchet` command; or clone it)
git clone https://github.com/Khozhijon/ratchet && cd ratchet
npm test                       # tests run against an in-memory stand-in for Meko

# 3. A throwaway project: codify its standards
R="$PWD"
cp -R demo/tiny-ledger /tmp/tiny-ledger && cd /tmp/tiny-ledger
git init -q -b main && git add -A && git commit -qm start
node "$R/bin/ratchet.js" init --project tiny-ledger --agents claude,kiro
git add -A && git commit -qm "team context lives in Meko"

# 4. Break a rule, and let the reviewer catch it (no agent needed: this is the 2-minute path)
#    expected: it prints the broken rules and exits 1
printf "export const routes = [];\nconsole.log('hi');\n" > src/routes/demo.js
node "$R/bin/ratchet.js" review          # exits 1: R2 and R7

# 5. Point your agents at Meko, then work
meko agent connect claude
meko agent connect kiro

# 6. The people side (CI: examples/github-action.yml runs the review on pull requests; untested on a hosted runner)
node "$R/bin/ratchet.js" review --base main      # a whole branch; examples/pre-push does this on push
node "$R/bin/ratchet.js" learn --id D1 --title "Lists paginate" --text "Every list answers items and nextCursor." \
  --check '{"files":"src/routes/*.js","when":"items","require":"nextCursor"}'   # what an agent does with memory_add
node "$R/bin/ratchet.js" pending                 # decisions waiting, with their check lines
node "$R/bin/ratchet.js" decisions               # every approved one, read directly (no search)
node "$R/bin/ratchet.js" approve D1             # now it blocks
node "$R/bin/ratchet.js" trace <conversation-id> # which rules a review used
```

See the drift between two copied rules files (from the repo folder):

```bash
mkdir -p /tmp/drift && cat demo/tiny-ledger/standards/*.md > /tmp/drift/CLAUDE.md
cp demo/silo/AGENTS.md /tmp/drift/
(cd /tmp/drift && node "$R/bin/ratchet.js" drift)   # 6 of 10 rules have drifted
```

To repeat the two-agent session (uses your Claude Code and Kiro CLI sign-ins), from the repo
folder: `node scripts/live-session.js setup`, then `claude`; review, merge and approve in
`/tmp/ratchet-live/app`; then `kiro-parallel`.

The benchmark (uses your own Claude Code and Kiro CLI sign-ins and credits):
`node bin/ratchet.js bench --repeat 3 --out results`.

Ratchet talks to Meko at `MEKO_URL` (default `http://127.0.0.1:7777`) with `MEKO_TOKEN` or the local
install's `~/.meko/client.token`.

## Limits

- Checks are patterns. A decision that cannot be written as one still reaches the agents through the
  log, but the reviewer cannot enforce it, and a pattern can be satisfied without meeting its intent:
  a comment containing `nextCursor` passes the pagination check.
- Which files a rule looks at is also a pattern. In the session above Claude Code put pagination in a
  helper, so `members.js` never mentions `items` and D1's check did not look at it.
- Agents get the decision log through ranked search. In a check on local Meko with generated
  decisions, the fixed query returned all of 10, 20 and 30 of them
  ([results/decision-log-scale.json](results/decision-log-scale.json)). Beyond 30 is untested;
  `ratchet decisions` reads them without search.
- A memory that reuses a rule id is checked beside the first, so reusing an id cannot weaken a rule.
  Replacing a standard is two steps by a person: approve the new decision, then `ratchet retire` the old
  one. Only standards can be retired this way, not approved decisions.
- The list of broken rules grows with use and is never trimmed yet.
- A hosted CI runner cannot reach a Meko that runs on your own machine.
- Decisions are read live from Meko. Standards are not, for the reviewer: its rule index is pinned in
  `.ratchet.json`, so after editing a standards file run `ratchet init` and commit; an old branch or a
  joined repository keeps the old index until it takes the new file. (The review reads that file from
  the base commit, so a change cannot swap its own rules.)
- Only lines with `ratchet-check` are enforced. The demo's ADR and API-convention files have none:
  agents read them, the reviewer does not.
- Approval is a team convention, not a lock: an agent connected to Meko could call `memory_promote`
  itself. Meko's activity log would show who did.
- A comment that mentions the required word no longer satisfies a `require` check (JavaScript and TypeScript files; other file types are still read as plain text).
- The reviewer reads every approved decision (pages of 100; tested with 230 on the stand-in, not on a real Meko with that many).
- Only local Meko has been run. Meko Cloud (datapacks on YugabyteDB) has not been tried.
- One demo project, one small model per agent, two or three runs per set-up.
- On one branch it did not beat one shared rules file, and cost more (above).

## Code

| Path | What |
|---|---|
| `src/meko.js` | Meko client: MCP over Streamable HTTP and REST, no dependencies |
| `src/rules.js` | Rule check lines, glob matching, diff parsing, the checker |
| `src/review.js` | The review agent |
| `src/learn.js` | Propose and approve decisions, rebuild the decision log |
| `src/init.js` | Codify a project, agent pointer files, drift report |
| `src/agents.js` | Headless Claude Code and Kiro CLI adapters, each given Meko through its own per-run MCP config |
| `src/bench.js` | The before/after benchmark |
| `src/report.js` | Combines every run into the results tables |
| `src/site.js` | The live page |
| `scripts/live-session.js` | The traced two-agent session |
| `scripts/verify-claims.mjs` | Recomputes the benchmark numbers in this README from the raw results |
| `demo/` | `tiny-ledger`, its standards, the scenario, the old Kiro rules file |
| `test/` | Tests and an in-memory Meko stand-in |

No runtime dependencies.

## Credits

Lead developer: Khozhijon. I led the project from idea to submission and directed an AI
pair-programmer (Claude Code) that helped write the code, which I reviewed and tested.

Meko is by Yugabyte (Apache 2.0). Ratchet is MIT-licensed.
