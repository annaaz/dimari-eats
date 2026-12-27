'use client';
import { useState, useTransition } from 'react';
import { deleteBatchAction } from '@/app/actions';

export default function DeleteBatchButton({ batchId, code }: { batchId: string; code: string }) {
  const [error, setError] = useState('');
  const [pending, start] = useTransition();

  const remove = () => {
    if (!window.confirm(`Hapus batch ${code} dari riwayat produksi? Riwayat sesi cetaknya juga akan dihapus.`)) return;
    setError('');
    start(async () => {
      const result = await deleteBatchAction(batchId);
      if (!result.ok) setError(result.error);
    });
  };

  return (
    <div className="text-right">
      <button type="button" aria-label={`Hapus riwayat produksi ${code}`} className="border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50" disabled={pending} onClick={remove}>
        {pending ? 'Menghapus…' : 'Hapus riwayat'}
      </button>
      {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
