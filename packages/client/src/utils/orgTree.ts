import type { OrgCompany, OrgDepartment, OrgUser } from '../api';

/**
 * 직급 표기. 그룹웨어 코드(hr00200004)는 사원/과장처럼 이름으로 바꾼다.
 */
const JOB_TITLE_DISPLAY_OVERRIDES: Record<string, string> = {
  '팀장(대우)': '팀장',
  hr00100001: '회장',
  hr00100002: '부회장',
  hr00100003: '대표이사',
  hr00100004: '부사장',
  hr00100005: '전무이사',
  hr00100006: '상무이사',
  hr00100007: '이사',
  hr00100008: '고문',
  hr00100009: '공장장',
  hr00100010: '사장',
  hr00100011: '이사대우',
  hr00100020: '부장',
  hr00100021: '부장대우',
  hr00100030: '차장',
  hr00100040: '과장',
  hr00100045: '기장',
  hr00100050: '대리',
  hr00100070: '주임',
  hr00100080: '사원',
  hr00100081: '촉탁사원',
  hr00100082: '사원(현장)',
  hr00100083: '사원(사무)',
  hr00100090: '직장',
  hr00100092: '반장',
  hr00100096: '조장',
  hr00200001: '회장',
  hr00200003: '대표이사',
  hr00200004: '사장',
  hr00200005: '전무',
  hr00200006: '상무',
  hr00200007: '이사',
  hr00200008: '본부장',
  hr00200009: '실장',
  hr00200010: '부장',
  hr00200011: '차장',
  hr00200012: '과장',
  hr00200016: '파트장',
  hr00200017: '팀장',
  hr00200018: '팀장',
  hr00200019: '부사장',
  hr00200020: '대리',
  hr00200023: '사원',
  hr00200030: '연구소장',
  hr00200031: '수석연구원',
  hr00200032: '책임연구원',
  hr00200033: '선임연구원',
  hr00200034: '주임연구원',
  hr00200035: '연구원',
  hr00300001: '회장',
  hr00300002: '대표이사',
  hr00300003: '사장',
  hr00300004: '전무',
  hr00300005: '상무',
  hr00300006: '이사',
  hr00300010: '실장',
  hr00300011: '소장',
  hr00300012: '부장',
  hr00300013: '차장',
  hr00300014: '과장',
  hr00300015: '대리',
  hr00300020: '사원',
};

export function formatJobTitle(jobTitle?: string | null): string {
  if (!jobTitle) return '';
  const trimmed = jobTitle.trim();
  if (JOB_TITLE_DISPLAY_OVERRIDES[trimmed]) return JOB_TITLE_DISPLAY_OVERRIDES[trimmed];
  if (/^hr\d{3}\d+$/i.test(trimmed)) return '';
  return trimmed;
}

/**
 * 부서는 parentId로 중첩된 트리다(children).
 * 아래 헬퍼를 쓰지 않고 company.departments만 훑으면 하위 부서 인원이 통째로 빠지므로,
 * "회사 전체"를 대상으로 하는 곳에서는 반드시 이 함수들을 쓴다.
 */

/** 부서 트리를 상위 → 하위 순서의 평면 배열로 편다. */
export function flattenDepartments(departments: OrgDepartment[]): OrgDepartment[] {
  const out: OrgDepartment[] = [];
  const walk = (list: OrgDepartment[]) => {
    list.forEach((d) => {
      out.push(d);
      walk(d.children ?? []);
    });
  };
  walk(departments ?? []);
  return out;
}

/** 회사에 속한 모든 사용자(하위 부서 포함). */
export function companyUsers(company: OrgCompany): OrgUser[] {
  return flattenDepartments(company.departments ?? []).flatMap((d) => d.users ?? []);
}

/** 부서와 그 하위 부서에 속한 모든 사용자. */
export function departmentUsers(department: OrgDepartment): OrgUser[] {
  return flattenDepartments([department]).flatMap((d) => d.users ?? []);
}

