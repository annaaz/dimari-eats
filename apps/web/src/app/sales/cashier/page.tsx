import { load } from '@/lib/db';
import { activeProducts } from '@/lib/services';
import SaleForm from '@/components/SaleForm';
import { todayInJakarta, datePeriod } from '@/lib/period';

export const dynamic = 'force-dynamic';

export default async function CashierPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; date?: string }>;
}) {
  const params = await searchParams;
  const db = await load();
  const products = activeProducts(db);
  const branch = params.branch === 'Madusari' ? 'Madusari' : 'Okaz';
  const date = params.date && datePeriod({ from: params.date }).from
    ? params.date
    : todayInJakarta();

  return (
    <>
      <h1 className="mb-3 text-lg font-bold">Mulai / Tutup Sesi Kasir</h1>

      <SaleForm
        mode="session"
        initialBranch={branch}
        initialDate={date}
        products={products}
        stock={db.stock}
        stockHistory={db.stockHistory}
        cashierSessions={db.cashierSessions}
      />
    </>
  );
}
