import type { PoolClient } from 'pg';
import type { Kind } from '@dimari/domain';
import ing from '../../../../seed/ingredients.json';
import sup from '../../../../seed/suppliers.json';
import bat from '../../../../seed/batches.json';
import type { Batch, DB, Item, Supplier } from './types';
import { defaultMentaiRecipe, type MentaiRecipe, type MentaiRecipeUpdate, type MentaiUnit } from './mentai';
import { defaultFinalHppConfig, type FinalHppConfig } from './final-mentai';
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

export async function loadMentaiRecipe(): Promise<MentaiRecipe> {
  return transaction(async (client) => {
    await client.query('set transaction isolation level repeatable read, read only');
    const settings = await client.query<{ yield_grams: string }>(
      'select yield_grams from dimari_mentai_settings where id = 1',
    );
    const ingredientRows = await client.query<{
      id: string;
      name: string;
      recipe_qty: string;
      unit: MentaiUnit;
      package_qty: string;
      package_price: string;
    }>(
      'select id, name, recipe_qty, unit, package_qty, package_price from dimari_mentai_ingredients order by ordinal',
    );
    const portionRows = await client.query<{ id: string; pcs: number; sauce_grams: string }>(
      'select id, pcs, sauce_grams from dimari_mentai_portions order by ordinal',
    );
    const toppingRows = await client.query<{ id: string; name: string; price_per_pc: string }>(
      'select id, name, price_per_pc from dimari_mentai_toppings order by ordinal',
    );
    const expectedIngredientIds = defaultMentaiRecipe.ingredients.map((ingredient) => ingredient.id);
    const expectedPortionIds = defaultMentaiRecipe.portions.map((portion) => portion.id);
    const expectedToppingIds = defaultMentaiRecipe.toppings.map((topping) => topping.id);
    if (
      settings.rowCount !== 1 ||
      ingredientRows.rowCount !== expectedIngredientIds.length ||
      ingredientRows.rows.some((row, index) => row.id !== expectedIngredientIds[index]) ||
      portionRows.rowCount !== expectedPortionIds.length ||
      portionRows.rows.some((row, index) => row.id !== expectedPortionIds[index]) ||
      toppingRows.rowCount !== expectedToppingIds.length ||
      toppingRows.rows.some((row, index) => row.id !== expectedToppingIds[index])
    ) {
      throw new Error('Data kalkulator Saus Mentai belum tersedia atau tidak lengkap. Jalankan pembaruan schema database.');
    }

    return {
      yieldGrams: Number(settings.rows[0].yield_grams),
      ingredients: ingredientRows.rows.map((row) => ({
        id: row.id,
        name: row.name,
        recipeQty: Number(row.recipe_qty),
        unit: row.unit,
        packageQty: Number(row.package_qty),
        packagePrice: Number(row.package_price),
      })),
      portions: portionRows.rows.map((row) => ({
        id: row.id,
        pcs: row.pcs,
        sauceGrams: Number(row.sauce_grams),
      })),
      toppings: toppingRows.rows.map((row) => ({
        id: row.id,
        name: row.name,
        pricePerPc: Number(row.price_per_pc),
      })),
    };
  });
}

export async function saveMentaiRecipe(recipe: MentaiRecipeUpdate): Promise<void> {
  const hasExactIds = (actualIds: string[], expectedIds: string[]) =>
    actualIds.length === expectedIds.length &&
    new Set(actualIds).size === expectedIds.length &&
    expectedIds.every((id) => actualIds.includes(id));
  if (
    !hasExactIds(recipe.ingredients.map((ingredient) => ingredient.id), defaultMentaiRecipe.ingredients.map((ingredient) => ingredient.id)) ||
    !hasExactIds(recipe.portions.map((portion) => portion.id), defaultMentaiRecipe.portions.map((portion) => portion.id)) ||
    !hasExactIds(recipe.toppings.map((topping) => topping.id), defaultMentaiRecipe.toppings.map((topping) => topping.id))
  ) {
    throw new Error('Data kalkulator Saus Mentai tidak valid.');
  }

  await transaction(async (client) => {
    await client.query('select pg_advisory_xact_lock($1)', [734922]);
    const settings = await client.query(
      'update dimari_mentai_settings set yield_grams = $1 where id = 1',
      [recipe.yieldGrams],
    );
    if (settings.rowCount !== 1) {
      throw new Error('Pengaturan kalkulator Saus Mentai belum tersedia. Jalankan pembaruan schema database.');
    }
    for (const ingredient of recipe.ingredients) {
      const result = await client.query(
        `update dimari_mentai_ingredients
         set recipe_qty = $2, package_qty = $3, package_price = $4
         where id = $1`,
        [ingredient.id, ingredient.recipeQty, ingredient.packageQty, ingredient.packagePrice],
      );
      if (result.rowCount !== 1) {
        throw new Error(`Data bahan ${ingredient.id} pada kalkulator Saus Mentai tidak tersedia.`);
      }
    }
    for (const portion of recipe.portions) {
      const result = await client.query(
        'update dimari_mentai_portions set pcs = $2, sauce_grams = $3 where id = $1',
        [portion.id, portion.pcs, portion.sauceGrams],
      );
      if (result.rowCount !== 1) {
        throw new Error(`Data porsi ${portion.id} pada kalkulator Saus Mentai tidak tersedia.`);
      }
    }
    for (const topping of recipe.toppings) {
      const result = await client.query(
        'update dimari_mentai_toppings set price_per_pc = $2 where id = $1',
        [topping.id, topping.pricePerPc],
      );
      if (result.rowCount !== 1) {
        throw new Error(`Data topping ${topping.id} pada kalkulator Saus Mentai tidak tersedia.`);
      }
    }
  });
}

