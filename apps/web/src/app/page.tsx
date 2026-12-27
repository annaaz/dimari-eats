import PeriodLink from '@/components/PeriodLink';
import { Card, Hint } from '@/components/ui';

const modules = [
  {
    title: 'Sales',
    description: 'Kelola produk menu dan catat penjualan dengan tracking profit.',
    status: 'Buka modul',
    icon: 'sales',
    href: '/sales',
  },
  {
    title: 'Kitchen',
    description: 'Bahan baku, produksi, Mentai & Packages, dan HPP.',
    status: 'Buka modul',
    icon: 'kitchen',
    href: '/kitchen',
  },
  {
    title: 'Modul 3',
    description: 'Nama dan fitur modul berikutnya akan ditentukan.',
    status: 'TBD',
    icon: 'more',
  },
  {
    title: 'Modul 4',
    description: 'Nama dan fitur modul berikutnya akan ditentukan.',
    status: 'TBD',
    icon: 'more',
  },
] as const;

function ModuleIcon({ name }: { name: (typeof modules)[number]['icon'] }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {name === 'sales' && <><path d="M5 4h14v17l-2-1-2 1-3-1-3 1-2-1-2 1V4Z" /><path d="M8 8h8m-8 4h8m-8 4h4" /></>}
      {name === 'kitchen' && <><path d="M4 12h16l-2 7H6l-2-7Z" /><path d="M3 12h18M8 9c-1-2 1-3 0-5m4 5c-1-2 1-3 0-5m4 5c-1-2 1-3 0-5" /></>}
      {name === 'more' && <><rect x="4" y="4" width="6" height="6" /><rect x="14" y="4" width="6" height="6" /><rect x="4" y="14" width="6" height="6" /><path d="M17 14v6m-3-3h6" /></>}
    </svg>
  );
}

function ModuleCardContent({ module }: { module: (typeof modules)[number] }) {
  const available = 'href' in module;
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className={`flex h-12 w-12 items-center justify-center ${available ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`}>
          <ModuleIcon name={module.icon} />
        </span>
        <span className={`border px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${available ? 'border-red-200 bg-red-50 text-red-800' : 'border-neutral-200 bg-neutral-100 text-neutral-500'}`}>
          {module.status}
        </span>
      </div>
      <div className="mt-5">
        <h2 className="text-lg font-bold">{module.title}</h2>
        <p className="mt-1 text-xs leading-relaxed text-neutral-500">{module.description}</p>
      </div>
      {available && <span aria-hidden="true" className="mt-auto pt-4 text-right text-lg font-semibold text-red-700">→</span>}
    </>
  );
}

export default function Home() {
  return (
    <>
      <Card className="space-y-1 border-red-100 bg-gradient-to-br from-white to-amber-50">
        <p className="text-xs font-bold tracking-[0.16em] text-red-700">DIMARI EATS OPS</p>
        <h1 className="text-2xl font-bold">Pilih modul kerja</h1>
        <Hint>Akses area operasional sesuai kebutuhan.</Hint>
      </Card>

      <section aria-label="Modul aplikasi" className="grid grid-cols-2 gap-3">
        {modules.map((module) => {
          const className = 'flex min-h-44 flex-col border border-amber-200 bg-white p-4 text-left shadow-sm transition-colors hover:border-red-300 hover:bg-amber-50';
          return 'href' in module ? (
            <PeriodLink key={module.title} href={module.href} className={className}>
              <ModuleCardContent module={module} />
            </PeriodLink>
          ) : (
            <article key={module.title} aria-disabled="true" className={`${className} cursor-not-allowed opacity-75`}>
              <ModuleCardContent module={module} />
            </article>
          );
        })}
      </section>
      <p className="px-1 text-center text-xs text-neutral-500">Modul Kitchen dan Sales sudah tersedia. Dua modul lainnya menyusul.</p>
    </>
  );
}
