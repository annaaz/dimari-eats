'use client';
import { usePathname } from 'next/navigation';
import PeriodLink from './PeriodLink';
import SalesIcon from './SalesIcon';

const tabs = [
  { href: '/sales', label: 'Sales', shortLabel: 'Sales', icon: 'sales' },
  { href: '/sales/product', label: 'Produk', shortLabel: 'Produk', icon: 'product' },
  { href: '/sales/cashier', label: 'Kasir', shortLabel: 'Kasir', icon: 'cashier' },
  { href: '/sales/history', label: 'Riwayat', shortLabel: 'Riwayat', icon: 'history' },
  { href: '/sales/report', label: 'Laporan', shortLabel: 'Laporan', icon: 'report' },
  { href: '/sales/tbd', label: 'TBD', shortLabel: 'TBD', icon: 'tbd' },
] as const;

export default function SalesNav() {
  const path = usePathname();
  if (path !== '/sales' && !path.startsWith('/sales/')) return null;

  return (
    <nav aria-label="Navigasi penjualan" className="grid grid-cols-6 gap-px border border-amber-100 bg-white p-px dark:border-neutral-800 dark:bg-neutral-900">
      {tabs.map(({ href, label, shortLabel, icon }) => {
        const active = href === '/sales' ? path === href : path === href || path.startsWith(`${href}/`);
        return (
          <PeriodLink
            key={href}
            href={href}
            aria-label={label}
            aria-current={active ? 'page' : undefined}
            title={label}
            className={`flex h-14 flex-col items-center justify-center gap-1 transition-colors ${active ? 'bg-red-700 text-white' : 'bg-amber-50 text-neutral-600 hover:bg-amber-100 hover:text-red-700'}`}
          >
            <SalesIcon name={icon} />
            <span className="text-[10px] font-semibold leading-none">{shortLabel}</span>
          </PeriodLink>
        );
      })}
    </nav>
  );
}
