export const volatileIngredientNames = [
  'Bawang Putih',
  'Daun Bawang',
  'Putih Telur',
  'Tapioka',
  'Gula',
  'Garam',
  'Wortel',
  'Labu Siam',
] as const;

const volatileNames = new Set<string>(volatileIngredientNames);

export const isVolatileIngredient = (name: string) => volatileNames.has(name);
