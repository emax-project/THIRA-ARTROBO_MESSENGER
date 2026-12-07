import 'dotenv/config';
import { syncGroupwarePostgres } from '../src/lib/syncGroupwarePostgres.js';
import { closeGroupwarePostgres } from '../src/lib/groupwarePostgres.js';
import { prisma } from '../src/db.js';
try { console.log(JSON.stringify(await syncGroupwarePostgres({ dryRun: process.argv.includes('--dry-run') }))); }
catch (error) { console.error('Groupware sync failed:', error.code || error.message || 'SOURCE_OR_SCHEMA_ERROR', error.code === 'P2010' ? error.meta?.message : ''); process.exitCode = 1; }
finally { await closeGroupwarePostgres(); await prisma.$disconnect(); }
