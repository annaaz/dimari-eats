import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { getPool } from '../src/lib/postgres';

async function main() {
  const envFile = path.resolve(process.cwd(), '.env.local');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const pool = getPool();
  try {
    const schemaFile = path.resolve(process.cwd(), '../../db/local_app_schema.sql');
    await pool.query(readFileSync(schemaFile, 'utf8'));
    console.info('Local PostgreSQL schema is ready.');
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error('PostgreSQL migration failed:', error);
  process.exitCode = 1;
});
