export const cashierCartStorageKey = 'dimari-cashier-cart';

export interface CashierCartSelection {
  quantity: number;
  freeAddOnId?: string;
}

export interface CashierCartDraft {
  items: Record<string, CashierCartSelection>;
  sessionId?: string;
  soldOn: string;
  sessionName: string;
  branch: string;
  paymentMethod: 'cash' | 'cashless';
  cashReceived?: string;
  notes: string;
}
