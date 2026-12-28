'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, Field, inputCls } from './ui';
import { rp } from '@/lib/format';
import { productCategories, productCategoryLabel } from '@/lib/products';
import type { BranchStock, Product, ProductCategory, ProductType, StockRestock } from '@/lib/types';
import { cashierCartStorageKey, type CashierCartDraft, type CashierCartSelection } from '@/lib/cashier-cart';
import CashierStockEditor from './CashierStockEditor';

interface SaleFormProps {
  products: Product[];
  stock: BranchStock;
  stockHistory: StockRestock[];
}

export default function SaleForm({ products, stock, stockHistory }: SaleFormProps) {
  const [soldOn, setSoldOn] = useState(new Date().toISOString().slice(0, 10));
  const [sessionName, setSessionName] = useState('Sesi 1');
  const [branch, setBranch] = useState<'Okaz' | 'Madusari'>('Okaz');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'transfer' | 'ewallet'>('cash');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<Record<string, CashierCartSelection>>({});
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'all'>('all');
  const [hydrated, setHydrated] = useState(false);
  const [showCartPopup, setShowCartPopup] = useState(false);
  const [lastAddedName, setLastAddedName] = useState('');
  const [freeAddOnSelections, setFreeAddOnSelections] = useState<Record<string, string>>({});
  const [addOnRequiredErrors, setAddOnRequiredErrors] = useState<Record<string, boolean>>({});
  const [stockErrors, setStockErrors] = useState<Record<string, string>>({});
  const [stockValues, setStockValues] = useState(stock[branch] ?? { 'dimsum-kukus': 0, 'dimsum-goreng': 0 });
  const mainProducts = products.filter((product) => product.category !== 'add-ons' && product.active);
  const addOnProducts = products.filter((product) => product.category === 'add-ons' && product.active);
  const visibleProducts = selectedCategory === 'all'
    ? [...mainProducts, ...addOnProducts]
    : selectedCategory === 'add-ons'
      ? addOnProducts
      : mainProducts.filter((product) => product.category === selectedCategory);

  const cartEntries = Object.entries(items)
    .map(([productId, selection]) => ({
      product: products.find((candidate) => candidate.id === productId),
      selection,
    }))
    .filter((entry): entry is { product: Product; selection: CashierCartSelection } => Boolean(entry.product));

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(cashierCartStorageKey);
      if (saved) {
        const draft = JSON.parse(saved) as Partial<CashierCartDraft>;
        if (draft.items) setItems(draft.items);
        setFreeAddOnSelections(Object.fromEntries(
          Object.entries(draft.items ?? {})
            .filter(([, selection]) => Boolean(selection.freeAddOnId))
            .map(([productId, selection]) => [productId, selection.freeAddOnId!]),
        ));
        if (draft.soldOn) setSoldOn(draft.soldOn);
        if (draft.sessionName) setSessionName(draft.sessionName);
        if (draft.branch === 'Okaz' || draft.branch === 'Madusari') setBranch(draft.branch);
        if (draft.paymentMethod) setPaymentMethod(draft.paymentMethod);
        if (typeof draft.notes === 'string') setNotes(draft.notes);
      }
    } catch (cause) {
      if (cause instanceof SyntaxError) {
        window.sessionStorage.removeItem(cashierCartStorageKey);
      } else {
        throw cause;
      }
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => setStockValues(stock[branch] ?? { 'dimsum-kukus': 0, 'dimsum-goreng': 0 }), [stock, branch]);

  useEffect(() => {
    if (!hydrated) return;
    const draft: CashierCartDraft = { items, soldOn, sessionName, branch, paymentMethod, notes };
    window.sessionStorage.setItem(cashierCartStorageKey, JSON.stringify(draft));
  }, [hydrated, items, soldOn, sessionName, branch, paymentMethod, notes]);

  function updateItemQuantity(productId: string, delta: number) {
    const product = products.find((candidate) => candidate.id === productId);
    const requiresFreeAddOn = product?.category !== 'add-ons' && addOnProducts.length > 0;
    const selectedFreeAddOn = freeAddOnSelections[productId];
    if (delta > 0 && requiresFreeAddOn && !selectedFreeAddOn) {
      setAddOnRequiredErrors((current) => ({ ...current, [productId]: true }));
      return;
    }
    if (delta > 0 && product && product.category !== 'add-ons') {
      const currentQuantity = items[productId]?.quantity ?? 0;
      const pcsNeeded = (product.portionPcs ?? 1) * (currentQuantity + 1);
      const available = stockValues[product.productType];
      if (pcsNeeded > available) {
        setStockErrors((current) => ({
          ...current,
          [productId]: `Stok ${product.productType === 'dimsum-kukus' ? 'Kukus' : 'Goreng'} tidak cukup. Tersedia ${available} pcs.`,
        }));
        return;
      }
    }
    setStockErrors((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
    if (delta > 0) {
      setLastAddedName(products.find((product) => product.id === productId)?.name ?? 'Produk');
      setShowCartPopup(true);
    }
    setItems((prev) => {
      const current = prev[productId]?.quantity ?? 0;
      const newQty = Math.max(0, current + delta);
      if (newQty === 0) {
        const { [productId]: _, ...rest } = prev;
        return rest;
      }
      return {
        ...prev,
        [productId]: {
          quantity: newQty,
          freeAddOnId: selectedFreeAddOn ?? prev[productId]?.freeAddOnId,
        },
      };
    });
  }

  function selectFreeAddOn(productId: string, addOnId: string) {
    const nextAddOnId = freeAddOnSelections[productId] === addOnId ? undefined : addOnId;
    setFreeAddOnSelections((current) => {
      const next = { ...current };
      if (nextAddOnId) next[productId] = nextAddOnId;
      else delete next[productId];
      return next;
    });
    setAddOnRequiredErrors((current) => {
      const next = { ...current };
      delete next[productId];
      return next;
    });
    setItems((prev) => {
      const current = prev[productId];
      if (!current) return prev;
      return {
        ...prev,
        [productId]: {
          ...current,
          freeAddOnId: nextAddOnId,
        },
      };
    });
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Pilih menu</h2>
            <p className="text-sm text-neutral-500">Tambah produk dan pilihan add-on ke transaksi.</p>
          </div>
          <Link href="/sales/cashier/cart" className="shrink-0 border border-red-700 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">
            Keranjang ({cartEntries.length})
          </Link>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Sesi">
            <input className={inputCls} value={sessionName} onChange={(event) => setSessionName(event.target.value)} placeholder="Contoh: Sesi 1" />
          </Field>
          <Field label="Tanggal">
            <input className={inputCls} type="date" value={soldOn} onChange={(event) => setSoldOn(event.target.value)} />
          </Field>
          <Field label="Branch">
            <select className={inputCls} value={branch} onChange={(event) => setBranch(event.target.value as typeof branch)}>
              <option value="Okaz">Okaz</option>
              <option value="Madusari">Madusari</option>
            </select>
          </Field>
        </div>
        <div className="grid items-end gap-3 md:grid-cols-12">
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900 md:col-span-12">
            <CashierStockEditor
              stock={stock}
              branch={branch}
              history={stockHistory}
              onChange={(productType, quantity) =>
                setStockValues((current) => ({ ...current, [productType]: quantity }))}
            />
          </div>
        </div>
        <div role="group" aria-label="Filter kategori menu" className="flex flex-wrap gap-2 border-t border-neutral-200 pt-3 dark:border-neutral-800">
          <button
            type="button"
            aria-pressed={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`border px-3 py-2 text-xs font-semibold ${selectedCategory === 'all' ? 'border-red-700 bg-red-700 text-white' : 'border-neutral-300 bg-white text-neutral-700 hover:bg-amber-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200'}`}
          >
            Semua
          </button>
          {productCategories.map((category) => (
            <button
              key={category.id}
              type="button"
              aria-pressed={selectedCategory === category.id}
              onClick={() => setSelectedCategory(category.id)}
              className={`border px-3 py-2 text-xs font-semibold ${selectedCategory === category.id ? 'border-red-700 bg-red-700 text-white' : 'border-neutral-300 bg-white text-neutral-700 hover:bg-amber-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200'}`}
            >
              {category.label}
            </button>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {visibleProducts.map((product) => {
            const selection = items[product.id];
            const qty = selection?.quantity ?? 0;
            const hasAddOnError = Boolean(addOnRequiredErrors[product.id]);
            const stockError = stockErrors[product.id];
            return (
              <article key={product.id} className={`overflow-hidden bg-white dark:bg-neutral-900 ${stockError ? 'border-2 border-red-600' : 'border border-neutral-200 dark:border-neutral-800'}`}>
                <div className="aspect-square w-full overflow-hidden bg-white">
                  {product.imageDataUrl
                    ? <img src={product.imageDataUrl} alt={product.name} className="h-full w-full object-contain" />
                    : <div className="flex h-full items-center justify-center text-neutral-300">
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-16 w-16" fill="none" stroke="currentColor" strokeWidth="1.2">
                          <path d="M5 4h14v17l-2-1-2 1-3-1-3 1-2-1-2 1V4Z" />
                          <path d="M8 8h8m-8 4h8m-8 4h4" />
                        </svg>
                      </div>}
                </div>
                <div className="space-y-3 p-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500">{productCategoryLabel(product.category)}</p>
                    <h3 className="mt-1 font-bold">{product.name}</h3>
                    <p className="mt-1 text-lg font-bold text-red-800">{rp(product.price)}</p>
                  </div>
                  {product.category !== 'add-ons' && addOnProducts.length > 0 && (
                    <div
                      role="group"
                      aria-label={`Add-on gratis untuk ${product.name}`}
                      aria-invalid={hasAddOnError}
                      aria-describedby={hasAddOnError ? `add-on-required-${product.id}` : undefined}
                      className={`space-y-1 pt-3 ${hasAddOnError ? 'border-2 border-red-600 p-2' : 'border-t border-neutral-200'}`}
                    >
                      <p className="text-[10px] font-semibold text-neutral-500">Gratis — pilih 1</p>
                      {addOnProducts.map((addOn) => (
                        <div key={addOn.id} className="text-xs text-neutral-600 dark:text-neutral-400">
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              aria-label={`${addOn.name} gratis`}
                              checked={freeAddOnSelections[product.id] === addOn.id}
                              onChange={() => selectFreeAddOn(product.id, addOn.id)}
                            />
                            <span>{addOn.name}</span>
                          </label>
                        </div>
                      ))}
                      {hasAddOnError && (
                        <p id={`add-on-required-${product.id}`} role="alert" className="text-[10px] font-semibold text-red-700">
                          Pilih satu add-on gratis sebelum menambahkan produk.
                        </p>
                      )}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-neutral-500">Jumlah</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label={`Kurangi ${product.name}`}
                        onClick={() => updateItemQuantity(product.id, -1)}
                        className="h-8 w-8 border border-neutral-300 bg-white text-lg font-bold text-neutral-600 hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-700 dark:bg-neutral-950"
                        disabled={qty === 0}
                      >
                        -
                      </button>
                      <span className="w-8 text-center font-bold">{qty}</span>
                      <button
                        type="button"
                        aria-label={`Tambah ${product.name}`}
                        onClick={() => updateItemQuantity(product.id, 1)}
                        className="h-8 w-8 bg-red-700 text-lg font-bold text-white hover:bg-red-800"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  {stockError && (
                    <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:bg-red-950/40">
                      {stockError}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
      </div>

      {showCartPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="cart-popup-title">
          <div className="w-full max-w-sm bg-white p-5 shadow-xl dark:bg-neutral-900">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Ditambahkan ke keranjang</p>
            <h2 id="cart-popup-title" className="mt-2 text-lg font-bold">{lastAddedName}</h2>
            <p className="mt-1 text-sm text-neutral-500">Item sudah masuk ke keranjang transaksi.</p>
            <div className="mt-4 flex gap-2">
              <button type="button" className="flex-1 border border-neutral-300 px-3 py-2 text-sm font-semibold" onClick={() => setShowCartPopup(false)}>
                Tetap pilih
              </button>
              <Link href="/sales/cashier/cart" className="flex-1 bg-red-700 px-3 py-2 text-center text-sm font-semibold text-white hover:bg-red-800">
                Lihat keranjang
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
