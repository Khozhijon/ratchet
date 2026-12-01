# tiny-ledger: notes for coding agents

(Copied from the team's CLAUDE.md in March. Keep in sync!)

## Rules

### R1 Money is whole cents
Store, compute and return money as integer cents, never as floats. Do not call `parseFloat` or `toFixed`.
ratchet-check: {"id":"R1","title":"Money is whole cents","files":"src/**/*.js","forbid":"parseFloat\\(|toFixed\\(|Number\\.parseFloat"}

### R2 Log through log()
Never call `console.*` outside `src/lib/log.js`. Use `log(level, message, fields)`.
ratchet-check: {"id":"R2","title":"Log through log()","files":"src/**/*.js","exclude":"src/lib/log.js","forbid":"console\\.(log|info|warn|error|debug)\\("}

### R3 Throw AppError
Throw `AppError(status, code, message)` from `src/lib/errors.js`, never a plain `Error`.
ratchet-check: {"id":"R3","title":"Throw AppError","files":"src/**/*.js","forbid":"throw new Error\\("}

### R5 Named exports only
No `export default`. Route modules export `routes`.
ratchet-check: {"id":"R5","title":"Named exports only","files":"src/**/*.js","forbid":"export default"}

### R6 Timestamps
Use `Date.now()` for timestamps (milliseconds since epoch) so they sort numerically.

## Project layout

- `src/routes/*.js` export `routes = [{ method, path, handler }]`; register them in `src/routes/index.js`.
- Tests use `node --test`; see `test/helpers.js`.
