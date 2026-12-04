import test from 'node:test';
import assert from 'node:assert/strict';
import { canResetCredentials } from './credentialReset.js';

const roots = ['root@example.com'];
const root = { email: roots[0] };
const admin = { email: 'admin@example.com', adminGranted: true };
const auditor = { email: 'auditor@example.com', auditGranted: true };
const user = { email: 'user@example.com' };

test('delegated administrators cannot reset root, auditor or other administrator credentials', () => {
  for (const target of [root, admin, auditor, { ...auditor, adminGranted: true }]) {
    assert.equal(canResetCredentials(admin, target, roots), false, target.email);
  }
});

test('root administrators can still reset all account types', () => {
  for (const target of [root, admin, auditor, user]) {
    assert.equal(canResetCredentials(root, target, roots), true, target.email);
  }
});

test('delegated administrators retain ordinary user password and MFA support', () => {
  assert.equal(canResetCredentials(admin, user, roots), true);
});

test('ordinary users and auditors cannot use administrative reset operations', () => {
  for (const actor of [user, auditor, null]) {
    assert.equal(canResetCredentials(actor, user, roots), false);
  }
  assert.equal(canResetCredentials(admin, null, roots), false);
});

test('root email matching ignores whitespace and case', () => {
  assert.equal(canResetCredentials({ email: ' ROOT@EXAMPLE.COM ' }, auditor, roots), true);
  assert.equal(canResetCredentials(admin, { email: ' ROOT@EXAMPLE.COM ' }, roots), false);
});

test('missing root configuration does not let delegated administrators reset privileged users', () => {
  assert.equal(canResetCredentials(admin, auditor, []), false);
  assert.equal(canResetCredentials(admin, admin, []), false);
});
