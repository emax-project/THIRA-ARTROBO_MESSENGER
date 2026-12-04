import { describe, expect, it } from 'vitest';
import type { OrgCompany, OrgUser } from '../api';
import { patchUserInList, patchUserInOrgTree, pickStatusPatch } from './orgTree';

const user = (id: string, statusMessage: string | null = null): OrgUser => ({ id, name: id, email: `${id}@x.com`, statusMessage });

const tree = (): OrgCompany[] => [
  {
    id: 'c1',
    name: '회사',
    departments: [
      {
        id: 'd1',
        name: '본부',
        parentId: null,
        users: [user('u1', '회의 중'), user('u2')],
        children: [
          // u1은 겸직으로 하위 부서에도 걸려 있다
          { id: 'd2', name: '팀', parentId: 'd1', users: [user('u1', '회의 중'), user('u3')], children: [] },
        ],
      },
    ],
  } as unknown as OrgCompany,
];

describe('pickStatusPatch', () => {
  it('keeps only fields present in the payload', () => {
    expect(pickStatusPatch({ userId: 'u1', statusMessage: '외근' })).toEqual({ statusMessage: '외근' });
  });

  it('treats null as a real change (cleared status)', () => {
    expect(pickStatusPatch({ userId: 'u1', statusMessage: null })).toEqual({ statusMessage: null });
  });

  it('ignores undefined keys and returns null when nothing to patch', () => {
    expect(pickStatusPatch({ userId: 'u1', statusMessage: undefined })).toBeNull();
    expect(pickStatusPatch({ userId: 'u1', departmentId: 'd9' })).toBeNull();
    expect(pickStatusPatch(null)).toBeNull();
  });
});

describe('patchUserInOrgTree', () => {
  it('updates the user in every department they appear in (겸직 포함)', () => {
    const next = patchUserInOrgTree(tree(), 'u1', { statusMessage: '외근' })!;
    const d1 = next[0].departments[0];
    expect(d1.users.find((u) => u.id === 'u1')?.statusMessage).toBe('외근');
    expect(d1.children[0].users.find((u) => u.id === 'u1')?.statusMessage).toBe('외근');
  });

  it('leaves other users untouched (same object references)', () => {
    const before = tree();
    const u2 = before[0].departments[0].users[1];
    const next = patchUserInOrgTree(before, 'u1', { statusMessage: '외근' })!;
    expect(next[0].departments[0].users[1]).toBe(u2);
  });

  it('returns the same tree when nothing changes (no re-render)', () => {
    const before = tree();
    expect(patchUserInOrgTree(before, 'u1', { statusMessage: '회의 중' })).toBe(before);
    expect(patchUserInOrgTree(before, 'nobody', { statusMessage: '외근' })).toBe(before);
  });

  it('passes through undefined cache', () => {
    expect(patchUserInOrgTree(undefined, 'u1', { statusMessage: 'x' })).toBeUndefined();
  });
});

describe('patchUserInList', () => {
  it('patches a flat department user list', () => {
    const list = [user('u1'), user('u2')];
    const next = patchUserInList(list, 'u2', { statusMessage: '휴가' })!;
    expect(next[1].statusMessage).toBe('휴가');
    expect(next[0]).toBe(list[0]);
  });

  it('returns the same array when the user is absent', () => {
    const list = [user('u1')];
    expect(patchUserInList(list, 'u9', { statusMessage: 'x' })).toBe(list);
  });
});
