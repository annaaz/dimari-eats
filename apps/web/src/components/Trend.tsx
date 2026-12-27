import type { Delta } from '@dimari/domain';
import { num1 } from '@/lib/format';

export default function Trend({ d }: { d: Delta }) {
  if (d.verdict === 'flat') return <span className="text-xs font-semibold text-neutral-500">≈ stabil</span>;
  const cls = d.verdict === 'better' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400';
  return <span className={`text-xs font-bold ${cls}`}>{d.delta > 0 ? '▲' : '▼'} {num1(Math.abs(d.delta))}{d.unit === 'pts' ? ' poin' : '%'}</span>;
}
