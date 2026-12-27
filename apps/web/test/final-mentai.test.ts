import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateFinalMentai, defaultFinalHppConfig, finalMentaiPortions } from '../src/lib/final-mentai';
import { defaultMentaiRecipe } from '../src/lib/mentai';

test('final mentai: combines batch HPP including skin, sauce, topping, packaging, and extras', () => {
  const result = calculateFinalMentai({
    dimsumHppPerPc: 1117,
    pcs: 4,
    sauceGrams: 28,
    sauceCostPerGram: 65892 / 1565,
    toppings: defaultMentaiRecipe.toppings,
    selectedToppingIds: ['cheese'],
    productionPcs: 476,
    overheadTotal: 53655,
    packagingPrice: 365,
    includeSauce: true,
    includeOverhead: true,
    includePackaging: true,
    extras: [{ id: 'sumpit', name: 'Sumpit', unitPrice: 116, unitsPerPortion: 1 }],
    selectedExtraIds: ['sumpit'],
  });

  assert.equal(result.dimsumCost, 4468);
  assert.equal(result.toppingCost, 404);
  assert.equal(result.packagingCost, 365);
  assert.equal(result.extrasCost, 116);
  assert.equal(Math.round(result.overheadCost), 451);
  assert.equal(Math.round(result.sauceCost), 1179);
  assert.equal(Math.round(result.totalCost), 6983);
});

test('final mentai: supports 10 and 16-piece portions with multiple toppings', () => {
  const result = calculateFinalMentai({
    dimsumHppPerPc: 1000,
    pcs: 16,
    sauceGrams: 112,
    sauceCostPerGram: 0,
    toppings: defaultMentaiRecipe.toppings,
    selectedToppingIds: ['cheese', 'mozza'],
    productionPcs: 476,
    overheadTotal: 53655,
    packagingPrice: 4525,
    includeSauce: true,
    includeOverhead: true,
    includePackaging: true,
    extras: [],
    selectedExtraIds: [],
  });

  assert.equal(result.dimsumCost, 16000);
  assert.equal(result.toppingCost, 6208);
  assert.equal(result.packagingCost, 4525);
  assert.equal(Math.round(result.overheadCost), 1804);
  assert.equal(Math.round(result.totalCost), 28537);
});

test('final mentai: unchecked optional components are excluded from the total', () => {
  const result = calculateFinalMentai({
    dimsumHppPerPc: 1000,
    pcs: 4,
    sauceGrams: 28,
    sauceCostPerGram: 42,
    toppings: defaultMentaiRecipe.toppings,
    selectedToppingIds: [],
    productionPcs: 476,
    overheadTotal: 53655,
    packagingPrice: 365,
    includeSauce: false,
    includeOverhead: false,
    includePackaging: false,
    extras: [{ id: 'sumpit', name: 'Sumpit', unitPrice: 116, unitsPerPortion: 1 }],
    selectedExtraIds: [],
  });

  assert.equal(result.dimsumCost, 4000);
  assert.equal(result.totalCost, result.dimsumCost);
  assert.equal(result.costPerPc, 1000);
});

test('final mentai: screenshot overhead defaults allocate across all portion sizes', () => {
  assert.deepEqual(finalMentaiPortions, [4, 6, 8, 10, 16]);
  assert.equal(defaultFinalHppConfig.productionPcs, 476);
  assert.deepEqual(
    finalMentaiPortions.map((pcs) => Math.round(defaultFinalHppConfig.overheadTotal / 476 * pcs)),
    [451, 676, 902, 1127, 1804],
  );
});