/** 조직도 전체의 모든 사용자. */
export function allOrgUsers(orgTree: OrgCompany[]): OrgUser[] {
  return (orgTree ?? []).flatMap(companyUsers);
}

/**
 * 부서(+하위 부서) 인원수. 지연 로드로 아직 사용자 목록을 못 가져온 부서도
 * userCount(서버가 내려주는 메타데이터)로 정확한 수를 보여줄 수 있다.
 */
export function departmentUserCount(department: OrgDepartment): number {
  // 서버가 사람 기준(겸직 중복 제외)으로 센 하위 부서 포함 총원이 있으면 그것을 쓴다.
  if (department.totalUserCount !== undefined) return department.totalUserCount;
  const own = department.userCount ?? department.users?.length ?? 0;
  return own + (department.children ?? []).reduce((sum, c) => sum + departmentUserCount(c), 0);
}

/**
 * 조직도 트리에서 "이 부서 행에 실제로 몇 명이 표시되고 있나"를 보여줄 때 쓰는 인원수.
 * departmentUserCount와 달리 부서가 로드돼 있으면(usersLoaded, 혹은 애초에 userCount가
 * 없는 전체 로드 트리) 필터링된 실제 users.length를 쓴다 — "온라인만 보기" 등으로 걸러진
 * 뒤에도 부서가 살아남았다면(하위에 매칭되는 사람이 있으면) 배지가 필터 전 총원이 아니라
 * 실제로 보이는 인원수를 보여줘야 하기 때문. 아직 지연 로드 전인 부서만 메타데이터
 * userCount(필터와 무관한 참고용 총원)로 대체한다.
 */
/** 이 부서와 모든 하위 부서의 사용자 목록이 화면에 로드돼 있나(지연 로드 전인 부서가 없나). */
function subtreeFullyLoaded(department: OrgDepartment): boolean {
  const loaded = department.userCount === undefined || department.usersLoaded;
  return !!loaded && (department.children ?? []).every(subtreeFullyLoaded);
}

function collectUserIds(department: OrgDepartment, into: Set<string>): void {
  (department.users ?? []).forEach((u) => into.add(String(u.id)));
  (department.children ?? []).forEach((c) => collectUserIds(c, into));
}

export function displayDepartmentUserCount(department: OrgDepartment): number {
  // 전부 로드돼 있으면 화면에 보이는 사람을 id 기준으로 센다(겸직자가 여러 부서에 있어도 한 명).
  if (subtreeFullyLoaded(department)) {
    const ids = new Set<string>();
    collectUserIds(department, ids);
    return ids.size;
  }
  // 일부만 로드된 상태: 서버가 내려준 사람 기준 총원(필터와 무관한 참고용).
  if (department.totalUserCount !== undefined) return department.totalUserCount;
  const loaded = department.userCount === undefined || department.usersLoaded;
  const own = loaded ? (department.users?.length ?? 0) : (department.userCount ?? 0);
  return own + (department.children ?? []).reduce((sum, c) => sum + displayDepartmentUserCount(c), 0);
}

/** 회사 전체 인원수 (지연 로드 여부와 무관하게 정확). */
export function companyUserCount(company: OrgCompany): number {
  if (company.userCount !== undefined) return company.userCount;
  return (company.departments ?? []).reduce((sum, d) => sum + departmentUserCount(d), 0);
}

/**
 * 현재 펼쳐진(화면에 보이는) 부서 id 집합.
 * treeOpen이 company-/dept- 키를 명시적으로 갖고 있지 않으면 기본 펼침 규칙을 따른다
 * (OrgTree.tsx의 렌더링 로직과 동일해야 한다 — 회사는 기본 펼침, 부서는 defaultOpenDeptIds 기준).
 * 조상 중 하나라도 닫혀 있으면 그 아래는 화면에 안 보이므로 로드 대상에서 제외한다.
 */
