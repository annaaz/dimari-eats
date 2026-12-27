import { compareBatches, explainHppChange, type Delta } from '@dimari/domain';
import { load } from '@/lib/db';
import { metrics, sortedBatches, supplierEfficiencyProfiles, type SupplierEfficiencyProfile } from '@/lib/services';
import { Card, Hint } from '@/components/ui';
import HppChart from '@/components/HppChart';
import Trend from '@/components/Trend';
import DeleteBatchButton from '@/components/DeleteBatchButton';
import EditBatchButton from '@/components/EditBatchButton';
import BatchCostBreakdown from '@/components/BatchCostBreakdown';
import { num1, rp, shortDate } from '@/lib/format';
import { datePeriod, isWithinPeriod } from '@/lib/period';

export const dynamic = 'force-dynamic';
const LABEL: Record<string, string> = { hppIsian: 'HPP', yieldPct: 'efisiensi ayam', chickenPricePerKg: 'harga ayam', pcsPerKg: 'pcs per kg ayam' };
const txt = (d: Delta) => `${LABEL[d.metric]} ${d.delta > 0 ? '▲' : '▼'} ${num1(Math.abs(d.delta))}${d.unit === 'pts' ? ' poin' : '%'}`;

function SupplierPerformance({ profiles }: { profiles: SupplierEfficiencyProfile[] }) {
  return (
    <Card className="space-y-3">
      <div>
        <h2 className="font-bold">Performa supplier</h2>
        <Hint>Profil berdasarkan rata-rata efisiensi ayam dari batch yang tercatat, dibanding acuan supplier.</Hint>
      </div>
      {profiles.map(({ supplier, history, averageEfficiencyPct, bestBatch }) => {
        const latest = history.at(-1);
        const difference = averageEfficiencyPct === null ? null : averageEfficiencyPct - supplier.avgYieldPct;
        return (
          <section key={supplier.id} className="border-t border-amber-100 pt-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold">{supplier.name}</h3>
                <p className="text-xs text-neutral-500">{num1(history.length)} batch · acuan {num1(supplier.avgYieldPct)}%</p>
              </div>
              {averageEfficiencyPct !== null ? (
                <div className="text-right">
                  <p className="text-xl font-bold">{num1(averageEfficiencyPct)}%</p>
                  <p className={`text-xs font-semibold ${difference! >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    {difference! > 0 ? '+' : ''}{num1(difference!)} poin dari acuan
                  </p>
                </div>
              ) : <span className="text-sm text-neutral-500">Belum ada data</span>}
            </div>
            {averageEfficiencyPct !== null && (
              <>
                <div className="mt-2 h-2 bg-amber-50" role="progressbar" aria-label={`Rata-rata efisiensi ayam ${supplier.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(averageEfficiencyPct)}>
                  <div className={`h-full ${difference! >= 0 ? 'bg-emerald-700' : 'bg-red-700'}`} style={{ width: `${Math.max(0, Math.min(100, averageEfficiencyPct))}%` }} />
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <p className="bg-amber-50 p-2 text-neutral-600">
                    Batch terakhir: <b className="text-neutral-900">{latest?.batch.code} · {num1(latest?.efficiencyPct ?? 0)}%</b>
                  </p>
                  <p className="bg-amber-50 p-2 text-neutral-600">
                    Terbaik: <b className="text-neutral-900">{bestBatch?.batch.code} · {num1(bestBatch?.efficiencyPct ?? 0)}%</b>
                  </p>
                </div>
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-semibold text-red-800">Lihat riwayat efisiensi</summary>
                  <ul className="mt-1 divide-y divide-amber-100">
                    {[...history].reverse().map(({ batch, efficiencyPct }) => (
                      <li key={batch.id} className="flex justify-between gap-2 py-2 text-xs">
                        <div>
                          <span>{batch.code} · {shortDate(batch.madeOn)}{batch.estimated ? ' · estimasi' : ''}</span>
                          <p className="mt-0.5 text-neutral-500">Efisiensi {num1(efficiencyPct)}%</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <b>{rp(batch.isianCost + batch.skinCost)}</b>
                          <p className="text-[10px] text-neutral-500">estimasi total</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </details>
              </>
            )}
          </section>
        );
      })}
    </Card>
  );
}

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ from?: string | string[]; to?: string | string[] }> }) {
  const period = datePeriod(await searchParams);
  const db = await load();
  const list = sortedBatches(db).filter((batch) => isWithinPeriod(batch.madeOn, period));
  const supplierProfiles = supplierEfficiencyProfiles({ ...db, batches: list });
  if (!list.length) return <><SupplierPerformance profiles={supplierProfiles} /><Card><Hint>{period.from || period.to ? 'Tidak ada batch produksi pada periode ini.' : 'Belum ada batch produksi.'}</Hint></Card></>;
  const rows = list.map((b, i) => ({ b, m: metrics(b), d: i ? compareBatches(metrics(b), metrics(list[i - 1])) : null }));
  const latest = rows.at(-1)!, prev = rows.at(-2);
  const ex = latest.d ? explainHppChange(latest.d) : null;
  const hppDelta = latest.d?.find((x) => x.metric === 'hppIsian');
  const tc = list.reduce((a, b) => a + b.isianCost, 0), tp = list.reduce((a, b) => a + b.pcs, 0);
  const totalEstimatedSkinCost = list.reduce((sum, batch) => sum + batch.skinCost, 0);
  const totalEstimatedCost = list.reduce((sum, batch) => sum + batch.isianCost + batch.skinCost, 0);
  const sup = (id: string) => db.suppliers.find((s) => s.id === id)?.name ?? id;
  const skinItemId = db.items.find((item) => item.costGroup === 'skin')?.id;
  return (
    <>
      <Card className="space-y-2">
        <Hint>HPP isian per pcs · {latest.b.code}</Hint>
        <div className="text-3xl font-bold">{rp(latest.m.hppIsian)}</div>
        {hppDelta && prev ? <div><Trend d={hppDelta} /> <span className="text-sm text-neutral-500">dibanding {prev.b.code} ({rp(prev.m.hppIsian)})</span></div> : <Hint>Batch pertama, belum ada pembanding.</Hint>}
        {ex && (ex.worse.length > 0 || ex.better.length > 0) && <p className="text-sm text-neutral-500">{ex.worse.length > 0 && <>Memberatkan: {ex.worse.map(txt).join(', ')}. </>}{ex.better.length > 0 && <>Membantu: {ex.better.map(txt).join(', ')}.</>}</p>}
        <div className="grid grid-cols-3 gap-2 pt-2 text-center text-sm">
          {[['Batch', num1(list.length)], ['Total pcs', num1(tp)], ['HPP rata-rata', rp(tc / tp)]].map(([k, v]) => <div key={k} className="min-w-0 bg-neutral-100 p-2 dark:bg-neutral-800"><div className="text-xs text-neutral-500">{k}</div><b className="block truncate">{v}</b></div>)}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border border-amber-100 bg-amber-50 p-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold">Estimasi total biaya produksi</p>
            <p className="mt-1 text-xs text-neutral-500">Isian {rp(tc)} · kulit {rp(totalEstimatedSkinCost)}</p>
          </div>
          <b className="whitespace-nowrap text-lg">{rp(totalEstimatedCost)}</b>
        </div>
      </Card>
      <SupplierPerformance profiles={supplierProfiles} />
      <Card className="space-y-3">
        <div>
          <h2 className="font-bold">Tren produksi</h2>
          <Hint>Bandingkan metrik antar batch. Pilih titik untuk melihat detailnya.</Hint>
        </div>
        <HppChart data={rows.slice(-8).map((r) => ({
          label: r.b.code,
          date: r.b.madeOn,
          supplier: sup(r.b.supplierId),
          pcs: r.b.pcs,
          totalCost: r.b.isianCost + r.b.skinCost,
          values: {
            hppIsian: r.m.hppIsian,
            yieldPct: r.m.yieldPct,
            chickenPricePerKg: r.m.chickenPricePerKg,
            pcsPerKg: r.m.pcsPerKg,
          },
        }))} />
      </Card>
      {[...rows].reverse().map(({ b, m, d }) => {
        const g = (k: string) => d?.find((x) => x.metric === k);
        const printRuns = b.printRuns?.filter((run) => isWithinPeriod(run.date, period)) ?? [];
        return (
          <Card key={b.id} className="space-y-2">
            <div className="flex items-baseline justify-between"><b>{b.code} · {shortDate(b.madeOn)}</b><span className="text-lg font-bold text-red-700 dark:text-red-400">{rp(m.hppIsian)}</span></div>
            <Hint>{sup(b.supplierId)} · {num1(b.pcs)} pcs{b.estimated ? ' · data estimasi' : ''}</Hint>
            <div className="border border-amber-100 bg-amber-50 p-2">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <span className="text-sm font-semibold leading-tight">Estimasi total biaya produksi</span>
                <b className="whitespace-nowrap text-right">{rp(b.isianCost + b.skinCost)}</b>
              </div>
              <p className="mt-1 text-xs text-neutral-500">Isian {rp(b.isianCost)} · kulit {rp(b.skinCost)}</p>
            </div>
            <BatchCostBreakdown lines={b.ingredientBreakdown ?? []} />
            {printRuns.length > 0 && (
              <details>
                <summary className="cursor-pointer text-xs font-semibold text-red-800">Rincian cetak · {num1(printRuns.length)} sesi{period.from || period.to ? ' pada periode' : ''}</summary>
                <ul className="mt-1 divide-y divide-amber-100">
                  {printRuns.map((run, index) => (
                    <li key={`${run.date}-${index}`} className="flex justify-between py-2 text-xs">
                      <span>{shortDate(run.date)}</span><b>{num1(run.pcs)} pcs</b>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div>{g('hppIsian') ? <><Trend d={g('hppIsian')!} /> <span className="text-xs text-neutral-500">HPP vs batch sebelumnya</span></> : <span className="text-xs font-semibold text-neutral-500">Batch pertama</span>}</div>
            <div className="grid grid-cols-3 gap-2 text-sm">
              {([['Efisiensi ayam', `${num1(m.yieldPct)}%`, 'yieldPct'], ['Harga ayam', `${rp(m.chickenPricePerKg)}/kg`, 'chickenPricePerKg'], ['Pcs / kg ayam', num1(m.pcsPerKg), 'pcsPerKg']] as const).map(([k, v, key]) => (
                <div key={k} className="rounded-lg bg-neutral-100 p-2 dark:bg-neutral-800"><div className="text-[11px] font-semibold text-neutral-500">{k}</div><b className="block">{v}</b>{g(key) && <Trend d={g(key)!} />}</div>
              ))}
            </div>
            <div className="flex flex-wrap items-start justify-end gap-2">
              <EditBatchButton batch={b} suppliers={db.suppliers} skinItemId={skinItemId} />
              <DeleteBatchButton batchId={b.id} code={b.code} />
            </div>
          </Card>
        );
      })}
      <Hint>Hijau berarti membaik, merah berarti memburuk dibanding batch sebelumnya.{list.some((b) => b.estimated) ? ' Biaya batch bertanda estimasi dihitung dari HPP/porsi di sheet.' : ''}</Hint>
    </>
  );
}
