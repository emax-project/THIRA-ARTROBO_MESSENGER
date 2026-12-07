import 'dotenv/config';
import { mkdirSync, copyFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const directory = 'C:/messenger-backups';
mkdirSync(directory, { recursive: true });
const base = `${directory}/pre-groupware-${Date.now()}`;
const url = new URL(process.env.DATABASE_URL);
const result = spawnSync('C:/Program Files/PostgreSQL/16/bin/pg_dump.exe', ['-Fc', '-f', `${base}.dump`], {
  env: { ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432', PGDATABASE: decodeURIComponent(url.pathname.slice(1)), PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password) },
  encoding: 'utf8',
});
if (result.status !== 0) throw new Error('MESSENGER_BACKUP_FAILED');
const bytes = statSync(`${base}.dump`).size;
if (!bytes) throw new Error('MESSENGER_BACKUP_EMPTY');
copyFileSync('.env', `${base}.env`);
console.log(JSON.stringify({ backup: `${base}.dump`, envBackup: `${base}.env`, bytes }));