export function visibleOpenDepartmentIds(
  companies: OrgCompany[],
  treeOpen: Record<string, boolean>,
  defaultOpenDeptIds: Set<string>,
): Set<string> {
  const isOpen = (key: string, defaultOpen: boolean) =>
    treeOpen[key] === undefined ? defaultOpen : !!treeOpen[key];
  const ids = new Set<string>();
  const walk = (departments: OrgDepartment[]) => {
    (departments ?? []).forEach((d) => {
      const open = isOpen(`dept-${d.id}`, defaultOpenDeptIds.has(d.id));
      if (!open) return;
      ids.add(d.id);
      walk(d.children ?? []);
    });
  };
  (companies ?? []).forEach((c) => {
    if (isOpen(`company-${c.id}`, true)) walk(c.departments ?? []);
  });
  return ids;
}

/**
 * 기본으로 펼쳐 보일 부서(본부 depth 0 · 팀 depth 1)의 id 집합.
 * 매번 본부를 눌러야 하위 팀이 보이는 불편을 없애기 위해, 팀 단계까지는
 * 관리자가 접어둔 적이 없다면 항상 펼쳐진 채로 노출한다. 그보다 아래(파트 등)는 기본 접힘.
 */
export function defaultOpenDepartmentIds(orgTree: OrgCompany[]): Set<string> {
  const ids = new Set<string>();
  const walk = (departments: OrgDepartment[], depth: number) => {
    (departments ?? []).forEach((d) => {
      if (depth < 2) ids.add(d.id);
      walk(d.children ?? [], depth + 1);
    });
  };
  (orgTree ?? []).forEach((c) => walk(c.departments ?? [], 0));
  return ids;
}

/**
 * 부서 트리를 검색·필터 조건으로 거른다.
 * 자기 인원이 조건에 맞지 않아도 하위 부서에 남는 사람이 있으면 유지한다.
 * keepDept 가 true 인 부서는 이름 매칭 등으로 통째로 유지(인원 필터 완화).
 *
 * 지연 로드 중(펼쳐서 아직 fetch가 안 끝난, usersLoaded=false)인 부서는 실제로는 인원이
 * 있어도 users.length가 0이라 걸러지면 안 되므로 그동안은 유지한다. 하지만 로드가 끝났는데
 * (usersLoaded=true) 필터(온라인만 보기 등)로 전부 걸러진 거라면 — 예전처럼 그 부서(폴더)도
 * 화면에서 사라져야 한다. userCount만 보고 "인원 있음 = 유지"로 판단하면 이 구분이 안 된다.
 */
export function filterDepartments(
  departments: OrgDepartment[],
  keepUser: (user: OrgUser) => boolean,
  keepDept?: (dept: OrgDepartment) => boolean,
): OrgDepartment[] {
  return (departments ?? [])
    .map((dept) => {
      const deptMatched = keepDept?.(dept) === true;
      // 이름이 매칭된 부서는 하위 부서까지 통째로 유지한다.
      const children = deptMatched
        ? filterDepartments(dept.children ?? [], () => true, () => true)
        : filterDepartments(dept.children ?? [], keepUser, keepDept);
      const users = deptMatched
        ? (dept.users ?? [])
        : (dept.users ?? []).filter(keepUser);
      return { ...dept, users, children };
    })
    .filter((dept) => {
      if (dept.users.length > 0 || dept.children.length > 0 || keepDept?.(dept) === true) return true;
      // 지연 로드 아직 안 끝난 부서만 예외로 유지 (userCount가 있는데 usersLoaded가 아직 false)
      return dept.userCount !== undefined && !dept.usersLoaded;
    });
}

/**
 * 인원이 하나도 없는 부서(하위 부서 포함 0명)를 조직도에서 뺀다.
 * 겸직 부서처럼 직속 인원이 없는 빈 부서가 "(0)"으로 줄줄이 보이는 것을 막는다.
 * 하위 부서에 사람이 있으면 그 부서는 유지된다.
 */
export function pruneEmptyDepartments(departments: OrgDepartment[]): OrgDepartment[] {
  return (departments ?? [])
    .map((dept) => ({ ...dept, children: pruneEmptyDepartments(dept.children ?? []) }))
    .filter((dept) => displayDepartmentUserCount(dept) > 0);
}

