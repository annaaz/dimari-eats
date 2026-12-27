'use client';
import { useState, useTransition } from 'react';
import { parseDecimal } from '@dimari/domain';
import { saveFinalHppConfigAction } from '@/app/actions';
import type { FinalHppConfig } from '@/lib/final-mentai';
import { rp, rp2 } from '@/lib/format';
import NumericInput from './NumericInput';
import { Card, ErrorText, Field, Hint, inputCls } from './ui';

type ConfigForm = {
  productionPcs: string;
  overheadTotal: string;
  packaging: { pcs: number; name: string; price: string }[];
  extras: { id: string; name: string; unitPrice: string; unitsPerPortion: string }[];
};

const toForm = (config: FinalHppConfig): ConfigForm => ({
  productionPcs: String(config.productionPcs),
  overheadTotal: String(config.overheadTotal),
  packaging: config.packaging.map((item) => ({ ...item, price: String(item.price) })),
  extras: config.extras.map((item) => ({
    ...item,
    unitPrice: String(item.unitPrice),
    unitsPerPortion: String(item.unitsPerPortion),
  })),
});
const numberValue = (value: string) => {
  const parsed = parseDecimal(value);
  return Number.isFinite(parsed) ? parsed : 0;
};
const compactInputCls = 'mt-1 min-w-0 w-full rounded-lg border border-neutral-300 bg-white px-2 py-2 text-sm dark:border-neutral-700 dark:bg-neutral-900';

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

