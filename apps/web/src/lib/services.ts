// Business operations. Pure functions over a DB object so they are easy to test and to port to SQL/RPC.
import { randomUUID } from 'node:crypto';
import { assertUnitForKind, chickenLot, costBatch, effectivePricePerBase, toBase, type BatchMetrics, type Kind, type Unit } from '@dimari/domain';
import { slug } from './db';
import type { Batch, BatchCostLine, BatchDraft, CashierSession, DB, PrintRun, Product, ProductCategory, StockProductType, Purchase, Sale, SaleItem, Supplier } from './types';
import { defaultProductCategory } from './products';
import { todayInJakarta } from './period';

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

// Sales operations
export function addProduct(db: DB, i: {
  name: string;
  price: number;
  cost: number;
  category?: ProductCategory;
  productType?: Product['productType'];
  imageDataUrl?: string;
  portionPcs?: Product['portionPcs'];
}): Product {
  const name = i.name.trim();
  if (db.products.some((x) => x.name.toLowerCase() === name.toLowerCase())) throw new UserError('Nama produk sudah ada');
  const maxOrdinal = db.products.reduce((max, p) => Math.max(max, p.ordinal), -1);
  const category = i.category ?? defaultProductCategory;
  const product: Product = {
    id: slug(name) || `product-${randomUUID()}`,
    name,
    price: i.price,
    cost: i.cost,
    category,
    productType: category === 'add-ons'
      ? 'add-on'
      : i.productType && i.productType !== 'add-on' ? i.productType : 'dimsum-kukus',
    ...(i.imageDataUrl ? { imageDataUrl: i.imageDataUrl } : {}),
    portionPcs: category === 'add-ons' ? 1 : i.portionPcs,
    active: true,
    ordinal: maxOrdinal + 1,
  };
  db.products.push(product);
  return product;
}

export function updateProduct(db: DB, i: {
  productId: string;
  name: string;
  price: number;
  cost: number;
  category?: ProductCategory;
  productType?: Product['productType'];
  imageDataUrl?: string | null;
  portionPcs?: Product['portionPcs'];
  active?: boolean;
}): Product {
  const product = db.products.find((x) => x.id === i.productId);
  if (!product) throw new UserError('Produk tidak ditemukan');
  const name = i.name.trim();
  if (db.products.some((x) => x.id !== product.id && x.name.toLowerCase() === name.toLowerCase())) {
    throw new UserError('Nama produk sudah digunakan');
  }
  const category = i.category ?? product.category;
  product.name = name;
  product.price = i.price;
  product.cost = i.cost;
  product.category = category;
  product.productType = category === 'add-ons'
    ? 'add-on'
    : i.productType && i.productType !== 'add-on'
      ? i.productType
      : product.productType === 'add-on' ? 'dimsum-kukus' : product.productType;
  if (i.imageDataUrl !== undefined) product.imageDataUrl = i.imageDataUrl ?? undefined;
  product.portionPcs = category === 'add-ons' ? 1 : i.portionPcs;
  if (i.active !== undefined) product.active = i.active;
  return product;
}

export function deleteProduct(db: DB, productId: string): void {
  const product = db.products.find((x) => x.id === productId);
  if (!product) throw new UserError('Produk tidak ditemukan');
  if (db.sales.some((sale) => sale.items.some((item) =>
    item.productId === productId || item.addOns.some((addOn) => addOn.id === productId)))) {
    throw new UserError('Produk tidak dapat dihapus karena sudah digunakan dalam penjualan');
  }
  db.products = db.products.filter((x) => x.id !== productId);
}

export interface SaleInput {
  sessionId: string;
  soldOn?: string;
  paymentMethod: Sale['paymentMethod'];
  orderPlatform?: Sale['orderPlatform'];
  cashReceived?: number;
  sessionName: string;
  branch: string;
  notes?: string;
  items: {
    productId: string;
    quantity: number;
    freeAddOnId?: string;
    paidAddOnIds?: string[];
  }[];
}

export function setProductStock(
  db: DB,
  i: { branch: string; productType: StockProductType; quantity: number; restockDate: string; sessionId?: string },
): void {
  if (i.quantity < 0) throw new UserError('Jumlah stok tidak boleh negatif');
  const session = i.sessionId ? db.cashierSessions.find((entry) => entry.id === i.sessionId) : undefined;
  if (i.sessionId && (!session || session.status !== 'open' || session.branch !== i.branch || session.sessionDate !== i.restockDate)) {
    throw new UserError('Sesi kasir tidak aktif untuk cabang dan tanggal ini');
  }
  const branchStock = db.stock[i.branch] ?? { 'dimsum-kukus': 0, 'dimsum-goreng': 0 };
  const previousQuantity = branchStock[i.productType];
  branchStock[i.productType] = i.quantity;
  db.stock[i.branch] = branchStock;
  db.stockHistory.push({
    id: randomUUID(),
    ...(session ? { sessionId: session.id } : {}),
    branch: i.branch,
    productType: i.productType,
    restockDate: i.restockDate,
    previousQuantity,
    quantity: i.quantity,
    recordedAt: new Date().toISOString(),
  });
}

