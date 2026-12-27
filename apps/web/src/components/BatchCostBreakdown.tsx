import { pricePerUnit, type Unit } from '@dimari/domain';
import type { BatchCostLine } from '@/lib/types';
import { num1, numQty, rp, rp2 } from '@/lib/format';

const baseUnit = (kind: BatchCostLine['kind']): Unit =>
  kind === 'liquid' ? 'ml' : kind === 'count' ? 'pcs' : 'gr';
const displayUnit = (kind: BatchCostLine['kind']): Unit =>
  kind === 'liquid' ? 'L' : kind === 'count' ? 'pcs' : 'kg';

export default function BatchCostBreakdown({ lines }: { lines: BatchCostLine[] }) {
  const total = lines.reduce((sum, line) => sum + line.subtotal, 0);
  return (
    <details className="border-t border-amber-100 pt-2">
      <summary className="cursor-pointer text-sm font-semibold text-red-800">
        Rincian bahan & harga{lines.length ? ` (${num1(lines.length)} komponen)` : ''}
      </summary>
      {lines.length ? (
        <ul className="mt-2 divide-y divide-amber-100">
          {lines.map((line) => {
            const unit = baseUnit(line.kind);
            const largeUnit = displayUnit(line.kind);
            const perLargeUnit = pricePerUnit(line.pricePerBase, largeUnit);
            const largeQuantity = largeUnit === 'pcs' ? line.quantity : line.quantity / 1000;
            return (
              <li key={line.itemId} className="py-2">
                <div className="flex items-start justify-between gap-2">
                  <b className="text-sm">{line.name}</b>
                  <b className="shrink-0 text-sm">{rp(line.subtotal)}</b>
                </div>
                <p className="mt-0.5 text-xs text-neutral-600">
                  Terpakai {num1(line.quantity)} {unit} · {rp2(line.pricePerBase)}/{unit}
                  {largeUnit !== unit ? ` (${rp(perLargeUnit)}/${largeUnit})` : ''}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  {numQty(largeQuantity)} {largeUnit} × {rp(perLargeUnit)}/{largeUnit} = {rp(line.subtotal)}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-neutral-500">Rincian resep tidak tersedia untuk batch lama ini.</p>
      )}
      {lines.length > 0 && (
        <div className="mt-2 flex justify-between border-t border-amber-100 pt-2 text-sm font-bold">
          <span>Total semua komponen</span><span>{rp(total)}</span>
        </div>
      )}
    </details>
  );
}
