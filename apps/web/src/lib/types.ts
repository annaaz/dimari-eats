import type { Kind, Unit } from '@dimari/domain';

export interface Item {
  id: string;
  name: string;
  kind: Kind;
  costGroup: 'isian' | 'skin';
  pricePerBase: number; // master price, Rp per gr/ml/pcs. 0 = no price yet
  basePrice: number; // reference for the up/down indicator
  gramsPerKgChicken: number; // standard recipe
  pricedOn?: string;
}
export interface Supplier { id: string; name: string; avgYieldPct: number }
export interface Purchase {
  id: string; itemId: string; date: string;
  totalPaid: number; qtyEntered: number; unitEntered: Unit; qtyBase: number; pricePerBase: number;
}
export interface Batch {
  id: string; code: string; madeOn: string; supplierId: string; pcs: number;
  rawG: number; usableG: number; usedG: number;
  chickenTotalCost: number; chickenCostPerG: number;
  isianCost: number; skinCost: number;
  ingredientBreakdown?: BatchCostLine[];
  printRuns?: PrintRun[];
  estimated?: boolean;
}
export interface BatchCostLine {
  itemId: string;
  name: string;
  kind: Kind;
  quantity: number;
  pricePerBase: number;
  subtotal: number;
}
export interface PrintRun { date: string; pcs: number }
export interface BatchDraft {
  id: string;
  createdOn: string;
  madeOn?: string;
  supplierId: string;
  totalCost: number;
  rawG: number;
  usableG: number;
  usedG: number;
  qty: Record<string, number>;
  itemPrices: Record<string, number>;
  skinPrice: number;
  printRuns: PrintRun[];
}
export interface DB { items: Item[]; suppliers: Supplier[]; purchases: Purchase[]; batches: Batch[]; drafts: BatchDraft[] }
