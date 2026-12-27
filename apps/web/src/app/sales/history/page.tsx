import { load } from '@/lib/db';
import { sortedSales } from '@/lib/services';
import { Card, Field, Hint, inputCls } from '@/components/ui';
import { datePeriod, isWithinPeriod } from '@/lib/period';
import { rp } from '@/lib/format';
import SalesList from '@/components/SalesList';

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
  }>;
}) {
  const params = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const period = params.all === '1'
    ? datePeriod({})
    : datePeriod({
        from: params.from ?? today,
        to: params.to ?? today,
      });
  const requestedBranch = Array.isArray(params.branch) ? params.branch[0] : params.branch;
  const branch = requestedBranch === 'Okaz' || requestedBranch === 'Madusari' ? requestedBranch : 'all';
  const requestedSort = Array.isArray(params.sort) ? params.sort[0] : params.sort;
  const sort = requestedSort === 'oldest' ? 'oldest' : 'newest';
  const db = await load();
  const sales = sortedSales(db).filter((sale) =>
    isWithinPeriod(sale.soldOn, period) && (branch === 'all' || sale.branch === branch));
  if (sort === 'oldest') sales.reverse();
  const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalRevenue, 0);
  const totalCost = sales.reduce((sum, sale) => sum + sale.totalCost, 0);
  const profit = totalRevenue - totalCost;
  const soldPcs = sales.reduce((totals, sale) => {
    for (const item of sale.items) {
      const product = db.products.find((candidate) => candidate.id === item.productId);
      if (!product || product.category === 'add-ons') continue;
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
          <h2 className="font-bold">Filter riwayat</h2>
          <p className="text-xs text-neutral-500">Tampilkan transaksi pada periode dan branch tertentu.</p>
        </div>
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Field label="Dari tanggal">
            <input className={inputCls} type="date" name="from" defaultValue={period.from ?? ''} />
          </Field>
          <Field label="Sampai tanggal">
            <input className={inputCls} type="date" name="to" defaultValue={period.to ?? ''} />
          </Field>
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
          <div className="flex items-end">
            <button type="submit" className="w-full bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800">
              Terapkan filter
            </button>
          </div>
        </form>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        <Card>
          <p className="text-xs text-neutral-500">Pendapatan</p>
          <p className="mt-1 text-xl font-bold text-red-800">{rp(totalRevenue)}</p>
        </Card>
        <Card>
          <p className="text-xs text-neutral-500">Biaya</p>
          <p className="mt-1 text-xl font-bold">{rp(totalCost)}</p>
        </Card>
        <Card>
          <p className="text-xs text-neutral-500">Laba</p>
          <p className={`mt-1 text-xl font-bold ${profit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>{rp(profit)}</p>
        </Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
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

      {sales.length > 0 ? (
        <Card className="space-y-3">
          <div className="flex items-center justify-between gap-3 border-b border-neutral-200 pb-3 dark:border-neutral-800">
            <div>
              <h2 className="font-bold">Transaksi</h2>
              <p className="text-xs text-neutral-500">{sales.length} transaksi ditemukan</p>
            </div>
            <span className="text-xs font-semibold text-neutral-500">{branch === 'all' ? 'Semua branch' : branch}</span>
          </div>
          <SalesList sales={sales} products={db.products} />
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
