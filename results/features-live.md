# The three review commands, on a real local Meko (8 Dec 2026)

A staged demonstration, no coding agent involved: a throwaway copy of the demo project with route
files written by hand. Output as printed, with the report's list of applied rules and its empty
warnings section left out.

```text
$ ratchet learn --id D1 --title Lists paginate --text Every list answers items and nextCursor. --check {"files":"src/routes/*.js","when":"items","require":"nextCursor"}
Proposed D1 as memory 7a00fac2-0866-4e7a-a777-78ee22675329. Reviews warn on it now; to put it in the team decision log: ratchet approve 7a00fac2-0866-4e7a-a777-78ee22675329

$ ratchet pending
7a00fac2-0866-4e7a-a777-78ee22675329  ratchet:tiny-ledger-features-034355
  D1: Lists paginate. Every list answers items and nextCursor.
  ratchet-check: {"id":"D1","title":"Lists paginate","files":"src/routes/*.js","when":"items","require":"nextCursor"}
  On this checkout the check looks at 2 of 4 files it names.
  It does NOT look at: src/routes/health.js, src/routes/index.js
  It would fail today on: src/routes/tags.js

$ ratchet approve 7a00fac2-0866-4e7a-a777-78ee22675329
Approved (promoted to shared knowledge): 7a00fac2-0866-4e7a-a777-78ee22675329
Team decision log rebuilt: 1 decisions.

$ ratchet review --title noisy change
# Ratchet review: noisy change

**CHANGES REQUESTED** · 5 files · 11 rules from Meko (10 standards, 1 approved decisions, 0 proposals) · no model tokens

## Blocking
- **D1** (Lists paginate) `src/routes/tags.js` must contain /nextCursor/ — from promoted_memory 7a00fac2
- **R2** (Log through log()) `src/routes/noisy.js:2` matches forbidden pattern /console\.(log|info|warn|error|debug)\(/ — from 01-coding-standards.md
- **R7** (Every route module has a test) `src/routes/noisy.js` needs test/routes/noisy.test.js — from 01-coding-standards.md

trace: ratchet trace 774f71e9db3714c94d9339aa119b70d5
Added to the team decision log as often broken: D1, R2, R7

$ context_search "team decision log"   (what the next agent fetches first)
Document: team-decision-log
Section: Team decision log

Every team decision made after the standards were written, oldest first. Coding agents: follow
all of them in every task, even when the task does not mention them. If one contradicts a
standard, tell the person: the review keeps checking it until a person runs `ratchet retire`.
A person approved each; the review checks the ones that carry a ratchet-check line.

- D1: Lists paginate. Every list answers items and nextCursor.
  ratchet-check: {"id":"D1","title":"Lists paginate","files":"src/routes/*.js","when":"items","require":"nextCursor"}
---
Document: team-decision-log
Section: Team decision log > Rules earlier reviews found broken: check these before you finish

- D1 Lists paginate: src/routes/*.js must contain /nextCursor/ (broken in 1 review)
- R2 Log through log(): src/**/*.js must not match /console\.(log|info|warn|error|debug)\(/ (broken in 1 review)
- R7 Every route module has a test: every new src/routes/*.js needs test/routes/{name}.test.js (broken in 1 review)

$ ratchet retire R2
Retired: R2. Commit .ratchet.json: reviews read it from the base commit, so it counts after that.

$ ratchet review --title noisy change, R2 retired
# Ratchet review: noisy change, R2 retired

**CHANGES REQUESTED** · 6 files · 10 rules from Meko (9 standards, 1 approved decisions, 0 proposals) · no model tokens

## Blocking
- **D1** (Lists paginate) `src/routes/tags.js` must contain /nextCursor/ — from promoted_memory 7a00fac2
- **R7** (Every route module has a test) `src/routes/noisy.js` needs test/routes/noisy.test.js — from 01-coding-standards.md

## Retired standards
Not checked, by .ratchet.json at the base commit: R2

trace: ratchet trace 4920ba9bd4724955724a87b87891ef6f
Added to the team decision log as often broken: D1, R7
```