export default function FinalHppSettings({ initialConfig }: { initialConfig: FinalHppConfig }) {
  const [form, setForm] = useState(() => toForm(initialConfig));
  const [sectionVisibility, setSectionVisibility] = useState({
    overhead: false,
    packaging: true,
    extras: true,
  });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, startTransition] = useTransition();
  const config: FinalHppConfig = {
    productionPcs: numberValue(form.productionPcs),
    overheadTotal: numberValue(form.overheadTotal),
    packaging: form.packaging.map((item) => ({ ...item, price: numberValue(item.price) })),
    extras: form.extras.map((item) => ({
      ...item,
      unitPrice: numberValue(item.unitPrice),
      unitsPerPortion: numberValue(item.unitsPerPortion),
    })),
  };

  const edit = (update: (current: ConfigForm) => ConfigForm) => {
    setForm(update);
    setError('');
    setNotice('');
  };
  const save = () => {
    if (!Number.isInteger(config.productionPcs) || config.productionPcs <= 0) {
      setError('Jumlah produksi harus bilangan bulat lebih dari 0 pcs.');
      return;
    }
    if (config.packaging.some((item) => !item.name.trim())) {
      setError('Nama setiap kemasan harus diisi.');
      return;
    }
    if (config.extras.some((item) => !item.name.trim())) {
      setError('Nama setiap komponen tambahan harus diisi.');
      return;
    }
    startTransition(async () => {
      const result = await saveFinalHppConfigAction(config);
      if (result.ok) setNotice('Pengaturan biaya, kemasan, dan komponen tersimpan.');
      else setError(result.error);
    });
  };
  const toggleSection = (section: keyof typeof sectionVisibility) =>
    setSectionVisibility((current) => ({ ...current, [section]: !current[section] }));

  return (
    <>
      <Card id="final-hpp-settings" className="space-y-1">
        <h2 className="font-bold">Mentai &amp; Packages</h2>
        <Hint>Atur biaya operasional, kemasan, dan komponen tambahan yang digunakan di kalkulator HPP Final.</Hint>
      </Card>

      <CollapsibleSection
        id="hpp-overhead-section"
        title="Gas, listrik, dan tenaga kerja"
        description="Masukkan total biaya untuk satu batch. Nilai alokasi hanya sebagai referensi dan belum ditambahkan otomatis ke HPP Final."
        expanded={sectionVisibility.overhead}
        onToggle={() => toggleSection('overhead')}
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Jumlah produksi (pcs)">
            <NumericInput
              className={inputCls}
              allowDecimal={false}
              value={form.productionPcs}
              onValueChange={(value) => edit((current) => ({ ...current, productionPcs: value }))}
            />
          </Field>
          <Field label="Total gas + listrik + tenaga kerja (Rp)">
            <NumericInput
              className={inputCls}
              allowDecimal={false}
              value={form.overheadTotal}
              onValueChange={(value) => edit((current) => ({ ...current, overheadTotal: value }))}
            />
          </Field>
        </div>
        <p className="text-xs text-neutral-500">
          Alokasi referensi: {config.productionPcs > 0 ? `${rp2(config.overheadTotal / config.productionPcs)} per pcs` : 'jumlah produksi belum valid'}.
          Nilai awal mengikuti contoh screenshot (476 pcs, sekitar Rp112,72/pcs); ganti total biaya dengan angka aktual.
        </p>
      </CollapsibleSection>

      <CollapsibleSection
        id="hpp-packaging-section"
        title="Lunchbox dan kemasan utama"
        description="Harga awal mengikuti screenshot. Nama dan harga kemasan dapat disesuaikan untuk tiap ukuran."
        expanded={sectionVisibility.packaging}
        onToggle={() => toggleSection('packaging')}
      >
        {form.packaging.map((item, index) => (
          <div key={item.pcs} className="grid grid-cols-[minmax(0,1fr)_minmax(110px,0.8fr)] gap-2 border-b border-neutral-100 pb-3 last:border-0 dark:border-neutral-800">
            <Field label={`Kemasan untuk isi ${item.pcs}`}>
              <input
                className={inputCls}
                value={item.name}
                maxLength={60}
                onChange={(event) => edit((current) => ({
                  ...current,
                  packaging: current.packaging.map((row, rowIndex) => rowIndex === index ? { ...row, name: event.target.value } : row),
                }))}
              />
            </Field>
            <Field label="Harga / porsi (Rp)">
              <NumericInput
                className={inputCls}
                allowDecimal={false}
                value={item.price}
                onValueChange={(value) => edit((current) => ({
                  ...current,
                  packaging: current.packaging.map((row, rowIndex) => rowIndex === index ? { ...row, price: value } : row),
                }))}
              />
            </Field>
          </div>
        ))}
      </CollapsibleSection>

      <CollapsibleSection
        id="hpp-extras-section"
        title="Sumpit, saus, dan komponen tambahan"
        description="Atur harga per unit dan jumlah yang masuk ke setiap porsi. Jumlah 0 berarti komponen tidak dihitung."
        expanded={sectionVisibility.extras}
        onToggle={() => toggleSection('extras')}
      >
        {form.extras.map((item, index) => (
          <div key={item.id} className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,0.85fr)_minmax(0,0.7fr)] items-end gap-2 border-b border-neutral-100 pb-3 last:border-0 dark:border-neutral-800">
            <Field label="Nama">
              <input
                className={compactInputCls}
                value={item.name}
                maxLength={60}
                onChange={(event) => edit((current) => ({
                  ...current,
                  extras: current.extras.map((row, rowIndex) => rowIndex === index ? { ...row, name: event.target.value } : row),
                }))}
              />
            </Field>
            <Field label="Harga / unit">
              <NumericInput
                className={compactInputCls}
                allowDecimal={false}
                value={item.unitPrice}
                onValueChange={(value) => edit((current) => ({
                  ...current,
                  extras: current.extras.map((row, rowIndex) => rowIndex === index ? { ...row, unitPrice: value } : row),
                }))}
              />
            </Field>
            <Field label="Unit / porsi">
              <NumericInput
                className={compactInputCls}
                value={item.unitsPerPortion}
                onValueChange={(value) => edit((current) => ({
                  ...current,
                  extras: current.extras.map((row, rowIndex) => rowIndex === index ? { ...row, unitsPerPortion: value } : row),
                }))}
              />
            </Field>
          </div>
        ))}
      </CollapsibleSection>

      <Card className="space-y-3">
        <div>
          <h2 className="font-bold">Simpan pengaturan</h2>
          <Hint>Perubahan pengaturan ini akan digunakan pada HPP Final.</Hint>
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        {notice && <p role="status" className="border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        <button type="button" className="w-full rounded-lg bg-red-700 px-4 py-3 font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50" disabled={pending} onClick={save}>
          {pending ? 'Menyimpan…' : 'Simpan pengaturan HPP'}
        </button>
      </Card>
    </>
  );
}
