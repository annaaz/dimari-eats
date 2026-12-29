import { rp, shortDate } from '@/lib/format';
import type { Product } from '@/lib/types';
import type { SalesSessionGroup } from '@/lib/sales-sessions';
import SalesList from './SalesList';

export default function SalesSessionsList({
  groups,
  products,
  focusedSaleId,
}: {
  groups: SalesSessionGroup[];
  products: Product[];
  focusedSaleId?: string;
}) {
  return (
    <div className="space-y-3">
      {groups.map((group) => {
        const totalRevenue = group.sales.reduce((sum, sale) => sum + sale.totalRevenue, 0);
        const totalCost = group.sales.reduce((sum, sale) => sum + sale.totalCost, 0);
        const profit = totalRevenue - totalCost;

        return (
          <details
            key={group.id}
            open={group.sales.some((sale) => sale.id === focusedSaleId)}
            className="overflow-hidden rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900"
          >
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 bg-neutral-50 px-4 py-3 marker:hidden dark:bg-neutral-950">
              <div className="min-w-[140px]">
                <p className="font-bold">{group.branch}</p>
                <p className="mt-0.5 text-xs text-neutral-500">
                  {shortDate(group.date)}
                  {group.legacySessionName ? ` · ${group.legacySessionName}` : ' · Sesi harian'}
                </p>
              </div>
              <div className="flex shrink-0 items-center justify-end gap-3">
                <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                  group.session?.status === 'open'
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200'
                    : group.session
                      ? 'bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300'
                      : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
                }`}>
                  {group.session?.status === 'open' ? 'TERBUKA' : group.session ? 'DITUTUP' : 'SESI LAMA'}
                </span>
                <div className="text-right">
                  <p className="text-sm font-bold">{rp(totalRevenue)}</p>
                  <p className="text-[10px] text-neutral-500">{group.sales.length} transaksi</p>
                </div>
              </div>
            </summary>
            <div className="space-y-3 border-t border-neutral-100 p-4 dark:border-neutral-800">
              {group.session && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {(['dimsum-kukus', 'dimsum-goreng'] as const).map((type) => (
                    <div key={`opening-${type}`} className="rounded-lg bg-neutral-50 p-2 dark:bg-neutral-950">
                      <p className="text-[10px] text-neutral-500">
                        Awal {type === 'dimsum-kukus' ? 'Kukus' : 'Goreng'}
                      </p>
                      <p className="mt-1 text-sm font-bold tabular-nums">{group.session!.openingStock[type]} pcs</p>
                    </div>
                  ))}
                  {group.session.closingStock && (['dimsum-kukus', 'dimsum-goreng'] as const).map((type) => (
                    <div key={`closing-${type}`} className="rounded-lg bg-neutral-50 p-2 dark:bg-neutral-950">
                      <p className="text-[10px] text-neutral-500">
                        Akhir {type === 'dimsum-kukus' ? 'Kukus' : 'Goreng'}
                      </p>
                      <p className="mt-1 text-sm font-bold tabular-nums">{group.session!.closingStock![type]} pcs</p>
                    </div>
                  ))}
                </div>
              )}
              {group.sales.length > 0 ? (
                <>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    <span>Pendapatan <strong>{rp(totalRevenue)}</strong></span>
                    <span>Biaya <strong>{rp(totalCost)}</strong></span>
                    <span>Laba <strong className={profit >= 0 ? 'text-emerald-700' : 'text-red-700'}>{rp(profit)}</strong></span>
                  </div>
                  <SalesList sales={group.sales} products={products} focusedSaleId={focusedSaleId} />
                </>
              ) : (
                <p className="py-3 text-center text-xs text-neutral-500">Belum ada transaksi pada sesi ini.</p>
              )}
            </div>
          </details>
        );
      })}
    </div>
  );
}
