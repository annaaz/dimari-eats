import { num1 } from '@/lib/format';

export default function PriceChangeIndicator({ changePct }: { changePct: number | null }) {
  if (changePct === null) return null;

  const status = Math.abs(changePct) <= 0.5 ? 'stable' : changePct > 0 ? 'up' : 'down';
  const label = status === 'stable' ? 'Stabil' : `${status === 'up' ? 'Naik' : 'Turun'} ${num1(Math.abs(changePct))}%`;
  const color = status === 'up'
    ? 'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300'
    : status === 'down'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
      : 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300';

  return (
    <span aria-label={`Perubahan harga: ${label}`} className={`inline-flex items-center justify-end gap-1.5 rounded-full border px-2 py-1 text-xs font-bold ${color}`}>
      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {status === 'up' && <path d="M8 13V3m-4 4 4-4 4 4" />}
        {status === 'down' && <path d="M8 3v10m4-4-4 4-4-4" />}
        {status === 'stable' && <path d="M3 5.5h10M3 10.5h10" />}
      </svg>
      <span>{label}</span>
    </span>
  );
}
