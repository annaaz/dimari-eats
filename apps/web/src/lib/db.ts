import type { PoolClient } from 'pg';
import type { Kind } from '@dimari/domain';
import ing from '../../../../seed/ingredients.json';
import sup from '../../../../seed/suppliers.json';
import bat from '../../../../seed/batches.json';
import type { Batch, BranchStock, CashierSession, DB, Item, Product, StockProductType, SaleAddOn, Sale, SaleItem, StockRestock, Supplier } from './types';
import { defaultMentaiRecipe, type MentaiRecipe, type MentaiRecipeUpdate, type MentaiUnit } from './mentai';
import { defaultFinalHppConfig, type FinalHppConfig } from './final-mentai';
import { defaultProductCategory } from './products';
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
  const products: Product[] = [
    { id: 'mentai-4', name: 'Mentai 4 pcs', price: 45000, cost: 0, category: defaultProductCategory, productType: 'dimsum-kukus', portionPcs: 4, active: true, ordinal: 0 },
    { id: 'mentai-6', name: 'Mentai 6 pcs', price: 65000, cost: 0, category: defaultProductCategory, productType: 'dimsum-kukus', portionPcs: 6, active: true, ordinal: 1 },
    { id: 'mentai-8', name: 'Mentai 8 pcs', price: 85000, cost: 0, category: defaultProductCategory, productType: 'dimsum-kukus', portionPcs: 8, active: true, ordinal: 2 },
    { id: 'mentai-10', name: 'Mentai 10 pcs', price: 105000, cost: 0, category: defaultProductCategory, productType: 'dimsum-kukus', portionPcs: 10, active: true, ordinal: 3 },
    { id: 'mentai-16', name: 'Mentai 16 pcs', price: 165000, cost: 0, category: defaultProductCategory, productType: 'dimsum-kukus', portionPcs: 16, active: true, ordinal: 4 },
  ];
  return {
    items, suppliers, purchases: [], batches, drafts: [], products, sales: [],
    stock: {
      Okaz: { 'dimsum-kukus': 0, 'dimsum-goreng': 0 },
      Madusari: { 'dimsum-kukus': 0, 'dimsum-goreng': 0 },
    },
    cashierSessions: [],
    stockHistory: [],
  };
}
async function loadFrom(client: PoolClient): Promise<DB> {
  const queryResults = await client.query(`
    select id, name, kind, cost_group, price_per_base, base_price, grams_per_kg_chicken, priced_on from dimari_items order by name;
    select id, name, avg_yield_pct from dimari_suppliers order by name;
    select id, item_id, purchased_on, total_paid, qty_entered, unit_entered, qty_base, price_per_base from dimari_purchases order by purchased_on, id;
    select id, code, made_on, supplier_id, pcs, raw_g, usable_g, used_g, chicken_total_cost, chicken_cost_per_g, isian_cost, skin_cost, estimated, ingredient_breakdown from dimari_batches order by made_on, code;
    select batch_id, printed_on, pcs from dimari_batch_print_runs order by batch_id, ordinal;
    select id, created_on, made_on, supplier_id, total_cost, raw_g, usable_g, used_g, qty, item_prices, skin_price from dimari_batch_drafts order by created_on, id;
    select draft_id, printed_on, pcs from dimari_draft_print_runs order by draft_id, ordinal;
    select id, name, price, cost, category, product_type, image_data, portion_pcs, active, ordinal from dimari_products order by ordinal;
    select branch, product_type, quantity from dimari_stock_settings;
    select id, session_id, branch, product_type, restock_date, previous_quantity, quantity, recorded_at from dimari_stock_history order by recorded_at desc;
    select id, branch, session_date, status, opening_kukus, opening_goreng, closing_kukus, closing_goreng, opened_at, closed_at from dimari_cashier_sessions order by session_date desc, branch;
    select id, coalesce(session_id, cashier_session_id) as session_id, sold_on, sold_at, total_revenue, total_cost, payment_method, order_platform, cash_received, cash_change, session_name, branch, notes from dimari_sales order by sold_on desc, id;
    select id, sale_id, product_id, quantity, unit_price, unit_cost, subtotal_revenue, subtotal_cost, add_ons from dimari_sale_items order by sale_id, id;
  `);
  if (!Array.isArray(queryResults) || queryResults.length !== 13) {
    throw new Error('Database returned an unexpected result for the batched load');
  }
  const resultRows = <T>(index: number) => queryResults[index].rows as T[];
  const itemRows = { rows: resultRows<{
    id: string; name: string; kind: Kind; cost_group: Item['costGroup']; price_per_base: string;
    base_price: string; grams_per_kg_chicken: string; priced_on: string | Date | null;
  }>(0) };
  const supplierRows = { rows: resultRows<{
    id: string; name: string; avg_yield_pct: string;
  }>(1) };
  const purchaseRows = { rows: resultRows<{
    id: string; item_id: string; purchased_on: string | Date; total_paid: string; qty_entered: string;
    unit_entered: DB['purchases'][number]['unitEntered']; qty_base: string; price_per_base: string;
  }>(2) };
  const batchRows = { rows: resultRows<{
    id: string; code: string; made_on: string | Date; supplier_id: string; pcs: number; raw_g: string;
    usable_g: string; used_g: string; chicken_total_cost: string; chicken_cost_per_g: string;
    isian_cost: string; skin_cost: string; estimated: boolean; ingredient_breakdown: Batch['ingredientBreakdown'] | null;
  }>(3) };
  const batchRunRows = { rows: resultRows<{
    batch_id: string; printed_on: string | Date; pcs: number;
  }>(4) };
  const draftRows = { rows: resultRows<{
    id: string; created_on: string | Date; made_on: string | Date | null; supplier_id: string; total_cost: string; raw_g: string;
    usable_g: string; used_g: string; qty: Record<string, number>; item_prices: Record<string, number>;
    skin_price: string;
  }>(5) };
  const draftRunRows = { rows: resultRows<{
    draft_id: string; printed_on: string | Date; pcs: number;
  }>(6) };
  const productRows = { rows: resultRows<{
    id: string; name: string; price: string; cost: string; category: Product['category']; product_type: Product['productType'];
    image_data: string | null; portion_pcs: number | null; active: boolean; ordinal: number;
  }>(7) };
  const stockRows = { rows: resultRows<{ branch: string; product_type: StockProductType; quantity: number }>(8) };
  const stockHistoryRows = { rows: resultRows<{
    id: string; session_id: string | null; branch: string; product_type: StockProductType; restock_date: string | Date;
    previous_quantity: number; quantity: number; recorded_at: string | Date;
  }>(9) };
  const cashierSessionRows = { rows: resultRows<{
    id: string; branch: string; session_date: string | Date; status: CashierSession['status'];
    opening_kukus: number; opening_goreng: number; closing_kukus: number | null; closing_goreng: number | null;
    opened_at: string | Date; closed_at: string | Date | null;
  }>(10) };
  const saleRows = { rows: resultRows<{
    id: string; session_id: string | null; sold_on: string | Date; sold_at: string | Date | null; total_revenue: string; total_cost: string;
    payment_method: 'cash' | 'cashless' | 'transfer' | 'ewallet'; order_platform: Sale['orderPlatform'];
    cash_received: string | null; cash_change: string | null;
    session_name: string; branch: string; notes: string | null;
  }>(11) };
  const saleItemRows = { rows: resultRows<{
    id: string; sale_id: string; product_id: string; quantity: number; unit_price: string; unit_cost: string; subtotal_revenue: string; subtotal_cost: string; add_ons: SaleAddOn[];
  }>(12) };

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
  const saleItems = new Map<string, SaleItem[]>();
  for (const row of saleItemRows.rows) {
    const items = saleItems.get(row.sale_id) ?? [];
    items.push({
      id: row.id,
      saleId: row.sale_id,
      productId: row.product_id,
      quantity: row.quantity,
      unitPrice: Number(row.unit_price),
      unitCost: Number(row.unit_cost),
      subtotalRevenue: Number(row.subtotal_revenue),
      subtotalCost: Number(row.subtotal_cost),
      addOns: row.add_ons ?? [],
    });
    saleItems.set(row.sale_id, items);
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
    products: productRows.rows.map((row): Product => ({
      id: row.id,
      name: row.name,
      price: Number(row.price),
      cost: Number(row.cost),
      category: row.category,
      productType: row.product_type,
      ...(row.image_data ? { imageDataUrl: row.image_data } : {}),
      portionPcs: row.portion_pcs as Product['portionPcs'] ?? undefined,
      active: row.active,
      ordinal: row.ordinal,
    })),
    sales: saleRows.rows.map((row): Sale => ({
      id: row.id,
      ...(row.session_id ? { sessionId: row.session_id } : {}),
      soldOn: dateText(row.sold_on),
      ...(row.sold_at ? { soldAt: new Date(row.sold_at).toISOString() } : {}),
      totalRevenue: Number(row.total_revenue),
      totalCost: Number(row.total_cost),
      paymentMethod: row.payment_method === 'cash' ? 'cash' : 'cashless',
      orderPlatform: row.order_platform,
      ...(row.cash_received !== null ? { cashReceived: Number(row.cash_received) } : {}),
      ...(row.cash_change !== null ? { cashChange: Number(row.cash_change) } : {}),
      sessionName: row.session_name,
      branch: row.branch,
      ...(row.notes ? { notes: row.notes } : {}),
      items: saleItems.get(row.id) ?? [],
    })),
    stock: ['Okaz', 'Madusari'].reduce<BranchStock>((result, branch) => {
      result[branch] = {
        'dimsum-kukus': Number(stockRows.rows.find((row) =>
          row.branch === branch && row.product_type === 'dimsum-kukus')?.quantity ?? 0),
        'dimsum-goreng': Number(stockRows.rows.find((row) =>
          row.branch === branch && row.product_type === 'dimsum-goreng')?.quantity ?? 0),
      };
      return result;
    }, {}),
    cashierSessions: cashierSessionRows.rows.map((row): CashierSession => ({
      id: row.id,
      branch: row.branch,
      sessionDate: dateText(row.session_date),
      status: row.status,
      openingStock: {
        'dimsum-kukus': row.opening_kukus,
        'dimsum-goreng': row.opening_goreng,
      },
      ...(row.closing_kukus !== null && row.closing_goreng !== null ? {
        closingStock: {
          'dimsum-kukus': row.closing_kukus,
          'dimsum-goreng': row.closing_goreng,
        },
      } : {}),
      openedAt: new Date(row.opened_at).toISOString(),
      ...(row.closed_at ? { closedAt: new Date(row.closed_at).toISOString() } : {}),
    })),
    stockHistory: stockHistoryRows.rows.map((row): StockRestock => ({
      id: row.id,
      ...(row.session_id ? { sessionId: row.session_id } : {}),
      branch: row.branch,
      productType: row.product_type,
      restockDate: dateText(row.restock_date),
      previousQuantity: row.previous_quantity,
      quantity: row.quantity,
      recordedAt: new Date(row.recorded_at).toISOString(),
    })),
  };
}

