'use client';
import { useState } from 'react';
import Link from 'next/link';
import { calculateMentai, type MentaiRecipe } from '@/lib/mentai';
import {
  calculateFinalMentai,
  finalMentaiPortions,
  type FinalHppConfig,
} from '@/lib/final-mentai';
import { num1, numQty, rp, rp2 } from '@/lib/format';
import { Card, Field, Hint } from './ui';

type BatchOption = {
  id: string;
  code: string;
  madeOn: string;
  pcs: number;
  isianCost: number;
  skinCost: number;
  totalCost: number;
  hppIsian: number;
  hppBatch: number;
  rawG: number;
  usableG: number;
  usedG: number;
  estimated?: boolean;
};
type PortionSelection = {
  includeSauce: boolean;
  includePackaging: boolean;
  toppingIds: string[];
  extraIds: string[];
};

function initialPortionSelections(config: FinalHppConfig): Record<number, PortionSelection> {
  const selections: Record<number, PortionSelection> = {};
  for (const pcs of finalMentaiPortions) {
    selections[pcs] = {
      includeSauce: true,
      includePackaging: true,
      toppingIds: [],
      extraIds: config.extras.filter((extra) => extra.unitsPerPortion > 0).map((extra) => extra.id),
    };
  }
  return selections;
}

function ChecklistItem({
  checked,
  label,
  cost,
  disabled = false,
  onChange,
}: {
  checked: boolean;
  label: string;
  cost: number;
  disabled?: boolean;
  onChange: () => void;
}) {
  return (
    <label className={`flex items-center gap-2 py-1 ${disabled ? 'text-neutral-400' : ''}`}>
      <input
        type="checkbox"
        className="h-4 w-4 shrink-0 accent-red-700"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
      <span className="min-w-0 flex-1">{label}</span>
      <b className="shrink-0">{rp(cost)}</b>
    </label>
  );
}

function CollapsibleSection({
  id,
  title,
  description,
  expanded,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  description: string;
  expanded: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <Card className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-bold">{title}</h2>
          <Hint>{description}</Hint>
        </div>
        <label className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-red-700">
          <input
            type="checkbox"
            className="h-4 w-4 accent-red-700"
            checked={expanded}
            aria-controls={id}
            onChange={onToggle}
          />
          Checklist
        </label>
      </div>
      <div id={id} hidden={!expanded} className="space-y-4">
        {children}
      </div>
    </Card>
  );
}

