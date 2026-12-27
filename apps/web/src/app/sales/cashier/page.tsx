import { load } from '@/lib/db';
import { activeProducts } from '@/lib/services';
import SaleForm from '@/components/SaleForm';

export const dynamic = 'force-dynamic';

export default async function CashierPage() {
  const db = await load();
  const products = activeProducts(db);

  return (
    <>
      <h1 className="mb-3 text-lg font-bold">Kasir</h1>

      <SaleForm products={products} stock={db.stock} stockHistory={db.stockHistory} />
    </>
  );
}
