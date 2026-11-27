# Phase 1 — Build Specification

**Project:** Order-to-Audit System for a Small Food Manufacturer
**Reference:** *Problem Statement — Winter Internship Application — 2026*, Centre for Digital Infrastructure, NIT Tiruchirappalli. This specification translates that brief into an implementation plan; requirements in the brief remain authoritative.

## 1. Product goal

Build a working prototype for a hypothetical small South Indian packaged-snack manufacturer. A transaction should be entered once at its source and flow into the relevant stock, production, costing, sales, and audit records. The app must support mobile field sales and desktop/tablet factory work, with a complete Tamil and English interface. The first release prioritizes correct benchmark behavior, traceability, and a codebase the individual applicant can explain and modify.

## 2. User roles and permissions

| Role | Main device | Allowed work | Must not do |
| --- | --- | --- | --- |
| Salesman | Mobile phone | Create orders for assigned customers; view own order status and customer-wise sales | Approve orders, edit posted invoices, alter stock |
| Factory admin | Desktop/tablet | Review orders, adjust/approve/reject, check stock, issue invoices, record dispatch and payments, manage operational masters | Change posted transactions without an auditable correction |
| Production supervisor | Desktop/tablet | Record material receipts/issues and production runs; view BOM and production stock | Approve sales orders or post invoices |
| Accountant/auditor | Desktop | Read and export reports and ledgers | Create or edit operational transactions |
| Owner | Any | View operational summary, alerts, stock, costs, and outstanding dues | Bypass role controls for routine work |

Authentication and role checks are requirements. Every write records actor and timestamp. Use seeded demo users with one login per role.

## 3. Interface map

All interfaces are responsive and bilingual. Each role lands on a focused home screen; navigation and available actions depend on role.

| Screen / area | Primary users | Main content/actions |
| --- | --- | --- |
| Sign in / language choice | All | Sign in; prominent தமிழ் / English choice; persist selected language |
| Sales home | Salesman | New order, recent orders, status, customer-wise sales |
| New order | Salesman | Select customer, add product/quantity, price from price list, review and submit; show saved/sync state |
| Order queue / order detail | Admin | Filter incoming orders, check available stock, revise quantity/price, approve/reject, retain reason/history |
| Invoice / dispatch | Admin | Create GST invoice from approved order, download PDF, record dispatch, update finished stock |
| Payments / receivables | Admin, accountant | Record payment against invoice, show balance and ageing |
| Production dashboard / run | Production | Select product/BOM, enter issued material and actual output/damage, save run, inspect variance and resulting stock |
| Purchases / receipts | Admin, production | Record supplier, item, quantity, rate, date, and receipt into stock |
| Inventory / stock ledger | Admin, production, auditor | Current balances by stock category; movement history with date, quantity, unit, source document, actor |
| Masters | Admin | Products/pack sizes, BOM, customers, price lists, materials, suppliers, users/roles |
| Costing | Owner, admin | Per-run material/packaging cost, overhead allocation, unit cost and selling margin |
| Reports | Accountant/auditor, admin | Date-filtered sales, GST, purchase, stock, production, collection, and outstanding reports; CSV/Excel and PDF where required |
| Owner dashboard | Owner | Today's orders, low stock, variance alerts, cost per packet, outstanding dues |

Visual direction: professional, calm, high-contrast, task-focused. Prefer readable forms, clear status labels, accessible controls, and compact summary cards. Avoid decorative UI that slows order entry or obscures quantities. Tamil strings must fit without clipping or changing critical controls' meaning.

## 4. Data model: first-pass entities

- **User, Role, UserRole:** login identity and permissions; salesperson-to-customer assignment as needed.
- **Customer:** name, type (retailer/distributor), state, GSTIN where applicable, address/contact, active status.
- **Product, PackSize, PriceList:** SKU/name, pack size, base selling price, tax classification, HSN, sale unit.
- **Material:** raw or packaging category, base unit, conversion definitions, current valuation configuration.
- **Supplier, Purchase, PurchaseLine:** supplier and source document; item, received quantity, unit, unit rate, date.
- **BOM, BOMLine:** finished product/batch definition; component material, standard quantity/unit, expected packet yield, effective version.
- **ProductionRun, MaterialIssue, ProductionOutput:** product/BOM version, run date, planned and actual material quantities, good output, damaged/scrapped quantities, overhead entries, operator.
- **SalesOrder, SalesOrderLine:** salesperson, customer, submitted and approved quantities/prices, status, change/rejection reason.
- **Invoice, InvoiceLine, Dispatch:** financial-year sequence, tax and amounts, source order, dispatched quantities/date.
- **Payment, PaymentAllocation:** received amount/date/method, allocation to one or more invoices.
- **StockMovement:** item/product, signed quantity and base unit, movement type, date, source entity/id, actor; immutable after posting except through reversal/correction.
- **AuditEvent:** entity/action, before/after details as appropriate, actor, timestamp, reason.

