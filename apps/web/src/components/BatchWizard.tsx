'use client';
import { useCallback, useEffect, useRef, useState, useTransition, type MouseEvent } from 'react';
import { chickenLot, costBatch, parseDecimal, pricePerUnit, scaleRecipe, type Kind } from '@dimari/domain';
import { completeBatchDraftAction, deleteBatchDraftAction, recordBatchDraftPrintAction, saveBatchDraftAction } from '@/app/actions';
import BatchCostBreakdown from './BatchCostBreakdown';
import NumericInput from './NumericInput';
import PeriodLink from './PeriodLink';
import PriceChangeIndicator from './PriceChangeIndicator';
import { Card, ErrorText, Field, Hint, btn2Cls, btnCls, inputCls } from './ui';
import { num1, numQty, rp, rp2, shortDate } from '@/lib/format';
import type { BatchCostLine, BatchDraft } from '@/lib/types';
import { isVolatileIngredient } from '@/lib/volatile-ingredients';

type Ing = { id: string; name: string; kind: Kind; pricePerBase: number; basePrice: number; gramsPerKgChicken: number; pricedOn?: string };
type Sup = { id: string; name: string; avgYieldPct: number };
type Done = { code: string; madeOn: string; hppIsian: number; hppInclSkin: number; totalCost: number };
type WizardProgress = {
  version: 1;
  savedAt: number;
  step: 1 | 2;
  supplierId: string;
  pricePerKg: string;
  raw: string;
  use: string;
  usedG: string;
  qty: Record<string, string>;
  batchDate: string;
};
const wizardProgressKey = 'dimari-production-wizard-progress';
const wizardProgressLifetime = 12 * 60 * 60 * 1000;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const qtyHasValues = (values: Record<string, string>) => Object.values(values).some((value) => value.trim().length > 0);
const n = (v: string) => { const x = parseDecimal(v); return Number.isFinite(x) ? x : 0; };
const du = (k: Kind) => (k === 'liquid' ? 'L' : k === 'count' ? 'pcs' : 'kg');
const qtyUnit = (k: Kind) => (k === 'liquid' ? 'ml' : k === 'count' ? 'pcs' : 'gr');
const localDate = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const estimateDraftIsian = (draft: BatchDraft, items: Ing[]) =>
  draft.usedG * (draft.totalCost / draft.usableG) +
  items.reduce((sum, item) => sum + (draft.qty[item.id] ?? 0) * (draft.itemPrices[item.id] ?? 0), 0);

