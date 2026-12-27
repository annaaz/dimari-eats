import { Pool } from 'pg';

export function getPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not set. Configure it in apps/web/.env.local.');
  }

  const globalWithPool = globalThis as typeof globalThis & { dimariPostgresPool?: Pool };
  if (!globalWithPool.dimariPostgresPool) {
    const pool = new Pool({ connectionString });
    pool.on('error', (error) => console.error('Unexpected PostgreSQL pool error', error));
    globalWithPool.dimariPostgresPool = pool;
  }
  return globalWithPool.dimariPostgresPool;
}
