import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeRecipientIds, isSenderView } from './memoRecipients.js';

describe('normalizeRecipientIds', () => {
  it('dedupes and stringifies', () => {
    assert.deepEqual(normalizeRecipientIds(['a', 'a', 'b']), ['a', 'b']);
    assert.deepEqual(normalizeRecipientIds([1, 1, 2]), ['1', '2']);
  });

  it('keeps the sender id (내게 쓰기) instead of filtering it out', () => {
    // 예전에는 req.userId를 걸러냈지만, 이제 본인 포함 발송을 허용한다.
    assert.deepEqual(normalizeRecipientIds(['me', 'other']), ['me', 'other']);
  });

  it('drops empty / falsy values', () => {
    assert.deepEqual(normalizeRecipientIds(['', 'a', null, undefined, 'b']), ['a', 'b']);
  });

  it('returns [] for non-array input', () => {
    assert.deepEqual(normalizeRecipientIds(undefined), []);
    assert.deepEqual(normalizeRecipientIds(null), []);
    assert.deepEqual(normalizeRecipientIds('abc'), []);
  });
});

describe('isSenderView', () => {
  const memo = { senderId: 'u1' };

  it('is sender view when viewer sent it and no recipientRow (보낸 쪽지함)', () => {
    assert.equal(isSenderView(memo, 'u1', undefined), true);
  });

  it('is NOT sender view in inbox context even for own memo (받은 쪽지함, 내게 쓰기)', () => {
    // recipientRow가 주어지면 수신자 시점 — 읽음 처리가 발신자 판정에 가려지지 않는다.
    assert.equal(isSenderView(memo, 'u1', { userId: 'u1', readAt: null }), false);
  });

  it('is NOT sender view for a recipient who did not send it', () => {
    assert.equal(isSenderView(memo, 'u2', undefined), false);
  });
});