Balances should be computed from or reconciled to stock movements, not treated as an independently editable truth. Multi-record postings (production run, dispatch, purchase receipt) should be atomic. Posted invoices are corrected by cancellation/credit note rather than deletion. Use decimal-safe quantities and money (decimal or integer paise), never binary floating point for financial calculations.

## 5. Workflow definitions

### 5.1 Production

1. Select active BOM version and enter batch size or actual material issue.
2. Compute planned quantities and expected yield from BOM.
3. Validate available stock, record actual material issues, good output, damaged packaging, scrap, and overheads.
4. In one transaction, post raw/packaging material issues and good finished-goods receipt.
5. Compare planned vs actual consumption and expected vs actual yield; flag beyond configured tolerance (default example 3%).
6. Link every movement to the production run; retain run edit history and corrections.

### 5.2 Sales to cash

1. Salesperson creates order for a customer and submits it (offline capture/sync is a later stretch feature).
2. Admin checks price, quantities, and stock; approves, adjusts, or rejects with reason.
3. Approval makes the order invoice-eligible; invoice captures customer, GSTIN, HSN, place of supply, taxable amount, tax split, and financial-year invoice number.
4. Dispatch posts the actual quantity and reduces finished-goods stock. Do not reduce stock at both approval and dispatch.
5. Payment is allocated to invoice(s), updating receivable balance and ageing.
6. Retain source links across order, invoice, dispatch, payment, and stock ledger.

### 5.3 Purchases, inventory, and reporting

1. Record purchase receipt and rate, then post positive stock movement.
2. All later material issues, production outputs, dispatches, returns, and adjustments create source-linked movements.
3. Reports aggregate posted records for the selected date range and export without losing units, tax splits, or source references.

## 6. Benchmark scenario and acceptance values

### Master data

- Product: Murukku 200 g; one batch expects 200 packets.
- BOM: flour 40 kg; cooking oil 10 L; spice mix 1.2 kg; 200 g pouches 200 pieces; cartons 10 pieces (20 packets/carton).
- Opening stock: flour 100 kg, oil 30 L, spice mix 5 kg, pouches 500, cartons 30, finished Murukku 200 g 50 packets.
- Rates: flour opening stock ₹42/kg and new purchase ₹45/kg; oil ₹140/L; spice mix ₹200/kg; pouch ₹2.50; carton ₹15.
- Selling price ₹50 per packet before tax; exercise GST 5%; factory in Tamil Nadu.

### Demo sequence (must be shown in order)

1. Purchase 60 kg flour at ₹45/kg.
2. Run one batch; issue 40 kg flour, 10.5 L oil, and 1.2 kg spice mix.
3. Record 188 good packets, 6 damaged pouches, and 9 cartons used.
4. Salesman A orders 150 packets for Retailer A in Tamil Nadu; admin approves, invoices, and dispatches.
5. Salesman B orders 120 packets for Distributor B in Karnataka; show the shortage.
6. Record ₹4,000 payment from Retailer A.
7. Add ₹1,200 labour and ₹600 gas/power; show cost per packet and method.
8. Generate monthly reports.

### Expected checks

| Check | Expected result |
| --- | --- |
| Flour closing | 120 kg = 100 + 60 − 40 |
| Oil closing | 19.5 L = 30 − 10.5 |
| Pouch closing | 306 = 500 − 188 good packets − 6 damaged |
| Finished goods after run | 238 packets = 50 + 188 |
| Finished goods after Retailer A dispatch | 88 packets = 238 − 150 |
| Yield variance | 188 vs 200 expected = −6%; flagged |
| Oil consumption variance | 10.5 L vs 10 L standard = +5%; flagged |
| Retailer A invoice | ₹7,500 taxable + ₹187.50 CGST + ₹187.50 SGST = ₹7,875 |
| Retailer A outstanding after payment | ₹3,875 |
| Distributor B | 32 packet shortage against 120 requested and 88 available |
| Cost per packet | Must be derived from the chosen valuation and overhead allocation, and those rules stated |

## 7. Calculation and policy decisions

These defaults are for implementation unless the applicant chooses and documents a different reasonable rule:

