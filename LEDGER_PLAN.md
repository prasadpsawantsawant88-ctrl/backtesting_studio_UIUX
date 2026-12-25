# Ledger plan: partial sales, repeat purchases and fees

Status: not implemented. Needs the owner's decision before any code.

## Today
One open position per tracked strategy, sold in full, before fees. Profit is per strategy (owner decision, 24 Dec 2026).

## Proposed
1. Store fills, not positions: `{id, strategyKey, side, date, sequence, qty, price, fees, correctedBy?}`. Positions and closed trades are derived.
2. Migrate without rewriting history: each existing position becomes one buy fill; each closed record one buy and one sell. Keep the old data as a backup copy.
3. Validate by replaying fills in date and sequence order: shares held can never go below zero.
4. Corrections append a reversing entry and replay; reject a correction that would make a later sale impossible, and name that sale.

## Decisions needed
| Decision | Options | Suggested |
|---|---|---|
| Cost of shares sold, within one strategy | First in first out; average cost | Average cost is simpler to read; FIFO matches what tax statements use, as far as known. Confirm with a tax adviser. |
| Fees | Entered per fill; estimated from a rate | Entered, optional, default zero |
| Fees in profit | Deduct when sold, pro rata | Yes |

## Worked example
Buy 10 at ₹100, buy 10 at ₹120, sell 10 at ₹130. FIFO profit ₹300, 10 left at ₹120. Average cost profit ₹200, 10 left at ₹110.

## Order of work
Pure ledger with tests, migration with backup, entry forms, history and reports. Keep the current model until all four pass.
