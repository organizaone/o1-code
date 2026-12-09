# Pricing

## Catalog (`src/catalog.js`)

`getProduct(id)` returns a product:

```js
{
  id: 'p1',
  name: 'Desk lamp',
  tiers: [{ minQty: 1, unitPrice: 2000 }, { minQty: 10, unitPrice: 1800 }],
  fees: [{ label: 'eco fee', amount: 100 }],
}
```

Amounts are integer cents. Loading a product is expensive (in production the
loader calls the inventory service), so each id is loaded once and kept in
memory for the life of the process. `setLoader(fn)` replaces the loader and
forgets what was loaded.

A caller owns the product it gets back and may change it as it likes.

## Quotes (`src/quote.js`)

`buildQuote(items, { promo })` takes `[{ id, qty }]` and returns
`{ lines, total }`. Each line is `{ id, name, qty, unitPrice, fees, total }`:

- `unitPrice` comes from the tier with the highest `minQty` not above `qty`.
- A promo code lowers every tier's unit price by its percentage, rounded to
  the cent. Known codes: `SPRING10` (10%).
- An order line of 10 units or more pays a `bulk handling` fee of 500 on top of
  the product's own fees.
- A line's `total` is `unitPrice * qty` plus its fees; the quote's `total` is
  the sum of the lines.

A quote, like a product, belongs to the caller: changing it must not change
any later quote.
