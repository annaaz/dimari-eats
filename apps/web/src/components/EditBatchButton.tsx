'use client';
import { useState, useTransition } from 'react';
import { parseDecimal } from '@dimari/domain';
import { updateBatchAction } from '@/app/actions';
import NumericInput from './NumericInput';
import { ErrorText, Field, Hint, inputCls } from './ui';
import { num1, rp, rp2 } from '@/lib/format';
import type { Batch, BatchCostLine, Supplier } from '@/lib/types';

type PrintRunField = { date: string; pcs: string };
const number = (value: string) => {
  const parsed = parseDecimal(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const unit = (kind: BatchCostLine['kind']) => kind === 'liquid' ? 'ml' : kind === 'count' ? 'pcs' : 'gr';

export default function EditBatchButton({
  batch,
  suppliers,
  skinItemId,
}: {
  batch: Batch;
  suppliers: Supplier[];
  skinItemId?: string;
}) {
  const ingredientLines = batch.ingredientBreakdown?.filter((line) =>
    line.itemId !== 'chicken' && line.itemId !== skinItemId && line.itemId !== 'skin',
  ) ?? [];
  const [open, setOpen] = useState(false);
  const [madeOn, setMadeOn] = useState(batch.madeOn);
  const [supplierId, setSupplierId] = useState(batch.supplierId);
  const [totalCost, setTotalCost] = useState(String(batch.chickenTotalCost));
  const [rawG, setRawG] = useState(String(batch.rawG));
  const [usableG, setUsableG] = useState(String(batch.usableG));
  const [usedG, setUsedG] = useState(String(batch.usedG));
  const [pcs, setPcs] = useState(String(batch.pcs));
  const [qty, setQty] = useState<Record<string, string>>(() =>
    Object.fromEntries(ingredientLines.map((line) => [line.itemId, String(line.quantity)])),
  );
  const [printRuns, setPrintRuns] = useState<PrintRunField[]>(
    (batch.printRuns ?? []).map((run) => ({ date: run.date, pcs: String(run.pcs) })),
  );
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, start] = useTransition();
  const totalPcs = printRuns.length
    ? printRuns.reduce((sum, run) => sum + number(run.pcs), 0)
    : number(pcs);
  const hasSnapshot = Boolean(batch.ingredientBreakdown?.length);

  const resetForm = () => {
    setMadeOn(batch.madeOn);
    setSupplierId(batch.supplierId);
    setTotalCost(String(batch.chickenTotalCost));
    setRawG(String(batch.rawG));
    setUsableG(String(batch.usableG));
    setUsedG(String(batch.usedG));
    setPcs(String(batch.pcs));
    setQty(Object.fromEntries(ingredientLines.map((line) => [line.itemId, String(line.quantity)])));
    setPrintRuns((batch.printRuns ?? []).map((run) => ({ date: run.date, pcs: String(run.pcs) })));
    setError('');
  };

  const save = () => start(async () => {
    setError('');
    setNotice('');
    const result = await updateBatchAction({
      batchId: batch.id,
      madeOn,
      supplierId,
      totalCost: number(totalCost),
      rawG: number(rawG),
      usableG: number(usableG),
      usedG: number(usedG),
      pcs: totalPcs,
      qty: Object.fromEntries(Object.entries(qty).map(([id, value]) => [id, number(value)])),
      printRuns: printRuns.map((run) => ({ date: run.date, pcs: number(run.pcs) })),
    });
    if (result.ok) {
      setOpen(false);
      setNotice(`Batch ${batch.code} berhasil diperbarui.`);
    } else {
      setError(result.error);
    }
  });

  const removePrintRun = (index: number) => {
    setPcs(String(totalPcs));
    setPrintRuns((runs) => runs.filter((_, runIndex) => runIndex !== index));
  };

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={`edit-batch-${batch.id}`}
        className="border border-neutral-300 px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-200"
        disabled={pending}
        onClick={() => {
          if (open) resetForm();
          setOpen((value) => !value);
          setNotice('');
        }}
      >
        {open ? 'Tutup edit' : 'Edit riwayat'}
      </button>
      {notice && <p role="status" className="mt-2 text-right text-xs text-emerald-700">{notice}</p>}
      {open && (
        <section id={`edit-batch-${batch.id}`} className="mt-3 space-y-3 border border-amber-200 bg-amber-50/50 p-3 text-left">
          <h3 className="font-semibold">Edit batch {batch.code}</h3>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tanggal produksi">
              <input className={inputCls} type="date" value={madeOn} onChange={(event) => setMadeOn(event.target.value)} />
            </Field>
            <Field label="Supplier">
              <select className={inputCls} value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
                {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Total beli ayam (Rp)">
              <NumericInput className={inputCls} allowDecimal={false} value={totalCost} onValueChange={setTotalCost} />
            </Field>
            <Field label="Berat mentah (gr)">
              <NumericInput className={inputCls} allowDecimal={false} value={rawG} onValueChange={setRawG} />
            </Field>
            <Field label="Berat bersih (gr)">
              <NumericInput className={inputCls} allowDecimal={false} value={usableG} onValueChange={setUsableG} />
            </Field>
            <Field label="Ayam untuk racikan (gr)">
              <NumericInput className={inputCls} allowDecimal={false} value={usedG} onValueChange={setUsedG} />
            </Field>
          </div>

          {printRuns.length ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-neutral-600">Sesi cetak</p>
                <b className="text-sm">{num1(totalPcs)} pcs</b>
              </div>
              {printRuns.map((run, index) => (
                <div key={index} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
                  <Field label={`Tanggal sesi ${index + 1}`}>
                    <input className={inputCls} type="date" value={run.date} onChange={(event) => setPrintRuns((runs) => runs.map((item, runIndex) => runIndex === index ? { ...item, date: event.target.value } : item))} />
                  </Field>
                  <Field label="Hasil (pcs)">
                    <NumericInput className={inputCls} allowDecimal={false} value={run.pcs} onValueChange={(value) => setPrintRuns((runs) => runs.map((item, runIndex) => runIndex === index ? { ...item, pcs: value } : item))} />
                  </Field>
                  <button type="button" aria-label={`Hapus sesi cetak ${index + 1}`} className="mb-1 border border-red-200 px-2 py-2 text-xs text-red-700" onClick={() => removePrintRun(index)}>Hapus</button>
                </div>
              ))}
              <button type="button" className="text-xs font-semibold text-red-700" onClick={() => setPrintRuns((runs) => [...runs, { date: madeOn, pcs: '' }])}>
                + Tambah sesi cetak
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 items-end gap-2">
              <Field label="Total hasil produksi (pcs)">
                <NumericInput className={inputCls} allowDecimal={false} value={pcs} onValueChange={setPcs} />
              </Field>
              <button type="button" className="mb-1 border border-neutral-300 px-3 py-2 text-xs font-semibold" onClick={() => setPrintRuns([{ date: madeOn, pcs }])}>
                Atur sesi cetak
              </button>
            </div>
          )}

          {hasSnapshot ? (
            ingredientLines.length ? (
              <div className="space-y-2 border-t border-amber-200 pt-3">
                <p className="text-xs font-semibold text-neutral-600">Takaran bahan · harga historis dipertahankan</p>
                {ingredientLines.map((line) => (
                  <div key={line.itemId} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
                    <Field label={`${line.name} (${unit(line.kind)})`}>
                      <NumericInput className={inputCls} value={qty[line.itemId] ?? '0'} onValueChange={(value) => setQty((current) => ({ ...current, [line.itemId]: value }))} />
                    </Field>
                    <span className="pb-2 text-right text-xs text-neutral-500">{rp2(line.pricePerBase)}/{unit(line.kind)} · {rp(number(qty[line.itemId] ?? '0') * line.pricePerBase)}</span>
                  </div>
                ))}
              </div>
            ) : <Hint>Batch ini tidak memiliki takaran bahan tambahan untuk diedit.</Hint>
          ) : (
            <Hint>Rincian takaran bahan tidak tersimpan untuk batch lama ini. HPP bahan tambahan akan dipertahankan.</Hint>
          )}

          <p className="text-xs text-neutral-500">Total hasil: {num1(totalPcs)} pcs</p>
          {error && <ErrorText>{error}</ErrorText>}
          <div className="flex gap-2">
            <button type="button" className="flex-1 border border-neutral-300 px-3 py-2 text-sm font-semibold disabled:opacity-50" disabled={pending} onClick={() => { resetForm(); setOpen(false); }}>Batal</button>
            <button type="button" className="flex-1 bg-red-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50" disabled={pending} onClick={save}>
              {pending ? 'Menyimpan…' : 'Simpan perubahan'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
