import test from 'node:test';
import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { authenticateGroupware } from './groupwareAuth.js';
import { validateDepartmentTree, fetchGroupwareSnapshot } from './syncGroupwarePostgres.js';

const salt = Buffer.from('0123456789abcdef');
const hash = `s2$16384$8$1$${salt.toString('base64')}$${scryptSync('correct', salt, 32).toString('base64')}`;
test('binds source identity and corporation; disabled, locked, missing, ambiguous and unavailable sources fail closed', async () => {
  const user = { externalEmpId: 'gw:71:12' };
  let rows = [{ passwordHash: hash, useYn: '1', lockYn: '0' }];
  const query = async (sql, ...params) => {
    assert.deepEqual(params, ['12', '71', 'T01']);
    assert.ok(sql.includes('EXISTS (SELECT 1 FROM comm_auth_user_assign'));
    return rows;
  };
  const deps = { query, corpCode: () => 'T01' };
  assert.deepEqual(await authenticateGroupware(user, 'correct', deps), { ok: true });
  assert.equal((await authenticateGroupware(user, 'wrong', deps)).code, 'PASSWORD_MISMATCH');
  rows[0].useYn = '0';
  assert.equal((await authenticateGroupware(user, 'correct', deps)).status, 403);
  rows[0].useYn = '1'; rows[0].lockYn = '1';
  assert.equal((await authenticateGroupware(user, 'correct', deps)).status, 423);
  rows = [];
  assert.equal((await authenticateGroupware(user, 'correct', deps)).status, 401);
  rows = [{}, {}];
  assert.equal((await authenticateGroupware(user, 'correct', deps)).status, 401);
  assert.equal((await authenticateGroupware(user, 'correct', { ...deps, query: async () => { throw new Error('private details'); } })).status, 503);
});

test('department cycles and duplicate codes are rejected before writing', () => {
  assert.throws(() => validateDepartmentTree([{ code: 'a', parent: 'b' }, { code: 'b', parent: 'a' }]), /CYCLE/);
  assert.throws(() => validateDepartmentTree([{ code: 'a' }, { code: 'a' }]), /DUPLICATE/);
  assert.doesNotThrow(() => validateDepartmentTree([{ code: 'a' }, { code: 'b', parent: 'a' }]));
});

test('source snapshots are scoped to the configured corporation and never request password or private HR columns', async () => {
  const old = process.env.GROUPWARE_CORPORATION_CODE;
  process.env.GROUPWARE_CORPORATION_CODE = 'T01';
  let calls = 0;
  try {
    const snapshot = await fetchGroupwareSnapshot(async (sql, code) => {
      assert.doesNotMatch(sql, /login_password|registration_no|birthday|celephone/i);
      calls++;
      if (calls === 1) { assert.equal(code, 'T01'); return [{ id: '71', code: 'T01', name: 'THIRA' }]; }
      assert.equal(code, '71');
      return calls === 2 ? [{ code: 'a', name: 'Team', parent: null }] : [{ id: '12', name: 'Person' }];
    });
    assert.equal(snapshot.company.id, '71');
    assert.equal(calls, 3);
  } finally { if (old === undefined) delete process.env.GROUPWARE_CORPORATION_CODE; else process.env.GROUPWARE_CORPORATION_CODE = old; }
});
