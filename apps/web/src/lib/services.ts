// Business operations. Pure functions over a DB object so they are easy to test and to port to SQL/RPC.
import { randomUUID } from 'node:crypto';
import { assertUnitForKind, chickenLot, costBatch, effectivePricePerBase, toBase, type BatchMetrics, type Kind, type Unit } from '@dimari/domain';
import { slug } from './db';
import type { Batch, BatchCostLine, BatchDraft, DB, PrintRun, Purchase, Supplier } from './types';

export class UserError extends Error {}
const today = () => new Date().toISOString().slice(0, 10);

export function recordPurchase(db: DB, i: { itemId: string; totalPaid: number; qtyReceived: number; unit: Unit; date?: string }): Purchase {
  const item = db.items.find((x) => x.id === i.itemId);
  if (!item) throw new UserError('Bahan tidak ditemukan');
  try { assertUnitForKind(item.kind, i.unit); } catch { throw new UserError(`Satuan ${i.unit} tidak cocok untuk ${item.name}`); }
  const pricePerBase = effectivePricePerBase({ totalPaid: i.totalPaid, qtyReceived: i.qtyReceived, unit: i.unit });
  const p: Purchase = {
    id: randomUUID(), itemId: item.id, date: i.date ?? today(), totalPaid: i.totalPaid,
    qtyEntered: i.qtyReceived, unitEntered: i.unit, qtyBase: toBase(i.qtyReceived, i.unit), pricePerBase,
  };
  item.pricePerBase = pricePerBase; // master price = latest purchase
  item.pricedOn = p.date;
  if (!item.basePrice) item.basePrice = pricePerBase;
  db.purchases.push(p);
  return p;
}

export function addItem(db: DB, i: { name: string; kind: Kind; gramsPerKgChicken: number }) {
  const name = i.name.trim();
  if (db.items.some((x) => x.name.toLowerCase() === name.toLowerCase())) throw new UserError('Nama bahan sudah ada');
  let id = slug(name) || 'bahan', n = 2;
  while (db.items.some((x) => x.id === id)) id = `${slug(name)}-${n++}`;
  const item = { id, name, kind: i.kind, costGroup: 'isian' as const, pricePerBase: 0, basePrice: 0, gramsPerKgChicken: i.gramsPerKgChicken };
  db.items.push(item);
  return item;
}

export function updateItem(db: DB, i: { itemId: string; name: string; gramsPerKgChicken: number }) {
  const item = db.items.find((x) => x.id === i.itemId);
  if (!item) throw new UserError('Bahan tidak ditemukan');
  const name = i.name.trim();
  if (db.items.some((x) => x.id !== item.id && x.name.toLowerCase() === name.toLowerCase())) {
    throw new UserError('Nama bahan sudah digunakan');
  }
  item.name = name;
  item.gramsPerKgChicken = i.gramsPerKgChicken;
  return item;
}

export interface BatchInput {
  supplierId: string; totalCost: number; rawG: number; usableG: number; usedG: number; pcs: number;
  qty: Record<string, number>; madeOn?: string; printRuns?: PrintRun[];
}
export interface BatchUpdateInput extends Omit<BatchInput, 'madeOn'> {
  batchId: string;
  madeOn: string;
}
export type BatchDraftInput = Omit<BatchInput, 'pcs' | 'printRuns'>;
interface BatchPrices { itemPrices: Record<string, number>; skinPrice: number }

function validateBatchInputs(db: DB, i: Omit<BatchInput, 'pcs' | 'madeOn'>) {
  if (!db.suppliers.some((s) => s.id === i.supplierId)) throw new UserError('Supplier tidak ditemukan');
  let lot;
  try { lot = chickenLot({ totalCost: i.totalCost, rawG: i.rawG, usableG: i.usableG }); }
  catch (e) { throw new UserError((e as Error).message); }
  if (i.usedG > i.usableG) throw new UserError('Ayam dipakai tidak boleh lebih besar dari berat bersih');
  return lot;
}

function pricesFromMaster(db: DB): BatchPrices {
  return {
    itemPrices: Object.fromEntries(db.items.map((item) => [item.id, item.pricePerBase])),
    skinPrice: db.items.find((item) => item.costGroup === 'skin')?.pricePerBase ?? 0,
  };
}