export async function load(): Promise<DB> {
  return transaction(async (client) => {
    await client.query('set transaction isolation level repeatable read, read only');
    return loadFrom(client);
  });
}

async function persist(
  client: PoolClient,
  db: DB,
  previousDraftIds: string[],
  previousBatchIds: string[],
  previousSaleIds: string[],
  previousProductIds: string[],
  previousDb?: DB,
) {
  const unchanged = (value: unknown, previousValue: unknown) =>
    previousValue !== undefined && JSON.stringify(value) === JSON.stringify(previousValue);
  const previousSuppliers = new Map(previousDb?.suppliers.map((entry) => [entry.id, entry]) ?? []);
  const previousItems = new Map(previousDb?.items.map((entry) => [entry.id, entry]) ?? []);
  const previousPurchases = new Map(previousDb?.purchases.map((entry) => [entry.id, entry]) ?? []);
  const previousBatches = new Map(previousDb?.batches.map((entry) => [entry.id, entry]) ?? []);
  const previousDrafts = new Map(previousDb?.drafts.map((entry) => [entry.id, entry]) ?? []);
  const previousProducts = new Map(previousDb?.products.map((entry) => [entry.id, entry]) ?? []);
  const previousSessions = new Map(previousDb?.cashierSessions.map((entry) => [entry.id, entry]) ?? []);
  const previousStockHistoryIds = new Set(previousDb?.stockHistory.map((entry) => entry.id) ?? []);
  const previousSales = new Map(previousDb?.sales.map((entry) => [entry.id, entry]) ?? []);

  for (const supplier of db.suppliers) {
    if (unchanged(supplier, previousSuppliers.get(supplier.id))) continue;
    await client.query(
      `insert into dimari_suppliers (id, name, avg_yield_pct) values ($1, $2, $3)
       on conflict (id) do update set name = excluded.name, avg_yield_pct = excluded.avg_yield_pct`,
      [supplier.id, supplier.name, supplier.avgYieldPct],
    );
  }
  for (const item of db.items) {
    if (unchanged(item, previousItems.get(item.id))) continue;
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
    if (unchanged(purchase, previousPurchases.get(purchase.id))) continue;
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
    if (unchanged(batch, previousBatches.get(batch.id))) continue;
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
    if (unchanged(draft, previousDrafts.get(draft.id))) continue;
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
  for (const product of db.products) {
    if (unchanged(product, previousProducts.get(product.id))) continue;
    await client.query(
      `insert into dimari_products (id, name, price, cost, portion_pcs, category, product_type, image_data, active, ordinal)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       on conflict (id) do update set name = excluded.name, price = excluded.price, cost = excluded.cost,
       portion_pcs = excluded.portion_pcs, category = excluded.category, product_type = excluded.product_type, image_data = excluded.image_data,
       active = excluded.active, ordinal = excluded.ordinal`,
      [product.id, product.name, product.price, product.cost, product.portionPcs ?? null, product.category,
        product.productType, product.imageDataUrl ?? null, product.active, product.ordinal],
    );
  }
  for (const branch of ['Okaz', 'Madusari'] as const) {
    for (const productType of ['dimsum-kukus', 'dimsum-goreng'] as const) {
      if (previousDb?.stock[branch]?.[productType] === db.stock[branch][productType]) continue;
      await client.query(
        `insert into dimari_stock_settings (branch, product_type, quantity) values ($1, $2, $3)
         on conflict (branch, product_type) do update set quantity = excluded.quantity`,
        [branch, productType, db.stock[branch][productType]],
      );
    }
  }
  for (const session of db.cashierSessions) {
    if (unchanged(session, previousSessions.get(session.id))) continue;
    await client.query(
      `insert into dimari_cashier_sessions
       (id, branch, session_date, status, opening_kukus, opening_goreng, closing_kukus, closing_goreng, opened_at, closed_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       on conflict (id) do update set status = excluded.status, closing_kukus = excluded.closing_kukus,
       closing_goreng = excluded.closing_goreng, closed_at = excluded.closed_at`,
      [session.id, session.branch, session.sessionDate, session.status,
        session.openingStock['dimsum-kukus'], session.openingStock['dimsum-goreng'],
        session.closingStock?.['dimsum-kukus'] ?? null, session.closingStock?.['dimsum-goreng'] ?? null,
        session.openedAt, session.closedAt ?? null],
    );
  }
  for (const history of db.stockHistory) {
    if (previousStockHistoryIds.has(history.id)) continue;
    await client.query(
      `insert into dimari_stock_history (id, session_id, branch, product_type, restock_date, previous_quantity, quantity, recorded_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       on conflict (id) do nothing`,
      [history.id, history.sessionId ?? null, history.branch, history.productType, history.restockDate, history.previousQuantity,
        history.quantity, history.recordedAt],
    );
  }
  const remainingProductIds = new Set(db.products.map((product) => product.id));
  const removedProductIds = previousProductIds.filter((id) => !remainingProductIds.has(id));
  if (removedProductIds.length) {
    await client.query('delete from dimari_products where id = any($1::text[])', [removedProductIds]);
  }
  const remainingSaleIds = new Set(db.sales.map((sale) => sale.id));
  const removedSaleIds = previousSaleIds.filter((id) => !remainingSaleIds.has(id));
  if (removedSaleIds.length) {
    await client.query('delete from dimari_sales where id = any($1::uuid[])', [removedSaleIds]);
  }
  for (const sale of db.sales) {
    const previousSale = previousSales.get(sale.id);
    const saleFields = ({ items: _items, ...fields }: Sale) => fields;
    if (!unchanged(saleFields(sale), previousSale && saleFields(previousSale))) {
      await client.query(
        `insert into dimari_sales
         (id, session_id, sold_on, sold_at, total_revenue, total_cost, payment_method, order_platform, cash_received, cash_change, session_name, branch, notes)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         on conflict (id) do update set sold_on = excluded.sold_on, total_revenue = excluded.total_revenue,
         total_cost = excluded.total_cost, payment_method = excluded.payment_method,
         order_platform = excluded.order_platform,
         cash_received = excluded.cash_received, cash_change = excluded.cash_change,
         session_id = excluded.session_id, sold_at = excluded.sold_at, session_name = excluded.session_name, branch = excluded.branch, notes = excluded.notes`,
        [sale.id, sale.sessionId ?? null, sale.soldOn, sale.soldAt ?? null, sale.totalRevenue, sale.totalCost, sale.paymentMethod,
          sale.orderPlatform, sale.cashReceived ?? null, sale.cashChange ?? null, sale.sessionName, sale.branch, sale.notes ?? null],
      );
    }
    if (unchanged(sale.items, previousSale?.items)) continue;
    await client.query('delete from dimari_sale_items where sale_id = $1', [sale.id]);
    for (const item of sale.items) {
      await client.query(
        `insert into dimari_sale_items (id, sale_id, product_id, quantity, unit_price, unit_cost, subtotal_revenue, subtotal_cost, add_ons)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [item.id, item.saleId, item.productId, item.quantity, item.unitPrice, item.unitCost,
          item.subtotalRevenue, item.subtotalCost, JSON.stringify(item.addOns)],
      );
    }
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
    const previousDb = structuredClone(db);
    const previousDraftIds = db.drafts.map((draft) => draft.id);
    const previousBatchIds = db.batches.map((batch) => batch.id);
    const previousSaleIds = db.sales.map((sale) => sale.id);
    const previousProductIds = db.products.map((product) => product.id);
    const result = fn(db);
    await persist(client, db, previousDraftIds, previousBatchIds, previousSaleIds, previousProductIds, previousDb);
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
        (select count(*) from dimari_batch_drafts) +
        (select count(*) from dimari_products) +
        (select count(*) from dimari_cashier_sessions) +
        (select count(*) from dimari_sales) as total`,
    );
    if (Number(counts.rows[0].total) > 0) {
      throw new Error('Import dihentikan: database sudah berisi data. JSON asli tidak diubah.');
    }
    await persist(client, db, [], [], [], []);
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
