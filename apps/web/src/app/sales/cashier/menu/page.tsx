import { redirect } from 'next/navigation';
import SaleForm from '@/components/SaleForm';
import { load } from '@/lib/db';
import { datePeriod } from '@/lib/period';
import { activeProducts } from '@/lib/services';

export const dynamic = 'force-dynamic';

export default async function CashierMenuPage({
  searchParams,
}: {
  searchParams: Promise<{ branch?: string; date?: string }>;
}) {
  const params = await searchParams;
  const branch = params.branch === 'Okaz' || params.branch === 'Madusari' ? params.branch : undefined;
  const date = params.date && datePeriod({ from: params.date }).from ? params.date : undefined;
  if (!branch || !date) redirect('/sales/cashier');

  const db = await load();
  const session = db.cashierSessions.find((entry) =>
    entry.branch === branch && entry.sessionDate === date && entry.status === 'open');
  if (!session) redirect(`/sales/cashier?branch=${branch}&date=${date}`);

  return (
    <>
      <h1 className="mb-3 text-lg font-bold">Kasir · Pilih Menu</h1>
      <SaleForm
        mode="menu"
        initialBranch={branch}
        initialDate={date}
        products={activeProducts(db)}
        stock={db.stock}
        stockHistory={db.stockHistory}
        cashierSessions={db.cashierSessions}
      />
    </>
  );
}
