import { load } from '@/lib/db';
import { sortedSales } from '@/lib/services';
import { Card, Field, Hint, inputCls } from '@/components/ui';
import { datePeriod, isWithinPeriod, todayInJakarta } from '@/lib/period';
import { rp } from '@/lib/format';
import { groupSalesByCashierSession } from '@/lib/sales-sessions';
import SalesSessionsList from '@/components/SalesSessionsList';

export const dynamic = 'force-dynamic';

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string | string[];
    to?: string | string[];
    branch?: string | string[];
    all?: string | string[];
    sort?: string | string[];
    saleId?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const today = todayInJakarta();
  const allDates = (Array.isArray(params.all) ? params.all[0] : params.all) === '1';
  const period = allDates
    ? datePeriod({})
    : datePeriod({
        from: params.from ?? today,
        to: params.to ?? today,
      });
  const requestedBranch = Array.isArray(params.branch) ? params.branch[0] : params.branch;
  const branch = requestedBranch === 'Okaz' || requestedBranch === 'Madusari' ? requestedBranch : 'all';
  const requestedSort = Array.isArray(params.sort) ? params.sort[0] : params.sort;
  const sort = requestedSort === 'oldest' ? 'oldest' : 'newest';
  const focusedSaleId = Array.isArray(params.saleId) ? params.saleId[0] : params.saleId;
  const db = await load();
  const sales = sortedSales(db).filter((sale) =>
    isWithinPeriod(sale.soldOn, period) && (branch === 'all' || sale.branch === branch));
  if (sort === 'oldest') sales.reverse();
  const sessions = db.cashierSessions.filter((session) =>
    isWithinPeriod(session.sessionDate, period) && (branch === 'all' || session.branch === branch));
  const sessionGroups = groupSalesByCashierSession(sessions, sales);
  if (sort === 'oldest') sessionGroups.reverse();
  const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalRevenue, 0);
  const totalCost = sales.reduce((sum, sale) => sum + sale.totalCost, 0);
  const profit = totalRevenue - totalCost;
  const paymentTotals = sales.reduce((totals, sale) => {
    totals[sale.paymentMethod].amount += sale.totalRevenue;
    totals[sale.paymentMethod].count += 1;
    return totals;
  }, {
    cash: { amount: 0, count: 0 },
    cashless: { amount: 0, count: 0 },
  });
  const soldPcs = sales.reduce((totals, sale) => {
    for (const item of sale.items) {
      const product = db.products.find((candidate) => candidate.id === item.productId);
      if (!product || product.category === 'add-ons' || product.productType === 'add-on') continue;
      const pcs = (product.portionPcs ?? 1) * item.quantity;
      totals[product.productType] += pcs;
    }
    return totals;
  }, { 'dimsum-kukus': 0, 'dimsum-goreng': 0 });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Riwayat Penjualan</h1>
        <Hint>Filter transaksi berdasarkan tanggal dan branch.</Hint>
      </div>

      <Card className="space-y-3">
        <div>
          <h2 className="font-bold">Filter transaksi</h2>
          <p className="text-xs text-neutral-500">Periode tanggal diatur melalui filter periode di atas.</p>
        </div>
        <form method="get" className="grid gap-3 sm:grid-cols-3">
          {period.from && <input type="hidden" name="from" value={period.from} />}
          {period.to && <input type="hidden" name="to" value={period.to} />}
          {!period.from && !period.to && <input type="hidden" name="all" value="1" />}
          <Field label="Branch">
            <select className={inputCls} name="branch" defaultValue={branch}>
              <option value="all">Semua branch</option>
              <option value="Okaz">Okaz</option>
              <option value="Madusari">Madusari</option>
            </select>
          </Field>
          <Field label="Urutkan">
            <select className={inputCls} name="sort" defaultValue={sort}>
              <option value="newest">Terbaru</option>
              <option value="oldest">Terlama</option>
            </select>
          </Field>
          <div className="flex items-end sm:col-span-3">
            <button type="submit" className="w-full bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800">
              Terapkan branch & urutan
            </button>
          </div>
        </form>
      </Card>

      <div>
        <p className="mb-2 text-xs text-neutral-500">Ringkasan dari {sales.length} transaksi sesuai filter tanggal dan branch</p>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Card>
            <p className="text-[10px] text-neutral-500 sm:text-xs">Pendapatan</p>
            <p className="mt-1 whitespace-nowrap text-[11px] font-bold text-red-800 sm:text-xl">{rp(totalRevenue)}</p>
          </Card>
          <Card>
            <p className="text-[10px] text-neutral-500 sm:text-xs">Biaya</p>
            <p className="mt-1 whitespace-nowrap text-[11px] font-bold sm:text-xl">{rp(totalCost)}</p>
          </Card>
          <Card>
            <p className="text-[10px] text-neutral-500 sm:text-xs">Laba</p>
            <p className={`mt-1 whitespace-nowrap text-[11px] font-bold sm:text-xl ${profit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>{rp(profit)}</p>
          </Card>
        </div>
      </div>

      <Card className="space-y-2">
        <div>
          <h2 className="text-sm font-bold">Rincian pendapatan sesuai filter</h2>
          <p className="text-[10px] text-neutral-500">Berdasarkan metode pembayaran pada transaksi terfilter</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="border border-amber-100 p-3">
            <p className="text-xs text-neutral-500">Cash · {paymentTotals.cash.count} transaksi</p>
            <p className="mt-1 whitespace-nowrap text-sm font-bold text-red-800 sm:text-base">{rp(paymentTotals.cash.amount)}</p>
          </div>
          <div className="border border-amber-100 p-3">
            <p className="text-xs text-neutral-500">Cashless · {paymentTotals.cashless.count} transaksi</p>
            <p className="mt-1 whitespace-nowrap text-sm font-bold sm:text-base">{rp(paymentTotals.cashless.amount)}</p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <Card className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-neutral-500">Dimsum Kukus terjual</p>
            <p className="mt-1 text-xl font-bold">{soldPcs['dimsum-kukus']} pcs</p>
          </div>
          <span className="border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">Kukus</span>
        </Card>
        <Card className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-neutral-500">Dimsum Goreng terjual</p>
            <p className="mt-1 text-xl font-bold">{soldPcs['dimsum-goreng']} pcs</p>
          </div>
          <span className="border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-900">Goreng</span>
        </Card>
      </div>

      {sessionGroups.length > 0 ? (
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-3 border-b border-neutral-200 pb-3 dark:border-neutral-800">
            <div>
              <h2 className="font-bold">Sesi & transaksi</h2>
              <p className="text-xs text-neutral-500">{sessionGroups.length} sesi · {sales.length} transaksi</p>
            </div>
            <span className="text-xs font-semibold text-neutral-500">{branch === 'all' ? 'Semua branch' : branch}</span>
          </div>
          <SalesSessionsList groups={sessionGroups} products={db.products} focusedSaleId={focusedSaleId} />
        </Card>
      ) : (
        <Card className="py-10 text-center">
          <h2 className="font-bold">Tidak ada transaksi</h2>
          <p className="mt-2 text-sm text-neutral-500">Coba ubah rentang tanggal atau branch.</p>
        </Card>
      )}
    </div>
  );
}
