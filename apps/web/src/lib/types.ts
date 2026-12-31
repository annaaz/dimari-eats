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
export type ProductCategory =
  | 'classic-series'
  | 'mentai-series'
  | 'signature-series'
  | 'crispy-series'
  | 'party-box'
  | 'mix-box'
  | 'add-ons';
export type StockProductType = 'dimsum-kukus' | 'dimsum-goreng';
export type ProductType = StockProductType | 'add-on';
export interface StockRestock {
  id: string;
  sessionId?: string;
  branch: string;
  productType: StockProductType;
  restockDate: string;
  previousQuantity: number;
  quantity: number;
  recordedAt: string;
}
export interface CashierSession {
  id: string;
  branch: string;
  sessionDate: string;
  status: 'open' | 'closed';
  openingStock: Record<StockProductType, number>;
  closingStock?: Record<StockProductType, number>;
  openedAt: string;
  closedAt?: string;
}
export type BranchStock = Record<string, Record<StockProductType, number>>;
export interface ProductAddOn {
  id: string;
  name: string;
  price: number;
  cost: number;
}
export interface SaleAddOn extends ProductAddOn {
  quantity: number;
  freeQuantity: number;
  paidQuantity: number;
}
export interface Product {
  id: string;
  name: string;
  price: number;
  cost: number;
  category: ProductCategory;
  productType: ProductType;
  imageDataUrl?: string;

  portionPcs?: 1 | 3 | 4 | 6 | 8 | 10 | 16;
  active: boolean;
  ordinal: number;
}
export interface Sale {
  id: string;
  sessionId?: string;
  soldOn: string;
  soldAt?: string;
  totalRevenue: number;
  totalCost: number;
  paymentMethod: 'cash' | 'cashless';
  orderPlatform: 'direct' | 'grabfood' | 'shopeefood';
  cashReceived?: number;
  cashChange?: number;
  sessionName: string;
  branch: string;
  notes?: string;
  items: SaleItem[];
}
export interface SaleItem {
  id: string;
  saleId: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  subtotalRevenue: number;
  subtotalCost: number;
  addOns: SaleAddOn[];
}
export interface DB {
  items: Item[];
  suppliers: Supplier[];
  purchases: Purchase[];
  batches: Batch[];
  drafts: BatchDraft[];
  products: Product[];
  sales: Sale[];
  cashierSessions: CashierSession[];
  stock: BranchStock;
  stockHistory: StockRestock[];
}
