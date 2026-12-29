import { load } from '@/lib/db';
import { activeProducts } from '@/lib/services';
import CashierCartPage from '@/components/CashierCartPage';

export const dynamic = 'force-dynamic';

export default async function CashierCartRoute() {
  const db = await load();
  return <CashierCartPage
    products={activeProducts(db)}
    stock={db.stock}
    cashierSessions={db.cashierSessions}
  />;
}
