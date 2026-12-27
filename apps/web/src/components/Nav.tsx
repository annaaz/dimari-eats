'use client';
import { usePathname } from 'next/navigation';
import PeriodLink from './PeriodLink';

const tabs = [
  { href: '/', label: 'Beranda', shortLabel: 'Home', icon: 'home' },
  { href: '/master', label: 'Master bahan', shortLabel: 'Bahan', icon: 'ingredients' },
  { href: '/batch/new', label: 'Batch produksi', shortLabel: 'Produksi', icon: 'production' },
  { href: '/mentai', label: 'Mentai & Packages', shortLabel: 'Mentai', icon: 'sauce' },
  { href: '/hpp-final', label: 'HPP Final Mentai', shortLabel: 'HPP Final', icon: 'final' },
  { href: '/history', label: 'Riwayat produksi', shortLabel: 'History', icon: 'history' },
] as const;

function NavIcon({ name }: { name: (typeof tabs)[number]['icon'] }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {name === 'home' && (
        <g>
          <path d="m3 10 9-7 9 7" />
          <path d="M5 9v11h14V9" fill="currentColor" fillOpacity=".08" />
          <path d="M9 20v-6h6v6" fill="#cdb66f" />
          <path d="M4 10 12 4l8 6" stroke="#cdb66f" />
        </g>
      )}
      {name === 'final' && (
        <g>
          <path d="M4 6h16v14H4z" fill="currentColor" fillOpacity=".08" />
          <path d="M8 10h8M8 14h3m3 0h2m-8 3h8" />
          <path d="m16 3 2 2-2 2" stroke="#cdb66f" />
        </g>
      )}
      {name === 'ingredients' && (
        <g>
          <path d="m4 7 8-3 8 3v10l-8 3-8-3V7z" fill="currentColor" fillOpacity=".08" />
          <path d="m4 7 8 4 8-4M12 11v9" />
          <path d="M12 4v7m-4-4.5 8 4" stroke="#cdb66f" />
        </g>
      )}
      {name === 'production' && (
        <g>
          <path d="M6 3h4l1 8H5l1-8z" fill="currentColor" fillOpacity=".08" />
          <path d="M5 11h6m-3 0v10M17 3c-2 1.5-3 3.2-3 5a3 3 0 0 0 6 0c0-1.8-1-3.5-3-5Zm0 8v10" />
          <path d="M7 5h2" stroke="#cdb66f" />
        </g>
      )}
      {name === 'sauce' && (
        <g>
          <path d="M4 13h16l-2 7H6l-2-7Z" fill="currentColor" fillOpacity=".08" />
          <path d="M3 13h18M7 10c-1-2 1-3 0-5m5 5c-1-2 1-3 0-5m5 5c-1-2 1-3 0-5m-9 12h8" />
        </g>
      )}
      {name === 'history' && (
        <g>
          <path d="M4 20V4m0 16h17" />
          <path d="M7 17v-4h3v4m2 0V9h3v8m2 0V6h3v11" fill="currentColor" fillOpacity=".12" />
          <path d="m7 10 4-3 3 1 5-5m-3 0h3v3" stroke="#cdb66f" />
        </g>
      )}
    </svg>
  );
}

export default function Nav() {
  const path = usePathname();
  const kitchenModuleRoutes = ['/kitchen', '/master', '/batch/new', '/mentai', '/hpp-final', '/history'];
  const inKitchenModule = kitchenModuleRoutes.some((route) =>
    path === route || path.startsWith(`${route}/`),
  );
  const inSalesModule = path.startsWith('/sales') && path !== '/sales';
  if (path === '/login' || path === '/sales' || path === '/' || inSalesModule || !inKitchenModule) return null;
  return (
    <nav aria-label="Navigasi utama" className="grid grid-cols-6 gap-px border border-amber-100 bg-white p-px dark:border-neutral-800 dark:bg-neutral-900">
      {tabs.map(({ href, label, shortLabel, icon }) => {
        const active = href === '/' ? path === '/' : path.startsWith(href);
        return (
        <PeriodLink key={href} href={href} aria-label={label} aria-current={active ? 'page' : undefined} title={label}
          className={`flex h-14 flex-col items-center justify-center gap-1 transition-colors ${active ? 'bg-red-700 text-white' : 'bg-amber-50 text-neutral-600 hover:bg-amber-100 hover:text-red-700'}`}>
          <NavIcon name={icon} />
          <span className="text-[10px] font-semibold leading-none">{shortLabel}</span>
        </PeriodLink>
        );
      })}
    </nav>
  );
}