function VolatilePriceSnapshot({ draft, items }: { draft: BatchDraft; items: Ing[] }) {
  const volatileItems = items.filter((item) => isVolatileIngredient(item.name) && (draft.qty[item.id] ?? 0) > 0);
  if (!volatileItems.length) return null;

  return (
    <details className="mt-3 overflow-hidden rounded-lg border border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
      <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold">
        Harga snapshot bahan berubah <span className="ml-1 text-xs font-normal">({num1(volatileItems.length)} bahan)</span>
      </summary>
      <div className="border-t border-amber-200 px-3 py-2.5 dark:border-amber-800">
        <p className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">Harga ini dikunci saat racikan disimpan dan dipakai untuk HPP batch ini.</p>
        <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {volatileItems.map((item) => {
            const unit = du(item.kind);
            const snapshotPrice = draft.itemPrices[item.id] ?? 0;
            const currentPrice = item.pricePerBase;
            const snapshotDisplayPrice = pricePerUnit(snapshotPrice, unit);
            const currentDisplayPrice = pricePerUnit(currentPrice, unit);
            const hasChanged = Math.round(snapshotDisplayPrice) !== Math.round(currentDisplayPrice);
            return (
              <li key={item.id} className="flex items-start justify-between gap-2 rounded-md bg-white/80 px-2.5 py-2 text-xs dark:bg-neutral-900/70">
                <span className="font-medium">{item.name}</span>
                <span className="shrink-0 text-right font-semibold">
                  {rp(snapshotDisplayPrice)}/{unit}
                  {hasChanged && <span className="block font-normal text-amber-800 dark:text-amber-300">Master: {rp(currentDisplayPrice)}/{unit}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}

export default function BatchWizard({ items, skinPrice, skinName, suppliers, lastHpp, nextCode, pendingDrafts }:
  { items: Ing[]; skinPrice: number; skinName: string; suppliers: Sup[]; lastHpp: number | null; nextCode: string; pendingDrafts: BatchDraft[] }) {
  const [step, setStep] = useState(1);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [pricePerKg, setPricePerKg] = useState(''); const [raw, setRaw] = useState(''); const [use, setUse] = useState('');
  const [usedG, setUsedG] = useState(''); const [pcs, setPcs] = useState('');
  const [qty, setQty] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState(pendingDrafts);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [printDate, setPrintDate] = useState(localDate);
  const [batchDate, setBatchDate] = useState(localDate);
  const [err, setErr] = useState(''); const [notice, setNotice] = useState(''); const [done, setDone] = useState<Done | null>(null);
  const [pending, start] = useTransition();
  const [restoreComplete, setRestoreComplete] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const restoreAttempted = useRef(false);

  const persistProgress = useCallback(() => {
    const hasProgress = step !== 1 || Boolean(pricePerKg || raw || use || usedG || qtyHasValues(qty))
      || batchDate !== localDate() || supplierId !== (suppliers[0]?.id ?? '');
    try {
      if (!hasProgress || activeDraftId || done) {
        window.sessionStorage.removeItem(wizardProgressKey);
      } else {
        const progress: WizardProgress = {
          version: 1,
          savedAt: Date.now(),
          step: step === 2 ? 2 : 1,
          supplierId,
          pricePerKg,
          raw,
          use,
          usedG,
          qty,
          batchDate,
        };
        window.sessionStorage.setItem(wizardProgressKey, JSON.stringify(progress));
      }
      setStorageError(false);
      return true;
    } catch {
      setStorageError(true);
      return false;
    }
  }, [step, supplierId, pricePerKg, raw, use, usedG, qty, batchDate, suppliers, activeDraftId, done]);

  useEffect(() => {
    if (restoreAttempted.current) return;
    restoreAttempted.current = true;

    let saved: string | null;
    try {
      saved = window.sessionStorage.getItem(wizardProgressKey);
    } catch {
      setStorageError(true);
      setRestoreComplete(true);
      return;
    }
    if (!saved) {
      setRestoreComplete(true);
      return;
    }

    try {
      if (saved.length > 10000) throw new Error('Saved progress is too large.');
      const value: unknown = JSON.parse(saved);
      if (!isRecord(value) || !isRecord(value.qty)) throw new Error('Saved progress is invalid.');
      const now = Date.now();
      const isShortString = (entry: unknown): entry is string => typeof entry === 'string' && entry.length <= 64;
      if (
        value.version !== 1 ||
        (value.step !== 1 && value.step !== 2) ||
        typeof value.savedAt !== 'number' ||
        !Number.isSafeInteger(value.savedAt) ||
        value.savedAt > now + 60_000 ||
        now - value.savedAt > wizardProgressLifetime ||
        !isShortString(value.supplierId) ||
        !isShortString(value.pricePerKg) ||
        !isShortString(value.raw) ||
        !isShortString(value.use) ||
        !isShortString(value.usedG) ||
        !isShortString(value.batchDate) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value.batchDate) ||
        Object.values(value.qty).some((entry) => !isShortString(entry))
      ) {
        throw new Error('Saved progress is invalid or expired.');
      }

      const savedQty = value.qty;
      const restoredQty = Object.fromEntries(items.map((item) => {
        const savedValue = savedQty[item.id];
        return [item.id, typeof savedValue === 'string' ? savedValue : ''];
      }));
      setSupplierId(suppliers.some((supplier) => supplier.id === value.supplierId) ? value.supplierId : suppliers[0]?.id ?? '');
      setPricePerKg(value.pricePerKg);
      setRaw(value.raw);
      setUse(value.use);
      setUsedG(value.usedG);
      setQty(restoredQty);
      setBatchDate(value.batchDate);
      setStep(value.step === 2 ? 2 : 1);
      setNotice('Isian produksi dipulihkan. Cek harga Master terbaru sebelum menyimpan racikan.');
    } catch {
      setErr('Progres produksi sementara tidak dapat dipulihkan. Periksa kembali data sebelum melanjutkan.');
    } finally {
      try {
        window.sessionStorage.removeItem(wizardProgressKey);
      } catch {
        setStorageError(true);
      }
      setRestoreComplete(true);
    }
  }, [items, suppliers]);

  useEffect(() => {
    if (!restoreComplete) return;
    persistProgress();
  }, [restoreComplete, persistProgress]);

  const preserveProgress = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!persistProgress()) event.preventDefault();
  };

  const activeDraft = drafts.find((draft) => draft.id === activeDraftId);
  const sup = suppliers.find((s) => s.id === supplierId);
  const total = (n(raw) / 1000) * n(pricePerKg);
  let lot: ReturnType<typeof chickenLot> | null = null;
  try { lot = chickenLot({ totalCost: total, rawG: n(raw), usableG: n(use) }); } catch { lot = null; }
  const usableErr = n(use) > n(raw) && n(raw) > 0;
  const fillStd = (chicken: number) => setQty(Object.fromEntries(scaleRecipe(items.map((i) => ({ itemId: i.id, gramsPerKgChicken: i.gramsPerKgChicken })), chicken).map((r) => [r.itemId, r.qty ? String(r.qty) : ''])));

  const lines = items.map((i) => ({ i, q: n(qty[i.id] ?? '') })).filter((l) => l.q > 0);
  const missing = lines.filter((l) => l.i.pricePerBase <= 0).map((l) => l.i.name);
  const chickenCost = lot ? n(usedG) * lot.costPerG : 0;
  const isianNow = chickenCost + lines.reduce((a, l) => a + l.q * l.i.pricePerBase, 0);
  const pc = Math.round(n(pcs));
  const printedPcs = activeDraft?.printRuns.reduce((sum, run) => sum + run.pcs, 0) ?? 0;
  const totalPcs = printedPcs + pc;
  const draftIsianEstimate = activeDraft ? estimateDraftIsian(activeDraft, items) : 0;
  const draftSkinEstimate = activeDraft ? totalPcs * activeDraft.skinPrice : 0;
  const draftBreakdown: BatchCostLine[] = activeDraft ? [
    {
      itemId: 'chicken',
      name: 'Ayam bersih',
      kind: 'weight',
      quantity: activeDraft.usedG,
      pricePerBase: activeDraft.totalCost / activeDraft.usableG,
      subtotal: activeDraft.usedG * (activeDraft.totalCost / activeDraft.usableG),
    },
    ...items.filter((item) => (activeDraft.qty[item.id] ?? 0) > 0).map((item) => {
      const quantity = activeDraft.qty[item.id];
      const pricePerBase = activeDraft.itemPrices[item.id] ?? 0;
      return {
        itemId: item.id,
        name: item.name,
        kind: item.kind,
        quantity,
        pricePerBase,
        subtotal: quantity * pricePerBase,
      };
    }),
    {
      itemId: 'skin',
      name: skinName,
      kind: 'count',
      quantity: totalPcs,
      pricePerBase: activeDraft.skinPrice,
      subtotal: totalPcs * activeDraft.skinPrice,
    },
  ] : [];
  const cost = activeDraft && totalPcs > 0
    ? costBatch({
        chicken: { usedG: activeDraft.usedG, costPerG: activeDraft.totalCost / activeDraft.usableG },
        pcs: totalPcs,
        lines: [
          ...items.filter((i) => (activeDraft.qty[i.id] ?? 0) > 0).map((i) => ({
            qty: activeDraft.qty[i.id],
            unitCost: activeDraft.itemPrices[i.id] ?? 0,
          })),
          { qty: totalPcs, unitCost: activeDraft.skinPrice, group: 'skin' as const },
        ],
      })
    : null;

  const saveRecipe = () => start(async () => {
    setErr(''); setNotice('');
    const result = await saveBatchDraftAction({
      supplierId, totalCost: total, rawG: n(raw), usableG: n(use), usedG: n(usedG),
      madeOn: batchDate,
      qty: Object.fromEntries(Object.entries(qty).map(([id, value]) => [id, n(value)])),
    });
    if (result.ok) {
      setDrafts((current) => [result.draft, ...current]);
      setSupplierId(suppliers[0]?.id ?? '');
      setPricePerKg(''); setRaw(''); setUse(''); setUsedG(''); setQty({});
      setBatchDate(localDate());
      setStep(1);
      setNotice(`Racikan tersimpan. Harga bahan sudah dicatat untuk racikan ini.`);
    } else setErr(result.error);
  });

  const continueDraft = (draft: BatchDraft) => {
    setActiveDraftId(draft.id);
    setPcs('');
    setPrintDate(localDate());
    setBatchDate(draft.madeOn ?? draft.printRuns.map((run) => run.date).sort().at(-1) ?? draft.createdOn);
    setErr('');
    setStep(3);
  };

  const recordPrint = () => start(async () => {
    if (!activeDraft) return;
    setErr(''); setNotice('');
    const result = await recordBatchDraftPrintAction({
      draftId: activeDraft.id,
      printRun: { date: printDate, pcs: pc },
    });
    if (result.ok) {
      setDrafts((current) => current.map((draft) => draft.id === result.draft.id ? result.draft : draft));
      setPcs('');
      setPrintDate(localDate());
      setNotice(`Cetak ${pc} pcs pada ${shortDate(printDate)} berhasil dicatat. Racikan masih bisa dilanjutkan.`);
    } else setErr(result.error);
  });

  const removeDraft = (draft: BatchDraft) => {
    const printedPcs = draft.printRuns.reduce((sum, run) => sum + run.pcs, 0);
    if (!window.confirm(`Hapus racikan tersimpan ini beserta ${num1(draft.printRuns.length)} sesi cetak (${num1(printedPcs)} pcs)?`)) return;
    setErr(''); setNotice('');
    start(async () => {
      const result = await deleteBatchDraftAction(draft.id);
      if (result.ok) {
        setDrafts((current) => current.filter((item) => item.id !== draft.id));
        if (activeDraftId === draft.id) {
          setActiveDraftId(null);
          setStep(1);
        }
        setNotice('Racikan dan riwayat sesi cetaknya berhasil dihapus.');
      } else setErr(result.error);
    });
  };

  const printDraft = () => start(async () => {
    if (!activeDraft) return;
    setErr(''); setNotice('');
    const result = await completeBatchDraftAction({
      draftId: activeDraft.id,
      madeOn: batchDate,
      ...(pc > 0 ? { finalPrint: { date: printDate, pcs: pc } } : {}),
    });
    if (result.ok) {
      setDrafts((current) => current.filter((draft) => draft.id !== activeDraft.id));
      setDone({ code: result.code, madeOn: result.madeOn, hppIsian: result.hppIsian, hppInclSkin: result.hppInclSkin, totalCost: result.totalCost });
      setActiveDraftId(null);
    } else setErr(result.error);
  });

  const startAnother = () => {
    setDone(null); setActiveDraftId(null); setStep(1); setPcs(''); setBatchDate(localDate()); setErr(''); setNotice('');
  };

  if (done) return (
    <Card className="space-y-3">
      <p className="font-bold text-emerald-700 dark:text-emerald-400">Batch {done.code} tersimpan · {shortDate(done.madeOn)}</p>
      <div className="border border-amber-100 bg-amber-50 p-2">
        <div className="flex justify-between gap-2 text-sm"><span>Estimasi total biaya produksi</span><b>{rp(done.totalCost)}</b></div>
      </div>
      <div className="flex justify-between text-sm"><span>HPP isian per pcs</span><b>{rp(done.hppIsian)}</b></div>
      <div className="flex justify-between text-sm"><span>HPP termasuk kulit</span><b>{rp(done.hppInclSkin)}</b></div>
      <PeriodLink href="/history" className={`${btnCls} block text-center`}>Lihat riwayat</PeriodLink>
      <button className={btn2Cls} onClick={startAnother}>Lihat racikan lain</button>
    </Card>
  );

  return (
    <>
      {storageError && <p role="alert" className="border border-red-200 bg-red-50 p-3 text-sm text-red-800">Browser tidak dapat menyimpan progres sementara. Tetap di halaman produksi agar isian tidak hilang.</p>}
      {notice && <p role="status" className="border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {err && !activeDraft && <ErrorText>{err}</ErrorText>}
      {drafts.length > 0 && (
        <Card className="space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-bold">Racikan belum selesai</h2>
              <Hint>Catat setiap sesi cetak dan selesaikan racikan setelah seluruh adonan selesai dicetak.</Hint>
            </div>
            <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
              {num1(drafts.length)} racikan
            </span>
          </div>
          {drafts.map((draft) => {
            const supplier = suppliers.find((item) => item.id === draft.supplierId)?.name ?? draft.supplierId;
            const usedIngredients = items.filter((item) => (draft.qty[item.id] ?? 0) > 0);
            const draftPcs = draft.printRuns.reduce((sum, run) => sum + run.pcs, 0);
            const draftIsianCost = estimateDraftIsian(draft, items);
            const draftTotalEstimate = draftIsianCost + draftPcs * draft.skinPrice;
            return (
              <article key={draft.id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-3 dark:border-amber-900 dark:bg-amber-950/10 sm:p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-neutral-900 dark:text-neutral-100">{supplier}</h3>
                    <p className="mt-0.5 text-sm text-neutral-500">Produksi {shortDate(draft.madeOn ?? draft.createdOn)}</p>
                  </div>
                  <span className="rounded-full border border-amber-200 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 dark:border-amber-800 dark:bg-neutral-900 dark:text-amber-200">Belum selesai</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <div className="rounded-lg border border-neutral-100 bg-white p-2.5 dark:border-neutral-800 dark:bg-neutral-900">
                    <p className="text-xs text-neutral-500">Berat ayam</p>
                    <p className="mt-1 font-semibold">{num1(draft.rawG / 1000)} kg mentah</p>
                    <p className="text-xs text-neutral-500">{num1(draft.usableG / 1000)} kg bersih</p>
                  </div>
                  <div className="rounded-lg border border-neutral-100 bg-white p-2.5 dark:border-neutral-800 dark:bg-neutral-900">
                    <p className="text-xs text-neutral-500">Progres cetak</p>
                    <p className="mt-1 font-semibold">{num1(draftPcs)} pcs</p>
                    <p className="text-xs text-neutral-500">{num1(draft.printRuns.length)} sesi cetak</p>
                  </div>
                  <div className="col-span-2 rounded-lg border border-neutral-100 bg-white p-2.5 dark:border-neutral-800 dark:bg-neutral-900 sm:col-span-1">
                    <p className="text-xs text-neutral-500">Ayam untuk racikan</p>
                    <p className="mt-1 font-semibold">{num1(draft.usedG)} gr</p>
                  </div>
                </div>
                <div className="mt-2 rounded-lg border border-amber-100 bg-white p-3 dark:border-amber-900 dark:bg-neutral-900">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="text-sm font-medium text-neutral-600 dark:text-neutral-300">Estimasi total biaya</span>
                    <b className="text-lg text-red-800 dark:text-red-300">{rp(draftTotalEstimate)}</b>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 border-t border-neutral-100 pt-2 text-xs dark:border-neutral-800">
                    <p className="text-neutral-500">Isian <b className="ml-1 text-neutral-800 dark:text-neutral-200">{rp(draftIsianCost)}</b></p>
                    <p className="text-neutral-500">Kulit <b className="ml-1 text-neutral-800 dark:text-neutral-200">{rp(draftPcs * draft.skinPrice)}</b></p>
                  </div>
                </div>
                <details className="mt-3 rounded-lg border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
                  <summary className="cursor-pointer px-3 py-2.5 text-sm font-semibold">
                    Komposisi bahan <span className="ml-1 text-xs font-normal text-neutral-500">({num1(usedIngredients.length)} bahan)</span>
                  </summary>
                  <div className="border-t border-neutral-100 px-3 py-2 dark:border-neutral-800">
                    {usedIngredients.length ? (
                      <ul className="grid gap-1.5 sm:grid-cols-2">
                        {usedIngredients.map((item) => (
                          <li key={item.id} className="flex items-center justify-between gap-2 rounded-md bg-neutral-50 px-2.5 py-2 text-xs dark:bg-neutral-800">
                            <span className="font-medium">{item.name}</span>
                            <span className="shrink-0 text-neutral-600 dark:text-neutral-300">{num1(draft.qty[item.id])} {qtyUnit(item.kind)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-xs text-neutral-500">Tidak ada bahan tambahan.</p>
                    )}
                  </div>
                </details>
                <VolatilePriceSnapshot draft={draft} items={items} />
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button type="button" className="min-h-11 rounded-lg bg-red-700 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-red-800 disabled:opacity-50" disabled={pending} onClick={() => continueDraft(draft)}>
                    Lanjut cetak
                  </button>
                  <button type="button" className="min-h-11 rounded-lg border border-red-200 bg-white px-3 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:bg-neutral-900 dark:text-red-300 dark:hover:bg-red-950/30" disabled={pending} onClick={() => removeDraft(draft)}>
                    Hapus racikan
                  </button>
                </div>
              </article>
            );
          })}
        </Card>
      )}

      {!activeDraft && <div className="flex gap-1.5">{[1, 2].map((s) => <div key={s} className={`h-1.5 flex-1 ${s <= step ? 'bg-red-700' : 'bg-neutral-300'}`} />)}</div>}

      {!activeDraft && step === 1 && (<>
        <Card className="space-y-3">
          <h2 className="font-bold">1. Siapkan ayam</h2>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tanggal produksi"><input className={inputCls} type="date" value={batchDate} onChange={(e) => setBatchDate(e.target.value)} /></Field>
            <Field label="Nama batch (otomatis)"><input className={inputCls} value={nextCode} readOnly aria-readonly="true" /></Field>
          </div>
          <Hint>Tanggal produksi dapat diisi dengan tanggal lampau.</Hint>
          <Field label="Supplier"><select className={inputCls} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>{suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
          <Field label="Harga ayam (Rp/kg)"><NumericInput className={inputCls} allowDecimal={false} value={pricePerKg} onValueChange={setPricePerKg} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Berat mentah (gr)"><NumericInput className={inputCls} allowDecimal={false} value={raw} onValueChange={setRaw} /></Field>
            <Field label="Berat bersih (gr)"><NumericInput className={inputCls} allowDecimal={false} value={use} onValueChange={setUse} /></Field>
          </div>
          <Field label="Total beli ayam (Rp)">
            <div className={`${inputCls} text-neutral-700 dark:text-neutral-300`} aria-live="polite">{total > 0 ? rp(total) : 'Terhitung otomatis dari berat mentah × harga/kg'}</div>
          </Field>
          {total > 0 && (
            <p className="text-sm font-semibold text-neutral-700">
              {numQty(n(raw) / 1000)} kg mentah × {rp(n(pricePerKg))}/kg = {rp(total)}
            </p>
          )}
          {usableErr && <ErrorText>Berat bersih tidak boleh lebih besar dari berat mentah.</ErrorText>}
          {lot && (<div>
            <div className="text-2xl font-bold">Efisiensi ayam {num1(lot.yieldPct)}%</div>
            <Hint>Rata-rata {sup?.name}: {sup ? `${num1(sup.avgYieldPct)}%` : '-'} · harga efektif setelah susut {rp2(lot.costPerG)}/gr ({rp(lot.costPerG * 1000)}/kg)</Hint>
            {sup && lot.yieldPct < sup.avgYieldPct - 5 && <p className="mt-2 bg-amber-100 p-2 text-sm text-amber-900">Di bawah rata-rata {sup.name}. Cek timbangan atau kualitas kiriman.</p>}
          </div>)}
        </Card>
        <button className={btnCls} disabled={!lot} onClick={() => { if (!usedG) setUsedG(use); if (!Object.keys(qty).length) fillStd(n(usedG || use)); setStep(2); setErr(''); }}>Lanjut: racikan</button>
      </>)}

      {!activeDraft && step === 2 && (<>
        <Card className="space-y-1">
          <div className="flex items-baseline justify-between"><h2 className="font-bold">2. Racikan adonan</h2><span className="text-sm text-neutral-500">{isianNow ? `Ayam ${num1((chickenCost / isianNow) * 100)}% dari biaya` : ''}</span></div>
          <Hint>Atur takaran bahan. Harga disimpan sebagai snapshot untuk HPP racikan. Panah merah = naik, hijau = turun, garis amber = stabil (dibanding harga acuan awal).</Hint>
          <div className="grid grid-cols-2 gap-2 py-2"><button className={btn2Cls} onClick={() => fillStd(n(usedG))}>Isi resep standar</button><PeriodLink href="/master" onClick={preserveProgress} className={`${btn2Cls} text-center`}>Buka Master bahan</PeriodLink></div>
          {missing.length > 0 && <p className="bg-amber-100 p-2 text-sm text-amber-900">Belum ada harga di Master: {missing.join(', ')}.</p>}
          <div className="-mx-4 bg-amber-50 px-4 py-3">
            <div className="flex justify-between"><b>Biaya ayam untuk racikan</b><b className="text-red-700">{rp(chickenCost)}</b></div>
            <p className="mt-1 text-xs font-semibold text-neutral-700">
              {numQty(n(usedG) / 1000)} kg × {rp(lot ? lot.costPerG * 1000 : 0)}/kg = {rp(chickenCost)}
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Field label="Takaran ayam (gr)"><NumericInput className={`${inputCls} text-right`} value={usedG} onValueChange={setUsedG} /></Field>
              <div className="flex flex-col justify-end text-right text-xs text-neutral-500">Harga efektif ayam<b className="py-2 text-sm text-neutral-900">{lot ? `${rp(lot.costPerG * 1000)}/kg` : '-'}</b></div>
            </div>
          </div>
          {(['volatile', 'other'] as const).map((group) => {
            const groupedItems = items.filter((item) => isVolatileIngredient(item.name) === (group === 'volatile'));
            if (!groupedItems.length) return null;
            return (
              <section key={group} className={group === 'volatile' ? '-mx-4 mb-2 border-y border-amber-300 bg-amber-50 px-4 py-2 dark:border-amber-700 dark:bg-amber-950/30' : 'mt-2'}>
                <h3 className={`mb-1 text-xs font-black uppercase tracking-wide ${group === 'volatile' ? 'text-amber-900 dark:text-amber-300' : 'text-neutral-500'}`}>
                  {group === 'volatile' ? 'Bahan dengan harga mudah berubah' : 'Bahan lainnya'}
                </h3>
                {group === 'volatile' && (
                  <p className="mb-2 border border-amber-300 bg-white p-2 text-xs leading-relaxed text-amber-950 dark:bg-neutral-900">
                    Cek harga Master sebelum menyimpan. Harga di bawah akan dikunci untuk racikan ini dan dipakai menghitung HPP, termasuk jika proses cetak dilanjutkan nanti.
                  </p>
                )}
                {groupedItems.map((item) => {
                  const quantity = n(qty[item.id] ?? ''); const unit = du(item.kind);
                  const totalUnitQuantity = unit === 'pcs' ? quantity : quantity / 1000;
                  const pricePerSelectedUnit = pricePerUnit(item.pricePerBase, unit);
                  const changePct = item.basePrice > 0 && item.pricePerBase > 0
                    ? (item.pricePerBase / item.basePrice - 1) * 100
                    : null;
                  return (
                    <div key={item.id} className="border-b border-neutral-200 py-3 last:border-0 dark:border-neutral-800">
                      <div className="flex justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <b>{item.name}</b>
                          {group === 'volatile' && <span className="rounded-full border border-amber-300 bg-white px-2 py-0.5 text-[9px] font-black uppercase text-amber-900 dark:border-amber-700 dark:bg-neutral-900 dark:text-amber-300">Periksa harga</span>}
                        </div>
                        <b className="shrink-0 text-red-700">{rp(quantity * item.pricePerBase)}</b>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <Field label={`Takaran (${item.kind === 'liquid' ? 'ml' : 'gr'})`}><NumericInput className={`${inputCls} text-right`} placeholder="0" value={qty[item.id] ?? ''} onValueChange={(value) => setQty({ ...qty, [item.id]: value })} /></Field>
                        <div className="flex flex-col justify-end text-right text-xs text-neutral-500">
                          Harga Master saat ini
                          <b className="py-2 text-sm text-neutral-900">{item.pricePerBase ? `${rp(pricePerUnit(item.pricePerBase, unit))}/${unit}` : 'Belum ada'}</b>
                          {item.pricePerBase > 0 && changePct !== null && (
                            <span className="flex justify-end">
                              <PriceChangeIndicator changePct={changePct} />
                            </span>
                          )}
                          {group === 'volatile' && item.pricedOn && <span className="text-[10px]">Diperbarui {shortDate(item.pricedOn)}</span>}
                        </div>
                      </div>
                      <p className="mt-1 text-right text-xs font-semibold text-neutral-700">
                        {numQty(totalUnitQuantity)} {unit} × {rp(pricePerSelectedUnit)}/{unit} = {rp(quantity * item.pricePerBase)}
                      </p>
                    </div>
                  );
                })}
              </section>
            );
          })}
          {err && <ErrorText>{err}</ErrorText>}
        </Card>
        <Card className="flex justify-between gap-2"><span>Estimasi biaya adonan · belum termasuk kulit</span><b>{rp(isianNow)}</b></Card>
        <button className={btnCls} disabled={missing.length > 0 || n(usedG) <= 0 || !lot || pending} onClick={saveRecipe}>{pending ? 'Menyimpan racikan…' : 'Simpan racikan · belum dicetak'}</button>
        <button className={btn2Cls} onClick={() => setStep(1)}>Kembali ke data ayam</button>
      </>)}

      {activeDraft && (<>
        <Card className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-red-700">RACIKAN TERSIMPAN · {shortDate(activeDraft.createdOn)}</p>
              <h2 className="mt-1 font-bold">{suppliers.find((item) => item.id === activeDraft.supplierId)?.name ?? activeDraft.supplierId}</h2>
              <Hint>Harga bahan memakai snapshot saat racikan disimpan.</Hint>
              <VolatilePriceSnapshot draft={activeDraft} items={items} />
            </div>
            <button type="button" className="border border-neutral-300 px-2 py-1 text-xs" onClick={() => { setActiveDraftId(null); setStep(1); setErr(''); }}>Kembali</button>
          </div>
          <BatchCostBreakdown lines={draftBreakdown} />
          <div className="border-t border-amber-100 pt-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Riwayat cetak</h3>
              <span className="text-sm font-bold">{num1(printedPcs)} pcs</span>
            </div>
            {activeDraft.printRuns.length ? (
              <ul className="mt-1 divide-y divide-amber-100">
                {activeDraft.printRuns.map((run, index) => (
                  <li key={`${run.date}-${index}`} className="flex justify-between py-2 text-sm">
                    <span>{shortDate(run.date)}</span><b>{num1(run.pcs)} pcs</b>
                  </li>
                ))}
              </ul>
            ) : <Hint>Belum ada sesi cetak. Catat progres setiap kali proses cetak dilakukan.</Hint>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tanggal cetak"><input className={inputCls} type="date" value={printDate} onChange={(e) => setPrintDate(e.target.value)} /></Field>
            <Field label="Hasil sesi ini (pcs)"><NumericInput className={inputCls} allowDecimal={false} value={pcs} onValueChange={setPcs} /></Field>
          </div>
          <div className="flex justify-between border-t border-amber-100 pt-3 text-sm">
            <span>Total setelah sesi ini</span><b>{num1(totalPcs)} pcs</b>
          </div>
          <div className="border border-amber-100 bg-amber-50 p-2">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold">Estimasi total biaya produksi</span>
              <b>{rp(draftIsianEstimate + draftSkinEstimate)}</b>
            </div>
            <p className="mt-1 text-xs text-neutral-500">Isian {rp(draftIsianEstimate)} · kulit {rp(draftSkinEstimate)} untuk {totalPcs} pcs</p>
          </div>
          {cost && (<div className="space-y-1 border-t border-amber-100 pt-3 text-sm">
            <div className="pt-2 text-2xl font-bold">{rp(cost.hppIsian)}</div>
            <Hint>HPP isian per pcs{lastHpp ? ` · batch terakhir ${rp(lastHpp)} (${cost.hppIsian > lastHpp ? '▲' : '▼'} ${num1(Math.abs((cost.hppIsian / lastHpp - 1) * 100))}%)` : ''}</Hint>
            <div className="flex justify-between pt-2"><span>HPP termasuk kulit</span><b>{rp(cost.hppInclSkin)}</b></div>
            <div className="flex justify-between"><span>Pcs per kg ayam bersih</span><b>{num1(cost.pcsPerKg)}</b></div>
          </div>)}
          {err && <ErrorText>{err}</ErrorText>}
        </Card>
        <button className={btn2Cls} disabled={pc <= 0 || !printDate || pending} onClick={recordPrint}>
          {pending ? 'Menyimpan progres…' : 'Catat cetak, lanjut nanti'}
        </button>
        <button className={btnCls} disabled={totalPcs <= 0 || pending} onClick={printDraft}>
          {pending ? 'Menyelesaikan batch…' : pc > 0 ? `Catat cetak terakhir & selesai · ${nextCode}` : `Selesaikan batch · ${nextCode}`}
        </button>
      </>)}
    </>
  );
}
