import { rp, shortDate } from '@/lib/format';
import type { Sale, Product } from '@/lib/types';
import Image from 'next/image';

function OrderPlatformLogo({ platform }: { platform: Sale['orderPlatform'] }) {
  if (platform === 'direct') return null;
  const isGrab = platform === 'grabfood';

  return (
    <Image
      src={isGrab ? '/grab.png' : '/shope.png'}
      alt={isGrab ? 'GrabFood' : 'ShopeeFood'}
      title={isGrab ? 'GrabFood' : 'ShopeeFood'}
      width={40}
      height={40}
      className="h-10 w-10 rounded object-contain"
    />
  );
}

interface SalesListProps {
  sales: Sale[];
  products?: Product[];
  focusedSaleId?: string;
}

export default function SalesList({ sales, products = [], focusedSaleId }: SalesListProps) {
  const getProductName = (productId: string) => {
    const product = products.find((p) => p.id === productId);
    return product?.name || productId;
  };
  const saleTime = (sale: Sale) => sale.soldAt
    ? new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(sale.soldAt))
    : null;

  return (
    <ul className="space-y-3">
      {sales.map((sale) => {
        const profit = sale.totalRevenue - sale.totalCost;
        const profitMargin = sale.totalRevenue > 0 ? (profit / sale.totalRevenue) * 100 : 0;
        return (
          <li
            key={sale.id}
            id={`sale-${sale.id}`}
            className={`overflow-hidden border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-neutral-900 ${
              sale.id === focusedSaleId ? 'ring-2 ring-red-500' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-3 border-b border-neutral-100 bg-neutral-50 px-4 py-3 dark:border-neutral-800 dark:bg-neutral-950 sm:items-center">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
                <span className="text-sm font-bold">{shortDate(sale.soldOn)}</span>
                {saleTime(sale) && <span className="text-xs font-semibold text-neutral-500">{saleTime(sale)} WIB</span>}
                <span className="border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-semibold uppercase text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
                    {sale.paymentMethod === 'cash' ? 'Cash' : 'Cashless'}
                  </span>
                <OrderPlatformLogo platform={sale.orderPlatform} />
                {sale.paymentMethod === 'cash' && sale.cashReceived !== undefined && sale.cashChange !== undefined && (
                  <span className="text-xs text-neutral-500">
                    Diterima {rp(sale.cashReceived)} · Kembalian {rp(sale.cashChange)}
                  </span>
                )}
                <span className="text-xs text-neutral-500">{sale.sessionName} · {sale.branch}</span>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-lg font-bold">{rp(sale.totalRevenue)}</div>
                <div className="text-[11px] text-neutral-500">
                  Laba <span className={profit >= 0 ? 'font-semibold text-emerald-700' : 'font-semibold text-red-700'}>{rp(profit)}</span>
                  {' · '}{profitMargin.toFixed(1)}%
                </div>
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="space-y-2">
                  {sale.items.map((item) => (
                    <div key={item.id} className="flex items-start gap-3">
                      <span className="min-w-8 text-center text-xs font-bold text-red-800">{item.quantity}x</span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{getProductName(item.productId)}</p>
                        {item.addOns.length > 0 && (
                          <p className="mt-1 text-xs text-neutral-500">
                            {item.addOns.map((addOn) =>
                              `${addOn.name}${addOn.paidQuantity > 0 ? ' · berbayar' : ' · gratis'}`).join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
              {sale.notes && (
                <p className="mt-3 border-t border-neutral-100 pt-2 text-xs text-neutral-500 dark:border-neutral-800">Catatan: {sale.notes}</p>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