export async function loadFinalHppConfig(): Promise<FinalHppConfig> {
  return transaction(async (client) => {
    await client.query('set transaction isolation level repeatable read, read only');
    const settings = await client.query<{ production_pcs: number; overhead_total: string }>(
      'select production_pcs, overhead_total from dimari_final_hpp_settings where id = 1',
    );
    const packagingRows = await client.query<{ portion_pcs: number; name: string; price: string }>(
      'select portion_pcs, name, price from dimari_final_hpp_packaging order by portion_pcs',
    );
    const extraRows = await client.query<{
      id: string; name: string; unit_price: string; units_per_portion: string;
    }>(
      'select id, name, unit_price, units_per_portion from dimari_final_hpp_extras order by ordinal',
    );
    const expectedPcs = defaultFinalHppConfig.packaging.map((item) => item.pcs);
    const expectedExtraIds = defaultFinalHppConfig.extras.map((item) => item.id);
    if (
      settings.rowCount !== 1 ||
      packagingRows.rowCount !== expectedPcs.length ||
      packagingRows.rows.some((row, index) => row.portion_pcs !== expectedPcs[index]) ||
      extraRows.rowCount !== expectedExtraIds.length ||
      extraRows.rows.some((row, index) => row.id !== expectedExtraIds[index])
    ) {
      throw new Error('Pengaturan HPP Final belum tersedia atau tidak lengkap. Jalankan pembaruan schema database.');
    }

    return {
      productionPcs: settings.rows[0].production_pcs,
      overheadTotal: Number(settings.rows[0].overhead_total),
      packaging: packagingRows.rows.map((row) => ({
        pcs: row.portion_pcs,
        name: row.name,
        price: Number(row.price),
      })),
      extras: extraRows.rows.map((row) => ({
        id: row.id,
        name: row.name,
        unitPrice: Number(row.unit_price),
        unitsPerPortion: Number(row.units_per_portion),
      })),
    };
  });
}

export async function saveFinalHppConfig(config: FinalHppConfig): Promise<void> {
  const sameIds = (actual: string[], expected: string[]) =>
    actual.length === expected.length &&
    new Set(actual).size === expected.length &&
    expected.every((id) => actual.includes(id));
  if (
    !sameIds(
      config.packaging.map((item) => String(item.pcs)),
      defaultFinalHppConfig.packaging.map((item) => String(item.pcs)),
    ) ||
    !sameIds(
      config.extras.map((item) => item.id),
      defaultFinalHppConfig.extras.map((item) => item.id),
    )
  ) {
    throw new Error('Daftar kemasan atau komponen HPP Final tidak valid.');
  }

  await transaction(async (client) => {
    await client.query('select pg_advisory_xact_lock($1)', [734923]);
    const settings = await client.query(
      'update dimari_final_hpp_settings set production_pcs = $1, overhead_total = $2 where id = 1',
      [config.productionPcs, config.overheadTotal],
    );
    if (settings.rowCount !== 1) {
      throw new Error('Pengaturan HPP Final belum tersedia. Jalankan pembaruan schema database.');
    }
    for (const packaging of config.packaging) {
      const result = await client.query(
        'update dimari_final_hpp_packaging set name = $2, price = $3 where portion_pcs = $1',
        [packaging.pcs, packaging.name, packaging.price],
      );
      if (result.rowCount !== 1) {
        throw new Error(`Data kemasan porsi ${packaging.pcs} pada HPP Final tidak tersedia.`);
      }
    }
    for (const extra of config.extras) {
      const result = await client.query(
        'update dimari_final_hpp_extras set name = $2, unit_price = $3, units_per_portion = $4 where id = $1',
        [extra.id, extra.name, extra.unitPrice, extra.unitsPerPortion],
      );
      if (result.rowCount !== 1) {
        throw new Error(`Data komponen ${extra.id} pada HPP Final tidak tersedia.`);
      }
    }
  });
}
