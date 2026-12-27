'use client';
import { useState } from 'react';
import { num1, rp, shortDate } from '@/lib/format';

type Metric = 'hppIsian' | 'yieldPct' | 'chickenPricePerKg' | 'pcsPerKg';
type Point = {
  label: string;
  date: string;
  supplier: string;
  pcs: number;
  totalCost: number;
  values: Record<Metric, number>;
};

const metrics: { id: Metric; label: string }[] = [
  { id: 'hppIsian', label: 'HPP / pcs' },
  { id: 'yieldPct', label: 'Efisiensi ayam' },
  { id: 'chickenPricePerKg', label: 'Harga ayam' },
  { id: 'pcsPerKg', label: 'Pcs / kg' },
];

const formatValue = (metric: Metric, value: number) => {
  if (metric === 'hppIsian' || metric === 'chickenPricePerKg') return rp(value);
  return num1(value);
};
const formatAxis = (metric: Metric, value: number) => {
  const formatted = formatValue(metric, value);
  return metric === 'chickenPricePerKg' ? formatted.replace('Rp', '') : formatted;
};
const betterWhenHigher = (metric: Metric) => metric === 'yieldPct' || metric === 'pcsPerKg';
const formatChange = (metric: Metric, change: number, changePct: number | null) => {
  if (metric === 'yieldPct') return `${num1(Math.abs(change))} poin`;
  if (changePct === null) return num1(Math.abs(change));
  if (metric === 'hppIsian' || metric === 'chickenPricePerKg') return `${rp(Math.abs(change))} (${num1(Math.abs(changePct))}%)`;
  return `${num1(Math.abs(change))} (${num1(Math.abs(changePct))}%)`;
};

export default function HppChart({ data }: { data: Point[] }) {
  const [metric, setMetric] = useState<Metric>('hppIsian');
  const [selectedIndex, setSelectedIndex] = useState(Math.max(0, data.length - 1));
  const W = 360, H = 190;
  const left = 58, right = 12, top = 14, bottom = 38;
  const plotWidth = W - left - right, plotHeight = H - top - bottom;
  const values = data.map((point) => point.values[metric]);
  const dataMin = Math.min(...values), dataMax = Math.max(...values);
  const padding = dataMax === dataMin ? Math.max(Math.abs(dataMax) * 0.1, 1) : (dataMax - dataMin) * 0.2;
  const min = Math.max(0, dataMin - padding), max = dataMax + padding;
  const y = (value: number) => top + ((max - value) / (max - min || 1)) * plotHeight;
  const x = (index: number) => data.length === 1 ? left + plotWidth / 2 : left + (index / (data.length - 1)) * plotWidth;
  const points = data.map((point, index) => `${x(index)},${y(point.values[metric])}`).join(' ');
  const area = data.length ? `M ${x(0)} ${top + plotHeight} L ${data.map((point, index) => `${x(index)} ${y(point.values[metric])}`).join(' L ')} L ${x(data.length - 1)} ${top + plotHeight} Z` : '';
  const selected = data[selectedIndex];
  const previous = selectedIndex > 0 ? data[selectedIndex - 1] : null;
  const selectedValue = selected?.values[metric] ?? 0;
  const change = previous ? selectedValue - previous.values[metric] : null;
  const changePct = previous && previous.values[metric] !== 0 ? (change! / previous.values[metric]) * 100 : null;
  const improved = change !== null && (betterWhenHigher(metric) ? change > 0 : change < 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" aria-label="Pilih metrik grafik">
        {metrics.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={metric === option.id}
            onClick={() => setMetric(option.id)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${metric === option.id ? 'bg-red-700 text-white' : 'bg-amber-50 text-neutral-600 hover:bg-amber-100 dark:bg-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-700'}`}
          >
            {option.label}
          </button>
        ))}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${metrics.find((item) => item.id === metric)?.label} tiap batch`}>
        <defs>
          <linearGradient id="hpp-area-gradient" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#8f1117" stopOpacity=".28" />
            <stop offset="100%" stopColor="#8f1117" stopOpacity=".02" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((tick) => {
          const value = min + ((max - min) * tick) / 3;
          const tickY = top + (plotHeight * tick) / 3;
          return (
            <g key={tick}>
              <line x1={left} x2={W - right} y1={tickY} y2={tickY} stroke="currentColor" opacity=".12" />
              <text x={left - 7} y={tickY + 3} textAnchor="end" fontSize="9" fill="currentColor" opacity=".55">{formatAxis(metric, value)}</text>
            </g>
          );
        })}
        <path d={area} fill="url(#hpp-area-gradient)" />
        <polyline points={points} fill="none" stroke="#8f1117" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {data.map((point, index) => {
          const selectedPoint = index === selectedIndex;
          return (
            <g key={point.label}>
              <circle
                cx={x(index)}
                cy={y(point.values[metric])}
                r={selectedPoint ? 6 : 4}
                fill={selectedPoint ? '#8f1117' : '#fff'}
                stroke="#8f1117"
                strokeWidth="2"
                className="cursor-pointer outline-none"
                role="button"
                aria-label={`Pilih ${point.label}, ${formatValue(metric, point.values[metric])}`}
                aria-pressed={selectedPoint}
                tabIndex={0}
                onPointerEnter={() => setSelectedIndex(index)}
                onFocus={() => setSelectedIndex(index)}
                onClick={() => setSelectedIndex(index)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setSelectedIndex(index);
                  }
                }}
              >
                <title>{`${point.label}: ${formatValue(metric, point.values[metric])}`}</title>
              </circle>
              <text x={x(index)} y={H - 12} textAnchor="middle" fontSize="10" fill="currentColor" opacity=".65">{point.label}</text>
            </g>
          );
        })}
      </svg>

      {selected && (
        <div aria-live="polite" className="rounded-xl bg-amber-50 p-3 dark:bg-neutral-800">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-neutral-500">{shortDate(selected.date)} · {selected.supplier} · {num1(selected.pcs)} pcs</p>
              <p className="mt-0.5 font-bold">{selected.label} · {formatValue(metric, selectedValue)}{metric === 'yieldPct' ? '%' : metric === 'pcsPerKg' ? ' pcs/kg' : metric === 'chickenPricePerKg' ? '/kg' : '/pcs'}</p>
              <p className="mt-1 text-xs text-neutral-600">Estimasi total biaya produksi: <b>{rp(selected.totalCost)}</b></p>
            </div>
            {change !== null && (
              <div className={`shrink-0 text-right text-xs font-bold ${improved ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                <p>{change > 0 ? '▲' : change < 0 ? '▼' : '≈'} {formatChange(metric, change, changePct)}</p>
                <p className="font-medium text-neutral-500">vs {previous?.label}</p>
              </div>
            )}
          </div>
        </div>
      )}
      <p className="text-xs text-neutral-500">Pilih atau arahkan ke titik pada grafik untuk melihat detail batch.</p>
    </div>
  );
}
