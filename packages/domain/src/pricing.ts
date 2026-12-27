import { Unit, toBase, UNIT_FACTOR } from './units';

export interface PurchaseInput { totalPaid: number; qtyReceived: number; unit: Unit }
/** "Paid Rp10.000, got 1,3 kg" -> price per base unit (Rp/gr or Rp/ml). */
export function effectivePricePerBase(p: PurchaseInput): number {
  const base = toBase(p.qtyReceived, p.unit);
  if (!(p.totalPaid > 0) || !(base > 0)) throw new RangeError('totalPaid and qtyReceived must be > 0');
  return p.totalPaid / base;
}
/** Display helper: price per kg / L / ons etc. */
export const pricePerUnit = (perBase: number, u: Unit) => perBase * UNIT_FACTOR[u];
export const pctChange = (cur: number, prev: number) => (cur / prev - 1) * 100;

export interface ChickenLotInput { totalCost: number; rawG: number; usableG: number }
/** Chicken is costed per USABLE gram, per lot. */
export function chickenLot(l: ChickenLotInput) {
  if (!(l.rawG > 0) || !(l.usableG > 0) || !(l.totalCost > 0)) throw new RangeError('all values must be > 0');
  if (l.usableG > l.rawG) throw new RangeError('usable weight cannot exceed raw weight');
  return { yieldPct: (l.usableG / l.rawG) * 100, costPerG: l.totalCost / l.usableG };
}
