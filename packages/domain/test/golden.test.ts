import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { effectivePricePerBase, pricePerUnit, chickenLot, scaleRecipe, costBatch, compareBatches, explainHppChange, parseDecimal } from '../src/index';

type Ing = { name: string; pricePerBase: number; gramsPerKgChicken: number; costGroup: string };
const ing: Ing[] = JSON.parse(readFileSync(new URL('../../../seed/ingredients.json', import.meta.url), 'utf8'));
const close = (a: number, b: number, eps: number) => assert.ok(Math.abs(a - b) <= eps, `${a} vs ${b}`);

test('market purchase: Rp10.000 for 1,3 kg', () => {
  const p = effectivePricePerBase({ totalPaid: 10000, qtyReceived: parseDecimal('1,3'), unit: 'kg' });
  close(p, 7.6923, 0.0001);
  close(pricePerUnit(p, 'kg'), 7692.3, 0.1);
});
test('chicken lot Ayam 6 (usable-weight costing)', () => {
  const l = chickenLot({ totalCost: 420000, rawG: 12000, usableG: 8229 });
  close(l.yieldPct, 68.6, 0.05);
  close(l.costPerG, 51.039, 0.001);
});
test('standard recipe at B001 scale: Tapioka and Labu Siam ratios and HPP', () => {
  const lot = chickenLot({ totalCost: 420000, rawG: 12000, usableG: 8229 });
  const isian = ing.filter((i) => i.costGroup === 'isian');
  const price = new Map(isian.map((i) => [i.name, i.pricePerBase]));
  const rec = scaleRecipe(isian.map((i) => ({ itemId: i.name, gramsPerKgChicken: i.gramsPerKgChicken })), 8200);
  const quantity = new Map(rec.map((line) => [line.itemId, line.qty]));
  assert.equal(quantity.get('Tapioka'), 1025);
  assert.equal(quantity.get('Labu Siam'), 590);
  const lines = rec.map((r) => ({ qty: r.qty, unitCost: price.get(r.itemId)! }));
  lines.push({ qty: 462, unitCost: 117, group: 'skin' } as never);
  const c = costBatch({ chicken: { usedG: 8200, costPerG: lot.costPerG }, lines, pcs: 462 });
  close(c.isianCost, 541022.92, 0.01);
  assert.equal(Math.round(c.hppIsian), 1171);
  close(c.hppInclSkin, 1288.05, 0.01);
  close(c.chickenShare, 0.774, 0.005);
  close(c.pcsPerKg, 56.3, 0.05);
});
test('B001 -> B002 trend: everything moved the wrong way', () => {
  const m = (h: { raw: number; use: number; ay: number; tot: number; pcs: number; cost: number }) => ({
    yieldPct: (h.use / h.raw) * 100, chickenPricePerKg: (h.tot / h.use) * 1000, pcsPerKg: (h.pcs / h.ay) * 1000, hppIsian: h.cost / h.pcs });
  const d = compareBatches(
    m({ raw: 13000, use: 8672, ay: 8672, tot: 468000, pcs: 476, cost: 595952 }),
    m({ raw: 12000, use: 8229, ay: 8200, tot: 420000, pcs: 462, cost: 536615 }));
  const g = (k: string) => d.find((x) => x.metric === k)!;
  close(g('hppIsian').delta, 7.8, 0.1); assert.equal(g('hppIsian').verdict, 'worse');
  close(g('yieldPct').delta, -1.9, 0.1);
  close(g('chickenPricePerKg').delta, 5.7, 0.1);
  close(g('pcsPerKg').delta, -2.6, 0.1);
  const ex = explainHppChange(d);
  assert.equal(ex.worse.length, 3); assert.equal(ex.better.length, 0);
});
