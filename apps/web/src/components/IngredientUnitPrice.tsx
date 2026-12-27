'use client';
import { useEffect, useState } from 'react';
import { pricePerUnit, type Kind, type Unit } from '@dimari/domain';
import { num1, rp, rp2 } from '@/lib/format';

type DisplayUnit = Extract<Unit, 'gr' | 'kg' | 'ml' | 'L'>;
type IngredientKind = Extract<Kind, 'weight' | 'liquid'>;

const weightUnits = ['gr', 'kg'] as const;
const liquidUnits = ['ml', 'L'] as const;
const unitsFor = (kind: IngredientKind): readonly DisplayUnit[] => kind === 'weight' ? weightUnits : liquidUnits;
const defaultUnit = (kind: IngredientKind): DisplayUnit => kind === 'weight' ? 'kg' : 'L';
const unitLabel = (unit: DisplayUnit) => unit === 'gr' ? 'gram' : unit === 'kg' ? 'kilogram' : unit === 'ml' ? 'mililiter' : 'liter';

export default function IngredientUnitPrice({
  itemId,
  itemName,
  kind,
  pricePerBase,
  changePct,
}: {
  itemId: string;
  itemName: string;
  kind: IngredientKind;
  pricePerBase: number;
  changePct: number | null;
}) {
  const [unit, setUnit] = useState<DisplayUnit>(defaultUnit(kind));
  const [storageError, setStorageError] = useState(false);
  const storageKey = `dimari-master-price-unit:${itemId}`;
  const units = unitsFor(kind);

  useEffect(() => {
    try {
      const savedUnit = window.localStorage.getItem(storageKey);
      const matchingUnit = units.find((option) => option === savedUnit);
      if (matchingUnit) setUnit(matchingUnit);
    } catch {
      setStorageError(true);
    }
  }, [storageKey, units]);

  const selectUnit = (nextUnit: DisplayUnit) => {
    setUnit(nextUnit);
    setStorageError(false);
    try {
      window.localStorage.setItem(storageKey, nextUnit);
    } catch {
      setStorageError(true);
    }
  };

  return (
    <div className="text-right">
      <div className="inline-flex rounded-lg bg-neutral-100 p-0.5 dark:bg-neutral-800" role="group" aria-label={`Satuan harga ${itemName}`}>
        {units.map((option) => (
          <button
            key={option}
            type="button"
            aria-label={`Tampilkan harga ${itemName} per ${unitLabel(option)}`}
            aria-pressed={unit === option}
            onClick={() => selectUnit(option)}
            className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
              unit === option ? 'bg-white text-red-800 shadow-sm dark:bg-neutral-700 dark:text-white' : 'text-neutral-500 hover:text-neutral-800'
            }`}
          >
            {option}
          </button>
        ))}
      </div>
      <div className="mt-1 whitespace-nowrap font-bold">
        {pricePerBase > 0 ? `${unit === 'gr' || unit === 'ml' ? rp2(pricePerUnit(pricePerBase, unit)) : rp(pricePerUnit(pricePerBase, unit))}/${unit}` : '-'}
      </div>
      {pricePerBase > 0 && changePct !== null && (
        Math.abs(changePct) > 0.5
          ? <div className={`mt-1 flex items-center justify-end gap-1 text-sm font-extrabold ${changePct > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
              <span aria-hidden="true" className="text-base font-black leading-none">{changePct > 0 ? '▲' : '▼'}</span>
              <span>{num1(Math.abs(changePct))}%</span>
            </div>
          : <div className="mt-1 flex items-center justify-end gap-1 text-xs font-medium text-amber-700"><svg aria-hidden="true" viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M3 5.5h10M3 10.5h10" /></svg>Stabil</div>
      )}
      {storageError && <p role="status" className="mt-1 max-w-32 text-[10px] font-normal text-neutral-500">Pilihan tidak dapat disimpan di browser ini.</p>}
    </div>
  );
}
