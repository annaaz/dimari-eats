'use client';
import { useState } from 'react';
import { maxProductImageDataLength } from '@/lib/products';
import { ErrorText } from './ui';
import SalesIcon from './SalesIcon';

const maxUploadBytes = 8 * 1024 * 1024;

export default function ProductImagePicker({
  value,
  onChange,
  label = 'Foto produk',
  variant = 'compact',
}: {
  value?: string;
  onChange: (imageDataUrl: string | undefined) => void;
  label?: string;
  variant?: 'compact' | 'large';
}) {
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const selectImage = async (file?: File) => {
    setError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Pilih foto JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > maxUploadBytes) {
      setError('Ukuran foto sebelum diproses maksimal 8 MB.');
      return;
    }

    setProcessing(true);
    try {
      if (typeof createImageBitmap !== 'function') {
        throw new Error('Browser ini belum mendukung pemrosesan foto. Coba gunakan browser lain.');
      }
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) {
        bitmap.close();
        throw new Error('Foto tidak dapat diproses.');
      }
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();

      for (const quality of [0.82, 0.7, 0.58, 0.46]) {
        const imageDataUrl = canvas.toDataURL('image/jpeg', quality);
        if (imageDataUrl.length <= maxProductImageDataLength) {
          onChange(imageDataUrl);
          return;
        }
      }
      throw new Error('Foto masih terlalu besar. Pilih foto dengan resolusi lebih kecil.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Foto tidak dapat diproses.');
    } finally {
      setProcessing(false);
    }
  };

  const preview = (
    <span
      className={`flex items-center justify-center overflow-hidden bg-white text-red-800 ${variant === 'large' ? 'aspect-square' : 'h-16 w-16 shrink-0'}`}
      style={variant === 'large' ? { width: '80%' } : undefined}
    >
        {value
          ? <img src={value} alt={label} className="h-full w-full object-contain" />
          : <SalesIcon name="product" className="h-7 w-7" />}
    </span>
  );

  return (
    <div className={`min-w-0 ${variant === 'large' ? 'space-y-2' : 'flex items-center gap-3'}`}>
      {preview}
      <div className="min-w-0 flex-1 space-y-1">
        <p className="text-xs font-semibold text-neutral-600 dark:text-neutral-300">{label}</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="cursor-pointer border border-neutral-300 px-2 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-amber-50 dark:border-neutral-700 dark:text-neutral-200">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={processing}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                void selectImage(file);
              }}
            />
            {processing ? 'Memproses…' : value ? 'Ganti foto' : 'Pilih foto'}
          </label>
          {value && (
            <button
              type="button"
              className="px-2 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
              onClick={() => {
                setError('');
                onChange(undefined);
              }}
            >
              Hapus
            </button>
          )}
        </div>
        <p className="text-[10px] leading-relaxed text-neutral-500">JPG, PNG, atau WebP · maksimal 8 MB, otomatis dikompres.</p>
        {error && <ErrorText>{error}</ErrorText>}
      </div>
    </div>
  );
}
