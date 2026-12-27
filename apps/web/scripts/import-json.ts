import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { seedDb, importSnapshot } from '../src/lib/db';
import type { DB } from '../src/lib/types';

async function main() {
  const envFile = path.resolve(process.cwd(), '.env.local');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const jsonFile = path.resolve(process.cwd(), 'data/db.json');
  const snapshot = existsSync(jsonFile)
    ? JSON.parse(readFileSync(jsonFile, 'utf8')) as DB
    : seedDb();
  snapshot.drafts = (snapshot.drafts ?? []).map((draft) => ({ ...draft, printRuns: draft.printRuns ?? [] }));

  await importSnapshot(snapshot);
  console.info(`Imported ${snapshot.items.length} ingredients, ${snapshot.suppliers.length} suppliers, ${snapshot.purchases.length} purchases, ${snapshot.batches.length} batches, and ${snapshot.drafts.length} drafts.`);
}

main().catch((error: unknown) => {
  console.error('JSON import failed:', error);
  process.exitCode = 1;
});
