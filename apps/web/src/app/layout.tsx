import type { Metadata, Viewport } from 'next';
import Image from 'next/image';
import './globals.css';
import InitialLoading from '@/components/InitialLoading';
import Nav from '@/components/Nav';
import PeriodFilter from '@/components/PeriodFilter';
import { Suspense } from 'react';

export const metadata: Metadata = {
  applicationName: 'Dimari Eats',
  title: 'Dimari Eats Ops',
  description: 'Master bahan, produksi batch, dan riwayat HPP',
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
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#8f1117' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="font-sans antialiased">
        <div className="mx-auto max-w-xl px-4 pb-24 pt-4">
          <header className="mb-3 border-b-2 border-red-700 pb-3">
            <div className="flex items-center gap-3">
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
              <div>
                <h1 className="font-semibold text-neutral-900">Dimari Eats Ops</h1>
                <p className="text-xs text-neutral-500">Operasional kitchen · bahan baku · produksi · HPP</p>
              </div>
            </div>
          </header>
          <Suspense fallback={null}><Nav /></Suspense>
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
