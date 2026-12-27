import type { PoolClient } from 'pg';
import type { Kind } from '@dimari/domain';
import ing from '../../../../seed/ingredients.json';
import sup from '../../../../seed/suppliers.json';
import bat from '../../../../seed/batches.json';
import type { Batch, DB, Item, Supplier } from './types';
import { getPool } from './postgres';

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const dateText = (value: string | Date) => typeof value === 'string'
  ? value
  : `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;

export function seedDb(): DB {
  const items: Item[] = ing.map((i) => ({
    id: slug(i.name), name: i.name, kind: i.kind as Kind, costGroup: i.costGroup as Item['costGroup'],
    pricePerBase: i.pricePerBase, basePrice: i.pricePerBase, gramsPerKgChicken: i.gramsPerKgChicken,
  }));
  const suppliers: Supplier[] = sup.map((s) => ({ id: slug(s.name), name: s.name, avgYieldPct: s.avgYieldPct }));
  const skinPrice = items.find((i) => i.costGroup === 'skin')?.pricePerBase ?? 0;
  const batches: Batch[] = bat.map((b) => ({
    id: b.code, code: b.code, madeOn: b.madeOn, supplierId: slug(b.supplier), pcs: b.pcs,
    rawG: b.rawG, usableG: b.usableG, usedG: b.usedG,
    chickenTotalCost: b.chickenTotalCost, chickenCostPerG: b.chickenTotalCost / b.usableG,
    isianCost: b.isianCost, skinCost: b.pcs * skinPrice, estimated: b.estimated || undefined,
  }));
  return { items, suppliers, purchases: [], batches, drafts: [] };
}
async function loadFrom(client: PoolClient): Promise<DB> {
  const itemRows = await client.query<{
    id: string; name: string; kind: Kind; cost_group: Item['costGroup']; price_per_base: string;
    base_price: string; grams_per_kg_chicken: string; priced_on: string | Date | null;
  }>('select id, name, kind, cost_group, price_per_base, base_price, grams_per_kg_chicken, priced_on from dimari_items order by name');
  const supplierRows = await client.query<{
    id: string; name: string; avg_yield_pct: string;
  }>('select id, name, avg_yield_pct from dimari_suppliers order by name');
  const purchaseRows = await client.query<{
    id: string; item_id: string; purchased_on: string | Date; total_paid: string; qty_entered: string;
    unit_entered: DB['purchases'][number]['unitEntered']; qty_base: string; price_per_base: string;
  }>('select id, item_id, purchased_on, total_paid, qty_entered, unit_entered, qty_base, price_per_base from dimari_purchases order by purchased_on, id');
  const batchRows = await client.query<{
    id: string; code: string; made_on: string | Date; supplier_id: string; pcs: number; raw_g: string;
    usable_g: string; used_g: string; chicken_total_cost: string; chicken_cost_per_g: string;
    isian_cost: string; skin_cost: string; estimated: boolean; ingredient_breakdown: Batch['ingredientBreakdown'] | null;
  }>('select id, code, made_on, supplier_id, pcs, raw_g, usable_g, used_g, chicken_total_cost, chicken_cost_per_g, isian_cost, skin_cost, estimated, ingredient_breakdown from dimari_batches order by made_on, code');
  const batchRunRows = await client.query<{
    batch_id: string; printed_on: string | Date; pcs: number;
  }>('select batch_id, printed_on, pcs from dimari_batch_print_runs order by batch_id, ordinal');
  const draftRows = await client.query<{
    id: string; created_on: string | Date; made_on: string | Date | null; supplier_id: string; total_cost: string; raw_g: string;
    usable_g: string; used_g: string; qty: Record<string, number>; item_prices: Record<string, number>;
    skin_price: string;
  }>('select id, created_on, made_on, supplier_id, total_cost, raw_g, usable_g, used_g, qty, item_prices, skin_price from dimari_batch_drafts order by created_on, id');
  const draftRunRows = await client.query<{
    draft_id: string; printed_on: string | Date; pcs: number;
  }>('select draft_id, printed_on, pcs from dimari_draft_print_runs order by draft_id, ordinal');

  const batchRuns = new Map<string, Batch['printRuns']>();
  for (const row of batchRunRows.rows) {
    const runs = batchRuns.get(row.batch_id) ?? [];
    runs.push({ date: dateText(row.printed_on), pcs: row.pcs });
    batchRuns.set(row.batch_id, runs);
  }
  const draftRuns = new Map<string, NonNullable<Batch['printRuns']>>();
  for (const row of draftRunRows.rows) {
    const runs = draftRuns.get(row.draft_id) ?? [];
    runs.push({ date: dateText(row.printed_on), pcs: row.pcs });
    draftRuns.set(row.draft_id, runs);
  }

  return {
    items: itemRows.rows.map((row) => ({
      id: row.id, name: row.name, kind: row.kind, costGroup: row.cost_group,
      pricePerBase: Number(row.price_per_base), basePrice: Number(row.base_price),
      gramsPerKgChicken: Number(row.grams_per_kg_chicken),
      ...(row.priced_on ? { pricedOn: dateText(row.priced_on) } : {}),
    })),
    suppliers: supplierRows.rows.map((row): Supplier => ({
      id: row.id, name: row.name, avgYieldPct: Number(row.avg_yield_pct),
    })),
    purchases: purchaseRows.rows.map((row) => ({
      id: row.id, itemId: row.item_id, date: dateText(row.purchased_on), totalPaid: Number(row.total_paid),
      qtyEntered: Number(row.qty_entered), unitEntered: row.unit_entered,
      qtyBase: Number(row.qty_base), pricePerBase: Number(row.price_per_base),
    })),
    batches: batchRows.rows.map((row): Batch => ({
      id: row.id, code: row.code, madeOn: dateText(row.made_on), supplierId: row.supplier_id, pcs: row.pcs,
      rawG: Number(row.raw_g), usableG: Number(row.usable_g), usedG: Number(row.used_g),
      chickenTotalCost: Number(row.chicken_total_cost), chickenCostPerG: Number(row.chicken_cost_per_g),
      isianCost: Number(row.isian_cost), skinCost: Number(row.skin_cost),
      ...(row.ingredient_breakdown ? { ingredientBreakdown: row.ingredient_breakdown } : {}),
      ...(row.estimated ? { estimated: true } : {}),
      ...(batchRuns.get(row.id)?.length ? { printRuns: batchRuns.get(row.id) } : {}),
    })),
    drafts: draftRows.rows.map((row) => ({
      id: row.id, createdOn: dateText(row.created_on), supplierId: row.supplier_id, totalCost: Number(row.total_cost),
      ...(row.made_on ? { madeOn: dateText(row.made_on) } : {}),
      rawG: Number(row.raw_g), usableG: Number(row.usable_g), usedG: Number(row.used_g),
      qty: row.qty, itemPrices: row.item_prices, skinPrice: Number(row.skin_price),
      printRuns: draftRuns.get(row.id) ?? [],
    })),
  };
}

export async function load(): Promise<DB> {
  return transaction(async (client) => {
    await client.query('set transaction isolation level repeatable read, read only');
    return loadFrom(client);
  });
}

async function persist(client: PoolClient, db: DB, previousDraftIds: string[], previousBatchIds: string[]) {
  for (const supplier of db.suppliers) {
    await client.query(
      `insert into dimari_suppliers (id, name, avg_yield_pct) values ($1, $2, $3)
       on conflict (id) do update set name = excluded.name, avg_yield_pct = excluded.avg_yield_pct`,
      [supplier.id, supplier.name, supplier.avgYieldPct],
    );
  }
  for (const item of db.items) {
    await client.query(
      `insert into dimari_items (id, name, kind, cost_group, price_per_base, base_price, grams_per_kg_chicken, priced_on)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (id) do update set name = excluded.name, kind = excluded.kind, cost_group = excluded.cost_group,
       price_per_base = excluded.price_per_base, base_price = excluded.base_price,
       grams_per_kg_chicken = excluded.grams_per_kg_chicken, priced_on = excluded.priced_on`,
      [item.id, item.name, item.kind, item.costGroup, item.pricePerBase, item.basePrice, item.gramsPerKgChicken, item.pricedOn ?? null],
    );
  }
  for (const purchase of db.purchases) {
    await client.query(
      `insert into dimari_purchases (id, item_id, purchased_on, total_paid, qty_entered, unit_entered, qty_base, price_per_base)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (id) do update set item_id = excluded.item_id, purchased_on = excluded.purchased_on,
       total_paid = excluded.total_paid, qty_entered = excluded.qty_entered, unit_entered = excluded.unit_entered,
       qty_base = excluded.qty_base, price_per_base = excluded.price_per_base`,
      [purchase.id, purchase.itemId, purchase.date, purchase.totalPaid, purchase.qtyEntered, purchase.unitEntered, purchase.qtyBase, purchase.pricePerBase],
    );
  }
  const remainingBatchIds = new Set(db.batches.map((batch) => batch.id));
  const removedBatchIds = previousBatchIds.filter((id) => !remainingBatchIds.has(id));
  if (removedBatchIds.length) {
    await client.query('delete from dimari_batches where id = any($1::text[])', [removedBatchIds]);
  }
  for (const batch of db.batches) {
    await client.query(
      `insert into dimari_batches
       (id, code, made_on, supplier_id, pcs, raw_g, usable_g, used_g, chicken_total_cost, chicken_cost_per_g, isian_cost, skin_cost, estimated, ingredient_breakdown)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       on conflict (id) do update set code = excluded.code, made_on = excluded.made_on, supplier_id = excluded.supplier_id,
       pcs = excluded.pcs, raw_g = excluded.raw_g, usable_g = excluded.usable_g, used_g = excluded.used_g,
       chicken_total_cost = excluded.chicken_total_cost, chicken_cost_per_g = excluded.chicken_cost_per_g,
       isian_cost = excluded.isian_cost, skin_cost = excluded.skin_cost, estimated = excluded.estimated,
       ingredient_breakdown = excluded.ingredient_breakdown`,
      [batch.id, batch.code, batch.madeOn, batch.supplierId, batch.pcs, batch.rawG, batch.usableG, batch.usedG,
        batch.chickenTotalCost, batch.chickenCostPerG, batch.isianCost, batch.skinCost, batch.estimated ?? false,
        batch.ingredientBreakdown ? JSON.stringify(batch.ingredientBreakdown) : null],
    );
    await client.query('delete from dimari_batch_print_runs where batch_id = $1', [batch.id]);
    for (const [ordinal, run] of (batch.printRuns ?? []).entries()) {
      await client.query(
        'insert into dimari_batch_print_runs (batch_id, ordinal, printed_on, pcs) values ($1, $2, $3, $4)',
        [batch.id, ordinal, run.date, run.pcs],
      );
    }
  }
  for (const draft of db.drafts) {
    await client.query(
      `insert into dimari_batch_drafts (id, created_on, made_on, supplier_id, total_cost, raw_g, usable_g, used_g, qty, item_prices, skin_price)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       on conflict (id) do update set created_on = excluded.created_on, made_on = excluded.made_on, supplier_id = excluded.supplier_id,
       total_cost = excluded.total_cost, raw_g = excluded.raw_g, usable_g = excluded.usable_g, used_g = excluded.used_g,
       qty = excluded.qty, item_prices = excluded.item_prices, skin_price = excluded.skin_price`,
      [draft.id, draft.createdOn, draft.madeOn ?? null, draft.supplierId, draft.totalCost, draft.rawG, draft.usableG, draft.usedG,
        JSON.stringify(draft.qty), JSON.stringify(draft.itemPrices), draft.skinPrice],
    );
    await client.query('delete from dimari_draft_print_runs where draft_id = $1', [draft.id]);
    for (const [ordinal, run] of draft.printRuns.entries()) {
      await client.query(
        'insert into dimari_draft_print_runs (draft_id, ordinal, printed_on, pcs) values ($1, $2, $3, $4)',
        [draft.id, ordinal, run.date, run.pcs],
      );
    }
  }
  const remainingIds = new Set(db.drafts.map((draft) => draft.id));
  const removedIds = previousDraftIds.filter((id) => !remainingIds.has(id));
  if (removedIds.length) {
    await client.query('delete from dimari_batch_drafts where id = any($1::uuid[])', [removedIds]);
  }
}

async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    const result = await work(client);
    await client.query('commit');
    return result;
  } catch (error) {
    try {
      await client.query('rollback');
    } catch (rollbackError) {
      throw new AggregateError([error, rollbackError], 'Database transaction failed and rollback also failed');
    }
    throw error;
  } finally {
    client.release();
  }
}

export function mutate<T>(fn: (db: DB) => T): Promise<T> {
  return transaction(async (client) => {
    await client.query('select pg_advisory_xact_lock($1)', [734921]);
    const db = await loadFrom(client);
    const previousDraftIds = db.drafts.map((draft) => draft.id);
    const previousBatchIds = db.batches.map((batch) => batch.id);
    const result = fn(db);
    await persist(client, db, previousDraftIds, previousBatchIds);
    return result;
  });
}

export function importSnapshot(db: DB): Promise<void> {
  return transaction(async (client) => {
    await client.query('select pg_advisory_xact_lock($1)', [734921]);
    const counts = await client.query<{ total: string }>(
      `select
        (select count(*) from dimari_items) +
        (select count(*) from dimari_suppliers) +
        (select count(*) from dimari_purchases) +
        (select count(*) from dimari_batches) +
        (select count(*) from dimari_batch_drafts) as total`,
    );
    if (Number(counts.rows[0].total) > 0) {
      throw new Error('Import dihentikan: database sudah berisi data. JSON asli tidak diubah.');
    }
    await persist(client, db, [], []);
  });
}
