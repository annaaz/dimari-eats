import { load } from '@/lib/db';
import { sortedSales } from '@/lib/services';
import { Card, Hint } from '@/components/ui';
import { rp, shortDate } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function ReportPage() {
  const db = await load();
  const sales = sortedSales(db);

  const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalRevenue, 0);
  const totalCost = sales.reduce((sum, sale) => sum + sale.totalCost, 0);
  const totalProfit = totalRevenue - totalCost;
  const profitMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

  const salesByPayment = sales.reduce((acc, sale) => {
    acc[sale.paymentMethod] = (acc[sale.paymentMethod] || 0) + sale.totalRevenue;
    return acc;
  }, {} as Record<string, number>);

  const salesByDate = sales.reduce((acc, sale) => {
    acc[sale.soldOn] = (acc[sale.soldOn] || 0) + sale.totalRevenue;
    return acc;
  }, {} as Record<string, number>);

  const sortedDates = Object.entries(salesByDate).sort((a, b) => b[0].localeCompare(a[0]));

  return (
    <>
      <h1 className="mb-3 text-lg font-bold">Laporan</h1>

      <Card>
        <div className="mb-2">
          <h2 className="font-bold">Ringkasan Total</h2>
          <Hint>Statistik keseluruhan penjualan</Hint>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-amber-50 p-3">
            <p className="text-xs text-neutral-500">Total pendapatan</p>
            <p className="mt-1 text-xl font-bold text-red-800">{rp(totalRevenue)}</p>
          </div>
          <div className="bg-amber-50 p-3">
            <p className="text-xs text-neutral-500">Total biaya</p>
            <p className="mt-1 text-xl font-bold">{rp(totalCost)}</p>
          </div>
          <div className="bg-amber-50 p-3">
            <p className="text-xs text-neutral-500">Total laba</p>
            <p className="mt-1 text-xl font-bold">{rp(totalProfit)}</p>
          </div>
          <div className="bg-amber-50 p-3">
            <p className="text-xs text-neutral-500">Margin laba</p>
            <p className="mt-1 text-xl font-bold">{profitMargin.toFixed(1)}%</p>
          </div>
        </div>
      </Card>

      <Card>
        <div className="mb-2">
          <h2 className="font-bold">Pendapatan per Metode Pembayaran</h2>
          <Hint>Distribusi pendapatan berdasarkan metode pembayaran</Hint>
        </div>
        <div className="space-y-2">
          {Object.entries(salesByPayment).map(([method, amount]) => (
            <div key={method} className="flex items-center justify-between border-b border-neutral-200 py-2 dark:border-neutral-800">
              <span className="font-semibold">
                {method === 'cash' ? 'Tunai' : method === 'transfer' ? 'Transfer' : 'E-wallet'}
              </span>
              <span className="font-bold">{rp(amount)}</span>
            </div>
          ))}
          {Object.keys(salesByPayment).length === 0 && (
            <p className="py-4 text-center text-sm text-neutral-500">Belum ada data</p>
          )}
        </div>
      </Card>

      <Card>
        <div className="mb-2">
          <h2 className="font-bold">Pendapatan per Tanggal</h2>
          <Hint>Riwayat pendapatan harian</Hint>
        </div>
        <div className="space-y-2">
          {sortedDates.slice(0, 10).map(([date, amount]) => (
            <div key={date} className="flex items-center justify-between border-b border-neutral-200 py-2 dark:border-neutral-800">
              <span className="font-semibold">{shortDate(date)}</span>
              <span className="font-bold">{rp(amount)}</span>
            </div>
          ))}
          {sortedDates.length === 0 && (
            <p className="py-4 text-center text-sm text-neutral-500">Belum ada data</p>
          )}
        </div>
      </Card>
    </>
  );
}
