export default function Loading() {
  return (
    <div role="status" aria-live="polite" aria-label="Memuat halaman" className="space-y-4">
      <span className="sr-only">Memuat halaman…</span>
      <div aria-hidden="true" className="h-1 overflow-hidden bg-amber-100">
        <div className="loading-indicator h-full w-1/3 bg-red-700" />
      </div>
      <div aria-hidden="true" className="space-y-4">
        <section className="space-y-3 border border-amber-100 bg-white p-4">
          <div className="h-3 w-32 animate-pulse bg-amber-100" />
          <div className="h-6 w-40 animate-pulse bg-amber-100" />
          <div className="grid grid-cols-2 gap-2">
            <div className="h-16 animate-pulse bg-amber-50" />
            <div className="h-16 animate-pulse bg-amber-50" />
          </div>
        </section>
        <section className="space-y-3 border border-amber-100 bg-white p-4">
          <div className="h-5 w-36 animate-pulse bg-amber-100" />
          <div className="h-12 animate-pulse bg-amber-50" />
          <div className="h-12 animate-pulse bg-amber-50" />
          <div className="h-12 animate-pulse bg-amber-50" />
        </section>
      </div>
    </div>
  );
}
