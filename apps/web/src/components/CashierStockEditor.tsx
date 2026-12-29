'use client';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setProductStockAction } from '@/app/actions';
import { stockProductTypes } from '@/lib/products';
import type { StockProductType } from '@/lib/types';
import type { BranchStock } from '@/lib/types';
import type { StockRestock } from '@/lib/types';
import NumericInput from './NumericInput';
import { inputCls } from './ui';

function formatRestockDate(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export default function CashierStockEditor({
  stock,
  branch,
  sessionId,
  sessionDate,
  history,
  onChange,
}: {
  stock: BranchStock;
  branch: string;
  sessionId: string;
  sessionDate: string;
  history: StockRestock[];
  onChange: (productType: StockProductType, quantity: number) => void;
}) {
  const router = useRouter();
  const [values, setValues] = useState(stock[branch]);
  const [restockDate, setRestockDate] = useState(sessionDate);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  const historyByDate = history.slice(0, 4).reduce((groups, entry) => {
    const entries = groups.get(entry.restockDate) ?? [];
    entries.push(entry);
    groups.set(entry.restockDate, entries);
    return groups;
  }, new Map<string, StockRestock[]>());

  useEffect(() => setValues(stock[branch]), [stock, branch]);
  useEffect(() => setRestockDate(sessionDate), [sessionDate]);

  const save = () => startTransition(async () => {
    const results = await Promise.all(stockProductTypes.map((type) =>
      setProductStockAction({
        productType: type.id,
        branch,
        sessionId,
        quantity: Number(values[type.id]),
        restockDate,
      })));
    const failed = results.find((result) => !result.ok);
    if (!failed) {
      stockProductTypes.forEach((type) => onChange(type.id, Number(values[type.id])));
      setError('');
      router.refresh();
    } else {
      setError(failed.error);
    }
  });

  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-neutral-500">Stok</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {stockProductTypes.map((type) => (
          <label key={type.id} className="block whitespace-nowrap text-[11px] font-semibold text-neutral-500">
            {type.id === 'dimsum-kukus' ? 'Kukus' : 'Goreng'}
            <NumericInput
              className={`${inputCls} block text-sm`}
              allowDecimal={false}
              value={String(values[type.id])}
              onValueChange={(value) => setValues((current) => ({ ...current, [type.id]: Number(value) }))}
              disabled={pending}
            />
          </label>
        ))}
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <label className="block text-[11px] font-semibold text-neutral-500">
          Tanggal restock
          <input
            type="date"
            className={`${inputCls} block text-sm`}
            value={restockDate}
            disabled
          />
        </label>
        <button
          type="button"
          className="mb-px whitespace-nowrap bg-red-700 px-3 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
          disabled={pending}
          onClick={save}
        >
          {pending ? 'Menyimpan…' : 'Simpan stok'}
        </button>
      </div>
      {history.length > 0 && (
        <details className="rounded-lg border border-neutral-200 bg-white text-xs dark:border-neutral-800 dark:bg-neutral-900">
          <summary className="cursor-pointer px-3 py-2 font-semibold text-neutral-700 dark:text-neutral-200">
            Riwayat restock terbaru
          </summary>
          <div className="border-t border-neutral-100 dark:border-neutral-800">
            {[...historyByDate].map(([date, entries]) => (
              <section key={date} aria-label={`Restock ${formatRestockDate(date)}`}>
                <h3 className="flex items-center justify-between gap-2 bg-amber-50 px-3 py-2 text-[11px] font-bold text-red-800 dark:bg-red-950/30 dark:text-red-300">
                  <span>{formatRestockDate(date)}</span>
                  <span className="font-medium text-red-700/70 dark:text-red-300/70">{entries.length} item</span>
                </h3>
                <ul className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {entries.map((entry) => (
                    <li key={entry.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-neutral-800 dark:text-neutral-100">
                          {entry.productType === 'dimsum-kukus' ? 'Dimsum Kukus' : 'Dimsum Goreng'}
                        </p>
                        <p className="mt-0.5 text-[10px] text-neutral-500">{entry.branch}</p>
                      </div>
                      <p className="shrink-0 text-right">
                        <span className="font-semibold tabular-nums text-neutral-600 dark:text-neutral-300">
                          {entry.previousQuantity} <span aria-hidden="true">→</span> {entry.quantity}
                        </span>
                        <span className="ml-1 text-[10px] text-neutral-500">pcs</span>
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </details>
      )}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
