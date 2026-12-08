# Corrections to earlier write-ups

`bench-v2-results.md` is left as written on 1 Dec 2026, because `bench-v2-preregistration.sha256`
records its hash.

- It says "Both agents did call Meko, 12-16 searches per run". The searches counted are **Claude
  Code's only**. Kiro CLI's event stream shows its Meko calls as unnamed `mcp` calls (67 in the 0.1
  runs), so we cannot say how many of them were searches.
- Rework feedback in the benchmark came from the ground-truth checker, not from `ratchet review`,
  which ran after each task and only recorded its result.
