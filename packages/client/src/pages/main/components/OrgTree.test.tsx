import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import OrgTree, { type OrgTreeProps } from './OrgTree';
import type { OrgDepartment, OrgUser } from '../../../api';

const user: OrgUser = { id: 'u1', name: '홍길동', email: 'test@example.com', jobTitle: '과장', extension: '2432', deskPhone: '02-123-4567', statusMessage: '내선 문의 가능' };
const dept = (extra: Partial<OrgDepartment> = {}): OrgDepartment => ({ id: 'd1', name: '업무지원실', users: [], children: [], ...extra });
const props = (departments: OrgDepartment[]): OrgTreeProps => ({
  isDark: false, orgLoading: false, orgError: false,
  orgTree: [{ id: 'c1', name: '회사', departments }],
  treeOpen: { 'dept-d1': true }, selectedDeptId: null, onSelectDept: () => {},
  orgStarred: new Set(), onToggleOrgStar: () => {}, orgFriends: new Set(), onToggleOrgFriend: () => {},
  onlineUserIds: new Set(), socketConnected: false, onRetryOrg: () => {}, onToggleTree: () => {},
  onOpenDirectMessage: () => {}, onUserContextMenu: () => {}, hasStatusIcon: () => false, renderStatusIcon: () => null,
});

describe('organization tree display', () => {
  it('does not render an expand control for an empty department', () => {
    const html = renderToStaticMarkup(<OrgTree {...props([dept()])} />);
    expect(html.match(/aria-expanded=/g)).toHaveLength(1); // company only
  });
  it('keeps user-only departments expandable in combined mode', () => {
    const html = renderToStaticMarkup(<OrgTree {...props([dept({ users: [user] })])} />);
    expect(html.match(/aria-expanded=/g)).toHaveLength(2);
    expect(html).toContain('내선 2432');
    expect(html).not.toContain('02-123-4567');
    expect(html).toContain('내선 문의 가능');
  });
  it('hides the leaf control in split mode while retaining the employee list', () => {
    const html = renderToStaticMarkup(<OrgTree {...props([dept({ users: [user] })])} viewMode="split" selectedDeptId="d1" />);
    expect(html.match(/aria-expanded=/g)).toHaveLength(1);
    expect(html).toContain('내선 2432');
  });
  it('shows an expand control for unloaded employees without requiring loaded rows', () => {
    const html = renderToStaticMarkup(<OrgTree {...props([dept({ userCount: 3, usersLoaded: false })])} />);
    expect(html.match(/aria-expanded=/g)).toHaveLength(2);
    expect(html).toContain('불러오는 중');
  });
  it('shows the editable status note beside the name', () => {
    const html = renderToStaticMarkup(<OrgTree {...props([dept({ users: [{ ...user, statusMessage: '온라인', statusNote: '오후 외근' }] })])} />);
    expect(html).toContain('오후 외근');
  });
  it('does not repeat identical extension and desk phone', () => {
    const html = renderToStaticMarkup(<OrgTree {...props([dept({ users: [{ ...user, deskPhone: '2432' }] })])} />);
    expect(html).toContain('내선 2432');
    expect(html).not.toContain('전화 2432');
  });
});
