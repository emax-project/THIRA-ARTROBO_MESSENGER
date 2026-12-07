import { readFileSync } from 'node:fs';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

let client;
export function groupwarePostgresConfig(env = process.env) {
  const path = String(env.GROUPWARE_ENV_FILE || '').trim();
  if (!path) throw new Error('GROUPWARE_ENV_FILE_REQUIRED');
  const source = dotenv.parse(readFileSync(path));
  if (source.DB_TYPE !== 'postgres') throw new Error('GROUPWARE_POSTGRES_REQUIRED');
  const schema = String(env.GROUPWARE_PG_SCHEMA || source.PG_SEARCH_PATH?.split(',')[0] || '').trim();
  if (!/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('GROUPWARE_SCHEMA_INVALID');
  const url = new URL('postgresql://localhost');
  url.hostname = source.DB_HOST || '127.0.0.1';
  url.port = String(source.DB_PORT || 5432);
  url.pathname = '/' + (source.DB_DATABASE || source.DB_NAME || '');
  url.username = source.DB_USERNAME || source.DB_USER || '';
  url.password = source.DB_PASSWORD || '';
  if (url.pathname === '/' || !url.username || !url.password) throw new Error('GROUPWARE_DB_CONFIG_REQUIRED');
  url.searchParams.set('schema', schema);
  url.searchParams.set('connection_limit', '3');
  url.searchParams.set('connect_timeout', '5');
  return { url: url.href, schema };
}

/** Every source query runs in a read-only transaction. Never migrate the source DB. */
export async function groupwareQuery(query, ...values) {
  if (!client) client = new PrismaClient({ datasources: { db: { url: groupwarePostgresConfig().url } } });
  return client.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    return tx.$queryRawUnsafe(query, ...values);
  }, { timeout: 15000 });
}

export async function closeGroupwarePostgres() {
  if (client) await client.$disconnect();
  client = undefined;
}
