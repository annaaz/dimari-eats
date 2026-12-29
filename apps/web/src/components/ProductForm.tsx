'use client';
import { useState, useTransition } from 'react';
import { addProductAction } from '@/app/actions';
import NumericInput from './NumericInput';
import { Card, ErrorText, Field, btnCls, inputCls } from './ui';
import SalesIcon from './SalesIcon';
import ProductImagePicker from './ProductImagePicker';
import { defaultProductCategory, defaultProductType, productCategories, stockProductTypes } from '@/lib/products';
import type { ProductType } from '@/lib/types';

export default function ProductForm({ onSuccess }: { onSuccess?: () => void }) {
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('');
  const [category, setCategory] = useState(defaultProductCategory);
  const [productType, setProductType] = useState<ProductType>(defaultProductType);
  const [imageDataUrl, setImageDataUrl] = useState<string>();
  const [portionPcs, setPortionPcs] = useState<'1' | '3' | '4' | '6' | '8' | '10' | '16' | ''>('');
  const [err, setErr] = useState('');
  const [pending, start] = useTransition();

  const submit = () => start(async () => {
    const priceNum = Number(price);
    const costNum = Number(cost);
    const r = await addProductAction({
      name: name.trim(),
      price: priceNum,
      cost: costNum,
      category,
      productType,
      imageDataUrl,
      portionPcs: portionPcs ? Number(portionPcs) : undefined,
    });
    if (r.ok) {
      setName('');
      setPrice('');
      setCost('');
      setCategory(defaultProductCategory);
      setProductType(defaultProductType);
      setImageDataUrl(undefined);
      setPortionPcs('');
      setErr('');
      onSuccess?.();
    } else {
      setErr(r.error);
    }
  });

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-amber-100 text-red-800">
          <SalesIcon name="product" className="h-5 w-5" />
        </span>
        <div>
          <h2 id="add-product-title" className="font-bold">Tambah Produk</h2>
          <p className="text-xs text-neutral-500">Lengkapi harga jual dan biaya produksi.</p>
        </div>
      </div>
      <Field label="Nama produk">
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Contoh: Mentai 4 pcs" />
      </Field>
      <Field label="Kategori produk">
        <select className={inputCls} value={category} onChange={(event) => {
          const selected = productCategories.find((option) => option.id === event.target.value);
          if (!selected) return;
          setCategory(selected.id);
          if (selected.id === 'add-ons') {
            setProductType('add-on');
            setPortionPcs('1');
          } else if (productType === 'add-on') {
            setProductType(defaultProductType);
            setPortionPcs('');
          }
        }}>
          {productCategories.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </Field>
      {category === 'add-ons' ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-neutral-500">Jenis produk</p>
          <p className="text-sm font-semibold">Add-on · 1 item</p>
        </div>
      ) : (
        <>
          <Field label="Jenis dimsum">
            <select className={inputCls} value={productType} onChange={(event) => setProductType(event.target.value as ProductType)}>
              {stockProductTypes.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}
            </select>
          </Field>
          <Field label="Porsi (opsional)">
            <select className={inputCls} value={portionPcs} onChange={(e) => setPortionPcs(e.target.value as typeof portionPcs)}>
              <option value="">Pilih porsi</option>
              <option value="3">3 pcs</option>
              <option value="4">4 pcs</option>
              <option value="6">6 pcs</option>
              <option value="8">8 pcs</option>
              <option value="10">10 pcs</option>
              <option value="16">16 pcs</option>
            </select>
          </Field>
        </>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Harga jual (Rp)">
          <NumericInput className={inputCls} allowDecimal={false} placeholder="45000" value={price} onValueChange={setPrice} />
        </Field>
        <Field label="Biaya produksi (Rp)">
          <NumericInput className={inputCls} allowDecimal={false} placeholder="0" value={cost} onValueChange={setCost} />
        </Field>
      </div>
      <ProductImagePicker value={imageDataUrl} onChange={setImageDataUrl} />
      {err && <ErrorText>{err}</ErrorText>}
      <button className={btnCls} disabled={!name.trim() || !price || pending} onClick={submit}>{pending ? 'Menyimpan...' : 'Simpan Produk'}</button>
    </Card>
  );
}
