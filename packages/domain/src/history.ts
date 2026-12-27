export interface BatchMetrics { hppIsian: number; yieldPct: number; chickenPricePerKg: number; pcsPerKg: number }
export type Verdict = 'better' | 'worse' | 'flat';
export interface Delta { metric: keyof BatchMetrics; delta: number; unit: '%' | 'pts'; verdict: Verdict }

// goodUp: is an increase good? pts: compare in percentage points instead of %.
const RULES: Record<keyof BatchMetrics, { goodUp: boolean; pts: boolean }> = {
  hppIsian: { goodUp: false, pts: false },
  yieldPct: { goodUp: true, pts: true },
  chickenPricePerKg: { goodUp: false, pts: false },
  pcsPerKg: { goodUp: true, pts: false },
};
export function compareBatches(cur: BatchMetrics, prev: BatchMetrics, flat = 0.05): Delta[] {
  return (Object.keys(RULES) as (keyof BatchMetrics)[]).map((metric) => {
    const r = RULES[metric];
    const delta = r.pts ? cur[metric] - prev[metric] : (cur[metric] / prev[metric] - 1) * 100;
    const verdict: Verdict = Math.abs(delta) < flat ? 'flat' : delta > 0 === r.goodUp ? 'better' : 'worse';
    return { metric, delta, unit: r.pts ? 'pts' : '%', verdict };
  });
}
/** Drivers behind an HPP change (HPP itself excluded; small moves ignored). */
export function explainHppChange(deltas: Delta[], threshold = 0.5) {
  const f = deltas.filter((d) => d.metric !== 'hppIsian' && Math.abs(d.delta) >= threshold);
  return { worse: f.filter((d) => d.verdict === 'worse'), better: f.filter((d) => d.verdict === 'better') };
}
