'use client';
import { useState, useTransition } from 'react';
import { parseDecimal } from '@dimari/domain';
import { addItemAction } from '@/app/actions';
import NumericInput from './NumericInput';
import { Card, ErrorText, Field, btn2Cls, btnCls, inputCls } from './ui';

export default function AddItemForm() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState('weight');
  const [ratio, setRatio] = useState('');
  const [err, setErr] = useState('');
  const [pending, start] = useTransition();
  if (!open) return <button className={btn2Cls} onClick={() => setOpen(true)}>+ Bahan baru</button>;
  const submit = () => start(async () => {
    const g = parseDecimal(ratio || '0');
    const r = await addItemAction({ name, kind, gramsPerKgChicken: Number.isFinite(g) ? g : 0 });
    if (r.ok) { setName(''); setRatio(''); setErr(''); setOpen(false); } else setErr(r.error);
  });
  return (
    <Card className="space-y-3">
      <h2 className="font-bold">Bahan baru</h2>
      <Field label="Nama bahan"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Jenis">
          <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="weight">Berat (gr)</option><option value="liquid">Cairan (ml)</option><option value="count">Satuan (pcs)</option>
          </select>
        </Field>
        <Field label="Resep standar (gr per kg ayam)"><NumericInput className={inputCls} placeholder="0" value={ratio} onValueChange={setRatio} /></Field>
      </div>
      {err && <ErrorText>{err}</ErrorText>}
      <div className="grid grid-cols-2 gap-2">
        <button className={btnCls} disabled={!name.trim() || pending} onClick={submit}>Tambah</button>
        <button className={btn2Cls} onClick={() => setOpen(false)}>Batal</button>
      </div>
    </Card>
  );
}
