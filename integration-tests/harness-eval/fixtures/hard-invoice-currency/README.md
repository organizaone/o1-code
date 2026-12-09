# invoices

Keeps invoices, stores them as JSON, exports them as CSV and adds them up.

- `src/schema.js`: what a valid invoice is.
- `src/serialize.js`: the stored JSON document.
- `src/csv.js`: the CSV export.
- `src/report.js`: the totals report.
- `src/settings.js`: settings shared by the modules.
- `docs/ERRORS.md`: the error codes.

Amounts are integer cents. `npm test` runs the tests.
