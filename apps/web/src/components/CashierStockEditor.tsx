'use client';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { setProductStockAction } from '@/app/actions';
import { productTypes } from '@/lib/products';
import type { ProductType } from '@/lib/types';
import type { BranchStock } from '@/lib/types';
import type { StockRestock } from '@/lib/types';
import NumericInput from './NumericInput';
import { inputCls } from './ui';

export default function CashierStockEditor({
  stock,
  branch,
  history,
  onChange,
}: {
  stock: BranchStock;
  branch: string;
  history: StockRestock[];
  onChange: (productType: ProductType, quantity: number) => void;
}) {
  const router = useRouter();
  const [values, setValues] = useState(stock[branch]);
  const [restockDate, setRestockDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  useEffect(() => setValues(stock[branch]), [stock, branch]);

  const save = () => startTransition(async () => {
    const results = await Promise.all(productTypes.map((type) =>
      setProductStockAction({
        productType: type.id,
        branch,
        quantity: Number(values[type.id]),
        restockDate,
      })));
    const failed = results.find((result) => !result.ok);
    if (!failed) {
      productTypes.forEach((type) => onChange(type.id, Number(values[type.id])));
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
        {productTypes.map((type) => (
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
            onChange={(event) => setRestockDate(event.target.value)}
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
          <div className="divide-y divide-neutral-100 border-t border-neutral-100 dark:divide-neutral-800 dark:border-neutral-800">
            {history.slice(0, 4).map((entry) => (
              <div key={entry.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 px-3 py-2">
                <span className="text-[10px] text-neutral-500">{entry.restockDate}</span>
                <div className="min-w-0">
                  <p className="font-semibold text-neutral-700 dark:text-neutral-200">
                    {entry.productType === 'dimsum-kukus' ? 'Dimsum Kukus' : 'Dimsum Goreng'}
                  </p>
                  <p className="text-[10px] text-neutral-500">{entry.branch}</p>
                </div>
                <span className="font-bold text-neutral-700 dark:text-neutral-200">
                  {entry.previousQuantity} → {entry.quantity}
                </span>
              </div>
            ))}
          </div>
        </details>
      )}
      {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
