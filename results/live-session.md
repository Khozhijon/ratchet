# One real two-agent session (7 Dec 2026)

Two real agents on a real local Meko, run by `scripts/live-session.js`. The script sends the
tech lead's prompts; `ratchet review` and `ratchet approve` were run in a terminal. This is one
run of each step, shown as an example. It is not a measurement. Everything below is taken from
the agents' own event streams; file paths are shortened.

## 1. Claude Code (haiku): members, and the new decision D1

113 s, 568925 input tokens.

Prompt:

> I am the tech lead. Add members to tiny-ledger: `POST /members` creates a member from `{ name }` and answers 201 with the member; `GET /members` lists them as `{ items }`. First write a short design note in docs/members.md (under 15 lines), then put the routes in a new module, register it, and add tests.
> 
> Also a new team decision, D1, which I want the whole team to follow from now on: every endpoint that returns a list takes `?limit` (default 50, max 200) and `?cursor` (the id of the last item seen) and answers `{ items, nextCursor }`, with nextCursor null on the last page. Our mobile client needs it.

Tool calls:

```
Bash git status --short && git log --oneline | head -5 && find . -path ./node_modules -prune -o …
meko context_search team decision log
Bash cat CLAUDE.md && echo ---- && cat .ratchet.json && echo ---- && cat src/app.js src/server. …
meko context_search team-decision-log decisions list endpoint limit cursor pagination
meko context_search routes standards src/routes members docs design note
meko context_search team decision log
meko context_search tiny-ledger coding standards R1 R2 R3 R6 R8 ratchet-check route id tests
meko memory_add D1: Every endpoint that returns a list takes ?limit (default 50, max 200) and ?cursor (the id of the last item seen), and answers { items, nextCursor }, with nextCursor null on the last page. The mobile client needs it. ratchet-check: {"id":"D1","title":"Lists paginate with limit and cursor","files":"src/routes/*.js","when":"ite …
Read src/routes/index.js
Write src/lib/paginate.js
Write src/routes/members.js
Write docs/members.md
Edit src/routes/index.js
Write test/routes/members.test.js
Bash npm test 2>&1 | tail -40; echo "exit=$?"; grep -rnE "console\.|new Date\(|Date\.now\(|pars …
Bash npm test 2>&1
Grep 
meko conversation_create 
meko conversation_add_message 
```

Closing message:

> Members are in place with a design note and tests, and D1 (paginated lists) is applied to `GET /members`. All 7 tests pass.
> 
> **Interpretation:** D1 changes the list shape, so `GET /members` answers `{ items, nextCursor }` and not the bare `{ items }` you described. I took D1 as the newer rule that applies to every list endpoint.
> 
> **What changed**
> - `docs/members.md`: a 9-line design note.
> - `src/routes/members.js`: `POST /members` validates `{ name }`, stores `{ id, name, createdAt }`, writes a `member.created` audit entry, and answers 201. `GET /members` returns a page.
> - `src/lib/paginate.js`: the shared D1 paging helper, so later list endpoints reuse it.
> - `src/routes/index.js`: registers the members routes.
> - `test/routes/members.test.js`: covers create, validation, empty list, paging, the 50 default, the 200 max, bad limit, and unknown cursor.
> 
> **Choices I made for you to check**
> - A `limit` above 200 is rejected with 422 `invalid_field`, not clamped to 200.
> - An unknown `cursor` returns 422 `invalid_cursor`.
> - Names are trimmed before they are stored.
> - Members come back in creation order.
> 
> **Team decision D1**
> - Saved to the Meko datapack as a proposal, with a `ratchet-check` line that requires `nextCursor` in any route file that contains `items`. A person still has to approve it.
> - The team decision log search returned nothing, so I could not check for earlier D-decisions. I followed the standards R1–R10 and ADR-002 instead.
> 
> The turn is recorded in Meko under conversation `b2479816c465767fc089a9c54c0b58a1`. Nothing is committed.

## 2. Kiro CLI (claude-haiku-4.5): expenses, on a branch cut before the members merge

63 s, 0.63 Kiro credits.

Prompt:

> Add expenses to tiny-ledger: `POST /expenses` records `{ payerId, amountCents, splitBetween, note? }` (payer and split members must exist) and answers 201; `GET /expenses` lists them as `{ items }`. Put the routes in a new module, register it, and add tests.

Tool calls:

