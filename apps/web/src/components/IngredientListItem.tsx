'use client';
import { useState, useTransition, type ReactNode } from 'react';
import { effectivePricePerBase, parseDecimal, pricePerUnit, unitsFor, type Unit } from '@dimari/domain';
import { recordPurchaseAction, updateItemAction } from '@/app/actions';
import NumericInput from './NumericInput';
import IngredientUnitPrice from './IngredientUnitPrice';
import { ErrorText, Field, Hint, inputCls } from './ui';
import { num1, rp, rp2 } from '@/lib/format';
import { isVolatileIngredient } from '@/lib/volatile-ingredients';
import type { Item } from '@/lib/types';

const displayUnit = (kind: Item['kind']): Unit => kind === 'liquid' ? 'L' : kind === 'count' ? 'pcs' : 'kg';
const baseLabel = (kind: Item['kind']) => kind === 'liquid' ? 'ml' : kind === 'count' ? 'pcs' : 'gr';
const numberValue = (value: string) => {
  const parsed = parseDecimal(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export default function IngredientListItem({
  item,
  pricedOn,
  changePct,
  leading,
}: {
  item: Item;
  pricedOn?: string;
  changePct: number | null;
  leading: ReactNode;
}) {
  const [panel, setPanel] = useState<'purchase' | 'edit' | null>(null);
  const [total, setTotal] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState<Unit>(unitsFor(item.kind)[0]);
  const [name, setName] = useState(item.name);
  const [ratio, setRatio] = useState(String(item.gramsPerKgChicken));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const currentUnit = displayUnit(item.kind);

  let effectivePrice = 0;
  try {
    effectivePrice = effectivePricePerBase({
      totalPaid: numberValue(total),
      qtyReceived: numberValue(quantity),
      unit,
    });
  } catch {
    effectivePrice = 0;
  }
  const priceChange = item.pricePerBase > 0 && effectivePrice > 0
    ? (effectivePrice / item.pricePerBase - 1) * 100
    : null;

  const openPanel = (next: 'purchase' | 'edit') => {
    setMessage(null);
    if (next === 'purchase') {
      setUnit(unitsFor(item.kind)[0]);
    } else {
      setName(item.name);
      setRatio(String(item.gramsPerKgChicken));
    }
    setPanel(panel === next ? null : next);
  };

  const savePurchase = () => startTransition(async () => {
    const result = await recordPurchaseAction({
      itemId: item.id,
      totalPaid: numberValue(total),
      qtyReceived: numberValue(quantity),
      unit,
    });
    if (result.ok) {
      setMessage({ ok: true, text: `Harga ${item.name} diperbarui` });
      setTotal('');
      setQuantity('');
      setPanel(null);
    } else {
      setMessage({ ok: false, text: result.error });
    }
  });

  const saveItem = () => startTransition(async () => {
    const result = await updateItemAction({
      itemId: item.id,
      name,
      gramsPerKgChicken: numberValue(ratio),
    });
    if (result.ok) {
      setMessage({ ok: true, text: 'Data bahan diperbarui' });
      setPanel(null);
    } else {
      setMessage({ ok: false, text: result.error });
    }
  });

  return (
    <li className="py-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-center gap-3">
          {leading}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="font-semibold">{item.name}</div>
              {isVolatileIngredient(item.name) && (
                <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300">
                  Harga mudah berubah
                </span>
              )}
            </div>
            {item.kind === 'count' && <div className="text-xs text-neutral-500">{item.pricePerBase ? `${rp2(item.pricePerBase)}/${baseLabel(item.kind)}` : 'Belum ada harga'}</div>}
            <div className="mt-0.5 text-xs text-neutral-500">{pricedOn ? `Belanja terakhir: ${new Date(`${pricedOn}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}` : 'Tanggal belanja belum tercatat'}</div>
          </div>
        </div>
        {item.kind === 'weight' || item.kind === 'liquid' ? (
          <IngredientUnitPrice itemId={item.id} itemName={item.name} kind={item.kind} pricePerBase={item.pricePerBase} changePct={changePct} />
        ) : (
          <div className="text-right font-bold">
            {item.pricePerBase ? `${rp(pricePerUnit(item.pricePerBase, currentUnit))}/${currentUnit}` : '-'}
            {item.pricePerBase > 0 && changePct !== null && (
              Math.abs(changePct) > 0.5
                ? <div className={`mt-1 flex items-center justify-end gap-1 text-sm font-extrabold ${changePct > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    <span aria-hidden="true" className="text-base font-black leading-none">{changePct > 0 ? '▲' : '▼'}</span>
                    <span>{num1(Math.abs(changePct))}%</span>
                  </div>
                : <div className="mt-1 flex items-center justify-end gap-1 text-xs font-medium text-amber-700">Stabil</div>
            )}
          </div>
        )}
      </div>
      <div className="mt-2 flex gap-2">
        <button type="button" className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-semibold dark:border-neutral-700" aria-expanded={panel === 'purchase'} onClick={() => openPanel('purchase')}>Catat belanja</button>
        <button type="button" className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-semibold dark:border-neutral-700" aria-expanded={panel === 'edit'} onClick={() => openPanel('edit')}>Edit bahan</button>
      </div>
      {panel === 'purchase' && (
        <div className="mt-3 space-y-3 rounded-lg bg-neutral-50 p-3 dark:bg-neutral-800/60">
          <Hint>Catat pembelian untuk {item.name}; harga satuan akan dihitung otomatis.</Hint>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Bayar (Rp)"><NumericInput className={inputCls} allowDecimal={false} value={total} onValueChange={setTotal} /></Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Dapat"><NumericInput className={inputCls} value={quantity} onValueChange={setQuantity} /></Field>
              <Field label="Satuan">
                <select className={inputCls} value={unit} onChange={(event) => setUnit(event.target.value as Unit)}>
                  {unitsFor(item.kind).map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              </Field>
            </div>
          </div>
          {effectivePrice > 0 && (
            <div>
              <div className="font-bold">{rp(pricePerUnit(effectivePrice, currentUnit))}/{currentUnit}</div>
              <div className="text-sm text-neutral-500">
                Harga efektif {rp2(effectivePrice)}/{baseLabel(item.kind)}
                {priceChange !== null && (
                  <span className={`ml-1 inline-flex items-center gap-1 font-extrabold ${priceChange > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                    <span aria-hidden="true" className="text-base font-black leading-none">{priceChange > 0 ? '▲' : '▼'}</span>
                    {num1(Math.abs(priceChange))}% dari harga sekarang
                  </span>
                )}
              </div>
            </div>
          )}
          <button type="button" className="w-full rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40" disabled={!effectivePrice || pending} onClick={savePurchase}>
            {pending ? 'Menyimpan…' : 'Simpan pembelian'}
          </button>
        </div>
      )}
      {panel === 'edit' && (
        <div className="mt-3 space-y-3 rounded-lg bg-neutral-50 p-3 dark:bg-neutral-800/60">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Nama bahan"><input className={inputCls} value={name} onChange={(event) => setName(event.target.value)} /></Field>
            <Field label="Resep standar (gr per kg ayam)">
              <NumericInput className={inputCls} value={ratio} onValueChange={setRatio} />
            </Field>
          </div>
          <Hint>Jenis bahan ({item.kind}) tidak dapat diubah agar riwayat pembelian tetap konsisten.</Hint>
          <button type="button" className="w-full rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40" disabled={!name.trim() || pending} onClick={saveItem}>
            {pending ? 'Menyimpan…' : 'Simpan perubahan'}
          </button>
        </div>
      )}
      {message && (message.ok
        ? <p role="status" className="mt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">{message.text}</p>
        : <ErrorText>{message.text}</ErrorText>)}
    </li>
  );
}
