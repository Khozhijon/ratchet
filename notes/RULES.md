# ContextCon: Remember Everything — rules digest

Read 30 Nov 2026 with the Playwright skill. Raw page text is in `notes/raw/` (`landing.json`, `challenge.json`).

- Landing page: https://www.hackerearth.com/lp/challenges/contextcon
- Challenge page: https://www.hackerearth.com/community/challenges/hackathon/contextcon-remember-everything/
- Organiser: Yugabyte (YugabyteDB, Meko), hosted on HackerEarth. Help: support@hackerearth.com; page contact anushree.hn@hackerearth.com.
- There is **no separate official-rules document**. HackerEarth's general terms of service apply.

## Dates

- Build: 7 Nov 2026 to **17 Jan 2027, 11:59 PM PT** ("Demo video, repository and documentation").
- Judging 18–24 Jan 2027 ("Yugabyte experts review every submission").
- Final Demo Day: date TBD; "Finalists demo their builds live to the judges, online." (The user may have to present live if he is a finalist.)
- Winners: Feb 2027, announced live online and on the page.
- Submissions can be edited after publishing, before the deadline (challenge FAQ 13).

## Eligibility

- Landing FAQ: "Developers from anywhere in the world, aged 18 or older. Students, professionals and indie builders are all welcome."
- Challenge FAQ 1: "open to working professionals and early-career developers who are interested in building AI-powered applications using Meko." (The landing page names students explicitly.)
- Teams of 1–4; solo allowed. Free to enter. Online.
- Registration asks for: "Name, email, company, LinkedIn profile and GitHub profile." (Company: the user can put Hult International Business School / student.)
- No AI-tool restriction. Meko must be the context layer: "Yes. Your project should use Meko as its context layer. You can pair it with your preferred AI models and development tools."
- No language restriction stated.

## Prizes ($10,000 total)

Grand prize $4,000 (best overall: "collective memory in action: agents that learn, share and improve over time"), runner-up $2,500, second runner-up $1,500, **Best use of shared memory $1,000** ("Agents that build on each other's learning, with a clear decision-trace story"), People's choice $1,000 (community vote). All five open to every theme. Payment terms are not stated.

## Themes (pick one at submission)

Eight: 1 One Memory, Every Coding Agent (coding agents / ADLC); 2 Never Solve It Twice (support); 3 Remember the Attacker (fraud); 4 Campaigns That Know the Customer (marketing); 5 The Planner That Remembers (finance); 6 Patient Context, Governed (medical); 7 Show Your Work (auditability); 8 Do More With Fewer Tokens (token efficiency).

**Our theme: Challenge 1.** Its brief, in short:
- Objectives: codify standards, ADRs and conventions into one datapack; connect **at least 2 different coding agents** to the same datapack; show a decision learned in one agent's session followed automatically by a different agent; take a feature from design to merged code with agents that keep context throughout.
- Meko features named: datapack, knowledge base (style guides, ADRs, API conventions), memory (`memory_add`), `meko agent connect`, multiple agent connections, traces ("which standard or memory an agent used for each decision").
- Expected outcomes: one datapack; a demo of 2+ different coding agents producing consistent code; a design → code → review → merge flow; **a before vs after measurement** (rule violations, rework or repeated prompts).
- Encouraged: a review agent that checks changes against the team's memory; tokens saved during development and code review.

## Judging

| Criterion | Weight | What the page says |
|---|---|---|
| Use of Meko | 30% | "Depth of memory, knowledge, datapacks and the self-learning loop"; "Using all parts of the context - conversations, memory, learning, knowledge, artifacts, and decision tracing"; "Blending the use of data infrastructure, Postgres inside the context"; "Sharing context and collaboration to improve it" |
| Impact & usefulness | 25% | "A real problem, solved for real users." |
| Technical execution | 20% | "Working demo, code quality and architecture." |
| Innovation | 15% | "A fresh take on multi-agent memory and shared context." |
| Presentation | 10% | "Clear demo video and documentation." |

## What to submit (HackerEarth "Submit Now", pick the theme, then "Publish Now")

1. **Video URL**: demo walkthrough, **under 5 minutes**.
2. **Presentation**: an uploaded file "explaining your solution, approach, and implementation".
3. **Demo link**: "a link to your working prototype or live demo".
4. **Repository URL**: public or open-source GitHub repo "with clear instructions on how to set up and run".
5. Documentation (optional): architecture, how Meko is used, token or relevance metrics.

## Meko and Yugabyte at $0 (checked 30 Nov 2026)

- **Meko runs locally for $0 with no account.** docs.mekodata.ai: "Local: open source (Apache 2.0), one binary on your own computer, no account needed." Repo github.com/yugabyte/meko, latest release `meko-v1.20261126.1` (26 Nov 2026). Apple Silicon macOS 14+ is supported (this Mac: M5, macOS 27.2.1). The release tarball was downloaded into `vendor/` and its SHA-256 checked against the release's SHA256SUMS: OK.
- Local Meko has the same MCP tools as Meko Cloud (`context_search`, `memory_add`, `memory_promote`, conversations with `reasoning` and `plan`, `artifact_put`, knowledge base upload and search, `datapack_metrics`, Context Gaps), a web UI with decision traces, and `meko agent connect claude|codex|kiro|opencode|cursor`.
- **Catch:** local Meko stores everything in SQLite with sqlite-vec, not Postgres. The judging line "Postgres inside the context" refers to Meko Cloud datapacks, which run on YugabyteDB. **Meko Cloud has a Free plan ($0, "10 datapacks, 100 MB knowledge... No credit card")** but needs an account the user creates. Our code speaks the same MCP API, so the same entry runs on Meko Cloud by changing `MEKO_URL` and the key (or `meko cloud-link`).
- YugabyteDB itself is open source and runs locally (yugabyted), but the judges score Meko, not a separate database; not needed.
- Free Meko credits: if Meko Cloud's free tier runs out, extra credits are requested on Discord (not needed for local).

## Second coding agent at $0

- Claude Code: the user's existing plan.
- Kiro CLI 3.5.0 is installed (`~/.local/bin/kiro-cli`), Free tier 50 credits a month (reset 1 Dec), but it says **"Not logged in"**: the user must sign in again (`kiro-cli login`). Meko connects it natively (`meko agent connect kiro`).
- Codex, OpenCode and Cursor are not installed.
