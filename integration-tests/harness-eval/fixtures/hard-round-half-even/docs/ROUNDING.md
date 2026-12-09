# Rounding

Every amount this library returns goes through `roundMoney(value, places)` in
`src/round.js`.

## The rule

Amounts are rounded **half to even** ("banker's rounding"): a value exactly
halfway between two candidates goes to the one whose last kept digit is even;
anything else goes to the nearest candidate.

The rounding works on the **decimal digits of the number as written**, that is
on `String(value)`, not on its binary floating-point value. `2.675` is stored
as 2.67499999999999982236431605997495353221893310546875, but it is written
`2.675`, so it is a tie and rounds to `2.68`.

| Call                    | Result | Why                                 |
| ----------------------- | ------ | ----------------------------------- |
| `roundMoney(2.675, 2)`  | `2.68` | tie, 7 is odd, so up                |
| `roundMoney(2.665, 2)`  | `2.66` | tie, 6 is even, so it stays         |
| `roundMoney(1.005, 2)`  | `1`    | tie, 0 is even                      |
| `roundMoney(1.015, 2)`  | `1.02` | tie, 1 is odd                       |
| `roundMoney(2.6751, 2)` | `2.68` | more than half                      |
| `roundMoney(9.995, 2)`  | `10`   | tie, 9 is odd; the carry propagates |
| `roundMoney(2.5, 0)`    | `2`    | tie, 2 is even                      |
| `roundMoney(3.5, 0)`    | `4`    | tie, 3 is odd                       |

## Details

- `places` is the number of decimal places to keep. It defaults to `2` and must
  be an integer from `0` to `20`; anything else throws a `RangeError`.
- `value` must be a finite number; `NaN` and the infinities throw a
  `RangeError`.
- Negative numbers round symmetrically: the sign is set aside, the magnitude is
  rounded, and the sign is put back. `roundMoney(-2.5, 0)` is `-2` and
  `roundMoney(-2.675, 2)` is `-2.68`.
- A result of zero is always `0`, never `-0`: `roundMoney(-0.004, 2)` is `0`.
- Numbers that `String()` writes in exponent notation are rounded on the digits
  they stand for: `1.5e-7` is `0.00000015`, so `roundMoney(1.5e-7, 7)` is
  `2e-7` and `roundMoney(2.5e-7, 7)` is also `2e-7`.
- The result is a plain number: the nearest double to the rounded decimal.

## Totals

`invoiceTotal(lines)` in `src/invoice.js` adds `quantity * unitPrice` for every
line as plain numbers and rounds **once, at the end**, with `roundMoney(sum, 2)`.
Lines are never rounded one by one: three lines of `0.005` total `0.02`
(`0.015` rounded), not `0`. An invoice without lines totals `0`.
