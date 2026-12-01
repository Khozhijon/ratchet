# tiny-ledger architecture decision records

## ADR-001: Money as integer cents (accepted)

**Context.** Flatmates split bills of odd amounts three or four ways. Floating-point arithmetic
loses cents (0.1 + 0.2 !== 0.3), and rounding each share differently makes balances drift by a
cent per expense, which users notice and distrust.

**Decision.** Every amount is an integer number of cents, in storage, in arithmetic and in the
API (`amountCents`). When an amount does not split evenly, the first members in the split's order
each take one extra cent, so the shares always add up to the total exactly. Formatting for display
is the client's job.

**Consequences.** No `parseFloat`, no `toFixed`, no currency strings in the API. Validation rejects
non-integer and non-positive amounts with 422.

## ADR-002: Errors are AppError values with stable codes (accepted)

**Context.** Clients branch on errors. Free-text messages change; status codes alone are too coarse.

**Decision.** Code throws `AppError(status, code, message)`. `app.js` turns it into
`{ error: code, message }` with that status. Unknown exceptions become 500 `internal` and are
logged with `log('error', ...)`. Codes are snake_case and never renamed once shipped.

**Consequences.** `throw new Error(...)` in application code is a bug: the client sees a 500.
`notFound(what)` builds the 404.

## ADR-003: Handlers are pure functions of the request (accepted)

**Context.** We want tests that run in milliseconds without opening sockets.

**Decision.** A handler receives `{ params, query, body }` and returns `send(status, body)`. Only
`src/server.js` touches Node's HTTP objects. Routes are registered in `src/routes/index.js`.

**Consequences.** Tests call `handle()` from `src/app.js` directly through `test/helpers.js`.
A handler that writes to a response object cannot be tested and is rejected in review.

## ADR-004: The clock is injectable (accepted)

**Context.** Balances and audit entries carry timestamps; tests must be deterministic.

**Decision.** `now()` in `src/lib/time.js` is the only clock. It returns an ISO-8601 UTC string.
Tests freeze it with `setClock`.

## ADR-005: No runtime dependencies (accepted)

**Context.** tiny-ledger is small and runs on household Raspberry Pis that update rarely.
Every dependency is a supply-chain risk and an upgrade chore.

**Decision.** Node's standard library only. Test with `node --test`.
