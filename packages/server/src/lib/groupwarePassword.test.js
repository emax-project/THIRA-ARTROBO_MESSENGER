import test from 'node:test';
import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { verifyGroupwarePassword, usesGroupwarePassword } from './groupwarePassword.js';

test('verifies the production PostgreSQL s2 format and rejects wrong passwords', async () => {
  const salt = Buffer.from('0123456789abcdef');
  const key = scryptSync('correct 한글', salt, 32, { N: 16384, r: 8, p: 1 });
  const hash = `s2$16384$8$1$${salt.toString('base64')}$${key.toString('base64')}`;
  assert.equal(await verifyGroupwarePassword('correct 한글', hash), true);
  assert.equal(await verifyGroupwarePassword('wrong', hash), false);
  assert.equal(await verifyGroupwarePassword('correct 한글', hash.replace('$16384$', '$1073741824$')), false);
  assert.equal(await verifyGroupwarePassword('correct 한글', hash.replace('$8$', '$0$')), false);
  assert.equal(await verifyGroupwarePassword('correct 한글', 'a'.repeat(128)), false);
  assert.equal(await verifyGroupwarePassword('', hash), false);
  assert.equal(await verifyGroupwarePassword('correct 한글', hash + '$extra'), false);
});

test('local administrators and non-linked accounts keep local authentication', () => {
  const env = { GROUPWARE_AUTH_ENABLED: 'true' };
  assert.equal(usesGroupwarePassword({ externalEmpId: null }, env), false);
  assert.equal(usesGroupwarePassword({ externalEmpId: 'gw:1:42' }, env), true);
  assert.equal(usesGroupwarePassword({ externalEmpId: 'gw:1:42' }, {}), false);
});
