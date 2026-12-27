export type MentaiUnit = 'gr' | 'ml';

export type MentaiIngredient = {
  id: string;
  name: string;
  recipeQty: number;
  unit: MentaiUnit;
  packageQty: number;
  packagePrice: number;
};

export type MentaiPortion = {
  id: string;
  pcs: number;
  sauceGrams: number;
};

export type MentaiTopping = {
  id: string;
  name: string;
  pricePerPc: number;
};

export type MentaiRecipe = {
  yieldGrams: number;
  ingredients: MentaiIngredient[];
  portions: MentaiPortion[];
  toppings: MentaiTopping[];
};

export type MentaiRecipeUpdate = {
  yieldGrams: number;
  ingredients: Pick<MentaiIngredient, 'id' | 'recipeQty' | 'packageQty' | 'packagePrice'>[];
  portions: MentaiPortion[];
  toppings: Pick<MentaiTopping, 'id' | 'pricePerPc'>[];
};

export const defaultMentaiRecipe: MentaiRecipe = {
  yieldGrams: 1565,
  ingredients: [
    { id: 'kewpie', name: 'Kewpie', recipeQty: 550, unit: 'gr', packageQty: 1000, packagePrice: 65272 },
    { id: 'gourmet', name: 'Gourmet', recipeQty: 450, unit: 'gr', packageQty: 1000, packagePrice: 23148 },
    { id: 'belibis', name: 'Belibis', recipeQty: 250, unit: 'gr', packageQty: 1000, packagePrice: 30200 },
    { id: 'del-monte-tomat', name: 'Del Monte Tomat', recipeQty: 100, unit: 'gr', packageQty: 1000, packagePrice: 17560 },
    { id: 'kental-manis', name: 'Kental Manis', recipeQty: 150, unit: 'gr', packageQty: 495, packagePrice: 14306 },
    { id: 'saus-tiram', name: 'Saus Tiram', recipeQty: 10, unit: 'gr', packageQty: 770, packagePrice: 52103 },
    { id: 'daikichi', name: 'Daikichi', recipeQty: 20, unit: 'gr', packageQty: 200, packagePrice: 24366 },
    { id: 'minyak-wijen', name: 'Minyak Wijen', recipeQty: 25, unit: 'ml', packageQty: 600, packagePrice: 38917 },
    { id: 'gochugaru', name: 'Gochugaru', recipeQty: 10, unit: 'gr', packageQty: 250, packagePrice: 30000 },
  ],
  portions: [
    { id: 'portion-4', pcs: 4, sauceGrams: 28 },
    { id: 'portion-6', pcs: 6, sauceGrams: 42 },
    { id: 'portion-8', pcs: 8, sauceGrams: 56 },
    { id: 'portion-16', pcs: 16, sauceGrams: 112 },
  ],
  toppings: [
    { id: 'cheese', name: 'Topping Cheese', pricePerPc: 101 },
    { id: 'mozza', name: 'Topping Mozza', pricePerPc: 287 },
    { id: 'katsuboushi', name: 'Topping Katsuboushi', pricePerPc: 340 },
    { id: 'beef', name: 'Topping Beef', pricePerPc: 338 },
  ],
};

export function calculateMentai(recipe: MentaiRecipe, selectedToppings: Record<string, string[]> = {}) {
  const lines = recipe.ingredients.map((ingredient) => ({
    ...ingredient,
    cost: ingredient.packageQty > 0
      ? ingredient.recipeQty * ingredient.packagePrice / ingredient.packageQty
      : 0,
  }));
  const totalCost = lines.reduce((sum, line) => sum + line.cost, 0);
  const costPerGram = recipe.yieldGrams > 0 ? totalCost / recipe.yieldGrams : 0;
  const portions = recipe.portions.map((portion) => {
    const toppings = recipe.toppings.filter((topping) => selectedToppings[portion.id]?.includes(topping.id));
    const sauceCost = portion.sauceGrams * costPerGram;
    const toppingCost = toppings.reduce((sum, topping) => sum + topping.pricePerPc * portion.pcs, 0);
    return { ...portion, toppings, sauceCost, toppingCost, totalCost: sauceCost + toppingCost };
  });

  return {
    lines,
    totalCost,
    costPerGram,
    portions,
  };
}