/**
 * 부서 트리를 '본부 > 팀 > 파트' 경로 문자열 목록으로 편다.
 * 서로 다른 본부에 같은 이름의 팀이 있을 수 있으므로,
 * 사용자 등록처럼 부서를 지목해야 하는 곳에서는 이름 대신 경로를 쓴다.
 */
export function departmentPaths(departments: OrgDepartment[]): string[] {
  const out: string[] = [];
  const walk = (list: OrgDepartment[], prefix: string) => {
    (list ?? []).forEach((d) => {
      const path = prefix ? `${prefix} > ${d.name}` : d.name;
      out.push(path);
      walk(d.children ?? [], path);
    });
  };
  walk(departments ?? [], '');
  return out;
}

/** 상태 변경 알림(user_status_changed)으로 고칠 수 있는 사용자 필드. */
export type OrgUserStatusPatch = Partial<Pick<OrgUser, 'statusMessage' | 'statusNote' | 'extension' | 'deskPhone'>>;

const STATUS_PATCH_KEYS = ['statusMessage', 'statusNote', 'extension', 'deskPhone'] as const;

/**
 * 알림 payload에서 실제로 바뀐 필드만 뽑는다. 값이 없는 키(undefined)는 '안 바뀜'이다.
 * 고칠 필드가 하나도 없으면 null.
 */
export function pickStatusPatch(payload: Record<string, unknown> | null | undefined): OrgUserStatusPatch | null {
  if (!payload) return null;
  const patch: OrgUserStatusPatch = {};
  for (const key of STATUS_PATCH_KEYS) {
    if (!(key in payload) || payload[key] === undefined) continue;
    const v = payload[key];
    patch[key] = typeof v === 'string' ? v : null;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

function applyPatch(user: OrgUser, patch: OrgUserStatusPatch): OrgUser {
  const changed = (Object.keys(patch) as (keyof OrgUserStatusPatch)[]).some((k) => (user[k] ?? null) !== (patch[k] ?? null));
  return changed ? { ...user, ...patch } : user;
}

/** 사용자 목록에서 한 사람만 고친다. 바뀐 게 없으면 원래 배열을 그대로 돌려준다(불필요한 리렌더 방지). */
export function patchUserInList(users: OrgUser[] | undefined, userId: string, patch: OrgUserStatusPatch): OrgUser[] | undefined {
  if (!Array.isArray(users)) return users;
  let changed = false;
  const next = users.map((u) => {
    if (String(u.id) !== userId) return u;
    const patched = applyPatch(u, patch);
    if (patched !== u) changed = true;
    return patched;
  });
  return changed ? next : users;
}

function patchDepartments(departments: OrgDepartment[], userId: string, patch: OrgUserStatusPatch): OrgDepartment[] {
  let changed = false;
  const next = departments.map((d) => {
    const users = patchUserInList(d.users, userId, patch) ?? d.users;
    const children = d.children ? patchDepartments(d.children, userId, patch) : d.children;
    if (users === d.users && children === d.children) return d;
    changed = true;
    return { ...d, users, children };
  });
  return changed ? next : departments;
}

/**
 * 조직도 트리 캐시에서 한 사람(겸직으로 여러 부서에 걸린 경우 모두)만 고친다.
 * 조직도 전체를 다시 받지 않기 위한 것 — 바뀐 게 없으면 원래 객체를 그대로 돌려준다.
 */
export function patchUserInOrgTree(tree: OrgCompany[] | undefined, userId: string, patch: OrgUserStatusPatch): OrgCompany[] | undefined {
  if (!Array.isArray(tree)) return tree;
  let changed = false;
  const next = tree.map((c) => {
    if (!c.departments) return c;
    const departments = patchDepartments(c.departments, userId, patch);
    if (departments === c.departments) return c;
    changed = true;
    return { ...c, departments };
  });
  return changed ? next : tree;
}