export function startCashierSession(
  db: DB,
  i: { branch: string; sessionDate: string; openingStock?: Record<StockProductType, number> },
): CashierSession {
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(i.sessionDate)
    ? new Date(`${i.sessionDate}T00:00:00.000Z`)
    : undefined;
  if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== i.sessionDate) {
    throw new UserError('Tanggal sesi tidak valid');
  }
  const existing = db.cashierSessions.find((session) =>
    session.branch === i.branch && session.sessionDate === i.sessionDate);
  if (existing) {
    if (existing.status === 'closed') throw new UserError('Sesi cabang ini sudah ditutup untuk tanggal tersebut');
    return existing;
  }
  const branchSessions = db.cashierSessions
    .filter((session) => session.branch === i.branch)
    .sort((left, right) => right.sessionDate.localeCompare(left.sessionDate));
  if (branchSessions.some((session) => session.status === 'open')) {
    throw new UserError('Tutup sesi cabang yang masih terbuka sebelum memulai sesi berikutnya');
  }
  const previousSession = branchSessions[0];
  if (previousSession && i.sessionDate <= previousSession.sessionDate) {
    throw new UserError('Sesi baru harus menggunakan tanggal setelah sesi terakhir');
  }
  const currentStock = previousSession?.closingStock
    ?? db.stock[i.branch]
    ?? { 'dimsum-kukus': 0, 'dimsum-goreng': 0 };
  const openingStock = i.openingStock ?? currentStock;
  if (Object.values(openingStock).some((quantity) => !Number.isInteger(quantity) || quantity < 0)) {
    throw new UserError('Jumlah stok awal tidak valid');
  }
  db.stock[i.branch] = { ...openingStock };
  const session: CashierSession = {
    id: randomUUID(),
    branch: i.branch,
    sessionDate: i.sessionDate,
    status: 'open',
    openingStock: { ...openingStock },
    openedAt: new Date().toISOString(),
  };
  db.cashierSessions.push(session);
  return session;
}

export function closeCashierSession(
  db: DB,
  i: { sessionId: string; closingStock: Record<StockProductType, number> },
): CashierSession {
  const session = db.cashierSessions.find((entry) => entry.id === i.sessionId);
  if (!session) throw new UserError('Sesi kasir tidak ditemukan');
  if (session.status !== 'open') throw new UserError('Sesi kasir sudah ditutup');
  if (Object.values(i.closingStock).some((quantity) => !Number.isInteger(quantity) || quantity < 0)) {
    throw new UserError('Jumlah stok penutupan tidak valid');
  }
  session.status = 'closed';
  session.closingStock = { ...i.closingStock };
  session.closedAt = new Date().toISOString();
  db.stock[session.branch] = { ...i.closingStock };
  return session;
}

export function reopenCashierSession(db: DB, sessionId: string): CashierSession {
  const session = db.cashierSessions.find((entry) => entry.id === sessionId);
  if (!session) throw new UserError('Sesi kasir tidak ditemukan');
  if (session.status !== 'closed') throw new UserError('Sesi kasir masih terbuka');
  if (session.sessionDate !== todayInJakarta()) {
    throw new UserError('Hanya sesi hari ini yang dapat dibuka kembali');
  }
  if (db.cashierSessions.some((entry) =>
    entry.branch === session.branch && entry.status === 'open')) {
    throw new UserError('Tutup sesi cabang yang masih terbuka terlebih dahulu');
  }
  const latestSession = db.cashierSessions
    .filter((entry) => entry.branch === session.branch)
    .sort((left, right) => right.sessionDate.localeCompare(left.sessionDate))[0];
  if (latestSession?.id !== session.id) {
    throw new UserError('Sesi ini tidak dapat dibuka kembali karena sudah ada sesi setelahnya');
  }
  session.status = 'open';
  session.closingStock = undefined;
  session.closedAt = undefined;
  return session;
}