1. **Units:** store quantities in a canonical base unit per material (e.g., g, ml, piece); display kg/L as appropriate. Conversion factors are explicit and validated. Packets and cartons remain discrete units; carton capacity is defined by product/pack size.
2. **Variance:** consumption variance = (actual − planned) / planned; yield variance = (actual good output − expected output) / expected output. Flag absolute variance above 3%; show signed percentage and actual/planned values.
3. **Pouch ambiguity:** follow the benchmark's stated closing balance: both 188 good packets and 6 damaged pouches consume a pouch. Treat damaged pouches as packaging wastage. This reconciles to 306.
4. **Oil and BOM variance:** expected oil for the one benchmark batch is 10 L; actual is 10.5 L, so +5% and flagged.
5. **GST:** for this exercise, use the supplied 5% rate. Tamil Nadu supply splits into CGST 2.5% and SGST 2.5%; Karnataka interstate supply uses IGST 5% if invoiced. This is a prototype exercise and does not imply live government filing.
6. **Stock decrement timing:** reduce finished goods on dispatch, not order submission/approval. The admin stock check should consider open orders so the same available quantity is not promised twice; specify reservation policy during implementation.
7. **Material valuation:** recommended weighted-average cost, updated at receipt. It blends opening flour at ₹42/kg with the new ₹45/kg receipt; document this choice and ensure production cost uses the value at the run date. Alternative methods are allowed by the brief if consistently implemented and disclosed.
8. **Overhead allocation:** for the benchmark run, allocate that run's direct labour and gas/power to its good output: (material + packaging + ₹1,200 + ₹600) / 188. Show component costs and method. Wastage treatment should be explicit.
9. **Rounding:** calculate using decimal precision; round tax lines to paise at invoice line/tax aggregation rule documented and consistent. Display currency to two decimals.
10. **Shortage handling:** permit the distributor order to be submitted, but prevent full approval/dispatch when stock is insufficient. Show requested, available, and short quantities; admin can leave pending, partially approve, or reject with a reason. Benchmark must visibly show 32 short.
11. **Audit corrections:** never silently delete posted inventory/accounting transactions. Use reversal/credit-note/adjustment records with actor, timestamp, and reason.

## 8. Reports and deliverable mapping

| Required report | Minimum contents |
| --- | --- |
| Sales register | Invoice/date/customer/product/quantity/taxable value/GST/total; customer-wise and product-wise filters |
| GST outward summary | Taxable supplies and GST split, shaped to map to GSTR-1 / GSTR-3B |
| Purchase register | Supplier, receipt date, item, quantity, unit rate, value |
| Stock summary and ledger | Opening, receipts, issues/sales, adjustments, closing; movement source and date |
| Production report | Planned/actual inputs, expected/actual yield, wastage, variance |
| Collections/outstanding | Invoice, customer, paid, balance, ageing buckets |

Submission package required by the brief: public Git repository with source and incremental commit history; README with setup, stack rationale, feature tiers, assumptions/gaps, benchmark results; design note up to two pages with data model, stock/BOM logic, and costing/valuation; demo video up to eight minutes covering the complete benchmark with mobile salesman and admin views; live demo or one-command local run plus test logins. Keep the required final submission form fields (GitHub URL and demo-video URL) for the end, after artifacts exist.

## 9. Scope priorities

### Must-have (release gate)

- Login and at least salesman/admin/production roles; role-specific access.
- Product, customer, raw-material, and BOM masters.
- Mobile-friendly order entry and admin approval.
- GST invoice PDF.
- Production run that updates raw and finished stock atomically.
- Planned vs actual consumption and yield variance.
- Stock summary and source-linked stock ledger.
- Sales register and stock report with CSV/Excel export.
- Exact benchmark seed data and reproducible flow.

### Should-have after release gate

- Purchases/supplier records, payments/outstanding/ageing, costing/overheads, GST summary, tolerance alerts, owner dashboard.

### Stretch (only after benchmark works)

- Offline order capture/sync; batch/expiry and FEFO; reorder alerts; production planning from pending orders; sales route/visit log; Tally export; mock e-Invoice/e-Way Bill format.

**Language requirement:** Tamil and English are a project requirement from the applicant and should be designed in from the start; do not defer translation architecture to the stretch phase. Translate all app interface strings, use Unicode, keep translations in sync, and check mobile layout in both languages.

## 10. Phase 1 completion checklist

- [x] Roles and their permissions identified.
- [x] First-pass screens and navigation areas listed.
- [x] Core records/entities and source-linking rule defined.
- [x] Production and sales workflows specified.
- [x] Benchmark inputs, sequence, and expected results captured.
- [x] Calculation assumptions and benchmark ambiguity documented.
- [x] Must/should/stretch scope mapped to the brief.
- [x] Bilingual and mobile requirements treated as first-class design constraints.
- [ ] Applicant reviews and accepts the assumptions before Phase 2 implementation.

## 11. Open decisions for implementation kickoff

These do not prevent completing this specification but must be settled or consciously defaulted before the affected feature is coded:

- Hosting target and whether a public hosted demo is feasible; otherwise use a single-command local setup.
- Whether all roles use email/password for the prototype or a simpler seeded-user login.
- Pending-order stock reservation policy (reserve at approval vs only check at approval).
- Exact invoice numbering format for financial year and whether a credit-note PDF is in first release.
- Ageing bucket boundaries and report date conventions.
- UI Tamil terminology review and who validates domain translations.
- Whether returns/partial dispatch are excluded from the first release (the brief makes them optional).