export default function FinalMentaiCalculator({
  recipe,
  batches,
  initialConfig,
}: {
  recipe: MentaiRecipe;
  batches: BatchOption[];
  initialConfig: FinalHppConfig;
}) {
  const [batchId, setBatchId] = useState(batches[0]?.id ?? '');
  const [portionSelections, setPortionSelections] = useState(() => initialPortionSelections(initialConfig));
  const [checklistVisibility, setChecklistVisibility] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(finalMentaiPortions.map((pcs) => [pcs, true])),
  );
  const [sectionVisibility, setSectionVisibility] = useState({
    source: true,
  });
  const batch = batches.find((item) => item.id === batchId);
  const config: FinalHppConfig = initialConfig;
  const sauceCostPerGram = calculateMentai(recipe).costPerGram;

  const updatePortionSelection = (pcs: number, update: (current: PortionSelection) => PortionSelection) => {
    setPortionSelections((current) => ({ ...current, [pcs]: update(current[pcs]) }));
  };
  const togglePortionCost = (
    pcs: number,
    key: 'includeSauce' | 'includePackaging',
  ) => updatePortionSelection(pcs, (current) => ({ ...current, [key]: !current[key] }));
  const togglePortionItem = (pcs: number, key: 'toppingIds' | 'extraIds', id: string) =>
    updatePortionSelection(pcs, (current) => ({
      ...current,
      [key]: current[key].includes(id)
        ? current[key].filter((item) => item !== id)
        : [...current[key], id],
    }));
  const toggleChecklist = (pcs: number) =>
    setChecklistVisibility((current) => ({ ...current, [pcs]: !current[pcs] }));
  const toggleSection = (section: keyof typeof sectionVisibility) =>
    setSectionVisibility((current) => ({ ...current, [section]: !current[section] }));

  return (
    <>
      <CollapsibleSection
        id="hpp-source-section"
        title="HPP Final Dimsum Mentai"
        description="Gabungkan HPP dimsum, saus mentai, topping, dan kemasan untuk setiap ukuran porsi."
        expanded={sectionVisibility.source}
        onToggle={() => toggleSection('source')}
      >
        {batches.length ? (
          <>
            <label className="block text-xs font-semibold text-neutral-500">
              Sumber HPP dimsum
              <select
                className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base dark:border-neutral-700 dark:bg-neutral-900"
                value={batchId}
                onChange={(event) => setBatchId(event.target.value)}
              >
                {batches.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.code} · {item.madeOn}{item.estimated ? ' · estimasi' : ''}
                  </option>
                ))}
              </select>
            </label>
            {batch && (
              <div className="space-y-3 border border-amber-200 bg-amber-50 p-3 dark:border-amber-900 dark:bg-amber-950/10">
                <div>
                  <h3 className="text-sm font-bold">{batch.code} · {batch.madeOn}{batch.estimated ? ' · estimasi' : ''}</h3>
                  <p className="text-xs text-neutral-500">Ringkasan batch sumber HPP</p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ['Jumlah produksi', `${numQty(batch.pcs)} pcs`],
                    ['Total biaya batch', rp(batch.totalCost)],
                    ['Total biaya isian', rp(batch.isianCost)],
                    ['Total biaya kulit', rp(batch.skinCost)],
                    ['HPP isian / pcs', rp(batch.hppIsian)],
                    ['HPP batch termasuk kulit / pcs', rp2(batch.hppBatch)],
                  ].map(([label, value]) => (
                    <div key={label} className="min-w-0 bg-white/80 p-2 dark:bg-neutral-900/80">
                      <p className="text-[10px] leading-tight text-neutral-500">{label}</p>
                      <b className="mt-1 block truncate text-sm">{value}</b>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-amber-200 pt-2 text-[10px] dark:border-amber-900">
                  <p>Ayam mentah<b className="mt-1 block text-xs">{numQty(batch.rawG)} gr</b></p>
                  <p>Ayam bersih<b className="mt-1 block text-xs">{numQty(batch.usableG)} gr</b></p>
                  <p>Dipakai<b className="mt-1 block text-xs">{numQty(batch.usedG)} gr</b></p>
                </div>
              </div>
            )}
          </>
        ) : (
          <p role="status" className="border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            Belum ada batch produksi untuk menjadi sumber HPP dimsum. Simpan batch terlebih dahulu di menu Produksi.
          </p>
        )}
      </CollapsibleSection>

      <Card className="flex items-center justify-between gap-3">
        <p className="text-sm text-neutral-600 dark:text-neutral-300">
          Ubah biaya operasional, kemasan, dan komponen di menu Mentai &amp; Packages.
        </p>
        <Link
          href="/mentai#final-hpp-settings"
          className="shrink-0 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300"
        >
          Buka menu
        </Link>
      </Card>

      {batch && (
        <Card className="space-y-3">
          <div>
            <h2 className="font-bold">Ringkasan HPP Final</h2>
            <Hint>HPP dasar dimsum dari batch {batch.code} selalu dihitung. Centang komponen lain yang dipakai untuk setiap ukuran porsi.</Hint>
          </div>
          {finalMentaiPortions.map((pcs) => {
            const sauceGrams = recipe.portions.find((portion) => portion.pcs === pcs)?.sauceGrams ?? pcs * 7;
            const packaging = config.packaging.find((item) => item.pcs === pcs);
            const selection = portionSelections[pcs];
            const result = calculateFinalMentai({
              dimsumHppPerPc: batch.hppBatch,
              pcs,
              sauceGrams,
              sauceCostPerGram,
              toppings: recipe.toppings,
              selectedToppingIds: selection.toppingIds,
              productionPcs: config.productionPcs,
              overheadTotal: config.overheadTotal,
              packagingPrice: packaging?.price ?? 0,
              includeSauce: selection.includeSauce,
              includeOverhead: false,
              includePackaging: selection.includePackaging,
              extras: config.extras,
              selectedExtraIds: selection.extraIds,
            });
            return (
              <article key={pcs} className="space-y-2 border border-amber-200 bg-amber-50/50 p-3 dark:border-amber-900 dark:bg-amber-950/10">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold">Dimsum isi {pcs}</h3>
                    <p className="text-xs text-neutral-500">Saus {num1(sauceGrams)} gr · kemasan {packaging?.name ?? '-'}</p>
                  </div>
                  <div className="text-right">
                    <b className="block shrink-0 text-lg text-red-800 dark:text-red-300">{rp(result.totalCost)}</b>
                    <label className="mt-1 flex items-center justify-end gap-1.5 text-xs font-semibold text-red-700">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-red-700"
                        checked={checklistVisibility[pcs]}
                        aria-controls={`hpp-checklist-${pcs}`}
                        onChange={() => toggleChecklist(pcs)}
                      />
                      Checklist
                    </label>
                  </div>
                </div>
                <div id={`hpp-checklist-${pcs}`} hidden={!checklistVisibility[pcs]} className="space-y-1 border-t border-amber-200 pt-2 text-xs dark:border-amber-900">
                  <div className="flex justify-between gap-2"><span>Dimsum · {pcs} × {rp2(batch.hppBatch)} (termasuk kulit)</span><b>{rp(result.dimsumCost)}</b></div>
                  <ChecklistItem checked={selection.includeSauce} label={`Saus mentai · ${num1(sauceGrams)} gr`} cost={result.sauceCost} onChange={() => togglePortionCost(pcs, 'includeSauce')} />
                  {recipe.toppings.map((topping) => (
                    <ChecklistItem
                      key={topping.id}
                      checked={selection.toppingIds.includes(topping.id)}
                      label={`${topping.name} · ${pcs} × ${rp(topping.pricePerPc)}/pcs`}
                      cost={topping.pricePerPc * pcs}
                      onChange={() => togglePortionItem(pcs, 'toppingIds', topping.id)}
                    />
                  ))}
                  <ChecklistItem checked={selection.includePackaging} label={packaging?.name ?? 'Kemasan'} cost={result.packagingCost} onChange={() => togglePortionCost(pcs, 'includePackaging')} />
                  {config.extras.map((extra) => {
                    const enabled = extra.unitsPerPortion > 0;
                    return (
                      <ChecklistItem
                        key={extra.id}
                        checked={enabled && selection.extraIds.includes(extra.id)}
                        label={enabled
                          ? `${extra.name} · ${num1(extra.unitsPerPortion)} unit`
                          : `${extra.name} · atur jumlah unit di atas`}
                        cost={extra.unitPrice * extra.unitsPerPortion}
                        disabled={!enabled}
                        onChange={() => togglePortionItem(pcs, 'extraIds', extra.id)}
                      />
                    );
                  })}
                </div>
                <p className="text-right text-xs font-semibold text-neutral-600 dark:text-neutral-300">Rata-rata {rp2(result.costPerPc)} / pcs</p>
              </article>
            );
          })}
        </Card>
      )}
    </>
  );
}
