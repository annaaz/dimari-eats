'use client';
import { useEffect, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

export type MasterSortMode = 'name-asc' | 'name-desc' | 'price-asc' | 'price-desc' | 'increase-desc';

const modes: { value: MasterSortMode; label: string; description: string }[] = [
  { value: 'price-desc', label: 'Harga ↓', description: 'Harga satuan tertinggi ke terendah' },
  { value: 'price-asc', label: 'Harga ↑', description: 'Harga satuan terendah ke tertinggi' },
  { value: 'name-asc', label: 'Nama A–Z', description: 'Nama bahan A sampai Z' },
  { value: 'name-desc', label: 'Nama Z–A', description: 'Nama bahan Z sampai A' },
  { value: 'increase-desc', label: 'Naik terbesar', description: 'Kenaikan harga terbesar' },
];

export default function MasterSort({ value }: { value: MasterSortMode }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const query = searchParams.toString();
  const [sort, setSort] = useState(value);
  const [pending, startTransition] = useTransition();

  useEffect(() => setSort(value), [value]);

  const changeSort = (next: MasterSortMode) => {
    setSort(next);
    const params = new URLSearchParams(query);
    if (next === 'price-desc') params.delete('sort');
    else params.set('sort', next);
    const nextQuery = params.toString();
    startTransition(() => router.push(`${pathname}${nextQuery ? `?${nextQuery}` : ''}`, { scroll: false }));
  };

  return (
    <div>
      <p className="text-xs font-semibold text-neutral-500">Urutkan bahan</p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Urutkan bahan">
        {modes.map((mode) => (
          <button
            key={mode.value}
            type="button"
            title={mode.description}
            aria-label={mode.description}
            aria-pressed={sort === mode.value}
            disabled={pending}
            onClick={() => changeSort(mode.value)}
            className={`rounded-full border px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${
              sort === mode.value
                ? 'border-red-700 bg-red-700 text-white'
                : 'border-neutral-200 bg-white text-neutral-700 hover:border-red-300 hover:bg-amber-50'
            }`}
          >
            {mode.label}
          </button>
        ))}
      </div>
    </div>
  );
}
