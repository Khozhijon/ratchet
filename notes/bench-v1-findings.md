# Benchmark v1: result and what it shows (1 Dec 2026)

Run: `results/bench-2026-12-01-06-25.{json,md}` (silo then meko, the 6 tasks of `demo/scenario-v1.json`, Claude Code haiku + Kiro CLI claude-haiku-4.5, one repeat).

| | silo | meko |
|---|---|---|
| Rule violations on first try | 0 | 3 (R4 on T3; R6 and D3 on T6) |
| Rework rounds | 0 | 2 |
| Violations left | 0 | 0 |
| Tests passing | 6/6 | 6/6 |
| Claude Code input tokens | 1.15 M | 1.94 M |
| Kiro credits | 1.71 | 3.04 |
| Agent calls to Meko (searches) | 0 | 37 (14) |

**v1 shows no benefit from the shared datapack. Meko cost more tokens, and in this one run it came out worse.** This run is reported as it is.

## Why v1 cannot measure the claim

- The claim is that a decision told to one agent is followed by the other. Every v1 decision (D1 `newId()`, D2 `audit()`, D3 money helpers) and most standards already existed in the code: `src/lib/id.js`, `audit.js` and `time.js` were there, and `health.js` used `now()`. The silo agents copied the patterns from the code. Even Kiro, whose old `AGENTS.md` says the opposite of R6, used `now()`. So the rules files were never the deciding input.
- The checks only forbid things that Haiku rarely writes in this code base (`randomUUID`, `Math.floor` in routes). So a decision gets "followed" even when the agent never heard of it.
- There was one repeat per condition. The meko-side misses (R4 on T3, R6 and D3 on T6) came from one sample of Haiku.

## Two harness bugs found and fixed before this run (not after)

- The agents' MCP config sent `Authorization: Bearer ` with an empty token, so local Meko answered 401. The first T1 check "passed" with the agent never reaching Meko. Fix: `mekoServer()` sends the header only when there is a token.
- Claude's runs now use `stream-json`, and Kiro's `usedTools` are parsed. Each row records the agent's own Meko calls, and a run whose Meko server did not connect fails instead of scoring as clean.

## Also seen

- The review agent's retrieval recall per task was 0.40–0.83 (mean about 0.69). Meko's own relevance metric was 6%. The per-file queries return a lot of noise.
