# Dimari Eats Ops App: handoff

Live prototype: `prototype/dimari_prototype.html` (single file, vanilla JS, UI in Bahasa Indonesia, nothing persisted).
Phase 1 = what the prototype shows. Sales, stock ledger, cash and payouts are Phase 2 (schema already has them in `001_initial.sql`).

## Package contents
```
HANDOFF.md
prototype/dimari_prototype.html   reference UI + behaviour
db/001_initial.sql                original schema (Postgres/Supabase)
db/002_prototype_alignment.sql    patch: chicken lots, master price view, entered units, isian/skin, supplier yield
seed/ingredients.json             16 ingredients + skin, price per base unit, standard recipe (g per kg chicken)
seed/suppliers.json               supplier average yields
seed/batches.json                 B001, B002 (B002 cost is an ESTIMATE from the sheet)
packages/domain/                  pure TS business logic + golden tests (4 passing)
```

## Phase 1 modules

### 1. Master bahan (ingredient master + purchases)
Purpose: turn a market purchase into an effective price before it is used anywhere.
Example: paid Rp10.000, received 1,3 kg -> Rp7,69/gr (Rp7.692/kg).

| Screen part | Behaviour | Domain fn | Prototype fn |
|---|---|---|---|
| Record purchase form | item, total paid, qty received + unit; live effective price vs current price (change %) | `effectivePricePerBase`, `pctChange` | `mu`, `savePur` |
| Ingredient list | price per kg/L + per gr/ml, change vs base price (red up, green down) | `pricePerUnit` | `rm` |
| Add ingredient | name + kind (weight/liquid); no price until first purchase | n/a | `addIng` |
| Purchase history | last 8 entries | n/a | `rm` |

Rules: weight items accept kg/ons/gr, liquids L/ml; comma decimals accepted (`parseDecimal`); store base-unit qty AND what was typed (`qty_entered`, `unit_entered`); saving a purchase updates the master price.

### 2. Batch baru (production batch, 3 steps)
1. **Chicken lot**: supplier, total paid, raw g, usable g -> yield % and effective Rp/gr (`chickenLot`). Warn if yield is more than 5 pts below the supplier average. Block if usable > raw.
2. **Recipe**: used chicken g (defaults to usable) + standard recipe scaled by chicken weight (`scaleRecipe`). Only quantities are editable. **Prices are read-only and come from the master** (chicken price comes from step 1). Missing price on an item with qty > 0 blocks "Next".
3. **Output**: pcs -> `costBatch`: isian cost, skin cost (Rp117/pcs), HPP isian, HPP incl. skin, pcs per kg chicken, chicken share of cost; compare with last batch.

### 3. Riwayat (history)
Newest first. Headline = latest HPP isian vs previous batch plus the drivers (`compareBatches`, `explainHppChange`). Per batch: HPP, yield, chicken price/kg, pcs per kg chicken, each with trend. Colour = meaning, not direction: HPP up = red, yield up = green, chicken price up = red, pcs/kg up = green. Bar chart of HPP for the last 8 batches (bars start at 0).

## Business rules and golden numbers
| Rule | Formula | Check (B001) |
|---|---|---|
| Effective price | total paid / (qty received x unit factor) | 10.000 / 1.300 g = 7,692 Rp/gr |
| Chicken cost | total paid / USABLE g (per lot) | 420.000 / 8.229 = 51,039 Rp/gr, yield 68,6% |
| Recipe | grams per kg chicken x used chicken g / 1000, rounded | 8.200 g -> tapioka 590, labu siam 1.025 |
| Isian cost | chicken g x cost/g + sum(qty x master price) | Rp536.615 (within Rp3) |
| HPP isian | isian cost / pcs | Rp1.162 |
| HPP incl. skin | (isian + pcs x 117) / pcs | about Rp1.279 |
| Pcs per kg | pcs / (chicken g / 1000) | 56,3 |
| Chicken share | chicken cost / isian cost | 78% |
Trend B001 -> B002: HPP +7,8%, yield -1,9 pts, chicken price +5,7%, pcs/kg -2,6%.
Not yet included in HPP: gas, electricity, labour (~Rp113/pcs in the sheet), packaging, sauce. Needs an allocation rule.

