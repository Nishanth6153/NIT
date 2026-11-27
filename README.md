# Order-to-Audit

A bilingual, mobile-friendly order-to-audit prototype for the NIT Tiruchirappalli winter internship task. The [Phase 1 specification](./PHASE-1-BUILD-SPEC.md) is the source of truth for required workflows and the benchmark.

## Project structure

```text
prisma/                 PostgreSQL schema and migrations
src/app/                Next.js app shell, manifest, responsive styles
src/components/         Role-aware bilingual dashboard
src/lib/offline/        IndexedDB offline order queue
src/domain/inventory/   Decimal-safe stock ledger rules
src/server/             Database, inventory, production, sales, report services
scripts/                Seed and benchmark walkthroughs
```

## Start the app

- Install Node.js 24 LTS and PostgreSQL 16 or newer.
- Run `npm install`.
- Copy `.env.example` to `.env`. Set `DATABASE_URL` to the local PostgreSQL database, create a fresh random `SESSION_SECRET` with at least 32 characters, and set `COMPANY_STATE`.
- Run `npm run db:validate`, `npm run db:generate`, `npm run db:deploy`, and `npm run db:seed`.
- Run `npm run dev` and open `http://localhost:3000`.

The responsive prototype includes a Tamil/English toggle, mobile navigation, a PWA manifest and offline app shell, and IndexedDB order drafts. The sign-in form uses the session API; queued salesman orders are submitted to `/api/orders` after sign-in and retained locally until the server accepts them. Sign-in and order sync need a running database. Much of the dashboard and its reports still use labeled benchmark/demo figures; see [the build specification](./PHASE-1-BUILD-SPEC.md) for the full intended workflow and gaps.

### Demo accounts

After seeding, each demo user has the password `Demo@NIT2026`:

| Role | Email |
| --- | --- |
| Owner | `owner@demo.local` |
| Admin | `admin@demo.local` |
| Production | `production@demo.local` |
| Salesman A | `sales-a@demo.local` |
| Salesman B | `sales-b@demo.local` |
| Auditor | `auditor@demo.local` |

These are public prototype credentials. Never use them or the demo seed data in a production deployment.

## Database and benchmark

1. Install PostgreSQL, configure `.env`, then run `npm run db:validate`, `npm run db:generate`, `npm run db:deploy`, and `npm run db:seed`.
2. Run `npm run benchmark:production` and `npm run benchmark:sales` to exercise the database-backed benchmark workflows.

Only invented benchmark data is used. The seed creates the demo accounts listed above; the shared demo password is public and intended only for local evaluation.

## Ledger, valuation, reports

- Quantities use canonical base units and PostgreSQL `DECIMAL(20,6)`; monetary totals use integer paisa.
- Stock is derived from source-linked immutable movement entries. Database checks and serializable transactions enforce ledger invariants.
- Material valuation uses weighted average; production material use and overhead are allocated across good output.
- Report services cover sales, GST, purchases, stock ledger and balances, production variance, and receivables ageing. CSV serialization is provided.

## Verification and current scope

`npm test`, `npm run typecheck`, `npm run db:validate`, `npm run build`, and `npm audit --audit-level=high` are the local checks. The automated tests cover session signing/password verification, exact stock arithmetic, movement directions, GST rounding, and Indian financial-year boundaries. Database migration, seed, benchmark scripts, and authenticated order sync require PostgreSQL and have not been verified against a running database in this environment.

The project currently includes the schema and stock ledger, purchase/production and sales/invoice/dispatch/payment service workflows, report queries and CSV helpers, session login, a protected salesman order-sync endpoint, and a bilingual mobile dashboard prototype. Role-specific operational screens, admin approval actions, purchases and production entry UI, PDF invoices, live report binding/export, Tamil review, and the complete seeded benchmark walkthrough remain follow-up work. Treat the UI figures as demo content, not live operational data.
