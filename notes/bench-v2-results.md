# Benchmark v2 results (pre-registered), and the follow-up v3 plan

## v2 result (as pre-registered in `bench-v2-preregistration.md`)

Run: `results/bench-2026-12-01-07-21.{json,md}`, 3 interleaved repeats, scenario `demo/scenario.json` (v2).

| | silo (3 runs) | meko (3 runs) |
|---|---|---|
| **Primary: decisions told only to the other agent, broken on first try (of 21)** | **17** (6, 6, 5) | **15** (5, 5, 5) |
| All first-try violations | 18 | 19 |
| Rework rounds | 12 | 13 |
| Violations left after rework | 0 | 0 |
| Tests passing | 18/18 | 18/18 |
| Claude Code input tokens | 4.77 M | 6.79 M |
| Kiro credits | 8.99 | 12.01 |
| Agent calls to Meko (searches) | 0 | 143 (42) |

**Pre-registered conclusion: Ratchet as built (agents search Meko with their own queries) made almost no difference. 15 vs 17 of 21 is within run-to-run noise. Meko runs cost about 40% more Claude Code tokens and about 34% more Kiro credits.**

## Why (diagnosis, run after v2 with no agent and no credits)

- Both agents did call Meko, 12–16 searches per run (`agentMekoCalls`). Kiro's own plan says it searched "team context ... for coding standards and architecture patterns".
- `scripts/probe-retrieval.js` on the meko #3 datapack (`results/probe-meko3.txt`): a generic query returns 1–3 chunks above Meko's relevance cutoff, all standards and ADRs, and **no decision**. The decisions come back only when the query names them ("team decision D1 D2 D3", "pagination nextCursor"), and an agent starting a new task cannot know to ask for them.
- After promotion a decision is no longer listed by `memory_get_all` (0 memories), and knowledge search cannot filter by `source: memory`. Meko's REST `GET /promoted-memories` does list them all.

## Change made after v2 (Ratchet 0.2: the team decision log)

- On every approval Ratchet rebuilds one knowledge document, `team-decision-log.md`, from `GET /promoted-memories`, so Meko stays the source of truth. The previous copy is removed first.
- Each agent's pointer file now says: first `context_search` "team decision log" (limit 20) and follow every decision; then search for the task.
- Checked on real Meko with no agent (`scripts/probe-decision-log.js`, `results/probe-decision-log.txt`): after each approval the fixed query returns every decision so far (D1; D1–D2; D1–D3). The generic query still returns none.

## v3 plan (written before v3 runs; exploratory, not independent)

- Ratchet 0.2, meko condition only, 3 repeats, the same v2 scenario, prompts, models and checks.
- **Caveat:** the change was designed after seeing v2 on these same tasks, so v3 is an exploratory follow-up, not a fresh test. The README will say this.
- Baseline: the 3 v2 silo runs. The silo set-up does not use Ratchet, so the change cannot affect it. It is not re-run because Kiro's free tier has about 23 credits left this month, and a full re-run needs about 21.
- Same primary measure: cross-agent decisions broken on the first try, of 21. Every v3 run is reported, whatever the result.