export function nextBatchCode(db: DB): string {
  const maxNumber = db.batches.reduce((max, batch) => {
    const match = /^B(\d+)$/.exec(batch.code);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `B${String(maxNumber + 1).padStart(3, '0')}`;
}

function createBatch(db: DB, i: BatchInput, prices: BatchPrices): Batch {
  const lot = validateBatchInputs(db, i);
  const isian = db.items.filter((x) => x.costGroup === 'isian' && (i.qty[x.id] ?? 0) > 0);
  const missing = isian.filter((x) => (prices.itemPrices[x.id] ?? 0) <= 0).map((x) => x.name);
  const skin = db.items.find((x) => x.costGroup === 'skin');
  if (skin && prices.skinPrice <= 0) missing.push(skin.name);
  if (missing.length) throw new UserError(`Belum ada harga di Master: ${missing.join(', ')}`);

  const lines = isian.map((x) => ({ qty: i.qty[x.id], unitCost: prices.itemPrices[x.id], group: 'isian' as const }));
  if (skin) lines.push({ qty: i.pcs, unitCost: prices.skinPrice, group: 'skin' as never });
  const c = costBatch({ chicken: { usedG: i.usedG, costPerG: lot.costPerG }, lines, pcs: i.pcs });

  const code = nextBatchCode(db);
  const b: Batch = {
    id: code, code, madeOn: i.madeOn ?? today(), supplierId: i.supplierId, pcs: i.pcs,
    rawG: i.rawG, usableG: i.usableG, usedG: i.usedG, chickenTotalCost: i.totalCost, chickenCostPerG: lot.costPerG,
    isianCost: c.isianCost, skinCost: c.skinCost,
    ingredientBreakdown: [
      {
        itemId: 'chicken',
        name: 'Ayam bersih',
        kind: 'weight',
        quantity: i.usedG,
        pricePerBase: lot.costPerG,
        subtotal: i.usedG * lot.costPerG,
      },
      ...isian.map((item) => {
        const quantity = i.qty[item.id];
        const pricePerBase = prices.itemPrices[item.id] ?? 0;
        return {
          itemId: item.id,
          name: item.name,
          kind: item.kind,
          quantity,
          pricePerBase,
          subtotal: quantity * pricePerBase,
        };
      }),
      ...(skin ? [{
        itemId: skin.id,
        name: skin.name,
        kind: 'count' as const,
        quantity: i.pcs,
        pricePerBase: prices.skinPrice,
        subtotal: i.pcs * prices.skinPrice,
      }] : []),
    ],
    ...(i.printRuns ? { printRuns: [...i.printRuns] } : {}),
  };
  db.batches.push(b);
  return b;
}

/** Prices are read from the master here. The client never sends a price. */
export function saveBatch(db: DB, i: BatchInput): Batch {
  return createBatch(db, i, pricesFromMaster(db));
}

export function saveBatchDraft(db: DB, i: BatchDraftInput): BatchDraft {
  validateBatchInputs(db, i);
  if (i.madeOn !== undefined) validateDate(i.madeOn, 'Tanggal produksi tidak valid');
  const prices = pricesFromMaster(db);
  const ingredients = db.items.filter((item) => item.costGroup === 'isian' && (i.qty[item.id] ?? 0) > 0);
  const missing = ingredients.filter((item) => (prices.itemPrices[item.id] ?? 0) <= 0).map((item) => item.name);
  const skin = db.items.find((item) => item.costGroup === 'skin');
  if (skin && prices.skinPrice <= 0) missing.push(skin.name);
  if (missing.length) throw new UserError(`Belum ada harga di Master: ${missing.join(', ')}`);

  const draft: BatchDraft = {
    id: randomUUID(),
    createdOn: today(),
    ...i,
    itemPrices: prices.itemPrices,
    skinPrice: prices.skinPrice,
    printRuns: [],
  };
  db.drafts.push(draft);
  return draft;
}

function validateDate(date: string, errorMessage: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) {
    throw new UserError(errorMessage);
  }
}

function validatePrintRun(run: PrintRun) {
  if (!Number.isInteger(run.pcs) || run.pcs <= 0) throw new UserError('Jumlah cetak harus bilangan bulat lebih dari 0');
  validateDate(run.date, 'Tanggal cetak tidak valid');
}

export function recordBatchDraftPrint(db: DB, i: { draftId: string; printRun: PrintRun }): BatchDraft {
  const draft = db.drafts.find((item) => item.id === i.draftId);
  if (!draft) throw new UserError('Racikan belum ditemukan atau sudah dicetak');
  validatePrintRun(i.printRun);
  draft.printRuns = [...(draft.printRuns ?? []), i.printRun];
  return draft;
}

export function completeBatchDraft(db: DB, i: { draftId: string; madeOn?: string; finalPrint?: PrintRun }): Batch {
  const draft = db.drafts.find((item) => item.id === i.draftId);
  if (!draft) throw new UserError('Racikan belum ditemukan atau sudah dicetak');
  if (i.madeOn !== undefined) validateDate(i.madeOn, 'Tanggal produksi tidak valid');
  const printRuns = [...(draft.printRuns ?? [])];
  if (i.finalPrint) {
    validatePrintRun(i.finalPrint);
    printRuns.push(i.finalPrint);
  }
  const pcs = printRuns.reduce((sum, run) => sum + run.pcs, 0);
  if (pcs <= 0) throw new UserError('Catat minimal satu sesi cetak sebelum menyelesaikan racikan');
  const madeOn = i.madeOn ?? draft.madeOn ?? printRuns.map((run) => run.date).sort().at(-1)!;
  const batch = createBatch(
    db,
    { ...draft, pcs, madeOn, printRuns },
    { itemPrices: draft.itemPrices, skinPrice: draft.skinPrice },
  );
  db.drafts = db.drafts.filter((item) => item.id !== draft.id);
  return batch;
}

export function updateBatch(db: DB, i: BatchUpdateInput): Batch {
  const batch = db.batches.find((item) => item.id === i.batchId);
  if (!batch) throw new UserError('Batch tidak ditemukan');
  if (!Number.isInteger(i.pcs) || i.pcs <= 0) throw new UserError('Pcs harus bilangan bulat lebih dari 0');
  validateDate(i.madeOn, 'Tanggal produksi tidak valid');
  const lot = validateBatchInputs(db, i);
  const printRuns = i.printRuns ?? [];
  printRuns.forEach(validatePrintRun);
  if (printRuns.length && printRuns.reduce((sum, run) => sum + run.pcs, 0) !== i.pcs) {
    throw new UserError('Jumlah pcs harus sama dengan total sesi cetak');
  }

  const oldUsedG = batch.usedG;
  const oldChickenCostPerG = batch.chickenCostPerG;
  const oldPcs = batch.pcs;
  const breakdown = batch.ingredientBreakdown;
  const skinItemId = db.items.find((item) => item.costGroup === 'skin')?.id;
  const ingredientLines = breakdown?.filter((line) =>
    line.itemId !== 'chicken' && line.itemId !== skinItemId && line.itemId !== 'skin',
  ) ?? [];
  const ingredientIds = new Set(ingredientLines.map((line) => line.itemId));
  if (Object.keys(i.qty).some((itemId) => !ingredientIds.has(itemId))) {
    throw new UserError('Rincian bahan batch ini tidak dapat diubah');
  }

  let isianCost: number;
  let skinCost: number;
  let ingredientBreakdown: BatchCostLine[] | undefined;
  if (breakdown?.length) {
    const chickenLine = breakdown.find((line) => line.itemId === 'chicken');
    const skinLine = breakdown.find((line) => line.itemId === skinItemId || line.itemId === 'skin');
    const costLines = ingredientLines
      .map((line) => ({ ...line, quantity: i.qty[line.itemId] ?? 0 }))
      .filter((line) => line.quantity > 0);
    const calculated = costBatch({
      chicken: { usedG: i.usedG, costPerG: lot.costPerG },
      pcs: i.pcs,
      lines: [
        ...costLines.map((line) => ({ qty: line.quantity, unitCost: line.pricePerBase })),
        ...(skinLine ? [{ qty: i.pcs, unitCost: skinLine.pricePerBase, group: 'skin' as const }] : []),
      ],
    });
    isianCost = calculated.isianCost;
    skinCost = calculated.skinCost;
    if (!skinLine && batch.skinCost > 0) skinCost = (batch.skinCost / oldPcs) * i.pcs;
    ingredientBreakdown = [
      ...(chickenLine ? [{
        ...chickenLine, quantity: i.usedG, pricePerBase: lot.costPerG, subtotal: i.usedG * lot.costPerG,
      }] : []),
      ...costLines.map((line) => ({ ...line, subtotal: line.quantity * line.pricePerBase })),
      ...(skinLine ? [{
        ...skinLine, quantity: i.pcs, subtotal: i.pcs * skinLine.pricePerBase,
      }] : []),
    ];
  } else {
    const otherIngredientCost = batch.isianCost - oldUsedG * oldChickenCostPerG;
    isianCost = i.usedG * lot.costPerG + otherIngredientCost;
    skinCost = oldPcs > 0 ? (batch.skinCost / oldPcs) * i.pcs : batch.skinCost;
  }

  Object.assign(batch, {
    madeOn: i.madeOn,
    supplierId: i.supplierId,
    pcs: i.pcs,
    rawG: i.rawG,
    usableG: i.usableG,
    usedG: i.usedG,
    chickenTotalCost: i.totalCost,
    chickenCostPerG: lot.costPerG,
    isianCost,
    skinCost,
    ...(ingredientBreakdown ? { ingredientBreakdown } : {}),
    ...(printRuns.length ? { printRuns: [...printRuns] } : { printRuns: undefined }),
  });
  return batch;
}

export function deleteBatch(db: DB, batchId: string): void {
  const batch = db.batches.find((item) => item.id === batchId);
  if (!batch) throw new UserError('Batch tidak ditemukan');
  db.batches = db.batches.filter((item) => item.id !== batchId);
}

export function deleteBatchDraft(db: DB, draftId: string): void {
  const draft = db.drafts.find((item) => item.id === draftId);
  if (!draft) throw new UserError('Racikan belum ditemukan atau sudah dihapus');
  db.drafts = db.drafts.filter((item) => item.id !== draftId);
}

export const metrics = (b: Batch): BatchMetrics => ({
  hppIsian: b.isianCost / b.pcs,
  yieldPct: (b.usableG / b.rawG) * 100,
  chickenPricePerKg: (b.chickenTotalCost / b.usableG) * 1000,
  pcsPerKg: (b.pcs / b.usedG) * 1000,
});
export const sortedBatches = (db: DB) => [...db.batches].sort((a, b) => a.madeOn.localeCompare(b.madeOn) || a.code.localeCompare(b.code));

export interface SupplierEfficiencyProfile {
  supplier: Supplier;
  history: { batch: Batch; efficiencyPct: number }[];
  averageEfficiencyPct: number | null;
  bestBatch: { batch: Batch; efficiencyPct: number } | null;
}

export function supplierEfficiencyProfiles(db: DB): SupplierEfficiencyProfile[] {
  return db.suppliers.map((supplier) => {
    const history = sortedBatches(db)
      .filter((batch) => batch.supplierId === supplier.id)
      .map((batch) => ({ batch, efficiencyPct: metrics(batch).yieldPct }));
    const averageEfficiencyPct = history.length
      ? history.reduce((sum, entry) => sum + entry.efficiencyPct, 0) / history.length
      : null;
    const bestBatch = history.reduce<(typeof history)[number] | null>(
      (best, entry) => !best || entry.efficiencyPct > best.efficiencyPct ? entry : best,
      null,
    );
    return { supplier, history, averageEfficiencyPct, bestBatch };
  }).sort((a, b) => {
    if (a.averageEfficiencyPct === null) return b.averageEfficiencyPct === null ? a.supplier.name.localeCompare(b.supplier.name) : 1;
    if (b.averageEfficiencyPct === null) return -1;
    return b.averageEfficiencyPct - a.averageEfficiencyPct || a.supplier.name.localeCompare(b.supplier.name);
  });
}
