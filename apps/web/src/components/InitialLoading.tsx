'use client';
import { useEffect, useState } from 'react';

export default function InitialLoading() {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setLoading(false), 600);
    return () => window.clearTimeout(timer);
  }, []);

  if (!loading) return null;

  return (
    <div role="status" aria-live="polite" aria-label="Memuat Dimari Eats" className="fixed inset-0 z-[100] flex items-center justify-center bg-[#fbf7ef]">
      <div className="w-56 space-y-3">
        <p className="text-center text-sm font-black tracking-[0.18em] text-red-800">DIMARI EATS</p>
        <div aria-hidden="true" className="h-1 overflow-hidden bg-amber-100">
          <div className="loading-indicator h-full w-1/3 bg-red-700" />
        </div>
        <span className="block text-center text-xs text-neutral-500">Memuat aplikasi…</span>
      </div>
    </div>
  );
}
