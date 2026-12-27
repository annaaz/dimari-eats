import type { Metadata, Viewport } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import './globals.css';
import InitialLoading from '@/components/InitialLoading';
import Nav from '@/components/Nav';
import SalesNav from '@/components/SalesNav';
import PeriodFilter from '@/components/PeriodFilter';
import { Suspense } from 'react';
import { getSession } from '@/lib/auth';
import { logoutAction } from './auth-actions';

export const metadata: Metadata = {
  applicationName: 'Dimari Eats',
  title: 'Dimari Eats Ops',
  description: 'Modul operasional Dimari Eats untuk Kitchen, penjualan, produksi, dan HPP',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Dimari Eats' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#fbf7ef' };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  return (
    <html lang="id">
      <body className="font-sans antialiased">
        <div className="mx-auto max-w-xl px-4 pb-24 pt-4">
          <header className="mb-3 border-b-2 border-red-700 pb-3">
            <div className="flex items-center gap-3">
              <Link href="/" className="flex min-w-0 flex-1 items-center gap-3">
                <div className="h-14 w-14 shrink-0">
                  <Image
                    src="/dimari-logo-square.jpeg"
                    alt="Dimari Eats"
                    width={590}
                    height={590}
                    priority
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <h1 className="font-semibold text-neutral-900">Dimari Eats Ops</h1>
                  <p className="text-xs text-neutral-500">Operasional kitchen · bahan baku · produksi · HPP · penjualan</p>
                </div>
              </Link>
              {session && (
                <div className="flex shrink-0 flex-col items-end">
                  <span className="text-[10px] font-semibold text-neutral-500">{session.role === 'owner' ? 'Owner' : 'Employee'}</span>
                  <form action={logoutAction}>
                    <button type="submit" className="text-xs font-semibold text-red-700">Keluar</button>
                  </form>
                </div>
              )}
            </div>
          </header>
          <Suspense fallback={null}><Nav /></Suspense>
          <Suspense fallback={null}><SalesNav /></Suspense>
          <Suspense fallback={null}><PeriodFilter /></Suspense>
          <main className="mt-4 space-y-4 rounded-2xl bg-white p-3 shadow-sm dark:bg-neutral-950">
            <Suspense fallback={null}>{children}</Suspense>
          </main>
        </div>
        <InitialLoading />
      </body>
    </html>
  );
}
