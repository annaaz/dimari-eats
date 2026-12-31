'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { recordSaleAction } from '@/app/actions';
import { rp } from '@/lib/format';
import { cashierCartStorageKey, type CashierCartDraft, type CashierCartSelection } from '@/lib/cashier-cart';
import { productCategoryLabel } from '@/lib/products';
import { todayInJakarta } from '@/lib/period';
import type { BranchStock, CashierSession, Product } from '@/lib/types';
import { Card, ErrorText, Field, btnCls, inputCls } from './ui';
import NumericInput from './NumericInput';

export default function CashierCartPage({
  products,
  stock,
  cashierSessions,
}: {
  products: Product[];
  stock: BranchStock;
  cashierSessions: CashierSession[];
}) {
  const router = useRouter();
  const [items, setItems] = useState<Record<string, CashierCartSelection>>({});
  const [soldOn, setSoldOn] = useState(todayInJakarta());
  const [branch, setBranch] = useState<'Okaz' | 'Madusari'>('Okaz');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'cashless'>('cash');
  const [orderPlatform, setOrderPlatform] = useState<'direct' | 'grabfood' | 'shopeefood'>('direct');
  const [cashReceived, setCashReceived] = useState('');
  const [notes, setNotes] = useState('');
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const addOnProducts = products.filter((product) => product.category === 'add-ons' && product.active);
  const activeSession = cashierSessions.find((session) =>
    session.branch === branch && session.sessionDate === soldOn && session.status === 'open');
  const sessionIsOverdue = Boolean(activeSession && activeSession.sessionDate < todayInJakarta());

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(cashierCartStorageKey);
      if (saved) {
        const draft = JSON.parse(saved) as Partial<CashierCartDraft> & {
          paymentMethod?: 'cash' | 'cashless' | 'transfer' | 'ewallet';
        };
        if (draft.items) setItems(draft.items);
        if (draft.soldOn) setSoldOn(draft.soldOn);
        if (draft.branch === 'Okaz' || draft.branch === 'Madusari') setBranch(draft.branch);
        const restoredPlatform = draft.orderPlatform === 'grabfood' || draft.orderPlatform === 'shopeefood'
          ? draft.orderPlatform
          : 'direct';
        setOrderPlatform(restoredPlatform);
        if (restoredPlatform !== 'direct') {
          setPaymentMethod('cashless');
          setCashReceived('');
        } else if (draft.paymentMethod === 'cash' || draft.paymentMethod === 'cashless') {
          setPaymentMethod(draft.paymentMethod);
          if (typeof draft.cashReceived === 'string') setCashReceived(draft.cashReceived);
        } else if (draft.paymentMethod === 'transfer' || draft.paymentMethod === 'ewallet') {
          setPaymentMethod('cashless');
        }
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
    const draft: CashierCartDraft = {
      items,
      ...(activeSession ? { sessionId: activeSession.id } : {}),
      soldOn,
      sessionName: 'Sesi Harian',
      branch,
      paymentMethod,
      orderPlatform,
      ...(cashReceived ? { cashReceived } : {}),
      notes,
    };
    window.sessionStorage.setItem(cashierCartStorageKey, JSON.stringify(draft));
  }, [hydrated, items, activeSession, soldOn, branch, paymentMethod, orderPlatform, cashReceived, notes]);

  const entries = Object.entries(items)
    .map(([productId, selection]) => ({ product: products.find((product) => product.id === productId), selection }))
    .filter((entry): entry is { product: Product; selection: CashierCartSelection } => Boolean(entry.product));
  const totalRevenue = entries.reduce((sum, entry) => sum + entry.product.price * entry.selection.quantity, 0);
  const totalCost = entries.reduce((sum, entry) => sum + entry.product.cost * entry.selection.quantity, 0);
  const cashReceivedAmount = cashReceived.trim() ? Number(cashReceived) : Number.NaN;
  const cashPaymentIsValid = paymentMethod !== 'cash' ||
    (Number.isInteger(cashReceivedAmount) && cashReceivedAmount >= totalRevenue);

  const updateQuantity = (productId: string, delta: number) => {
    const product = products.find((candidate) => candidate.id === productId);
    setItems((current) => {
      const quantity = Math.max(0, Math.min(
        product?.category === 'add-ons'
          ? Number.MAX_SAFE_INTEGER
          : stock[branch]?.[
            product && product.productType !== 'add-on' ? product.productType : 'dimsum-kukus'
          ] ?? 0,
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
    if (!activeSession) {
      setError('Mulai sesi untuk cabang dan tanggal ini dari halaman kasir sebelum menyimpan transaksi.');
      return;
    }
    const result = await recordSaleAction({
      sessionId: activeSession.id,
      soldOn,
      sessionName: 'Sesi Harian',
      branch,
      paymentMethod,
      orderPlatform,
      ...(paymentMethod === 'cash' ? { cashReceived: cashReceivedAmount } : {}),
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
      setCashReceived('');
      setError('');
      window.sessionStorage.removeItem(cashierCartStorageKey);
      const params = new URLSearchParams({ from: soldOn, to: soldOn, branch, saleId: result.sale.id });
      router.push(`/sales/history?${params.toString()}#sale-${result.sale.id}`);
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
        <Link
          href={activeSession
            ? `/sales/cashier/menu?branch=${branch}&date=${soldOn}`
            : `/sales/cashier?branch=${branch}&date=${soldOn}`}
          className="border border-neutral-300 px-3 py-2 text-sm font-semibold hover:bg-neutral-50"
        >
          Kembali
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
                  <button type="button" aria-label={`Tambah ${product.name}`} className="h-7 w-7 bg-red-700 text-white disabled:opacity-40" disabled={!activeSession || (product.category !== 'add-ons' && product.productType !== 'add-on' && selection.quantity >= (stock[branch]?.[product.productType] ?? 0))} onClick={() => updateQuantity(product.id, 1)}>+</button>
                </div>
              </div>
            </div>
          );
        }) : (
          <p className="py-8 text-center text-sm text-neutral-500">Keranjang masih kosong.</p>
        )}
      </Card>

      <Card className={`space-y-3 ${
        sessionIsOverdue ? 'border-red-200 bg-red-50/60 dark:border-red-900 dark:bg-red-950/20' : ''
      }`}>
        <h2 className="font-bold">Detail transaksi</h2>
        {sessionIsOverdue && (
          <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            Sesi tanggal {activeSession?.sessionDate} sudah melewati harinya. Pastikan semua penjualan sesi ini dicatat, lalu tutup sesi agar pendapatan dan stok tercatat dengan benar.
          </p>
        )}
        <p className={`rounded-lg px-3 py-2 text-xs font-semibold ${activeSession ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300' : 'bg-red-50 text-red-800 dark:bg-red-950/30 dark:text-red-300'}`}>
          {activeSession ? `Sesi ${branch} aktif · ${soldOn}` : `Belum ada sesi aktif untuk ${branch} · ${soldOn}`}
        </p>
        <Field label="Branch">
          <select className={inputCls} value={branch} onChange={(event) => setBranch(event.target.value as typeof branch)}>
            <option value="Okaz">Okaz</option>
            <option value="Madusari">Madusari</option>
          </select>
        </Field>
        <Field label="Tanggal">
          <input className={inputCls} type="date" value={soldOn} onChange={(event) => setSoldOn(event.target.value)} />
        </Field>
        <Field label="Platform pesanan">
          <select
            className={inputCls}
            value={orderPlatform}
            onChange={(event) => {
              const platform = event.target.value as typeof orderPlatform;
              setOrderPlatform(platform);
              if (platform !== 'direct') {
                setPaymentMethod('cashless');
                setCashReceived('');
              }
            }}
          >
            <option value="direct">Langsung</option>
            <option value="grabfood">GrabFood</option>
            <option value="shopeefood">ShopeeFood</option>
          </select>
        </Field>
        <Field label="Metode pembayaran">
          {orderPlatform === 'direct' ? (
            <select
              className={inputCls}
              value={paymentMethod}
              onChange={(event) => {
                const method = event.target.value as typeof paymentMethod;
                setPaymentMethod(method);
                if (method === 'cashless') setCashReceived('');
              }}
            >
              <option value="cash">Cash</option>
              <option value="cashless">Cashless</option>
            </select>
          ) : (
            <div className={`${inputCls} text-neutral-500`}>
              Cashless · dibayar melalui {orderPlatform === 'grabfood' ? 'GrabFood' : 'ShopeeFood'}
            </div>
          )}
        </Field>
        {paymentMethod === 'cash' && (
          <>
            <Field label="Uang diterima">
              <NumericInput
                className={inputCls}
                inputMode="numeric"
                allowDecimal={false}
                value={cashReceived}
                onValueChange={setCashReceived}
                placeholder="Masukkan uang dari pelanggan"
              />
            </Field>
            <div className="flex justify-between text-sm">
              <span>Kembalian:</span>
              <span className={`font-bold ${
                cashPaymentIsValid && cashReceived
                  ? 'text-emerald-700'
                  : cashReceived ? 'text-red-700' : ''
              }`}>
                {!cashReceived
                  ? '—'
                  : !Number.isInteger(cashReceivedAmount)
                    ? 'Masukkan jumlah rupiah bulat'
                    : cashReceivedAmount < totalRevenue
                      ? `Kurang ${rp(totalRevenue - cashReceivedAmount)}`
                      : rp(cashReceivedAmount - totalRevenue)}
              </span>
            </div>
            {cashReceived && Number.isInteger(cashReceivedAmount) && (
              <p className="text-xs text-neutral-500">
                Perhitungan: {rp(cashReceivedAmount)} − {rp(totalRevenue)} = {
                  cashReceivedAmount < totalRevenue
                    ? `−${rp(totalRevenue - cashReceivedAmount)}`
                    : rp(cashReceivedAmount - totalRevenue)
                }
              </p>
            )}
          </>
        )}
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
      <button className={btnCls} disabled={!entries.length || !activeSession || !cashPaymentIsValid || pending} onClick={submit}>
        {pending ? 'Menyimpan…' : 'Simpan Transaksi'}
      </button>
    </div>
  );
}
