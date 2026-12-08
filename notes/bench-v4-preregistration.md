# Benchmark v4: Ratchet against one shared rules file (written before the runs, 8 Dec 2026)

**Question.** The reviewers' open one: why not one rules file in git that both tools read?

**Set-ups.**
- `shared`: one current rulebook, read by Claude Code and Kiro CLI; a decision is written into it
  the moment the tech lead states it, on the one branch everybody works on. This is the best case
  for a rules file.
- `meko`: Ratchet as it is in this commit (pointer files, team decision log, reviewer).

**Tasks.** Six new features (categories, templates, groups, reminders, budgets, goals) and three new
decisions (D4 API version, D5 text length limit, D6 currency): `demo/scenario-v4.json`. None of them
was used while Ratchet was designed.

**Agents.** Claude Code (Haiku) for T1, T3, T5; Kiro CLI (claude-haiku-4.5) for T2, T4, T6, as in
the earlier runs. (A cheaper Kiro model, `qwen3-coder-next`, was tried once on two of the old v2
tasks and dropped: one task cost 1.6 credits and nine minutes.)

**Runs.** Two per set-up, alternating: what the remaining free Kiro credits allow. Every completed run
is reported. A run that fails for a reason outside the task (sign-in, quota, Meko down) is noted.

**Primary measure.** A decision stated to one agent, broken by the other on its first try, counted by
the ground-truth checker (7 chances per run, 14 per set-up).

**Secondary.** Rework rounds, tasks clean on first try, Claude input tokens, Kiro credits.

**Prediction.** On one branch, `shared` does as well as Ratchet or better, because the file is in
front of both agents. Ratchet's case (branches cut before the decision, other repositories) is not
what this measures: a file in git cannot reach those by construction.
