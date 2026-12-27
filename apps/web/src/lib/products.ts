import type { Product, ProductCategory } from './types';

export const productCategoryIds = [
  'classic-series',
  'mentai-series',
  'signature-series',
  'crispy-series',
  'party-box',
  'mix-box',
  'add-ons',
] as const satisfies readonly ProductCategory[];

export type ProductCategoryFilter = ProductCategory | 'all';
export const defaultProductCategory: ProductCategory = 'mentai-series';
export const defaultProductType = 'dimsum-kukus' as const;
export const maxProductImageDataLength = 700_000;

const categoryLabels: Record<ProductCategory, string> = {
  'classic-series': 'Classic Series',
  'mentai-series': 'Mentai Series',
  'signature-series': 'Signature Series',
  'crispy-series': 'Crispy Series',
  'party-box': 'Party Box',
  'mix-box': 'Mix Box',
  'add-ons': 'Add-ons',
};
export const productCategories = productCategoryIds.map((id) => ({ id, label: categoryLabels[id] }));
export const productCategoryLabel = (category: ProductCategory) => categoryLabels[category];
export const productTypeLabels = {
  'dimsum-kukus': 'Dimsum Kukus',
  'dimsum-goreng': 'Dimsum Goreng',
} as const;
export const productTypes = Object.entries(productTypeLabels).map(([id, label]) => ({
  id: id as keyof typeof productTypeLabels,
  label,
}));

export function filterProductsByCategory(products: Product[], category: ProductCategoryFilter): Product[] {
  return category === 'all' ? products : products.filter((product) => product.category === category);
}

