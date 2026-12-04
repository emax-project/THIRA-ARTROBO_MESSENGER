import { describe, expect, it } from 'vitest';
import { applyPresenceBatch, onlineIdsFromPresence, type OnlinePresenceMap } from './presence';

describe('applyPresenceBatch', () => {
  it('adds, updates and removes users in one pass', () => {
    const prev: OnlinePresenceMap = { a: { desktop: true, mobile: false }, b: { desktop: true, mobile: false } };
    const next = applyPresenceBatch(prev, [
      { userId: 'a', desktop: true, mobile: true },
      { userId: 'b', desktop: false, mobile: false },
      { userId: 'c', desktop: false, mobile: true },
    ]);
    expect(next).toEqual({ a: { desktop: true, mobile: true }, c: { desktop: false, mobile: true } });
  });

  it('returns the same object when nothing changes (no re-render)', () => {
    const prev: OnlinePresenceMap = { a: { desktop: true, mobile: false } };
    expect(applyPresenceBatch(prev, [{ userId: 'a', desktop: true, mobile: false }])).toBe(prev);
    expect(applyPresenceBatch(prev, [{ userId: 'z', desktop: false, mobile: false }])).toBe(prev);
    expect(applyPresenceBatch(prev, [])).toBe(prev);
    expect(applyPresenceBatch(prev, undefined)).toBe(prev);
  });

  it('does not mutate the previous map', () => {
    const prev: OnlinePresenceMap = { a: { desktop: true, mobile: false } };
    applyPresenceBatch(prev, [{ userId: 'a', desktop: false, mobile: false }]);
    expect(prev).toEqual({ a: { desktop: true, mobile: false } });
  });
});

describe('onlineIdsFromPresence', () => {
  it('lists users online on any device', () => {
    expect([...onlineIdsFromPresence({ a: { desktop: true, mobile: false }, b: { desktop: false, mobile: true } })].sort()).toEqual(['a', 'b']);
  });
});
