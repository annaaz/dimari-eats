# Dimari Eats Ops (Next.js + TypeScript)

Phase 1 modules: **Master bahan** (market purchase -> effective price), **Batch baru** (3-step production batch), **Riwayat** (HPP trends, batch editing, and deletion).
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

The app includes a PWA manifest and app icons. On iPhone, open the site in Safari, tap **Share → Add to Home Screen**. On Android, open it in Chrome, tap **⋮ → Install app** or **Add to Home screen**. Browsers may allow LAN access over HTTP but restrict PWA installation; for reliable installation, serve the app over HTTPS. Do not expose the unauthenticated local app or database to the public internet.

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

The importer refuses to overwrite a database that already contains app records. The original `apps/web/data/db.json` is retained as a backup. `db/local_app_schema.sql` is the standalone local-app schema; the Supabase migrations are separate and should not be run against this database.

## Layout
```
apps/web/src
  app/            pages (master, batch/new, history) + actions.ts (server actions, zod validation)
  components/     PurchaseForm, AddItemForm, BatchWizard, EditBatchButton, Trend, HppChart, ui
  lib/db.ts       PostgreSQL repository and one-time JSON snapshot importer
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

## Moving from local PostgreSQL to Supabase (future)
1. Apply `db/001_initial.sql` then `db/002_prototype_alignment.sql`.
2. Re-implement `lib/db.ts` + `services.ts` as Postgres functions (`record_purchase`, `save_batch`, see HANDOFF.md) and call them with `@supabase/supabase-js` from the server actions. Keep zod validation and the domain package.
3. Add auth + RLS (staff = branch, kitchen = batches, owner = prices and history).
Known gaps: no auth, no stock ledger/transfers, no overhead (gas, electricity, labour) in HPP, single-file JSON store is not safe for concurrent writers.
