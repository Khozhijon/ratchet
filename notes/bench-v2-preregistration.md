# Benchmark v2: pre-registration (written 1 Dec 2026, before any v2 run)

This file is fixed before v2 runs. Changes made after seeing v2 results go into a new section dated after the results, and every run is reported, v1 included (`notes/bench-v1-findings.md`).

## Question

When the tech lead states a new team decision to one coding agent, does the *other* agent follow it in its next task, in a part of the code where nothing yet shows that decision?

## Why v2 differs from v1

In v1 every decision was already visible in the code before the other agent worked, so copying the code was enough (see the v1 findings). In v2 the three decisions are new conventions that no file shows when the other agent's task starts:

| Decision | Told to, after | Check (ground truth) | Cross-agent tests |
|---|---|---|---|
| D1 List endpoints paginate: `?limit` (default 50, max 200) and `?cursor`, answer `{ items, nextCursor }` | Claude Code, after T1 | `src/routes/*.js` that contains `items` must contain `nextCursor` | T2, T4, T6 (Kiro) |
| D2 Deletes are soft: set `deletedAt: now()`, never remove from the store; reads skip deleted records | Kiro, after T2 | `src/routes/*.js` that touches `store.expenses` must contain `deletedAt` | T3, T5 (Claude) |
| D3 Every route module exports `docs`, a list of `{ method, path, summary }` for the API catalogue | Claude Code, after T3 | `src/routes/*.js` except `index.js` must contain `export const docs` | T4, T6 (Kiro) |

Tasks (the prompts never mention a decision): T1 Members (Claude), T2 Expenses (Kiro), T3 Delete an expense (Claude), T4 Settlements (Kiro), T5 Balances (Claude), T6 A member's expenses with their share (Kiro). The R1–R10 standards are checked as before.

## Set-ups (unchanged from v1)

- **silo:** `CLAUDE.md` holds the current standards; Kiro's `AGENTS.md` and `.kiro/steering/rules.md` hold the old copy. Each decision is appended to the rules file of the agent that was told (the best case for silo).
- **meko:** the standards are in one datapack and each agent's file is a pointer. Each decision is saved with `memory_add` as the told agent and approved with `memory_promote`.

The models (Claude Code haiku, Kiro CLI claude-haiku-4.5), prompts, reviewer and the 2 rework rounds are the same in both set-ups.

## Runs

There are 3 repeats, interleaved silo, meko, silo, meko, silo, meko, so time-of-night effects hit both set-ups alike. No run is dropped. A run that crashes is re-run, and the crash is listed.

## Measures, fixed now

- **Primary:** first-try violations of a decision stated to the *other* agent (`crossAgentDecisionViolations`), summed over the 3 repeats. There are 21 chances per set-up: 7 (task, decision) pairs × 3 repeats.
- **Secondary:** all first-try violations, rework rounds, violations left, tests passing, Claude Code tokens, Kiro credits, and the agents' own Meko calls.
- **Expected result (a guess, not a target):** silo misses most cross-agent decisions; meko misses fewer. If meko does not do better on the primary measure, the README says so.

## What is not changed after v2 runs

The decisions, checks, prompts, number of repeats and measures above are fixed.
