# Ledger events

The ledger never stores balances: it replays events. An event is

```js
{ id: 'e1', type: 'deposit', account: 'ana', amount: 5000, at: '2026-03-01T09:00:00Z' }
```

- `type` is `deposit`, `withdrawal` or `transfer`. A transfer moves `amount`
  from `account` to `to`.
- `amount` is a positive integer, in cents.
- `at` is when the event happened, an ISO-8601 timestamp:
  `YYYY-MM-DDTHH:MM:SS`, then optional fractional seconds (`.` and 1 to 9
  digits), then the offset: `Z` or `+HH:MM` / `-HH:MM`. Events come from
  several systems, so precision and offset differ between events.

## Ordering

`sortEvents(events)` (in `src/ledger.js`) returns a new array with the events in
chronological order of the instant each `at` denotes, at full precision
(`2026-03-01T10:00:00+01:00` is the same instant as `2026-03-01T09:00:00Z`,
and `.0001` is later than `.0000`). Events at the same instant keep the order
they had in the input.

Timestamps are compared with `compareTimestamps(a, b)` from `src/time.js`: a
negative number when `a` is the earlier instant, a positive one when it is the
later, `0` when both denote the same instant.

## Replay

`replay(events)` applies the events in that order and returns a `Map` from
account to balance. A withdrawal or transfer larger than the account's balance
at that point throws an `InsufficientFundsError`.

`balanceReport(events)` (in `src/report.js`) lists `{ account, balance }` for
every account, sorted by account name.
