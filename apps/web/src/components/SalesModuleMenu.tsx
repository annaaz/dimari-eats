import PeriodLink from './PeriodLink';
import SalesIcon from './SalesIcon';
import { Hint } from './ui';

const tools = [
  { href: '/sales/product', label: 'Produk', description: 'Kelola menu dan harga produk', icon: 'product' },
  { href: '/sales/cashier', label: 'Kasir', description: 'Catat transaksi penjualan', icon: 'cashier' },
  { href: '/sales/history', label: 'Riwayat', description: 'Lihat daftar penjualan', icon: 'history' },
  { href: '/sales/report', label: 'Laporan', description: 'Analisis dan ringkasan penjualan', icon: 'report' },
  { href: '/sales/tbd', label: 'TBD', description: 'Fitur yang akan datang', icon: 'tbd' },
] as const;

export default function SalesModuleMenu() {
  return (
    <section className="space-y-3">
      <div>
        <p className="text-xs font-bold tracking-wide text-red-700">MODUL PENJUALAN</p>
        <h2 className="mt-1 text-xl font-bold">Operasional kasir</h2>
        <Hint>Semua alat untuk produk, transaksi, dan laporan penjualan ada di sini.</Hint>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {tools.map((tool) => (
          <PeriodLink
            key={tool.href}
            href={tool.href}
            className="group flex min-h-32 flex-col border border-amber-200 bg-white p-3 transition-colors hover:border-red-300 hover:bg-amber-50"
          >
            <span className="mb-3 flex h-10 w-10 items-center justify-center bg-amber-100 text-red-800 group-hover:bg-red-100">
              <SalesIcon name={tool.icon} />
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
