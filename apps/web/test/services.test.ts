import test from 'node:test';
import assert from 'node:assert/strict';
import { seedDb } from '../src/lib/db';
import { addItem, completeBatchDraft, deleteBatch, deleteBatchDraft, nextBatchCode, recordBatchDraftPrint, recordPurchase, saveBatch, saveBatchDraft, supplierEfficiencyProfiles, updateBatch, updateItem, UserError, metrics } from '../src/lib/services';

const b001 = (db: ReturnType<typeof seedDb>) => ({
  supplierId: 'ud', totalCost: 420000, rawG: 12000, usableG: 8229, usedG: 8200, pcs: 462,
  qty: Object.fromEntries(db.items.filter((i) => i.costGroup === 'isian').map((i) => [i.id, Math.round((i.gramsPerKgChicken * 8200) / 1000)])),
});

test('purchase: Rp10.000 for 1,3 kg updates the master price', () => {
  const db = seedDb();
  recordPurchase(db, { itemId: 'labu-siam', totalPaid: 10000, qtyReceived: 1.3, unit: 'kg' });
  assert.ok(Math.abs(db.items.find((i) => i.id === 'labu-siam')!.pricePerBase - 7.6923) < 1e-3);
  assert.equal(db.purchases.length, 1);
});
test('purchase: unit must match item kind', () => {
  assert.throws(() => recordPurchase(seedDb(), { itemId: 'saus-tiram', totalPaid: 1000, qtyReceived: 1, unit: 'kg' }), UserError);
});
test('master item: edits name and recipe ratio without changing kind or purchase history', () => {
  const db = seedDb();
  recordPurchase(db, { itemId: 'labu-siam', totalPaid: 10000, qtyReceived: 1.3, unit: 'kg' });

  const item = updateItem(db, { itemId: 'labu-siam', name: 'Labu', gramsPerKgChicken: 125 });

  assert.equal(item.name, 'Labu');
  assert.equal(item.gramsPerKgChicken, 125);
  assert.equal(item.kind, 'weight');
  assert.equal(db.purchases[0].itemId, 'labu-siam');
  assert.throws(() => updateItem(db, { itemId: 'labu-siam', name: 'Atom', gramsPerKgChicken: 0 }), /Nama bahan sudah digunakan/);
  assert.throws(() => updateItem(db, { itemId: 'missing', name: 'Labu', gramsPerKgChicken: 0 }), /Bahan tidak ditemukan/);
});
test('batch: prices come from master and swapped standards produce HPP Rp1.171', () => {
  const db = seedDb();
  const b = saveBatch(db, b001(db));
  assert.equal(b.code, 'B003');
  assert.equal(Math.round(b.isianCost / 462), 1171);
  assert.equal(b.skinCost, 462 * 117);
  assert.ok(b.ingredientBreakdown?.some((line) => line.itemId === 'atom'));
  assert.ok(Math.abs((b.ingredientBreakdown ?? []).reduce((sum, line) => sum + line.subtotal, 0) - b.isianCost - b.skinCost) < 1e-6);
});
test('batch: price changes in master flow into the next batch', () => {
  const db = seedDb();
  const before = saveBatch(db, b001(db)).isianCost;
  recordPurchase(db, { itemId: 'labu-siam', totalPaid: 10000, qtyReceived: 1.3, unit: 'kg' });
  assert.ok(saveBatch(db, b001(db)).isianCost < before);
});
test('batch history: deletion removes a batch and preserves unique next codes', () => {
  const db = seedDb();
  const created = saveBatch(db, b001(db));

  deleteBatch(db, 'B002');

  assert.equal(db.batches.some((batch) => batch.id === 'B002'), false);
  assert.equal(nextBatchCode(db), 'B004');
  assert.throws(() => deleteBatch(db, 'missing'), /Batch tidak ditemukan/);
  assert.equal(created.code, 'B003');
});
test('batch history: edits a batch in place using its historical ingredient prices', () => {
  const db = seedDb();
  const batch = saveBatch(db, b001(db));
  const skinId = db.items.find((item) => item.costGroup === 'skin')?.id;
  const ingredientLines = batch.ingredientBreakdown!.filter((line) => line.itemId !== 'chicken' && line.itemId !== skinId);
  const labu = ingredientLines.find((line) => line.itemId === 'labu-siam')!;
  const qty = Object.fromEntries(ingredientLines.map((line) => [
    line.itemId,
    line.quantity + (line.itemId === 'labu-siam' ? 10 : 0),
  ]));
  const originalLabuPrice = labu.pricePerBase;
  const id = batch.id;

  updateBatch(db, {
    batchId: id,
    madeOn: '2026-04-12',
    supplierId: 'legi',
    totalCost: 450000,
    rawG: 12000,
    usableG: 9000,
    usedG: 8000,
    pcs: 462,
    qty,
    printRuns: [{ date: '2026-04-13', pcs: 200 }, { date: '2026-04-14', pcs: 262 }],
  });

  assert.equal(db.batches.length, 3);
  assert.equal(batch.id, id);
  assert.equal(batch.code, 'B003');
  assert.equal(batch.madeOn, '2026-04-12');
  assert.equal(batch.supplierId, 'legi');
  assert.equal(batch.chickenCostPerG, 50);
  assert.equal(batch.ingredientBreakdown?.find((line) => line.itemId === 'labu-siam')?.quantity, labu.quantity + 10);
  assert.equal(batch.ingredientBreakdown?.find((line) => line.itemId === 'labu-siam')?.pricePerBase, originalLabuPrice);
  assert.deepEqual(batch.printRuns, [{ date: '2026-04-13', pcs: 200 }, { date: '2026-04-14', pcs: 262 }]);
  assert.ok(Math.abs((batch.ingredientBreakdown ?? []).reduce((sum, line) => sum + line.subtotal, 0) - batch.isianCost - batch.skinCost) < 1e-6);
  assert.equal(nextBatchCode(db), 'B004');

  assert.throws(() => updateBatch(db, {
    batchId: id, madeOn: '2026-04-12', supplierId: 'legi', totalCost: 450000,
    rawG: 12000, usableG: 9000, usedG: 8000, pcs: 461, qty,
    printRuns: [{ date: '2026-04-13', pcs: 200 }, { date: '2026-04-14', pcs: 262 }],
  }), /Jumlah pcs harus sama/);
  assert.equal(batch.pcs, 462);
});
test('batch history: edits legacy batches without changing their unavailable ingredient breakdown', () => {
  const db = seedDb();
  const batch = db.batches[0];
  const oldIngredientCost = batch.isianCost - batch.usedG * batch.chickenCostPerG;

  updateBatch(db, {
    batchId: batch.id, madeOn: '2026-04-12', supplierId: batch.supplierId,
    totalCost: batch.chickenTotalCost, rawG: batch.rawG, usableG: batch.usableG,
    usedG: batch.usedG - 100, pcs: batch.pcs, qty: {}, printRuns: [],
  });

  assert.equal(batch.ingredientBreakdown, undefined);
  assert.equal(batch.isianCost, (batch.usedG * batch.chickenCostPerG) + oldIngredientCost);
});
test('batch draft: stores price snapshots and uses them when the draft is completed', () => {
  const db = seedDb();
  const { pcs: _pcs, ...draftInput } = b001(db);
  const draft = saveBatchDraft(db, draftInput);
  const originalLabuPrice = draft.itemPrices['labu-siam'];
  recordPurchase(db, { itemId: 'labu-siam', totalPaid: 10000, qtyReceived: 1.3, unit: 'kg' });

  const batch = completeBatchDraft(db, { draftId: draft.id, finalPrint: { date: '2026-04-01', pcs: 462 } });

  assert.equal(draft.itemPrices['labu-siam'], originalLabuPrice);
  assert.equal(Math.round(batch.isianCost / 462), 1171);
  assert.deepEqual(batch.printRuns, [{ date: '2026-04-01', pcs: 462 }]);
  const labuBreakdown = batch.ingredientBreakdown?.find((line) => line.itemId === 'labu-siam');
  assert.equal(labuBreakdown?.quantity, draft.qty['labu-siam']);
  assert.equal(labuBreakdown?.pricePerBase, originalLabuPrice);
  assert.ok(Math.abs((batch.ingredientBreakdown ?? []).reduce((sum, line) => sum + line.subtotal, 0) - batch.isianCost - batch.skinCost) < 1e-6);
  assert.equal(db.drafts.length, 0);
});
test('batch draft: accepts a production date independent from print session dates', () => {
  const db = seedDb();
  const { pcs: _pcs, ...draftInput } = b001(db);
  const draft = saveBatchDraft(db, draftInput);

  const batch = completeBatchDraft(db, {
    draftId: draft.id,
    madeOn: '2026-04-04',
    finalPrint: { date: '2026-04-05', pcs: 462 },
  });

  assert.equal(batch.madeOn, '2026-04-04');
  assert.deepEqual(batch.printRuns, [{ date: '2026-04-05', pcs: 462 }]);
});
test('batch draft: keeps the production date selected before saving the recipe', () => {
  const db = seedDb();
  const { pcs: _pcs, ...draftInput } = b001(db);
  const draft = saveBatchDraft(db, { ...draftInput, madeOn: '2026-04-04' });

  const batch = completeBatchDraft(db, {
    draftId: draft.id,
    finalPrint: { date: '2026-04-05', pcs: 462 },
  });

  assert.equal(draft.madeOn, '2026-04-04');
  assert.equal(batch.madeOn, '2026-04-04');
});
test('batch draft: rejects an invalid production date', () => {
  const db = seedDb();
  const { pcs: _pcs, ...draftInput } = b001(db);
  const draft = saveBatchDraft(db, draftInput);

  assert.throws(() => completeBatchDraft(db, {
    draftId: draft.id,
    madeOn: '2026-02-30',
    finalPrint: { date: '2026-04-05', pcs: 462 },
  }), /Tanggal produksi tidak valid/);
});
test('batch draft: deletion also removes the saved print sessions', () => {
  const db = seedDb();
  const { pcs: _pcs, ...draftInput } = b001(db);
  const draft = saveBatchDraft(db, draftInput);
  recordBatchDraftPrint(db, { draftId: draft.id, printRun: { date: '2026-04-01', pcs: 200 } });

  deleteBatchDraft(db, draft.id);

  assert.equal(db.drafts.some((item) => item.id === draft.id), false);
  assert.throws(() => deleteBatchDraft(db, draft.id), /Racikan belum ditemukan/);
});
test('batch draft: completing an unknown or already completed draft is rejected', () => {
  assert.throws(() => completeBatchDraft(seedDb(), { draftId: 'missing' }), /Racikan belum ditemukan/);
});
test('batch draft: accumulates print sessions across days before completion', () => {
  const db = seedDb();
  const { pcs: _pcs, ...draftInput } = b001(db);
  const draft = saveBatchDraft(db, draftInput);
  recordBatchDraftPrint(db, { draftId: draft.id, printRun: { date: '2026-04-01', pcs: 200 } });
  recordBatchDraftPrint(db, { draftId: draft.id, printRun: { date: '2026-04-03', pcs: 150 } });

  const batch = completeBatchDraft(db, { draftId: draft.id, finalPrint: { date: '2026-04-05', pcs: 112 } });

  assert.equal(batch.pcs, 462);
  assert.equal(batch.madeOn, '2026-04-05');
  assert.deepEqual(batch.printRuns, [
    { date: '2026-04-01', pcs: 200 },
    { date: '2026-04-03', pcs: 150 },
    { date: '2026-04-05', pcs: 112 },
  ]);
  assert.equal(Math.round(batch.isianCost / batch.pcs), 1171);
  assert.equal(db.drafts.length, 0);
});
test('batch draft: cannot be completed without any recorded print session', () => {
  const db = seedDb();
  const { pcs: _pcs, ...draftInput } = b001(db);
  const draft = saveBatchDraft(db, draftInput);

  assert.throws(() => completeBatchDraft(db, { draftId: draft.id }), /Catat minimal satu sesi cetak/);
  assert.equal(db.drafts.length, 1);
});
test('batch: rejects items without a master price', () => {
  const db = seedDb();
  addItem(db, { name: 'Jahe', kind: 'weight', gramsPerKgChicken: 0 });
  assert.throws(() => saveBatch(db, { ...b001(db), qty: { jahe: 50 } }), /Belum ada harga di Master: Jahe/);
});
test('batch: usable cannot exceed raw; used cannot exceed usable', () => {
  const db = seedDb();
  assert.throws(() => saveBatch(db, { ...b001(db), usableG: 13000 }), UserError);
  assert.throws(() => saveBatch(db, { ...b001(db), usedG: 9000 }), UserError);
});
test('seed history: B001 -> B002 HPP is up ~7,8%', () => {
  const [a, b] = seedDb().batches;
  assert.ok(Math.abs((metrics(b).hppIsian / metrics(a).hppIsian - 1) * 100 - 7.8) < 0.1);
});
test('supplier profiles: averages recorded efficiency and identifies best batch', () => {
  const profiles = supplierEfficiencyProfiles(seedDb());
  const ud = profiles.find((profile) => profile.supplier.id === 'ud')!;
  const unused = profiles.find((profile) => profile.supplier.id === 'legi')!;

  assert.equal(ud.history.length, 2);
  assert.equal(ud.bestBatch?.batch.code, 'B001');
  assert.ok(ud.averageEfficiencyPct !== null && ud.averageEfficiencyPct > 67 && ud.averageEfficiencyPct < 68);
  assert.equal(unused.averageEfficiencyPct, null);
});
