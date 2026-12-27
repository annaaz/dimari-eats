# Dimari Eats Ops (Next.js + TypeScript)

Modules: **Master bahan** (market purchase -> effective price), **Batch baru** (3-step production batch), **Kalkulator Saus Mentai** (shared recipe costing and topping prices), **HPP Final Mentai** (combines batch HPP, sauce, toppings, skin, apportioned operating costs, and packaging for 4/6/8/10/16-piece portions), and **Riwayat** (HPP trends, batch editing, and deletion).
UI is in Bahasa Indonesia. Next.js 16 (App Router, Server Actions), Tailwind v4, zod, npm workspaces.

## Run
```bash
npm install
npm run dev          # http://localhost:3000
npm run dev:lan      # allow phones on the same Wi-Fi to access port 3000
npm test             # domain golden tests + web tests
npm run typecheck
npm run build && npm start
```

## Phone access and installation
For local testing, keep the computer and phone on the same Wi-Fi and run `npm run dev:lan`. Find the computer's Wi-Fi IP in macOS **System Settings → Wi-Fi → Details → TCP/IP**, then open `http://<computer-ip>:3000` on the phone. On the computer, use the same address or `http://localhost:3000`. The dev server allows the `192.168.1.*` subnet for hot reload; if your Wi-Fi uses a different subnet, update `allowedDevOrigins` in `apps/web/next.config.ts`. The computer, app server, and local PostgreSQL must remain running.

The app includes a PWA manifest and app icons. On iPhone, open the site in Safari, tap **Share → Add to Home Screen**. On Android, open it in Chrome, tap **⋮ → Install app** or **Add to Home screen**. Browsers may allow LAN access over HTTP but restrict PWA installation; for reliable installation, serve the app over HTTPS. Do not expose the local PostgreSQL database to the public internet.

## Login accounts (no auth database)
The app has Owner and Employee login accounts. Passwords are read from server-only environment variables, and sessions are signed and stored in an HTTP-only cookie; no auth tables or user records are created. Both roles currently have the same app permissions.

Set these variables in `apps/web/.env.local` for local development and in Vercel **Project Settings → Environment Variables** for deployment:
```text
OWNER_PASSWORD=<strong owner password>
EMPLOYEE_PASSWORD=<strong employee password>
AUTH_SECRET=<random secret of at least 32 bytes>
```
Generate `AUTH_SECRET` with `openssl rand -base64 32`. Keep all three values secret; never commit them or use `NEXT_PUBLIC_` variable names. Configure them for Production and redeploy on Vercel. Login sessions expire after 12 hours; use **Keluar** to end a session.

## Local PostgreSQL
The app uses a local PostgreSQL database. On macOS with Homebrew, start the existing PostgreSQL 17 cluster and create the database once:
```bash
pg_ctl -D /opt/homebrew/var/postgresql@17 \
  -l /opt/homebrew/var/postgresql@17/server.log start
createdb dimari_local
```

`apps/web/.env.local` contains the local socket connection string and is git-ignored. Apply the app-specific schema and import the existing JSON data:
```bash
npm run db:migrate -w apps/web
npm run db:import -w apps/web
```

The importer refuses to overwrite a database that already contains app records. The original `apps/web/data/db.json` is retained as a backup. `db/local_app_schema.sql` is the standalone local-app schema; rerun it to create and seed the shared HPP Final operating-cost and packaging settings. The Supabase migrations are separate and should not be run against this database.

## Layout
```
apps/web/src
  app/            pages (master, batch/new, mentai, hpp-final, history) + actions.ts (server actions, zod validation)
  components/     PurchaseForm, AddItemForm, BatchWizard, MentaiCalculator, FinalMentaiCalculator, EditBatchButton, Trend, HppChart, ui
  lib/db.ts       PostgreSQL repository, calculator persistence, and one-time JSON snapshot importer
  lib/services.ts business operations over a DB object: recordPurchase, addItem, saveBatch, updateBatch, metrics
packages/domain   pure logic: units, effective price, chicken lot, recipe scaling, batch cost, trend comparison
seed/             ingredients, suppliers, batches (B002 cost is an estimate)
db/               Local app schema and separate Supabase schemas
prototype.html    the original clickable prototype
HANDOFF.md        module breakdown, rules, mapping, tickets
```

## Rules enforced in code
- Recipe prices are never sent by the client. `saveBatch` reads them from the master (`services.ts`).
- A batch is rejected if any used ingredient has no master price, if usable > raw, or if used chicken > usable.
- A purchase updates the master price (latest purchase wins). Swap the rule in `recordPurchase`.
- Units are validated per item kind (weight: kg/ons/gr, liquid: L/ml, count: pcs).

## Vercel with Supabase PostgreSQL
The app already uses the PostgreSQL `pg` driver and reads `DATABASE_URL`; a Supabase client library is not needed. Keep `apps/web/.env.local` pointed at local PostgreSQL for development.

1. In the Supabase Dashboard, open **SQL Editor** and run `db/local_app_schema.sql`. This creates the tables used by the current app, including shared Saus Mentai and HPP Final settings. Re-run this idempotent script when updating an existing deployment so it creates and seeds new calculator tables; saved recipe, overhead, and packaging values are preserved. Do not use `db/001_initial.sql` or `db/002_prototype_alignment.sql`; those are for a separate, future Supabase schema.
2. In Supabase **Connect**, choose **Transaction pooler** and copy its full connection URI. Vercel runs serverless functions, so use the pooler URI rather than the direct `db.<project-ref>.supabase.co:5432` connection shown in the direct-connection settings. The pooler host and username are different; copy them exactly instead of constructing them.
3. In Vercel **Project Settings → Environment Variables**, set `DATABASE_URL` to that URI for **Production**. Add the database password only in Vercel's secret field; percent-encode reserved characters in the URI password. Never commit it, put it in a `NEXT_PUBLIC_` variable, or share it in chat. Redeploy after saving the variable.
4. Creating the schema does not transfer rows. To move current local records, migrate the live PostgreSQL data separately with `pg_dump` and `pg_restore`; `db:import` reads the JSON backup (or seed data), not the current live PostgreSQL database.

Known gaps: no stock ledger/transfers, no overhead (gas, electricity, labour) in HPP, single-file JSON store is not safe for concurrent writers.
