export interface RecipeRatio { itemId: string; gramsPerKgChicken: number }
/** Standard recipe scaled by chicken weight; rounded to whole grams (matches the sheet). */
export const scaleRecipe = (ratios: RecipeRatio[], chickenG: number) =>
  ratios.map((r) => ({ itemId: r.itemId, qty: Math.round((r.gramsPerKgChicken * chickenG) / 1000) }));

export interface CostLine { qty: number; unitCost: number; group?: 'isian' | 'skin' }
export interface BatchCostInput {
  chicken: { usedG: number; costPerG: number };
  lines: CostLine[];
  pcs: number;
}
export function costBatch(i: BatchCostInput) {
  if (!(i.pcs > 0)) throw new RangeError('pcs must be > 0');
  const chickenCost = i.chicken.usedG * i.chicken.costPerG;
  const sum = (g: 'isian' | 'skin') => i.lines.filter((l) => (l.group ?? 'isian') === g).reduce((a, l) => a + l.qty * l.unitCost, 0);
  const isianCost = chickenCost + sum('isian');
  const skinCost = sum('skin');
  return {
    chickenCost, isianCost, skinCost, totalCost: isianCost + skinCost,
    hppIsian: isianCost / i.pcs,
    hppInclSkin: (isianCost + skinCost) / i.pcs,
    pcsPerKg: i.pcs / (i.chicken.usedG / 1000),
    chickenShare: chickenCost / isianCost,
  };
}
