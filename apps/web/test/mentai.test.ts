import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMentai, defaultMentaiRecipe } from '../src/lib/mentai';

test('mentai: calculates recipe cost and HPP per gram from package prices', () => {
  const result = calculateMentai(defaultMentaiRecipe);

  assert.equal(Math.round(result.totalCost), 65892);
  assert.equal(Math.round(result.costPerGram), 42);
  assert.equal(result.lines.length, 9);
  assert.equal(Math.round(result.lines[0].cost), 35900);
});

test('mentai: calculates per-portion sauce and per-piece toppings', () => {
  const result = calculateMentai(defaultMentaiRecipe, { 'portion-4': ['cheese'] });

  assert.equal(Math.round(result.portions[0].sauceCost), 1179);
  assert.equal(result.portions[0].toppingCost, 404);
  assert.equal(Math.round(result.portions[0].totalCost), 1583);
  assert.equal(Math.round(result.portions[3].sauceCost), 4716);
});