## Prototype -> production mapping
| Prototype | Production |
|---|---|
| `ING` (+`BASE`) | `items` + `recipe_standards`; price = `v_item_cost` (latest purchase) |
| `PUR` | `purchases` + `purchase_lines` |
| `B` (step 1) | `chicken_lots` (yield/price per lot) |
| `B` (steps 2-3) | `batches`, `batch_chicken`, `batch_lines` |
| `HIST` | `v_batch_summary` |
| `SUP` | `suppliers` + `v_supplier_yield` |
| `SKIN = 117` | an item with `cost_group = 'skin'` |
| `liq(k)` (index range) | `items.kind` / `base_unit` |

Prototype dead code to drop: `PR`, `PU`, `un`, `pv`, `setP`, `setU` (leftovers from editable recipe prices), the `.pl`, `.chip`, `.p`, `.st` CSS (old sales UI).

## Suggested architecture
- Monorepo: `apps/web` (Next.js App Router, PWA), `packages/domain` (this package), `supabase/migrations` (the two SQL files).
- UI: shadcn/ui + Tailwind; forms with react-hook-form + zod (reuse domain validators); server state with TanStack Query.
- All multi-table writes go through Postgres functions (RPC) so they are transactional:
  - `record_purchase(branch_id, supplier_id, account_id, status, lines[])` -> inserts purchase + lines with `qty_base`, `qty_entered`, `unit_entered`; for ingredient lines also a `purchase` stock movement.
  - `save_chicken_lot(supplier_id, total_cost, raw_g, usable_g | null)`; `process_chicken_lot(lot_id, usable_g)`.
  - `save_batch(code, made_on, kitchen_id, pcs, chicken[{lot_id, used_g}], lines[{item_id, qty}])`: **reads `unit_cost` from `v_item_cost` server-side, never from the client**; writes `batch_chicken.cost_per_g` snapshot, `batch_lines.unit_cost` snapshot, `production_use` movements, one `production_output` movement. Reject lines whose item has no price.
- RLS: staff = their branch; kitchen = batches; owner = prices, history, reports.
- Corrections to purchases/batches are reversals, never edits (stock ledger is append-only).

Scaffold:
```
pnpm create next-app@latest apps/web --ts --tailwind --app
pnpm dlx shadcn@latest init
supabase init && cp db/*.sql supabase/migrations/   # rename with timestamps
cd packages/domain && npm i && npm test
```

## Suggested tickets (in order)
1. Monorepo + Supabase + auth + roles. Seed from `seed/*.json`.
2. Items CRUD + units (`items`, `recipe_standards`).
3. `record_purchase` RPC + Master bahan screens (acceptance: 10.000 for 1,3 kg shows Rp7.692/kg and updates `v_item_cost`).
4. Chicken lots + step 1 (acceptance: lot without usable weight is "unprocessed", never an error).
5. `save_batch` RPC + steps 2-3 (acceptance: B001 golden test reproduces HPP Rp1.162 end to end).
6. Riwayat page from `v_batch_summary` using `compareBatches`.
7. Import script for the Google Sheet history (reject bad rows, report them).
Phase 2: sales (daily summary grid), stock + transfers, cash/payouts, closing checklist.

## Open decisions
1. Master price rule: latest purchase (current) vs weighted average of N days.
2. "Putih telur" is priced at whole-egg price; decide whether yolk cost is allocated.
3. Overhead allocation (gas, electricity, labour) per pcs.
4. Channel fees are not defined yet (sales removed from the prototype).
5. Warn vs block when a batch would take ingredient stock below zero (recommendation: warn).