export function recordSale(db: DB, i: SaleInput): Sale {
  if (i.items.length === 0) throw new UserError('Penjualan harus memiliki minimal satu item');
  const soldOn = i.soldOn ?? todayInJakarta();
  const session = db.cashierSessions.find((entry) => entry.id === i.sessionId);
  if (!session || session.status !== 'open' || session.branch !== i.branch || session.sessionDate !== soldOn) {
    throw new UserError('Tidak ada sesi kasir yang aktif untuk cabang dan tanggal ini');
  }
  if (i.orderPlatform && i.orderPlatform !== 'direct' &&
    (i.paymentMethod !== 'cashless' || i.cashReceived !== undefined)) {
    throw new UserError('Pesanan GrabFood dan ShopeeFood harus Cashless tanpa input uang diterima');
  }
  const saleId = randomUUID();
  let totalRevenue = 0;
  let totalCost = 0;
  const saleItems: SaleItem[] = [];

  for (const item of i.items) {
    const product = db.products.find((p) => p.id === item.productId);
    if (!product) throw new UserError(`Produk ${item.productId} tidak ditemukan`);
    if (!product.active) throw new UserError(`Produk ${product.name} tidak aktif`);
    if (item.quantity <= 0) throw new UserError('Jumlah harus lebih dari 0');
    const pcsPerItem = product.portionPcs ?? 1;
    const stockReduction = pcsPerItem * item.quantity;
    if (product.category !== 'add-ons' && product.productType !== 'add-on' &&
      (db.stock[i.branch]?.[product.productType] ?? 0) < stockReduction) {
      throw new UserError(`Stok ${product.name} tidak mencukupi`);
    }

    const selectedAddOnIds = [...new Set([
      ...(item.freeAddOnId ? [item.freeAddOnId] : []),
      ...(item.paidAddOnIds ?? []),
    ])];
    if (item.freeAddOnId && item.paidAddOnIds?.includes(item.freeAddOnId)) {
      throw new UserError('Satu add-on tidak dapat dipilih sebagai gratis dan berbayar');
    }
    const selectedAddOns = selectedAddOnIds.map((addOnId) => {
      const addOnProduct = db.products.find((candidate) =>
        candidate.id === addOnId && candidate.category === 'add-ons' && candidate.active);
      if (!addOnProduct) throw new UserError(`Add-on ${addOnId} tidak tersedia`);
      const isFree = addOnId === item.freeAddOnId;
      return {
        id: addOnProduct.id,
        name: addOnProduct.name,
        price: addOnProduct.price,
        cost: addOnProduct.cost,
        quantity: 1,
        freeQuantity: isFree ? 1 : 0,
        paidQuantity: isFree ? 0 : 1,
      };
    });
    const addOnPrice = selectedAddOns.reduce((sum, addOn) => sum + addOn.price * addOn.paidQuantity, 0);
    const addOnCost = selectedAddOns.reduce((sum, addOn) => sum + addOn.cost * addOn.paidQuantity, 0);
    const unitPrice = product.price;
    const unitCost = product.cost;
    const subtotalRevenue = (unitPrice + addOnPrice) * item.quantity;
    const subtotalCost = (unitCost + addOnCost) * item.quantity;

    totalRevenue += subtotalRevenue;
    totalCost += subtotalCost;

    saleItems.push({
      id: randomUUID(),
      saleId,
      productId: item.productId,
      quantity: item.quantity,
      unitPrice,
      unitCost,
      subtotalRevenue,
      subtotalCost,
      addOns: selectedAddOns,
    });
  }

  const cashReceived = i.cashReceived;
  if (i.paymentMethod === 'cash' &&
    (cashReceived === undefined || !Number.isSafeInteger(cashReceived) || cashReceived < totalRevenue)) {
    throw new UserError('Uang tunai yang diterima harus sama dengan atau lebih besar dari total transaksi');
  }

  const sale: Sale = {
    id: saleId,
    sessionId: session.id,
    soldOn,
    soldAt: new Date().toISOString(),
    totalRevenue,
    totalCost,
    paymentMethod: i.paymentMethod,
    orderPlatform: i.orderPlatform ?? 'direct',
    ...(i.paymentMethod === 'cash' && cashReceived !== undefined ? {
      cashReceived,
      cashChange: cashReceived - totalRevenue,
    } : {}),
    sessionName: i.sessionName,
    branch: i.branch,
    ...(i.notes ? { notes: i.notes } : {}),
    items: saleItems,
  };
  db.sales.push(sale);
  for (const item of i.items) {
    const product = db.products.find((candidate) => candidate.id === item.productId)!;
    if (product.category !== 'add-ons' && product.productType !== 'add-on') {
      const pcsPerItem = product.portionPcs ?? 1;
      db.stock[i.branch][product.productType] -= pcsPerItem * item.quantity;
    }
  }
  return sale;
}

export function deleteSale(db: DB, saleId: string): void {
  const sale = db.sales.find((x) => x.id === saleId);
  if (!sale) throw new UserError('Penjualan tidak ditemukan');
  db.sales = db.sales.filter((x) => x.id !== saleId);
}

export const sortedSales = (db: DB) => [...db.sales].sort((a, b) => b.soldOn.localeCompare(a.soldOn) || b.id.localeCompare(a.id));
export const activeProducts = (db: DB) => db.products.filter((p) => p.active).sort((a, b) => a.ordinal - b.ordinal);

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
