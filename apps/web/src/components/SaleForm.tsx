'use client';
import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { Card, Field, inputCls } from './ui';
import { rp } from '@/lib/format';
import { productCategories, productCategoryLabel } from '@/lib/products';
import { todayInJakarta } from '@/lib/period';
import { closeCashierSessionAction, reopenCashierSessionAction, startCashierSessionAction } from '@/app/actions';
import type { BranchStock, CashierSession, Product, ProductCategory, StockRestock } from '@/lib/types';
import { cashierCartStorageKey, type CashierCartDraft, type CashierCartSelection } from '@/lib/cashier-cart';
import CashierStockEditor from './CashierStockEditor';

interface SaleFormProps {
  mode: 'session' | 'menu';
  initialBranch?: 'Okaz' | 'Madusari';
  initialDate?: string;
  products: Product[];
  stock: BranchStock;
  stockHistory: StockRestock[];
  cashierSessions: CashierSession[];
}

export default function SaleForm({
  mode,
  initialBranch,
  initialDate,
  products,
  stock,
  stockHistory,
  cashierSessions,
}: SaleFormProps) {
  const today = todayInJakarta();
  const [soldOn, setSoldOn] = useState(initialDate ?? today);
  const [branch, setBranch] = useState<'Okaz' | 'Madusari'>(initialBranch ?? 'Okaz');
  const [showAllBranches, setShowAllBranches] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'cashless'>('cash');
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
  const [sessions, setSessions] = useState(cashierSessions);
  const [historyBranchFilter, setHistoryBranchFilter] = useState<'all' | 'Okaz' | 'Madusari'>('all');
  const [sessionError, setSessionError] = useState('');
  const [sessionPending, startSessionTransition] = useTransition();
  const [closingStock, setClosingStock] = useState(stock[branch] ?? { 'dimsum-kukus': 0, 'dimsum-goreng': 0 });
  const [openingStock, setOpeningStock] = useState(stock[branch] ?? { 'dimsum-kukus': 0, 'dimsum-goreng': 0 });
  const currentSession = sessions.find((session) => session.branch === branch && session.sessionDate === soldOn);
  const activeBranchSession = sessions.find((session) => session.branch === branch && session.status === 'open');
  const latestBranchSession = sessions
    .filter((session) => session.branch === branch)
    .sort((left, right) => right.sessionDate.localeCompare(left.sessionDate))[0];
  const canReopenSession = currentSession?.status === 'closed'
    && currentSession.sessionDate === today
    && latestBranchSession?.id === currentSession.id
    && !activeBranchSession;
  const sessionIsOpen = currentSession?.status === 'open';
  const sessionIsOverdue = sessionIsOpen && currentSession.sessionDate < today;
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
        const draft = JSON.parse(saved) as Partial<CashierCartDraft> & {
          paymentMethod?: 'cash' | 'cashless' | 'transfer' | 'ewallet';
        };
        if (draft.items) setItems(draft.items);
        setFreeAddOnSelections(Object.fromEntries(
          Object.entries(draft.items ?? {})
            .filter(([, selection]) => Boolean(selection.freeAddOnId))
            .map(([productId, selection]) => [productId, selection.freeAddOnId!]),
        ));
        if (!initialDate && draft.soldOn) setSoldOn(draft.soldOn);
        if (!initialBranch && (draft.branch === 'Okaz' || draft.branch === 'Madusari')) setBranch(draft.branch);
        if (draft.paymentMethod === 'cash') setPaymentMethod('cash');
        else if (draft.paymentMethod) setPaymentMethod('cashless');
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
  }, [initialBranch, initialDate]);

  useEffect(() => {
    const branchStock = stock[branch] ?? { 'dimsum-kukus': 0, 'dimsum-goreng': 0 };
    setStockValues(branchStock);
    setClosingStock(branchStock);
    setOpeningStock(branchStock);
  }, [stock, branch]);

  useEffect(() => {
    if (!hydrated) return;
    const draft: CashierCartDraft = {
      items,
      ...(sessionIsOpen ? { sessionId: currentSession.id } : {}),
      soldOn,
      sessionName: 'Sesi Harian',
      branch,
      paymentMethod,
      notes,
    };
    window.sessionStorage.setItem(cashierCartStorageKey, JSON.stringify(draft));
  }, [hydrated, items, currentSession, sessionIsOpen, soldOn, branch, paymentMethod, notes]);

  function updateItemQuantity(productId: string, delta: number) {
    if (!sessionIsOpen) return;
    const product = products.find((candidate) => candidate.id === productId);
    const requiresFreeAddOn = product?.category !== 'add-ons' && addOnProducts.length > 0;
    const selectedFreeAddOn = freeAddOnSelections[productId];
    if (delta > 0 && requiresFreeAddOn && !selectedFreeAddOn) {
      setAddOnRequiredErrors((current) => ({ ...current, [productId]: true }));
      return;
    }
    if (delta > 0 && product && product.category !== 'add-ons' && product.productType !== 'add-on') {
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
    if (!sessionIsOpen) return;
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

  const startSession = () => startSessionTransition(async () => {
    const result = await startCashierSessionAction({ branch, sessionDate: soldOn, openingStock });
    if (!result.ok) {
      setSessionError(result.error);
      return;
    }
    setSessions((current) => [...current.filter((session) => session.id !== result.session.id), result.session]);
    setStockValues(result.session.openingStock);
    setClosingStock(result.session.openingStock);
    setSessionError('');
  });

  const closeSession = () => {
    if (!currentSession) return;
    startSessionTransition(async () => {
      const result = await closeCashierSessionAction({ sessionId: currentSession.id, closingStock });
      if (!result.ok) {
        setSessionError(result.error);
        return;
      }
      setSessions((current) => current.map((session) =>
        session.id === result.session.id ? result.session : session));
      setStockValues(result.session.closingStock ?? closingStock);
      setSessionError('');
    });
  };

  const reopenSession = () => {
    if (!currentSession || !canReopenSession) return;
    startSessionTransition(async () => {
      const result = await reopenCashierSessionAction(currentSession.id);
      if (!result.ok) {
        setSessionError(result.error);
        return;
      }
      setSessions((current) => current.map((session) =>
        session.id === result.session.id ? result.session : session));
      setStockValues(stock[branch]);
      setClosingStock(stock[branch]);
      setSessionError('');
    });
  };

  const visibleSessionHistory = sessions
    .filter((session) => historyBranchFilter === 'all' || session.branch === historyBranchFilter)
    .sort((left, right) => right.sessionDate.localeCompare(left.sessionDate));
  const branchOverview = (['Okaz', 'Madusari'] as const).map((branchName) => {
    const activeSession = sessions.find((session) => session.branch === branchName && session.status === 'open');
    const selectedDateSession = sessions.find((session) =>
      session.branch === branchName && session.sessionDate === soldOn);
    return {
      branch: branchName,
      session: activeSession ?? selectedDateSession,
      isOverdue: Boolean(activeSession && activeSession.sessionDate < today),
      stock: branchName === branch ? stockValues : stock[branchName],
    };
  });

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">{mode === 'session' ? 'Sesi kasir' : 'Pilih menu'}</h2>
            <p className="text-sm text-neutral-500">
              {mode === 'session' ? 'Mulai atau tutup sesi harian untuk cabang.' : 'Tambah produk dan pilihan add-on ke transaksi.'}
            </p>
          </div>
          {mode === 'menu' && (
            <Link href="/sales/cashier/cart" className="shrink-0 border border-red-700 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">
              Keranjang ({cartEntries.length})
            </Link>
          )}
        </div>
        {mode === 'session' ? (
          <>
            <div className="grid gap-3 md:grid-cols-2">
              <Field label="Tanggal sesi">
                <input className={inputCls} type="date" value={soldOn} onChange={(event) => setSoldOn(event.target.value)} />
              </Field>
              <Field label="Branch">
            <select
              className={inputCls}
              value={showAllBranches ? 'all' : branch}
              onChange={(event) => {
                if (event.target.value === 'all') {
                  setShowAllBranches(true);
                  return;
                }
                setShowAllBranches(false);
                setBranch(event.target.value as typeof branch);
              }}
            >
              <option value="all">Semua cabang</option>
                  <option value="Okaz">Okaz</option>
                  <option value="Madusari">Madusari</option>
                </select>
              </Field>
            </div>
            <div className="grid items-end gap-3 md:grid-cols-12">
              <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900 md:col-span-12">
            {showAllBranches ? (
              <div className="space-y-3">
                <div>
                  <p className="text-sm font-bold">Ringkasan sesi semua cabang</p>
                  <p className="text-xs text-neutral-500">Pilih cabang untuk mengelola stok atau sesi hariannya.</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {branchOverview.map(({ branch: branchName, session, isOverdue, stock: branchStock }) => (
                    <article
                      key={branchName}
                      className={`rounded-lg border p-3 ${
                        isOverdue
                          ? 'border-red-200 bg-red-50/60 dark:border-red-900 dark:bg-red-950/20'
                          : 'border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-950'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold">{branchName}</h3>
                          <p className="mt-1 text-xs text-neutral-500">
                            {session
                              ? `${session.status === 'open' ? 'Sesi terbuka' : 'Sesi ditutup'} · ${session.sessionDate}`
                              : `Belum ada sesi · ${soldOn}`}
                          </p>
                          {isOverdue && (
                            <p className="mt-1 text-xs font-semibold text-amber-800 dark:text-amber-300">
                              Lewat hari: catat penjualan dan tuntaskan sesi ini.
                            </p>
                          )}
                        </div>
                        <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${isOverdue ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200' : session?.status === 'open' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200' : 'bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-300'}`}>
                          {isOverdue ? 'LEWAT HARI' : session?.status === 'open' ? 'TERBUKA' : session ? 'DITUTUP' : 'BELUM DIMULAI'}
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                        {(['dimsum-kukus', 'dimsum-goreng'] as const).map((type) => (
                          <div key={type} className="rounded-md bg-neutral-50 p-2 dark:bg-neutral-900">
                            <p className="text-neutral-500">{type === 'dimsum-kukus' ? 'Kukus' : 'Goreng'}</p>
                            <p className="mt-1 font-bold tabular-nums">{branchStock[type]} pcs</p>
                          </div>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="mt-3 w-full rounded-md border border-red-700 px-3 py-2 text-xs font-bold text-red-800 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/30"
                        onClick={() => {
                          setBranch(branchName);
                          if (session) setSoldOn(session.sessionDate);
                          setShowAllBranches(false);
                        }}
                      >
                        Kelola {branchName}
                      </button>
                    </article>
                  ))}
                </div>
              </div>
            ) : (
              <>
            {activeBranchSession && activeBranchSession.id !== currentSession?.id ? (
              <div className="space-y-2">
                <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                  Ada sesi {branch} yang masih terbuka pada {activeBranchSession.sessionDate}.
                </p>
                {activeBranchSession.sessionDate < today && (
                  <p className="text-xs text-amber-800 dark:text-amber-300">
                    Sesi ini sudah melewati harinya. Catat semua penjualan untuk tanggal sesi tersebut, lalu tutup agar pendapatan dan stok tercatat dengan benar.
                  </p>
                )}
                {currentSession?.status === 'closed' && (
                  <p className="text-xs text-neutral-600 dark:text-neutral-300">
                    Sesi {soldOn} sudah ditutup. Tutup sesi yang masih terbuka terlebih dahulu sebelum membuka sesi lain.
                  </p>
                )}
                <button
                  type="button"
                  className="text-xs font-semibold text-red-800 underline dark:text-red-300"
                  onClick={() => setSoldOn(activeBranchSession.sessionDate)}
                >
                  Lihat dan lanjutkan sesi {activeBranchSession.sessionDate}
                </button>
              </div>
            ) : currentSession?.status === 'open' ? (
              <div className={`space-y-3 rounded-xl border p-4 ${
                sessionIsOverdue
                  ? 'border-red-200 bg-red-50/60 dark:border-red-900 dark:bg-red-950/20'
                  : 'border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/20'
              }`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className={`text-base font-bold ${sessionIsOverdue ? 'text-red-900 dark:text-red-200' : 'text-emerald-900 dark:text-emerald-200'}`}>{branch} · Sesi aktif</p>
                    <p className={`mt-0.5 text-xs ${sessionIsOverdue ? 'text-red-800/70 dark:text-red-200/70' : 'text-emerald-800/70 dark:text-emerald-200/70'}`}>
                      Dibuka pukul {new Date(currentSession.openedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <span className={`rounded-full border px-3 py-1 text-[10px] font-bold tracking-wide ${
                    sessionIsOverdue
                      ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200'
                      : 'border-emerald-300 bg-white text-emerald-800 dark:border-emerald-800 dark:bg-neutral-950 dark:text-emerald-200'
                  }`}>
                    {sessionIsOverdue ? 'LEWAT HARI' : 'TERBUKA'}
                  </span>
                </div>
                {sessionIsOverdue && (
                  <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                    Sesi tanggal {currentSession.sessionDate} sudah melewati harinya. Segera catat semua penjualan pada sesi ini, lalu tutup sesi agar pendapatan dan stok tercatat dengan benar.
                  </p>
                )}
                <div className="grid grid-cols-2 gap-3">
                  {(['dimsum-kukus', 'dimsum-goreng'] as const).map((type) => (
                    <div key={type} className="rounded-lg border border-emerald-100 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-950">
                      <p className="text-xs font-semibold text-neutral-500">{type === 'dimsum-kukus' ? 'Dimsum Kukus' : 'Dimsum Goreng'}</p>
                      <p className="mt-2 text-xl font-black tabular-nums text-red-800 dark:text-red-300">
                        {stockValues[type]} <span className="text-xs font-semibold">pcs tersisa</span>
                      </p>
                      <p className="mt-1 text-[11px] text-neutral-500">Stok awal {currentSession.openingStock[type]} pcs</p>
                    </div>
                  ))}
                </div>
                <Link
                  href={`/sales/cashier/menu?branch=${branch}&date=${soldOn}`}
                  className="inline-flex w-full items-center justify-center rounded-lg bg-red-700 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-800"
                >
                  Lanjut pilih menu
                </Link>
                <details className="group rounded-lg border border-emerald-200 bg-white dark:border-emerald-900 dark:bg-neutral-950">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 text-xs font-bold text-neutral-700 marker:hidden dark:text-neutral-200">
                    <span>Pengaturan stok & penutupan sesi</span>
                    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180">
                      <path d="m5 7.5 5 5 5-5" />
                    </svg>
                  </summary>
                  <div className="space-y-3 border-t border-neutral-100 p-3 dark:border-neutral-800">
                    <CashierStockEditor
                      stock={stock}
                      branch={branch}
                      sessionId={currentSession.id}
                      sessionDate={soldOn}
                      history={stockHistory}
                      onChange={(productType, quantity) => {
                        setStockValues((current) => ({ ...current, [productType]: quantity }));
                        setClosingStock((current) => ({ ...current, [productType]: quantity }));
                      }}
                    />
                    <details className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-900">
                      <summary className="cursor-pointer text-xs font-bold text-red-800 dark:text-red-300">Tutup sesi dan hitung stok fisik</summary>
                      <div className="mt-3 space-y-3">
                        <p className="text-xs text-neutral-500">Masukkan stok yang benar-benar tersisa untuk dicatat sebagai saldo awal sesi berikutnya.</p>
                        <div className="grid grid-cols-2 gap-3">
                          {(['dimsum-kukus', 'dimsum-goreng'] as const).map((type) => (
                            <Field key={type} label={`${type === 'dimsum-kukus' ? 'Kukus' : 'Goreng'} tersisa`}>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                className={inputCls}
                                value={closingStock[type]}
                                onChange={(event) => setClosingStock((current) => ({
                                  ...current,
                                  [type]: Math.max(0, Number(event.target.value)),
                                }))}
                              />
                            </Field>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="w-full rounded-lg bg-red-700 px-3 py-2.5 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-50"
                          disabled={sessionPending}
                          onClick={closeSession}
                        >
                          {sessionPending ? 'Menyimpan…' : 'Konfirmasi tutup sesi'}
                        </button>
                      </div>
                    </details>
                  </div>
                </details>
              </div>
            ) : currentSession?.status === 'closed' ? (
              <div className="space-y-2">
                <p className="text-sm font-bold text-neutral-800 dark:text-neutral-100">Sesi {branch} sudah ditutup</p>
                <p className="text-xs text-neutral-500">Stok penutupan: Kukus {currentSession.closingStock?.['dimsum-kukus'] ?? 0} pcs · Goreng {currentSession.closingStock?.['dimsum-goreng'] ?? 0} pcs</p>
                {canReopenSession ? (
                  <button
                    type="button"
                    className="bg-red-700 px-3 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                    disabled={sessionPending}
                    onClick={reopenSession}
                  >
                    {sessionPending ? 'Membuka kembali…' : 'Buka kembali sesi hari ini'}
                  </button>
                ) : (
                  <p className="text-xs text-neutral-500">
                    Sesi ini tidak dapat dibuka kembali karena ada sesi cabang yang masih terbuka atau sesi setelah tanggal ini.
                  </p>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold">Sesi {branch} belum dimulai</p>
                  <p className="text-xs text-neutral-500">Saldo sesi terakhir sudah terisi. Hitung stok fisik, sesuaikan jika perlu, lalu mulai sesi {soldOn}.</p>
                </div>
                <div className="grid w-full grid-cols-2 gap-3">
                  {(['dimsum-kukus', 'dimsum-goreng'] as const).map((type) => (
                    <Field key={type} label={`Saldo awal ${type === 'dimsum-kukus' ? 'Kukus' : 'Goreng'} (pcs)`}>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className={inputCls}
                        value={openingStock[type]}
                        onChange={(event) => setOpeningStock((current) => ({
                          ...current,
                          [type]: Math.max(0, Number(event.target.value)),
                        }))}
                      />
                    </Field>
                  ))}
                </div>
                <button
                  type="button"
                  className="bg-red-700 px-3 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
                  disabled={sessionPending || Boolean(activeBranchSession) || soldOn > todayInJakarta()}
                  onClick={startSession}
                >
                  {sessionPending ? 'Memulai…' : 'Mulai Sesi'}
                </button>
                {soldOn > today && (
                  <p className="w-full text-xs text-amber-800">Sesi untuk tanggal mendatang belum dapat dimulai.</p>
                )}
              </div>
            )}
            {sessionError && <p role="alert" className="mt-2 text-xs font-semibold text-red-700">{sessionError}</p>}
            {sessions.length > 0 && (
              <details className="mt-3 rounded-lg border border-neutral-200 bg-white p-3 dark:border-neutral-800 dark:bg-neutral-950">
                <summary className="cursor-pointer text-xs font-semibold">Riwayat sesi cabang</summary>
                <label className="mt-3 block text-[11px] font-semibold text-neutral-500">
                  Tampilkan
                  <select
                    className={`${inputCls} mt-1 text-xs`}
                    value={historyBranchFilter}
                    onChange={(event) => setHistoryBranchFilter(event.target.value as typeof historyBranchFilter)}
                  >
                    <option value="all">Semua cabang</option>
                    <option value="Okaz">Okaz</option>
                    <option value="Madusari">Madusari</option>
                  </select>
                </label>
                {visibleSessionHistory.length ? (
                  <ul className="mt-2 divide-y divide-neutral-100 dark:divide-neutral-800">
                    {visibleSessionHistory.slice(0, 12).map((session) => (
                      <li key={session.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                        <div>
                          <p className="font-semibold">{session.branch} · {session.sessionDate}</p>
                          <p className={session.status === 'open'
                            ? session.sessionDate < today ? 'text-amber-700' : 'text-emerald-700'
                            : 'text-neutral-500'}>
                            {session.status === 'open'
                              ? session.sessionDate < today ? 'Terbuka · Lewat hari' : 'Terbuka'
                              : 'Ditutup'}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="font-semibold text-red-800 underline dark:text-red-300"
                          onClick={() => {
                            if (session.branch !== 'Okaz' && session.branch !== 'Madusari') return;
                            setBranch(session.branch);
                            setSoldOn(session.sessionDate);
                          }}
                        >
                          Lihat
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs text-neutral-500">Belum ada sesi untuk filter cabang ini.</p>
                )}
              </details>
            )}
                </>
              )}
              </div>
            </div>
          </>
        ) : (
          <div className={`space-y-3 rounded-lg p-3 ${
            sessionIsOverdue ? 'bg-red-50/60 dark:bg-red-950/20' : 'bg-neutral-50 dark:bg-neutral-900'
          }`}>
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <p className="font-semibold">{branch} · {soldOn} · Sesi aktif</p>
              <Link
                href={`/sales/cashier?branch=${branch}&date=${soldOn}`}
                className="text-xs font-semibold text-red-800 underline dark:text-red-300"
              >
                Kembali ke sesi
              </Link>
            </div>
            {sessionIsOverdue && (
              <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                Sesi tanggal {soldOn} sudah melewati harinya. Catat semua penjualan pada sesi ini, lalu tutup agar pendapatan dan stok tercatat dengan benar.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              {(['dimsum-kukus', 'dimsum-goreng'] as const).map((type) => (
                <div key={type} className="rounded-lg border border-neutral-200 bg-white px-3 py-2 dark:border-neutral-800 dark:bg-neutral-950">
                  <p className="text-[11px] font-semibold text-neutral-500">
                    Sisa {type === 'dimsum-kukus' ? 'Kukus' : 'Goreng'}
                  </p>
                  <p className="mt-1 text-lg font-black tabular-nums text-red-800 dark:text-red-300">
                    {stockValues[type]} <span className="text-xs font-semibold">pcs</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
        {mode === 'menu' && (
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
        )}
      </Card>

      {mode === 'menu' && (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-2">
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
                    {product.category !== 'add-ons' && product.productType !== 'add-on' && (
                      <p className="mt-1 text-xs font-semibold text-neutral-500">
                        Stok tersedia: {stockValues[product.productType]} pcs
                      </p>
                    )}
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
                        className="h-8 w-8 bg-red-700 text-lg font-bold text-white hover:bg-red-800 disabled:opacity-40"
                        disabled={!sessionIsOpen}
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
      )}

      {mode === 'menu' && showCartPopup && (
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
