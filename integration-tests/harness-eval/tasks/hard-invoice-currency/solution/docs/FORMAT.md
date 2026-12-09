# Formats

## Invoice

| Field      | Type   | Rule                                               |
| ---------- | ------ | -------------------------------------------------- |
| `id`       | string | not empty                                          |
| `customer` | string | not blank                                          |
| `amount`   | number | non-negative integer, in cents                     |
| `currency` | string | ISO 4217 code: three uppercase letters, like `BRL` |
| `issuedAt` | string | date in `YYYY-MM-DD` form                          |

Every field is required.

## Stored JSON document

```json
{
  "version": 2,
  "invoices": [
    {
      "id": "A-1",
      "customer": "Acme",
      "amount": 1250,
      "currency": "BRL",
      "issuedAt": "2026-03-01"
    }
  ]
}
```

- Version 2 (current): every invoice carries `currency`.
- Version 1: invoices had no `currency`. They are still read: each invoice
  gets `settings.defaultCurrency` from `src/settings.js`. Writing always
  produces version 2.
- Any other version is refused with `UNSUPPORTED_VERSION`.

## CSV export

A header line, then one line per invoice, `\n` line endings. Columns, in order:

```
id,customer,amount,currency,issuedAt
```

`amount` is written in units with two decimals (`1250` cents is `12.50`). A
cell that contains a comma, a double quote or a line break is quoted, with
inner quotes doubled.

## Totals report

The totals report adds amounts of a single currency only. Invoices in
different currencies raise `MIXED_CURRENCY`; no invoices raise `EMPTY_REPORT`.
