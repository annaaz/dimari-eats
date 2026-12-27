import { compareBatches } from '@dimari/domain';
import { pricePerUnit, type Kind, type Unit } from '@dimari/domain';
import { load } from '@/lib/db';
import { metrics, sortedBatches } from '@/lib/services';
import { Card, Hint } from '@/components/ui';
import HppChart from '@/components/HppChart';
import Trend from '@/components/Trend';
import PriceChangeIndicator from '@/components/PriceChangeIndicator';
import PeriodLink from '@/components/PeriodLink';
import { num1, rp, shortDate } from '@/lib/format';
import { datePeriod, isWithinPeriod } from '@/lib/period';
import KitchenModuleMenu from '@/components/KitchenModuleMenu';

export const dynamic = 'force-dynamic';

const displayUnit = (kind: Kind): Unit => (kind === 'liquid' ? 'L' : kind === 'count' ? 'pcs' : 'kg');

export default async function KitchenPage({ searchParams }: { searchParams: Promise<{ from?: string | string[]; to?: string | string[] }> }) {
  const period = datePeriod(await searchParams);
  const db = await load();
  const batches = sortedBatches(db).filter((batch) => isWithinPeriod(batch.madeOn, period));
  const latestBatch = batches.at(-1);
  const previousBatch = batches.at(-2);
  const latestMetrics = latestBatch ? metrics(latestBatch) : null;
  const previousMetrics = previousBatch ? metrics(previousBatch) : null;
  const hppChange = latestMetrics && previousMetrics
    ? compareBatches(latestMetrics, previousMetrics).find((delta) => delta.metric === 'hppIsian')
    : undefined;
  const supplierName = (id: string) => db.suppliers.find((supplier) => supplier.id === id)?.name ?? id;
  const itemChanges = db.items.map((item) => ({
    ...item,
    changePct: item.basePrice > 0 && item.pricePerBase > 0 ? (item.pricePerBase / item.basePrice - 1) * 100 : null,
  }));
  const increases = itemChanges.filter((item) => item.changePct !== null && item.changePct > 0.5).sort((a, b) => b.changePct! - a.changePct!);
  const decreases = itemChanges.filter((item) => item.changePct !== null && item.changePct < -0.5).sort((a, b) => a.changePct! - b.changePct!);
  const stable = itemChanges.filter((item) => item.changePct !== null && Math.abs(item.changePct) <= 0.5);
  const noReference = itemChanges.filter((item) => item.changePct === null);

  return (
    <>
      <KitchenModuleMenu />

      <section className="border border-amber-100 bg-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-wide text-red-700">PRODUKSI TERAKHIR</p>
            {latestBatch ? (
              <>
                <h2 className="mt-1 text-xl font-bold">{latestBatch.code}</h2>
                <p className="mt-1 text-sm text-neutral-500">{shortDate(latestBatch.madeOn)} · {supplierName(latestBatch.supplierId)} · {num1(latestBatch.pcs)} pcs</p>
              </>
            ) : (
              <>
                <h2 className="mt-1 text-xl font-bold">{period.from || period.to ? 'Tidak ada produksi pada periode ini' : 'Belum ada produksi'}</h2>
                <p className="mt-1 text-sm text-neutral-500">{period.from || period.to ? 'Coba perluas periode atau hapus filternya.' : 'Catat batch pertama untuk melihat ringkasan produksi.'}</p>
              </>
            )}
          </div>
          {latestBatch && <PeriodLink href="/history" className="shrink-0 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">Riwayat</PeriodLink>}
        </div>
        {latestBatch && latestMetrics && (
          <>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <div className="bg-amber-50 p-3">
                <p className="text-xs text-neutral-500">HPP isian / pcs</p>
                <p className="mt-1 text-xl font-bold text-red-800">{rp(latestMetrics.hppIsian)}</p>
                {hppChange && <div className="mt-1"><Trend d={hppChange} /></div>}
              </div>
              <div className="bg-amber-50 p-3">
                <p className="text-xs text-neutral-500">Berat bersih ayam</p>
                <p className="mt-1 text-xl font-bold">{num1(latestBatch.usableG / 1000)} kg</p>
                <p className="mt-1 text-xs text-neutral-500">dari {num1(latestBatch.rawG / 1000)} kg mentah</p>
              </div>
              <div className="bg-amber-50 p-3">
                <p className="text-xs text-neutral-500">Efisiensi ayam</p>
                <p className="mt-1 text-lg font-bold">{num1(latestMetrics.yieldPct)}%</p>
              </div>
              <div className="bg-amber-50 p-3">
                <p className="text-xs text-neutral-500">Harga ayam bersih</p>
                <p className="mt-1 text-lg font-bold">{rp(latestMetrics.chickenPricePerKg)}/kg</p>
              </div>
            </div>
            <div className="mt-2 border border-amber-100 bg-amber-50 p-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-sm font-semibold">Estimasi total biaya produksi</p>
                <b>{rp(latestBatch.isianCost + latestBatch.skinCost)}</b>
              </div>
              <p className="mt-1 text-xs text-neutral-500">Isian {rp(latestBatch.isianCost)} · kulit {rp(latestBatch.skinCost)}</p>
            </div>
            {latestBatch.estimated && <p className="mt-2 text-xs text-amber-800">Biaya batch ini merupakan estimasi.</p>}
          </>
        )}
      </section>

      <Card className="space-y-3">
        <div>
          <h2 className="font-bold">Grafik performa produksi</h2>
          <Hint>Tren 8 batch terakhir. Pilih metrik atau titik untuk membandingkan hasil.</Hint>
        </div>
        {batches.length > 0 ? (
          <HppChart data={batches.slice(-8).map((batch) => {
            const batchMetrics = metrics(batch);
            return {
              label: batch.code,
              date: batch.madeOn,
              supplier: supplierName(batch.supplierId),
              pcs: batch.pcs,
              totalCost: batch.isianCost + batch.skinCost,
              values: {
                hppIsian: batchMetrics.hppIsian,
                yieldPct: batchMetrics.yieldPct,
                chickenPricePerKg: batchMetrics.chickenPricePerKg,
                pcsPerKg: batchMetrics.pcsPerKg,
              },
            };
          })} />
        ) : (
          <p className="bg-amber-50 p-3 text-sm text-neutral-600">Grafik akan muncul setelah batch produksi pertama dicatat.</p>
        )}
        <PeriodLink href="/history" className="block text-center text-sm font-semibold text-red-700">Buka riwayat produksi</PeriodLink>
      </Card>

      <Card id="kenaikan-harga" className="scroll-mt-4">
        <div className="mb-2 flex items-start justify-between gap-2">
          <div>
              <h2 className="font-bold">Analisis harga bahan</h2>
            <Hint>Dibanding harga referensi di Master bahan</Hint>
          </div>
        </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { label: 'Naik', value: increases.length, className: 'bg-red-50 text-red-800' },
              { label: 'Turun', value: decreases.length, className: 'bg-emerald-50 text-emerald-800' },
              { label: 'Stabil', value: stable.length, className: 'bg-amber-50 text-amber-900' },
              { label: 'Belum ada acuan', value: noReference.length, className: 'bg-neutral-100 text-neutral-700' },
            ].map((summary) => (
              <div key={summary.label} className={`p-2 ${summary.className}`}>
                <p className="text-xs">{summary.label}</p>
                <p className="text-lg font-bold">{num1(summary.value)} bahan</p>
              </div>
            ))}
          </div>
          <h3 className="mt-4 font-semibold">Bahan yang harganya naik</h3>
        {increases.length ? (
            <ul className="divide-y divide-neutral-200">
            {increases.map((item) => {
              const unit = displayUnit(item.kind);
              return (
                <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold">{item.name}</p>
                    <p className="text-xs text-neutral-500">{rp(pricePerUnit(item.pricePerBase, unit))}/{unit}</p>
                      {item.pricedOn && <p className="mt-0.5 text-xs text-neutral-500">Belanja terakhir: {shortDate(item.pricedOn)}</p>}
                  </div>
                    <PriceChangeIndicator changePct={item.changePct} />
                </li>
              );
            })}
          </ul>
        ) : (
            <p className="py-3 text-sm text-neutral-500">Belum ada bahan yang mengalami kenaikan harga.</p>
        )}
          {(decreases.length > 0 || stable.length > 0 || noReference.length > 0) && (
            <details className="mt-2 border-t border-neutral-200 pt-3">
              <summary className="cursor-pointer text-sm font-semibold text-red-700">Lihat bahan yang turun, stabil, atau belum ada acuan</summary>
              <ul className="mt-2 divide-y divide-neutral-200">
                {[...decreases, ...stable, ...noReference].map((item) => {
                  const unit = displayUnit(item.kind);
                  const status = item.changePct === null
                    ? item.pricePerBase > 0 ? 'Belum ada acuan' : 'Belum ada harga'
                    : item.changePct < -0.5 ? `Turun ${num1(Math.abs(item.changePct))}%`
                      : `Stabil ${num1(Math.abs(item.changePct))}%`;
                  return (
                    <li key={item.id} className="flex items-center justify-between gap-3 py-2">
                      <div>
                        <p className="text-sm font-semibold">{item.name}</p>
                        <p className="text-xs text-neutral-500">{item.pricePerBase > 0 ? `${rp(pricePerUnit(item.pricePerBase, unit))}/${unit}` : 'Belum ada harga master'}</p>
                      </div>
                      {item.changePct !== null
                        ? <PriceChangeIndicator changePct={item.changePct} />
                        : <span className="text-xs font-semibold text-neutral-500">{status}</span>}
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
        <PeriodLink href="/master" className="mt-2 block text-center text-sm font-semibold text-red-700 dark:text-red-400">
          Buka Master bahan
        </PeriodLink>
      </Card>
    </>
  );
}
