import type { MentaiTopping } from './mentai';

export const finalMentaiPortions = [4, 6, 8, 10, 16] as const;

export type FinalHppPackaging = {
  pcs: number;
  name: string;
  price: number;
};

export type FinalHppExtra = {
  id: string;
  name: string;
  unitPrice: number;
  unitsPerPortion: number;
};

export type FinalHppConfig = {
  productionPcs: number;
  overheadTotal: number;
  packaging: FinalHppPackaging[];
  extras: FinalHppExtra[];
};

export const defaultFinalHppConfig: FinalHppConfig = {
  productionPcs: 476,
  overheadTotal: 53655,
  packaging: [
    { pcs: 4, name: 'LunchBox Size XS', price: 365 },
    { pcs: 6, name: 'LunchBox Size S', price: 343 },
    { pcs: 8, name: 'LunchBox Size M', price: 106 },
    { pcs: 10, name: 'LunchBox Size M', price: 406 },
    { pcs: 16, name: 'Aluminium Foil', price: 4525 },
  ],
  extras: [
    { id: 'sumpit', name: 'Sumpit', unitPrice: 116, unitsPerPortion: 1 },
    { id: 'tusuk-kayu', name: 'Tusuk Kayu', unitPrice: 76, unitsPerPortion: 0 },
    { id: 'finna-sauce', name: 'Finna Saus', unitPrice: 400, unitsPerPortion: 0 },
    { id: 'homemade-sauce', name: 'Saus Homemade', unitPrice: 250, unitsPerPortion: 0 },
    { id: 'chili-oil-35ml', name: 'Chili Oil 35 ml', unitPrice: 1275, unitsPerPortion: 0 },
    { id: 'chili-oil-25ml', name: 'Chili Oil 25 ml', unitPrice: 975, unitsPerPortion: 0 },
  ],
};

export function calculateFinalMentai(input: {
  dimsumHppPerPc: number;
  pcs: number;
  sauceGrams: number;
  sauceCostPerGram: number;
  toppings: MentaiTopping[];
  selectedToppingIds: string[];
  productionPcs: number;
  overheadTotal: number;
  packagingPrice: number;
  includeSauce: boolean;
  includeOverhead: boolean;
  includePackaging: boolean;
  extras: FinalHppExtra[];
  selectedExtraIds: string[];
}) {
  const dimsumCost = input.dimsumHppPerPc * input.pcs;
  const sauceCost = input.sauceGrams * input.sauceCostPerGram;
  const selectedToppings = input.toppings.filter((topping) => input.selectedToppingIds.includes(topping.id));
  const toppingCost = selectedToppings.reduce((sum, topping) => sum + topping.pricePerPc * input.pcs, 0);
  const overheadCost = input.productionPcs > 0
    ? input.overheadTotal / input.productionPcs * input.pcs
    : 0;
  const selectedExtras = input.extras.filter((extra) => input.selectedExtraIds.includes(extra.id));
  const extrasCost = selectedExtras.reduce((sum, extra) => sum + extra.unitPrice * extra.unitsPerPortion, 0);
  const totalCost = dimsumCost +
    (input.includeSauce ? sauceCost : 0) +
    toppingCost +
    (input.includeOverhead ? overheadCost : 0) +
    (input.includePackaging ? input.packagingPrice : 0) +
    extrasCost;

  return {
    dimsumCost,
    sauceCost,
    toppingCost,
    overheadCost,
    packagingCost: input.packagingPrice,
    extrasCost,
    totalCost,
    costPerPc: input.pcs > 0 ? totalCost / input.pcs : 0,
    selectedToppings,
    extras: selectedExtras,
  };
}