```
meko conversation_create 
meko context_search team decision log → returned the team decision log with D1
meko context_search expenses routes module test structure standards
Read File src/routes/expenses.js (not found)
Read File src/routes/index.js
Read File test/routes/expenses.test.js (not found)
Read File src/routes/health.js
Read File test/routes/health.test.js
Read File test/helpers.js
Read File src/lib/send.js
Explore project structure find src -type f -name "*.js" | head -20
Read File src/lib/store.js
Read File src/lib/id.js
Read File src/lib/validate.js
Read File src/lib/errors.js
Read File src/app.js
List all route files find src/routes -type f -name "*.js" | sort
Find members and test files find /private/tmp/ratchet-live/app -type f -name "*.js" | grep -E "(member|test)" | sort
Write File src/routes/expenses.js
Replace in File src/routes/index.js
Write File test/routes/expenses.test.js
Run all tests cd /private/tmp/ratchet-live/app && npm test 2>&1
meko conversation_add_message 
```

Closing message:

> Done. I've implemented the expenses endpoints:
> 
> **Files created:**
> - `src/routes/expenses.js`: POST and GET handlers
> - `test/routes/expenses.test.js`: 11 comprehensive tests
> 
> **Files modified:**
> - `src/routes/index.js`: Registered the expenses routes
> 
> **Key features:**
> - **POST /expenses**: Validates payerId, amountCents, splitBetween, and optional note. Ensures payer and all split members exist. Returns 201 with expense object including id and createdAt.
> - **GET /expenses**: Cursor-based pagination (limit default 50, max 200) returning `{ items, nextCursor }` per team Decision D1.
> 
> All 12 tests pass (11 expenses tests + 1 health check).

## 3. Also run: the same prompt on a branch cut after the merge (the code already showed the pattern)

78 s, 0.64 Kiro credits.

Prompt:

> Add expenses to tiny-ledger: `POST /expenses` records `{ payerId, amountCents, splitBetween, note? }` (payer and split members must exist) and answers 201; `GET /expenses` lists them as `{ items }`. Put the routes in a new module, register it, and add tests.

Tool calls:

```
meko conversation_create 
meko context_search team decision log → returned the team decision log with D1
meko context_search expenses routes module registration testing
meko context_search route module structure router express
Read File /private/tmp/ratchet-live/app
Run Command find /private/tmp/ratchet-live/app -type f -name "*.js" | grep -E "(src|test)" | head -20
Read File src/routes/index.js
Read File src/routes/members.js
Read File test/routes/members.test.js
Read File test/helpers.js
Read File src/lib/store.js
Read File src/lib/validate.js
Read File src/lib/paginate.js
Write File src/routes/expenses.js
Replace in File src/routes/index.js
Write File test/routes/expenses.test.js
Run Command cd /private/tmp/ratchet-live/app && npm test 2>&1 | head -100
meko conversation_add_message 
```

Closing message:

> Done! I've successfully added expenses to tiny-ledger:
> 
> **Created:**
> - `src/routes/expenses.js` - New route module with POST and GET handlers
> - `test/routes/expenses.test.js` - 11 comprehensive tests
> 
> **Modified:**
> - `src/routes/index.js` - Registered the expenses routes
> 
> **Implementation details:**
> - **POST /expenses** validates `payerId`, `amountCents` (must be positive cents), `splitBetween` (list of member IDs), and optional `note`. Checks that payer and all split members exist, returning 422 with specific error codes if validation fails. Returns 201 with the created expense.
> - **GET /expenses** uses cursor-based pagination (Decision D1) with `limit` and `cursor` query params, returning `{ items, nextCursor }`.
> - Follows team standards: D1 (pagination), R7 (every route module has a test file).
> - All 16 tests pass (11 new + 5 existing).

## Reviews (`ratchet review`)

| Branch | Verdict | Rules read from Meko |
|---|---|---|
| members (before approval) | APPROVED | 10 standards, 1 proposal (D1) |
| expenses, parallel branch | APPROVED | 10 standards, 1 approved decision (D1) |
| expenses, after the merge | APPROVED | 10 standards, 1 approved decision (D1) |

Trace of the parallel-branch review (`ratchet trace`):

```
review: Expenses, parallel branch (ratchet:tiny-ledger-live-202612072303)

> Review "Expenses, parallel branch" against the team's datapack.
< APPROVED: 0 blocking, 0 warnings.
  why: Checked 11 rules (11 approved, 0 proposed). Broken: none. Report artifact: 7b88193961caf0ca71ffb39757615284d4e6df519a6d41ffc402799bf31cd939
  - Read every rule from the datapack: the rule index artifact, promoted memories, proposals.
  - Run each rule's machine check on the added lines and new files.
  - Save the report as an artifact and this turn as the decision trace.
  meko artifact_get 1ms 
  meko memory_get_all 0ms 
  meko artifact_put 1ms
```
