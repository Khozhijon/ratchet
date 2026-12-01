# tiny-ledger API conventions

## Resources

- `members`: people sharing costs. `{ id, name, createdAt }`.
- `expenses`: a payment one member made for several. `{ id, payerId, amountCents, splitBetween: [memberId], note, createdAt }`.
- `settlements`: one member paying another back. `{ id, fromId, toId, amountCents, createdAt }`.

## Paths and methods

- Collections are plural nouns: `/members`, `/expenses`, `/settlements`.
- `GET /things` lists, `POST /things` creates, `GET /things/:id` reads one, `DELETE /things/:id`
  removes one. No verbs in paths.
- Query parameters filter lists: `GET /expenses?member=<id>`.

## Bodies and responses

- JSON in, JSON out. Field names are camelCase.
- Create answers 201 with the created object. Delete answers 204 with no body (`send(204, null)`).
- Lists answer 200 with `{ items: [...] }`, never a bare array, so fields can be added later.
- Amount fields end in `Cents` and hold integers.
- Timestamps are ISO-8601 UTC strings from `now()`, in fields ending in `At`.

## Errors

- 404 `not_found` for an unknown id (use `notFound('member')`).
- 422 for an invalid body (`missing_field`, `invalid_field`, `invalid_body`) from `validate()`.
- 409 `conflict` when a request contradicts existing data (for example, deleting a member who
  still has expenses).

## Balances

A member's balance is what they paid for others minus what others paid for them, adjusted by
settlements, in cents. Positive means the group owes them. `GET /balances` answers
`{ items: [{ memberId, balanceCents }] }` sorted by member name, and the balances always sum to 0.
