import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { Client } from 'pg';
import { loadConfig, loadDotEnv } from '../config/config';

/** Carpeta db/migrations de la raíz del repositorio (vale igual desde src/ que desde dist/). */
export const DEFAULT_MIGRATIONS_DIR = path.resolve(__dirname, '../../../db/migrations');

const LOCK_ID = 727274; // evita que dos procesos migren a la vez

/**
 * Aplica en orden los .sql de db/migrations que aún no estén en schema_migrations.
 * Cada archivo va en su propia transacción: si falla, no queda a medias.
 */
export async function migrate(
  databaseUrl: string,
  dir: string = DEFAULT_MIGRATIONS_DIR,
  log: (msg: string) => void = console.log,
): Promise<string[]> {
  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  const appliedNow: string[] = [];
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_ID]);
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
    const applied = new Set(rows.map((r) => r.name));
    const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

    for (const file of files) {
      if (applied.has(file)) continue;
      const sql = await readFile(path.join(dir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Falló la migración ${file}: ${(error as Error).message}`);
      }
      appliedNow.push(file);
      log(`Migración aplicada: ${file}`);
    }
    if (appliedNow.length === 0) log('Base de datos al día.');
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]).catch(() => undefined);
    await client.end();
  }
  return appliedNow;
}

if (require.main === module) {
  loadDotEnv();
  migrate(loadConfig().databaseUrl, process.env.MIGRATIONS_DIR ?? DEFAULT_MIGRATIONS_DIR).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
