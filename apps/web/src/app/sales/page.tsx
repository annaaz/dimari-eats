import { load } from '@/lib/db';
import { activeProducts, sortedSales } from '@/lib/services';
import { Card, Hint } from '@/components/ui';
import { rp, shortDate } from '@/lib/format';
import SalesModuleMenu from '@/components/SalesModuleMenu';

export const dynamic = 'force-dynamic';

export default async function SalesPage() {
  const db = await load();
  const products = activeProducts(db);
  const sales = sortedSales(db);
  const allProducts = db.products;

  const totalRevenue = sales.reduce((sum, sale) => sum + sale.totalRevenue, 0);
  const totalCost = sales.reduce((sum, sale) => sum + sale.totalCost, 0);
  const totalProfit = totalRevenue - totalCost;
  const todaySales = sales.filter((sale) => sale.soldOn === new Date().toISOString().slice(0, 10));
  const todayRevenue = todaySales.reduce((sum, sale) => sum + sale.totalRevenue, 0);

  return (
    <>
      <SalesModuleMenu />

      <section className="border border-amber-100 bg-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-wide text-red-700">RINGKASAN PENJUALAN</p>
            <h2 className="mt-1 text-xl font-bold">Hari ini</h2>
            <p className="mt-1 text-sm text-neutral-500">{todaySales.length} transaksi · {rp(todayRevenue)}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="bg-amber-50 p-3">
            <p className="text-xs text-neutral-500">Total pendapatan</p>
            <p className="mt-1 text-xl font-bold text-red-800">{rp(totalRevenue)}</p>
          </div>
          <div className="bg-amber-50 p-3">
            <p className="text-xs text-neutral-500">Total laba</p>
            <p className="mt-1 text-xl font-bold">{rp(totalProfit)}</p>
          </div>
          <div className="bg-amber-50 p-3">
            <p className="text-xs text-neutral-500">Margin laba</p>
            <p className="mt-1 text-lg font-bold">{totalRevenue > 0 ? ((totalProfit / totalRevenue) * 100).toFixed(1) : 0}%</p>
          </div>
          <div className="bg-amber-50 p-3">
            <p className="text-xs text-neutral-500">Total transaksi</p>
            <p className="mt-1 text-lg font-bold">{sales.length}</p>
          </div>
        </div>
      </section>

      {/* <Card className="space-y-3">
        <div>
          <h2 className="font-bold">Produk aktif</h2>
          <Hint>Menu yang tersedia untuk penjualan</Hint>
        </div>
        {products.length > 0 ? (
          <div className="space-y-2">
            {products.map((product) => (
              <div key={product.id} className="flex items-center justify-between border-b border-neutral-200 py-2 dark:border-neutral-800">
                <div>
                  <div className="font-semibold">{product.name}</div>
                  <p className="text-xs text-neutral-500">
                    {product.category === 'add-ons' ? '1 item' : product.portionPcs ? `${product.portionPcs} pcs` : 'Custom'}
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-bold">{rp(product.price)}</div>
                  <p className="text-xs text-neutral-500">HPP: {rp(product.cost)}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="bg-amber-50 p-3 text-sm text-neutral-600">Belum ada produk aktif. Tambahkan produk di menu Produk.</p>
        )}
      </Card> */}
    </>
  );
}
