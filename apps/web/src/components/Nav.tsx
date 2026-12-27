'use client';
import { usePathname } from 'next/navigation';
import PeriodLink from './PeriodLink';

const tabs = [
  { href: '/', label: 'Beranda', icon: 'home' },
  { href: '/master', label: 'Master bahan', icon: 'ingredients' },
  { href: '/batch/new', label: 'Batch produksi', icon: 'production' },
  { href: '/history', label: 'Riwayat produksi', icon: 'history' },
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
      {name === 'ingredients' && (
        <g>
          <path d="M4 10h16l-1.4 10H5.4L4 10z" fill="currentColor" fillOpacity=".08" />
          <path d="M3 10h18M7 10V8a5 5 0 0 1 10 0v2" />
          <path d="M8 13v4m4-4v4m4-4v4" />
          <path d="M10 7c-.2-2 1.4-3.1 3-4 .5 1.8-.2 3.2-1.7 4" stroke="#cdb66f" />
        </g>
      )}
      {name === 'production' && (
        <g>
          <path d="M6 10h12l-1 9H7l-1-9z" fill="currentColor" fillOpacity=".08" />
          <path d="M4 10h16M8 10V8a4 4 0 0 1 8 0v2M5 13H3m16 0h2M9 21h6" />
          <path d="M9 5c-1-1 1-1.5 0-2.5m6 2.5c-1-1 1-1.5 0-2.5" stroke="#cdb66f" />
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
  return (
    <nav aria-label="Navigasi utama" className="grid grid-cols-4 gap-px border border-amber-100 bg-white p-px dark:border-neutral-800 dark:bg-neutral-900">
      {tabs.map(({ href, label, icon }) => {
        const active = href === '/' ? path === '/' : path.startsWith(href);
        return (
        <PeriodLink key={href} href={href} aria-label={label} aria-current={active ? 'page' : undefined} title={label}
          className={`flex h-12 items-center justify-center transition-colors ${active ? 'bg-red-700 text-white' : 'bg-amber-50 text-neutral-600 hover:bg-amber-100 hover:text-red-700'}`}>
          <NavIcon name={icon} />
        </PeriodLink>
        );
      })}
    </nav>
  );
}
