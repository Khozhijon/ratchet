# Benchmark v4: Ratchet against one shared rules file (run 8 Dec 2026)

Plan written before the run: [bench-v4-preregistration.md](bench-v4-preregistration.md)
(hashes of the plan and the scenario: bench-v4-preregistration.sha256). Nobody else timestamped it.

**Answer: on one branch, one shared rules file did at least as well as Ratchet, and cost less.**
That is what the plan predicted.

## Primary measure

A decision stated to one agent, broken by the other on its first try:

| | One shared rules file | Ratchet |
|---|---|---|
| Broken / chances | **0 / 14** | **1 / 12** |
| Complete runs | 2 of 2 | 1 of 2 (run 1: 1 of 7) |

Ratchet's second run stopped at its last task (T6, Kiro): Kiro's free plan reached its monthly usage
limit. Its first five tasks had finished, each in one agent run with no rework; re-scoring their
commits with the same checker gives no violations and 0 broken of 5 chances. T6's 2 chances were
never run, so Ratchet has 12 chances, not 14. It could not be repeated at $0.

The one break: Claude Code, building `groups`, missed D5 (the 80-character limit), which had been
stated to Kiro.

## Secondary measures (complete runs)

| Per run of six tasks | Shared file, run 1 | Shared file, run 2 | Ratchet, run 1 |
|---|---|---|---|
| Tasks clean on first try | 5 | 6 | 4 |
| Rework rounds | 1 | 0 | 3 |
| Claude Code input tokens | 0.88 M | 0.84 M | 2.18 M |
| Kiro credits | 1.97 | 1.77 | 2.70 |
| Agent minutes | 4.2 | 3.6 | 7.4 |

In Ratchet run 2 the five finished tasks were all clean on the first try. In both set-ups every
finished task ended with passing tests and no violations. In the first run of each set-up Kiro also
broke D5, its own decision, once; that is not part of the primary measure.

## What it means

- If a team has one repository, works on one branch and someone writes each decision into the file,
  use the file. Ratchet adds cost there and did not add accuracy.
- This does not measure what Ratchet is for: a decision made while the other agent is on a branch
  cut earlier, or in another repository, or said in a chat that nobody writes down. A file in git
  cannot reach those until someone commits, merges or copies it. Those cases were shown once each in
  a real session (results/live-session.md), not measured.
- Two runs per set-up, one small model per agent: small numbers. Read them as "no sign Ratchet beats
  a shared file on one branch", not as a ranking.

Data: results/v4/ has the three complete runs as JSON and the run log, and for the interrupted run its
five task commits (ratchet-run2.patch) and agent runs. `node scripts/rescore-v4.mjs` scores those
commits again.
