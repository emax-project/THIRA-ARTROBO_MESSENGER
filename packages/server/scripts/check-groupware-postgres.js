// Standalone, read-only diagnostics. No source rows, hashes or connection secrets are printed.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(process.cwd() + '/package.json');
const { PrismaClient } = require('@prisma/client');
const dotenv = require('dotenv');
const source = dotenv.parse(readFileSync(process.argv[2] || 'E:/NEW_TARGW/backend/.env'));
const schema = String(source.PG_SEARCH_PATH || 'public').split(',')[0].trim();
if (source.DB_TYPE !== 'postgres' || !/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('Invalid source configuration');
const url = new URL('postgresql://localhost');
url.hostname = source.DB_HOST || '127.0.0.1';
url.port = String(source.DB_PORT || 5432);
url.pathname = '/' + (source.DB_DATABASE || source.DB_NAME);
url.username = source.DB_USERNAME || source.DB_USER;
url.password = source.DB_PASSWORD;
url.searchParams.set('schema', schema);
const db = new PrismaClient({ datasources: { db: { url: url.href } } });
try {
  await db.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    const tables = ['comm_user', 'comm_corporation', 'hr_department', 'hr_employee_master', 'hr_employee_appointment', 'hr_employee_info', 'comm_auth_user_assign'];
    const columns = await tx.$queryRawUnsafe('SELECT table_name, string_agg(column_name, \',\' ORDER BY ordinal_position) AS columns FROM information_schema.columns WHERE table_schema=$1 AND table_name=ANY($2::text[]) GROUP BY table_name ORDER BY table_name', schema, tables);
    console.log(JSON.stringify({ schema, columns }, null, 2));
    const corporations = await tx.$queryRawUnsafe(`SELECT comm_corporation_id::text AS id, corporation_code, corporation_name FROM "${schema}".comm_corporation`);
    console.log(JSON.stringify({ corporations }));
    const users = await tx.$queryRawUnsafe(`SELECT use_yn, user_lock_yn, split_part(login_password, '$', 1) LIKE 's2' AS scrypt, count(*)::int AS count FROM "${schema}".comm_user GROUP BY 1,2,3`);
    console.log(JSON.stringify({ users }));
  }, { timeout: 15000 });
} catch (e) {
  console.error('Groupware diagnostic failed:', e.code || 'CONFIG_OR_QUERY_ERROR');
  process.exitCode = 1;
} finally { await db.$disconnect(); }
