# Ratchet: presentation text (the HackerEarth "Presentation" upload)

Ten slides, exported to PDF. The numbers are from `results/report.json` (1 Dec 2026).
The design is plain, with a dark title band and one idea per slide; the visuals listed are what goes on each slide.

---

## 1. Ratchet
**Teach a standard once. Every coding agent follows it.**
ContextCon: Remember Everything · Challenge 1: One Memory, Every Coding Agent
Lead developer: Khozhijon

## 2. The problem
- A team with two coding agents keeps two rules files: `CLAUDE.md` and `AGENTS.md` / `.kiro/steering`.
- They drift apart. In the demo team, 6 of 10 rules are missing from Kiro's file, and 1 rule contradicts the other file.
- A decision told to one agent stays in that session, so the other agent repeats the mistake.
- The cost is rework rounds, repeated prompts, and tokens.
Visual: the `ratchet drift` table.

## 3. The idea
One Meko datapack per project holds:
- **Knowledge:** style guide, ADRs, API conventions (uploaded once)
- **Memory:** decisions learned in sessions (proposed → approved)
- **Conversations:** reasoning and plan for every review (decision traces)
- **Artifacts:** review reports
Claude Code and Kiro CLI both connect over MCP. A review agent gates every merge.
Visual: the architecture diagram from the README.

## 4. How it works
1. **Codify:** `ratchet init` uploads the standards and writes a short pointer file for each agent. No rules are copied.
2. **Learn once:** a decision is saved as a memory (`memory_add`) and is visible to every agent at once.
3. **Approve:** a person runs `ratchet approve`, which calls `memory_promote` and rebuilds the team decision log.
4. **Decisions first:** each agent fetches the log with one fixed `context_search`, then searches for its task's standards.
5. **Review:** every finding cites its source chunk or memory, and the review is saved as a trace and an artifact.

## 5. Rules people and programs both read
```
### R2 Log through log()
Never call console.* outside src/lib/log.js.
ratchet-check: {"id":"R2","files":"src/**/*.js","exclude":"src/lib/log.js","forbid":"console\\.(log|...)\\("}
```
- Check types: `forbid`, `require` with `when`, `name`, `sibling`.
- The check line survives chunking, memory, promotion and Meko Cloud, so there is no side store.

## 6. Meko, all of it
| Meko feature | Use in Ratchet |
|---|---|
| Datapack | `ratchet/<project>` |
| Knowledge base and hybrid search | Standards and ADRs |
| `context_search` | Per-file rule retrieval |
| `memory_add` / `memory_promote` | Proposal → approved team knowledge |
| Conversations + reasoning + plan | Decision trace for every review |
| `artifact_put` | Review reports |
| `datapack_metrics`, token savings | Context size and tokens saved |
| Multiple agent connections | Claude Code and Kiro CLI on one datapack |
Meko Cloud runs datapacks on YugabyteDB (Postgres). The same code works there by changing `MEKO_URL`.

## 7. The benchmark
- Six features on `tiny-ledger`, alternating Claude Code (Haiku) and Kiro CLI.
- Three decisions are stated mid-way, each to one agent only: list endpoints paginate, deletes are soft, and route modules export `docs`. No file shows them yet.
- That makes 21 chances per set-up (7 task–decision pairs × 3 runs). A ground-truth checker scores every run and never asks Meko.
- The prompts, models and reviewer are the same in every set-up.

## 8. Results, including what failed
| | Rules file per tool | Ratchet 0.1 | Ratchet 0.2 |
|---|---|---|---|
| Other agent's decision broken on first try (of 21) | 17 | 15 | **2** |
| Rework rounds | 12 | 13 | **4** |
| Tasks clean on first try (of 18) | 6 | 5 | **14** |
| Claude Code input tokens | **4.77 M** | 6.79 M | 5.51 M |
| Kiro credits | **8.99** | 12.01 | 11.85 |
- 0.1 was the pre-registered test, and its answer was no. The agents' own queries never surfaced a decision added later.
- 0.2 adds a team decision log that Meko rebuilds on every approval and every agent fetches first. It is an exploratory follow-up on the same tasks.

## 9. Built to use
- Zero runtime dependencies, Node 22, MIT license. 21 tests run against an in-memory Meko stand-in.
- `ratchet review` exits 1 on a broken approved rule, so it works as a pre-commit hook or CI step.
- It costs $0 on local Meko, and switches to Meko Cloud with one URL.
- Next steps: GitHub PR comments, a Codex and Cursor pointer file, and context-gap reports from `datapack_metrics`.

## 10. Credits
Lead developer: Khozhijon. I led the project from idea to submission and directed an AI pair-programmer (Claude Code) that helped write the code, which I reviewed and tested.
Meko by Yugabyte (Apache 2.0). Repo: github.com/Khozhijon/ratchet (published after approval).
