'use client';
import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { recordSaleAction } from '@/app/actions';
import { rp } from '@/lib/format';
import { cashierCartStorageKey, type CashierCartDraft, type CashierCartSelection } from '@/lib/cashier-cart';
import { productCategoryLabel } from '@/lib/products';
import type { BranchStock, Product, ProductType } from '@/lib/types';
import { Card, ErrorText, Field, btnCls, inputCls } from './ui';

export default function CashierCartPage({
  products,
  stock,
}: {
  products: Product[];
  stock: BranchStock;
}) {
  const [items, setItems] = useState<Record<string, CashierCartSelection>>({});
  const [soldOn, setSoldOn] = useState(new Date().toISOString().slice(0, 10));
  const [sessionName, setSessionName] = useState('Sesi 1');
  const [branch, setBranch] = useState<'Okaz' | 'Madusari'>('Okaz');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'transfer' | 'ewallet'>('cash');
  const [notes, setNotes] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const addOnProducts = products.filter((product) => product.category === 'add-ons' && product.active);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(cashierCartStorageKey);
      if (saved) {
        const draft = JSON.parse(saved) as Partial<CashierCartDraft>;
        if (draft.items) setItems(draft.items);
        if (draft.soldOn) setSoldOn(draft.soldOn);
        if (draft.sessionName) setSessionName(draft.sessionName);
        if (draft.branch === 'Okaz' || draft.branch === 'Madusari') setBranch(draft.branch);
        if (draft.paymentMethod) setPaymentMethod(draft.paymentMethod);
        if (typeof draft.notes === 'string') setNotes(draft.notes);
      }
    } catch {
      setError('Keranjang tersimpan tidak dapat dibaca.');
      window.sessionStorage.removeItem(cashierCartStorageKey);
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const draft: CashierCartDraft = { items, soldOn, sessionName, branch, paymentMethod, notes };
    window.sessionStorage.setItem(cashierCartStorageKey, JSON.stringify(draft));
  }, [hydrated, items, soldOn, sessionName, branch, paymentMethod, notes]);

  const entries = Object.entries(items)
    .map(([productId, selection]) => ({ product: products.find((product) => product.id === productId), selection }))
    .filter((entry): entry is { product: Product; selection: CashierCartSelection } => Boolean(entry.product));
  const totalRevenue = entries.reduce((sum, entry) => sum + entry.product.price * entry.selection.quantity, 0);
  const totalCost = entries.reduce((sum, entry) => sum + entry.product.cost * entry.selection.quantity, 0);

  const updateQuantity = (productId: string, delta: number) => {
    const product = products.find((candidate) => candidate.id === productId);
    setItems((current) => {
      const quantity = Math.max(0, Math.min(
        product?.category === 'add-ons'
          ? Number.MAX_SAFE_INTEGER
          : stock[branch]?.[product?.productType ?? 'dimsum-kukus'] ?? 0,
        (current[productId]?.quantity ?? 0) + delta,
      ));
      if (!quantity) {
        const { [productId]: _, ...rest } = current;
        return rest;
      }
      return {
        ...current,
        [productId]: {
          quantity,
          freeAddOnId: current[productId]?.freeAddOnId,
        },
      };
    });
  };

  const submit = () => startTransition(async () => {
    const result = await recordSaleAction({
      soldOn,
      sessionName,
      branch,
      paymentMethod,
      notes: notes.trim() || undefined,
      items: entries.map(({ product, selection }) => ({
        productId: product.id,
        quantity: selection.quantity,
        freeAddOnId: selection.freeAddOnId,
      })),
    });
    if (result.ok) {
      setItems({});
      setNotes('');
      setError('');
      window.sessionStorage.removeItem(cashierCartStorageKey);
    } else {
      setError(result.error);
    }
  });

  if (!hydrated) return <p className="text-sm text-neutral-500">Memuat keranjang…</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Keranjang</h1>
          <p className="text-sm text-neutral-500">Periksa item sebelum menyimpan transaksi.</p>
        </div>
        <Link href="/sales/cashier" className="border border-neutral-300 px-3 py-2 text-sm font-semibold hover:bg-neutral-50">
          Kembali ke kasir
        </Link>
      </div>

      <Card className="space-y-3">
        {entries.length ? entries.map(({ product, selection }) => {
          const freeAddOn = addOnProducts.find((addOn) => addOn.id === selection.freeAddOnId);
          return (
            <div key={product.id} className="flex items-start gap-3 border-b border-neutral-200 py-3 last:border-0 dark:border-neutral-800">
              <div className="h-16 w-16 shrink-0 overflow-hidden bg-white">
                {product.imageDataUrl
                  ? <img src={product.imageDataUrl} alt={product.name} className="h-full w-full object-contain" />
                  : <div className="flex h-full items-center justify-center text-neutral-300">
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="1.2">
                        <path d="M5 4h14v17l-2-1-2 1-3-1-3 1-2-1-2 1V4Z" />
                        <path d="M8 8h8m-8 4h8m-8 4h4" />
                      </svg>
                    </div>}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{product.name}</p>
                    <p className="text-xs text-neutral-500">{productCategoryLabel(product.category)}</p>
                    {freeAddOn && <p className="mt-1 text-xs text-emerald-700">Gratis: {freeAddOn.name}</p>}
                  </div>
                  <p className="font-bold">{rp(product.price * selection.quantity)}</p>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <button type="button" aria-label={`Kurangi ${product.name}`} className="h-7 w-7 border" onClick={() => updateQuantity(product.id, -1)}>−</button>
                  <span className="w-6 text-center font-semibold">{selection.quantity}</span>
                  <button type="button" aria-label={`Tambah ${product.name}`} className="h-7 w-7 bg-red-700 text-white disabled:opacity-40" disabled={product.category !== 'add-ons' && selection.quantity >= (stock[branch]?.[product.productType] ?? 0)} onClick={() => updateQuantity(product.id, 1)}>+</button>
                </div>
              </div>
            </div>
          );
        }) : (
          <p className="py-8 text-center text-sm text-neutral-500">Keranjang masih kosong.</p>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-bold">Detail transaksi</h2>
        <Field label="Sesi">
          <input className={inputCls} value={sessionName} onChange={(event) => setSessionName(event.target.value)} />
        </Field>
        <Field label="Branch">
          <select className={inputCls} value={branch} onChange={(event) => setBranch(event.target.value as typeof branch)}>
            <option value="Okaz">Okaz</option>
            <option value="Madusari">Madusari</option>
          </select>
        </Field>
        <Field label="Tanggal">
          <input className={inputCls} type="date" value={soldOn} onChange={(event) => setSoldOn(event.target.value)} />
        </Field>
        <Field label="Metode pembayaran">
          <select className={inputCls} value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as typeof paymentMethod)}>
            <option value="cash">Tunai</option>
            <option value="transfer">Transfer</option>
            <option value="ewallet">E-wallet</option>
          </select>
        </Field>
        <Field label="Catatan (opsional)">
          <input className={inputCls} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Contoh: Pesanan #123" />
        </Field>
      </Card>

      <Card className="space-y-2">
        <div className="flex justify-between text-sm"><span>Total pendapatan:</span><span className="font-bold">{rp(totalRevenue)}</span></div>
        <div className="flex justify-between text-sm"><span>Total biaya:</span><span className="font-bold">{rp(totalCost)}</span></div>
        <div className="flex justify-between text-sm font-bold"><span>Laba:</span><span>{rp(totalRevenue - totalCost)}</span></div>
      </Card>
      {error && <ErrorText>{error}</ErrorText>}
      <button className={btnCls} disabled={!entries.length || pending} onClick={submit}>
        {pending ? 'Menyimpan…' : 'Simpan Transaksi'}
      </button>
    </div>
  );
}
