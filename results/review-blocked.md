# Ratchet review: recent expenses

**CHANGES REQUESTED** · 2 files · 11 rules from Meko (10 standards, 1 approved decisions, 0 proposals) · no model tokens

## Blocking
- **D1** (Lists paginate with limit and cursor) `src/routes/recent-expenses.js` must contain /nextCursor/ — from promoted_memory 048ee79e
- **R2** (Log through log()) `src/routes/recent-expenses.js:8` matches forbidden pattern /console\.(log|info|warn|error|debug)\(/ — from 01-coding-standards.md
- **R7** (Every route module has a test) `src/routes/recent-expenses.js` needs test/routes/recent-expenses.test.js — from 01-coding-standards.md

## Warnings (proposed decisions, not yet approved)
_None._

## Applied to this change
- broken: D1 (promoted memory 048ee79e by claude_code:tiny-ledger-live-202612072303) Lists paginate with limit and cursor
- passed: R1 (01-coding-standards.md) Money is whole cents
- broken: R2 (01-coding-standards.md) Log through log()
- passed: R3 (01-coding-standards.md) Throw AppError
- passed: R5 (01-coding-standards.md) Named exports only
- passed: R6 (01-coding-standards.md) Time comes from now()
- broken: R7 (01-coding-standards.md) Every route module has a test
- passed: R9 (01-coding-standards.md) Handlers answer with send()
- passed: R10 (01-coding-standards.md) kebab-case file names
