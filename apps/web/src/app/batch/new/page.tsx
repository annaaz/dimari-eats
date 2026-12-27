import { load } from '@/lib/db';
import { metrics, nextBatchCode, sortedBatches } from '@/lib/services';
import BatchWizard from '@/components/BatchWizard';

export const dynamic = 'force-dynamic';

export default async function NewBatchPage() {
  const db = await load();
  const batches = sortedBatches(db);
  const drafts = [...db.drafts].reverse();
  const skin = db.items.find((item) => item.costGroup === 'skin');
  return (
    <BatchWizard
      items={db.items.filter((i) => i.costGroup === 'isian').map(({ id, name, kind, pricePerBase, basePrice, gramsPerKgChicken, pricedOn }) => ({ id, name, kind, pricePerBase, basePrice, gramsPerKgChicken, pricedOn }))}
      skinPrice={skin?.pricePerBase ?? 0}
      skinName={skin?.name ?? 'Kulit'}
      suppliers={db.suppliers}
      lastHpp={batches.length ? metrics(batches.at(-1)!).hppIsian : null}
      nextCode={nextBatchCode(db)}
      pendingDrafts={drafts}
    />
  );
}
