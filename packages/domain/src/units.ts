export type Unit = 'gr' | 'ons' | 'kg' | 'ml' | 'L' | 'pcs';
export type Kind = 'weight' | 'liquid' | 'count';
export const UNIT_FACTOR: Record<Unit, number> = { gr: 1, ons: 100, kg: 1000, ml: 1, L: 1000, pcs: 1 };
/** Units the UI offers, default first. */
export const unitsFor = (k: Kind): Unit[] => (k === 'liquid' ? ['L', 'ml'] : k === 'count' ? ['pcs'] : ['kg', 'ons', 'gr']);
export const baseUnit = (k: Kind): Unit => (k === 'liquid' ? 'ml' : k === 'count' ? 'pcs' : 'gr');
export const toBase = (qty: number, u: Unit) => qty * UNIT_FACTOR[u];
export const fromBase = (qty: number, u: Unit) => qty / UNIT_FACTOR[u];
/** Accepts "1,3" and "1.3". Returns NaN for garbage. */
export const parseDecimal = (v: string | number) => (typeof v === 'number' ? v : Number(v.trim().replace(',', '.')));
export function assertUnitForKind(k: Kind, u: Unit) {
  if (!unitsFor(k).includes(u)) throw new RangeError(`${u} is not valid for ${k} items`);
}
