import LoginForm from '@/components/LoginForm';
import { isAuthConfigured, safeRedirectPath } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const params = await searchParams;
  const requestedPath = Array.isArray(params.next) ? params.next[0] : params.next;

  return (
    <div className="flex min-h-[65vh] items-center justify-center py-6">
      <section className="w-full max-w-md border border-amber-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-6">
          <div className="mb-4 flex h-12 w-12 items-center justify-center bg-red-700 text-white" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
              <rect x="5" y="10" width="14" height="11" />
              <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" />
              <circle cx="12" cy="14" r=".5" fill="currentColor" />
            </svg>
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[.18em] text-red-800">Akses operasional</p>
          <h2 className="mt-1 text-xl font-bold tracking-tight">Selamat datang</h2>
          <p className="mt-1 text-sm text-neutral-500">Masuk untuk melanjutkan ke Dimari Eats Ops.</p>
        </div>
        <LoginForm configured={isAuthConfigured()} next={safeRedirectPath(requestedPath ?? null)} />
        <p className="mt-5 border-t border-amber-100 pt-3 text-center text-xs text-neutral-500">
          Sesi berakhir otomatis setelah 12 jam.
        </p>
      </section>
    </div>
  );
}
