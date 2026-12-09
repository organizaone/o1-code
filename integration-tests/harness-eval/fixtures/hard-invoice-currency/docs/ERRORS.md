# Errors

Every error this library raises on purpose is an `InvoiceError` (from
`src/errors.js`) with a stable `code`. Callers branch on `code`, never on the
message, which may change.

| Code                  | Raised when                                                       |
| --------------------- | ----------------------------------------------------------------- |
| `INVALID_INVOICE`     | an invoice fails validation; `details` lists the field errors     |
| `UNSUPPORTED_VERSION` | a stored document has a format version this code cannot read      |
| `EMPTY_REPORT`        | the totals report is asked to add up no invoices                  |
| `MIXED_CURRENCY`      | the totals report is asked to add amounts in different currencies |

Field errors in `details` read `<field>: <problem>`, for example
`amount: must be a non-negative integer (cents)`. A field that is absent reads
`<field>: is required`.
