import FinalMentaiCalculator from '@/components/FinalMentaiCalculator';
import { load, loadFinalHppConfig, loadMentaiRecipe } from '@/lib/db';
import { sortedBatches } from '@/lib/services';

export const dynamic = 'force-dynamic';

export default async function FinalMentaiPage() {
  const [db, recipe, config] = await Promise.all([load(), loadMentaiRecipe(), loadFinalHppConfig()]);
  const batches = sortedBatches(db).reverse().map((batch) => ({
    id: batch.id,
    code: batch.code,
    madeOn: batch.madeOn,
    pcs: batch.pcs,
    isianCost: batch.isianCost,
    skinCost: batch.skinCost,
    totalCost: batch.isianCost + batch.skinCost,
    hppIsian: batch.isianCost / batch.pcs,
    hppBatch: (batch.isianCost + batch.skinCost) / batch.pcs,
    rawG: batch.rawG,
    usableG: batch.usableG,
    usedG: batch.usedG,
    ...(batch.estimated ? { estimated: true } : {}),
  }));
  return <FinalMentaiCalculator recipe={recipe} batches={batches} initialConfig={config} />;
}
