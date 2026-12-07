import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { fetchGroupwareSnapshot } from '../src/lib/syncGroupwarePostgres.js';
import { authenticateGroupware, findGroupwareIdentity } from '../src/lib/groupwareAuth.js';
import { closeGroupwarePostgres } from '../src/lib/groupwarePostgres.js';
import { prisma } from '../src/db.js';
try {
  const snapshot = await fetchGroupwareSnapshot();
  const candidate = snapshot.employees.find(e => e.enabled === '1' && (e.locked == null || e.locked === '0'));
  if (!candidate) throw new Error('NO_ACTIVE_ACCOUNT');
  const expected = `gw:${snapshot.company.id}:${candidate.id}`;
  if (await findGroupwareIdentity(candidate.login) !== expected) throw new Error('IDENTITY_LOOKUP_FAILED');
  const result = await authenticateGroupware({ externalEmpId: expected }, randomBytes(32).toString('hex'));
  if (result.ok || result.status !== 401) throw new Error('AUTHENTICATION_CHECK_FAILED');
  console.log(JSON.stringify({ companyCode: snapshot.company.code, identityLookup: true, wrongPasswordRejected: true, status: result.status }));
} catch (e) { console.error('Groupware verification failed:', e.code || e.message); process.exitCode = 1; }
finally { await closeGroupwarePostgres(); await prisma.$disconnect(); }
