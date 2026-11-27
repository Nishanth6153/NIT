# Phase 2 data and ledger notes

The schema uses `InventoryItem` as the stock-tracked unit for raw materials, packaging, and finished goods. Each item's `baseUnit` is canonical (g, ml, piece, or packet); input units are converted using explicit per-item factors and quantities are persisted as `DECIMAL(20,6)`. BOM quantities use the same canonical unit as their inventory item.

`StockMovement.quantityDeltaBase` is positive for receipts/output and negative for production issue/dispatch. Opening balances are represented by stock adjustment documents with the reason `Benchmark opening balances`. Movement sources have real foreign keys. PostgreSQL migration checks require exactly one source field, match source field to movement kind, and enforce direction for purchase receipts, production output, production issues, and dispatches. `sourceKey` is unique for idempotency.

The balance query sums all movements for an inventory item. Posting runs at serializable isolation, checks the resulting balance, and refuses a negative result. Reversal rows use a self-reference and must exactly negate the original item movement. Transaction edits are represented by reversal/correction records and audit events rather than destructive edits.

Money is stored in paisa using `BIGINT`; quantity math uses Prisma Decimal / decimal strings. No JavaScript floating-point arithmetic is used in stock balance calculations. Tax rounding and cost valuation are defined for the later production/sales phases in the Phase 1 build specification.
