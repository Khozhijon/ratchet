# tiny-ledger coding standards

These are the team's rules for every change to tiny-ledger. Each rule ends with a `ratchet-check`
line: the machine check the review agent runs on a change.

### R1 Money is whole cents
Store, compute and return money as integer cents (`amountCents: 1250`), never as floats or
formatted strings. Do not call `parseFloat` or `toFixed` in application code. See ADR-001.
ratchet-check: {"id":"R1","title":"Money is whole cents","files":"src/**/*.js","forbid":"parseFloat\\(|toFixed\\(|Number\\.parseFloat"}

### R2 Log through log()
Never call `console.*` outside `src/lib/log.js`. Use `log(level, message, fields)` so every line is
one JSON object.
ratchet-check: {"id":"R2","title":"Log through log()","files":"src/**/*.js","exclude":"src/lib/log.js","forbid":"console\\.(log|info|warn|error|debug)\\("}

### R3 Throw AppError
Handlers and helpers throw `AppError(status, code, message)` from `src/lib/errors.js` (or a helper
such as `notFound`), never a plain `Error`. See ADR-002.
ratchet-check: {"id":"R3","title":"Throw AppError","files":"src/**/*.js","forbid":"throw new Error\\("}

### R4 Validate every request body
A route that reads `ctx.body` passes it through `validate(body, schema)` from `src/lib/validate.js`
first. Validation failures are 422.
ratchet-check: {"id":"R4","title":"Validate every request body","files":"src/routes/*.js","when":"body","require":"validate\\("}

### R5 Named exports only
No `export default`. Route modules export `routes`.
ratchet-check: {"id":"R5","title":"Named exports only","files":"src/**/*.js","forbid":"export default"}

### R6 Time comes from now()
Read the clock only through `now()` in `src/lib/time.js`, which returns an ISO-8601 UTC string and
which tests can freeze. Do not call `new Date()` or `Date.now()` elsewhere.
ratchet-check: {"id":"R6","title":"Time comes from now()","files":"src/**/*.js","exclude":"src/lib/time.js","forbid":"new Date\\(|Date\\.now\\("}

### R7 Every route module has a test
A new file in `src/routes/` comes with `test/routes/<same name>.test.js`.
ratchet-check: {"id":"R7","title":"Every route module has a test","files":"src/routes/*.js","exclude":"src/routes/index.js","sibling":"test/routes/{name}.test.js"}

### R8 No runtime dependencies
tiny-ledger uses Node's standard library only. Do not add a `dependencies` block to package.json.
ratchet-check: {"id":"R8","title":"No runtime dependencies","files":"package.json","forbid":"\"dependencies\"\\s*:"}

### R9 Handlers answer with send()
A handler returns `send(status, body)` from `src/lib/send.js`. It never touches a response object
(`res.end`, `res.write`, `res.writeHead`, `res.setHeader`).
ratchet-check: {"id":"R9","title":"Handlers answer with send()","files":"src/routes/*.js","forbid":"res\\.(end|write|writeHead|setHeader)\\("}

### R10 kebab-case file names
Source and test files are lower-case kebab-case: `split-rules.js`, `split-rules.test.js`.
ratchet-check: {"id":"R10","title":"kebab-case file names","files":"{src,test}/**/*.js","name":"^[a-z0-9]+(-[a-z0-9]+)*(\\.test)?\\.js$"}
