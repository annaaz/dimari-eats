import PeriodLink from './PeriodLink';
import { Hint } from './ui';

const tools = [
  { href: '/master', label: 'Bahan baku', description: 'Harga master dan daftar bahan', icon: 'ingredients' },
  { href: '/batch/new', label: 'Batch produksi', description: 'Racik, cetak, dan simpan batch', icon: 'production' },
  { href: '/mentai', label: 'Mentai & Packages', description: 'Resep saus dan biaya kemasan', icon: 'mentai' },
  { href: '/hpp-final', label: 'HPP Final', description: 'Hitung biaya per ukuran porsi', icon: 'cost' },
  { href: '/history', label: 'Riwayat produksi', description: 'Pantau tren dan batch terdahulu', icon: 'history' },
] as const;

function ToolIcon({ name }: { name: (typeof tools)[number]['icon'] }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {name === 'ingredients' && <><path d="m4 7 8-3 8 3v10l-8 3-8-3V7Z" /><path d="m4 7 8 4 8-4M12 11v9" /></>}
      {name === 'production' && <><path d="M5 12h14l-2 7H7l-2-7Z" /><path d="M4 12h16M8 9c-1-2 1-3 0-5m4 5c-1-2 1-3 0-5m4 5c-1-2 1-3 0-5" /></>}
      {name === 'mentai' && <><path d="M4 12h16l-2 7H6l-2-7Z" /><path d="M3 12h18M8 9c-1-2 1-3 0-5m4 5c-1-2 1-3 0-5m4 5c-1-2 1-3 0-5" /></>}
      {name === 'cost' && <><rect x="4" y="3" width="16" height="18" /><path d="M8 7h8m-8 4h2m4 0h2m-8 4h2m4 0h2m-8 3h8" /></>}
      {name === 'history' && <><path d="M4 7v5h5" /><path d="M5.5 11a7 7 0 1 1-.2 3M12 8v4l3 2" /></>}
    </svg>
  );
}

export default function KitchenModuleMenu() {
  return (
    <section className="space-y-3">
      <div>
        <p className="text-xs font-bold tracking-wide text-red-700">MODUL KITCHEN</p>
        <h2 className="mt-1 text-xl font-bold">Operasional dapur</h2>
        <Hint>Semua alat untuk bahan baku, produksi, dan perhitungan HPP ada di sini.</Hint>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {tools.map((tool) => (
          <PeriodLink
            key={tool.href}
            href={tool.href}
            className="group flex min-h-32 flex-col border border-amber-200 bg-white p-3 transition-colors hover:border-red-300 hover:bg-amber-50"
          >
            <span className="mb-3 flex h-10 w-10 items-center justify-center bg-amber-100 text-red-800 group-hover:bg-red-100">
              <ToolIcon name={tool.icon} />
            </span>
            <span className="flex items-center justify-between gap-2 text-sm font-bold">
              {tool.label}
              <span aria-hidden="true" className="text-red-700">→</span>
            </span>
            <span className="mt-1 text-xs leading-relaxed text-neutral-500">{tool.description}</span>
          </PeriodLink>
        ))}
      </div>
    </section>
  );
}
