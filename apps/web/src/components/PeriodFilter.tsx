'use client';
import { useEffect, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Card, ErrorText, Field, inputCls } from './ui';

type PresetId = 'all' | 'today' | 'last7' | 'last30' | 'thisMonth' | 'lastMonth';
type DateRange = { from: string; to: string };

const presets: { id: PresetId; label: string; description: string }[] = [
  { id: 'all', label: 'Semua waktu', description: 'Tanpa batas tanggal' },
  { id: 'today', label: 'Hari ini', description: 'Tanggal berjalan' },
  { id: 'last7', label: '7 hari terakhir', description: 'Termasuk hari ini' },
  { id: 'last30', label: '30 hari terakhir', description: 'Termasuk hari ini' },
  { id: 'thisMonth', label: 'Bulan ini', description: 'Dari awal bulan' },
  { id: 'lastMonth', label: 'Bulan lalu', description: 'Satu bulan penuh' },
];

const dateInputValue = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function rangeFor(preset: PresetId): DateRange {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (preset === 'all') return { from: '', to: '' };
  if (preset === 'today') return { from: dateInputValue(today), to: dateInputValue(today) };
  if (preset === 'last7' || preset === 'last30') {
    const from = new Date(today);
    from.setDate(from.getDate() - (preset === 'last7' ? 6 : 29));
    return { from: dateInputValue(from), to: dateInputValue(today) };
  }
  if (preset === 'thisMonth') {
    return { from: dateInputValue(new Date(today.getFullYear(), today.getMonth(), 1)), to: dateInputValue(today) };
  }
  return {
    from: dateInputValue(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
    to: dateInputValue(new Date(today.getFullYear(), today.getMonth(), 0)),
  };
}

const formatDate = (value: string) => new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
}).format(new Date(`${value}T00:00:00Z`));

function rangeLabel(from: string, to: string) {
  if (!from && !to) return 'Semua waktu';
  if (from && to) return `${formatDate(from)} – ${formatDate(to)}`;
  if (from) return `Mulai ${formatDate(from)}`;
  return `Sampai ${formatDate(to)}`;
}

export default function PeriodFilter() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const isSalesHistory = pathname === '/sales/history';
  const defaultToday = dateInputValue(new Date());
  const appliedFrom = searchParams.get('from') ?? (isSalesHistory && searchParams.get('all') !== '1' ? defaultToday : '');
  const appliedTo = searchParams.get('to') ?? (isSalesHistory && searchParams.get('all') !== '1' ? defaultToday : '');
  const [from, setFrom] = useState(appliedFrom);
  const [to, setTo] = useState(appliedTo);
  const [error, setError] = useState('');
  const [quickExpanded, setQuickExpanded] = useState(true);
  const [customExpanded, setCustomExpanded] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const params = new URLSearchParams(query);
    setFrom(params.get('from') ?? (isSalesHistory && params.get('all') !== '1' ? defaultToday : ''));
    setTo(params.get('to') ?? (isSalesHistory && params.get('all') !== '1' ? defaultToday : ''));
    setError('');
  }, [query, isSalesHistory, defaultToday]);

  const navigate = (nextFrom: string, nextTo: string) => {
    const params = new URLSearchParams(query);
    params.delete('from');
    params.delete('to');
    params.delete('all');
    if (nextFrom) params.set('from', nextFrom);
    if (nextTo) params.set('to', nextTo);
    if (isSalesHistory && !nextFrom && !nextTo) params.set('all', '1');
    const nextQuery = params.toString();
    startTransition(() => router.push(`${pathname}${nextQuery ? `?${nextQuery}` : ''}`, { scroll: false }));
  };

  const applyPreset = (preset: PresetId) => {
    const range = rangeFor(preset);
    setFrom(range.from);
    setTo(range.to);
    setError('');
    navigate(range.from, range.to);
  };

  const selectedPreset = presets.find(({ id }) => {
    const range = rangeFor(id);
    return range.from === appliedFrom && range.to === appliedTo;
  })?.id;
  const isDirty = from !== appliedFrom || to !== appliedTo;

  if (
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/master' ||
    pathname === '/batch/new' ||
    pathname === '/mentai' ||
    pathname === '/hpp-final' ||
    (pathname.startsWith('/sales') && pathname !== '/sales/history')
  ) return null;

  return (
    <Card className="mt-3 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-bold">Filter data</h2>
          <p className="text-xs text-neutral-500">Terapkan periode yang sama di semua modul.</p>
        </div>
        <span className="shrink-0 border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900">
          Aktif: {rangeLabel(appliedFrom, appliedTo)}
        </span>
      </div>

      <section>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-neutral-500">PILIH PERIODE CEPAT</p>
          <button
            type="button"
            aria-expanded={quickExpanded}
            aria-controls="quick-period-options"
            onClick={() => setQuickExpanded((value) => !value)}
            className="shrink-0 border border-neutral-300 px-2 py-1 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            {quickExpanded ? 'Sembunyikan pilihan' : 'Tampilkan pilihan'}
          </button>
        </div>
        <div id="quick-period-options" hidden={!quickExpanded} className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Pilihan periode cepat">
          {presets.map(({ id, label, description }) => (
            <button
              key={id}
              type="button"
              aria-pressed={selectedPreset === id}
              disabled={pending}
              onClick={() => applyPreset(id)}
              className={`min-h-14 border p-2 text-left transition-colors disabled:opacity-50 ${
                selectedPreset === id
                  ? 'border-red-700 bg-red-700 text-white'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:border-red-300 hover:bg-amber-50'
              }`}
            >
              <span className="block text-xs font-semibold">{label}</span>
              <span className={`mt-1 block text-[10px] ${selectedPreset === id ? 'text-red-100' : 'text-neutral-500'}`}>{description}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="border-t border-amber-100 pt-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-neutral-500">ATUR RENTANG KUSTOM</p>
          <button
            type="button"
            aria-expanded={customExpanded}
            aria-controls="custom-period-controls"
            onClick={() => {
              setCustomExpanded((value) => !value);
              setError('');
            }}
            className="shrink-0 border border-neutral-300 px-2 py-1 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            {customExpanded ? 'Tutup rentang' : 'Atur rentang tanggal'}
          </button>
        </div>
        <div id="custom-period-controls" hidden={!customExpanded}>
          <form className="mt-3" onSubmit={(event) => {
            event.preventDefault();
            if (from && to && from > to) {
              setError('Tanggal mulai tidak boleh melewati tanggal akhir.');
              return;
            }
            setError('');
            navigate(from, to);
          }}>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Dari tanggal"><input className={inputCls} type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
              <Field label="Sampai tanggal"><input className={inputCls} type="date" value={to} onChange={(event) => setTo(event.target.value)} /></Field>
            </div>
            {error && <div className="mt-2"><ErrorText>{error}</ErrorText></div>}
            <div className="mt-3 flex gap-2">
              <button className="w-full bg-red-700 px-3 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50" type="submit" disabled={pending || !isDirty}>
                {pending ? 'Menerapkan…' : 'Terapkan tanggal'}
              </button>
              <button className="shrink-0 border border-neutral-300 px-3 py-2.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-40" type="button" disabled={pending || selectedPreset === 'all'} onClick={() => applyPreset('all')}>
                Reset
              </button>
            </div>
          </form>
        </div>
      </section>

      <p className="text-[11px] text-neutral-500">Filter berlaku untuk produksi, sesi cetak, racikan tersimpan, riwayat belanja, dan riwayat penjualan.</p>
    </Card>
  );
}
