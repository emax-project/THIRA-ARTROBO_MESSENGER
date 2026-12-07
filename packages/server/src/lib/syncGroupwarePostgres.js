import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../db.js';
import { isAdminEmail } from './admin.js';
import { groupwareQuery } from './groupwarePostgres.js';

export async function fetchGroupwareSnapshot(query = groupwareQuery) {
  const code = String(process.env.GROUPWARE_CORPORATION_CODE || '').trim();
  if (!code) throw new Error('GROUPWARE_CORPORATION_REQUIRED');
  const companies = await query('SELECT comm_corporation_id::text AS id, corporation_code AS code, corporation_name AS name FROM comm_corporation WHERE corporation_code=$1', code);
  if (companies.length !== 1) throw new Error('GROUPWARE_CORPORATION_AMBIGUOUS');
  const company = companies[0];
  const departments = await query(`SELECT dept_code::text AS code, dept_name AS name, NULLIF(up_code::text,dept_code::text) AS parent,
    dept_order AS "sortOrder", org_hidden_yn AS hidden
    FROM hr_department WHERE comm_corporation_id::text=$1 AND use_yn='1' ORDER BY dept_order, dept_code`, company.id);
  const employees = await query(`SELECT u.comm_user_id::text AS id, u.login_id AS login,
    COALESCE(NULLIF(m.emp_name,''),u.login_id) AS name, u.email,
    a.hr_department_code::text AS department, u.use_yn AS enabled, u.user_lock_yn AS locked
    FROM comm_user u
    LEFT JOIN hr_employee_master m ON m.hr_employee_master_id=u.employee_id AND m.comm_corporation_id=u.comm_corporation_id
    LEFT JOIN LATERAL (SELECT ax.hr_department_code FROM hr_employee_appointment ax
      WHERE ax.hr_employee_master_id=m.hr_employee_master_id AND ax.approve_yn='1'
      AND replace(left(ax.appointment_date::text,10),'-','') <= to_char(CURRENT_DATE,'YYYYMMDD')
      ORDER BY ax.appointment_date DESC, ax.hr_employee_appointment_id DESC LIMIT 1) a ON true
    WHERE u.comm_corporation_id::text=$1
      AND (u.employee_id IS NULL OR (m.hr_employee_master_id IS NOT NULL AND m.retire_date IS NULL))
      AND EXISTS (SELECT 1 FROM comm_auth_user_assign au WHERE au.comm_user_id=u.comm_user_id)
    ORDER BY u.comm_user_id`, company.id);
  if (!departments.length || !employees.length) throw new Error('GROUPWARE_EMPTY_SNAPSHOT');
  validateDepartmentTree(departments);
  return { company, departments, employees };
}

export function validateDepartmentTree(departments) {
  const parents = new Map();
  for (const d of departments) {
    if (!d.code || parents.has(d.code)) throw new Error('GROUPWARE_DUPLICATE_DEPARTMENT');
    parents.set(d.code, d.parent?.trim() || null);
  }
  for (const code of parents.keys()) {
    const seen = new Set();
    let current = code;
    while (current && parents.has(current)) {
      if (seen.has(current)) throw new Error('GROUPWARE_DEPARTMENT_CYCLE');
      seen.add(current);
      current = parents.get(current);
    }
  }
}

/** Writes only messenger DB. Local users (including root admin) are never linked by email. */
export async function syncGroupwarePostgres({ dryRun = false, snapshot } = {}) {
  const { company, departments, employees } = snapshot || await fetchGroupwareSnapshot();
  const active = employees.filter(e => String(e.enabled) === '1' && (e.locked == null || String(e.locked) === '0'));
  const stats = { companyCode: company.code, departments: departments.length, employees: employees.length, active: active.length, created: 0, updated: 0, revoked: 0, dryRun };
  if (dryRun) return stats;
  const prefix = `gw:${company.id}:`;
  return prisma.$transaction(async (tx) => {
    const c = await tx.company.upsert({ where: { externalCode: `gw:${company.code}` }, create: { name: company.name, externalCode: `gw:${company.code}` }, update: { name: company.name } });
    const departmentIds = new Map();
    for (const d of departments) {
      const existing = await tx.department.findFirst({ where: { companyId: c.id, externalCode: d.code } });
      const department = existing
        ? await tx.department.update({ where: { id: existing.id }, data: { name: d.name } })
        : await tx.department.create({ data: { companyId: c.id, externalCode: d.code, name: d.name, sortOrder: Number(d.sortOrder) || 0, hidden: String(d.hidden) === '1' } });
      departmentIds.set(d.code, department.id);
    }
    for (const d of departments) await tx.department.update({ where: { id: departmentIds.get(d.code) }, data: { parentId: departmentIds.get(d.parent?.trim()) || null } });
    const activeIds = new Set(active.map(e => `${prefix}${e.id}`));
    const linked = await tx.user.findMany({ where: { externalEmpId: { startsWith: prefix } }, select: { id: true, externalEmpId: true } });
    for (const user of linked) if (!activeIds.has(user.externalEmpId)) {
      await tx.user.update({ where: { id: user.id }, data: { disabled: true } });
      await tx.userSession.deleteMany({ where: { userId: user.id } });
      stats.revoked++;
    }
    for (const e of active) {
      const externalEmpId = `${prefix}${e.id}`;
      const existing = await tx.user.findUnique({ where: { externalEmpId } });
      const data = { name: e.name, departmentId: departmentIds.get(e.department?.trim()) || null, mustChangePassword: false };
      if (existing) {
        await tx.user.update({ where: { id: existing.id }, data });
        stats.updated++;
      } else {
        let email = String(e.email || '').trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || isAdminEmail(email) || await tx.user.findUnique({ where: { email } })) email = `gw-${company.id}-${e.id}@thira.invalid`;
        if (await tx.user.findUnique({ where: { email } })) throw new Error('GROUPWARE_EMAIL_COLLISION');
        await tx.user.create({ data: { ...data, email, externalEmpId, password: await bcrypt.hash(randomBytes(32).toString('hex'), 10) } });
        stats.created++;
      }
    }
    return stats;
  }, { timeout: 60000 });
}

let running = false;
export function startGroupwareSync() {
  if (process.env.GROUPWARE_AUTH_ENABLED !== 'true') return;
  const run = async () => {
    if (running) return;
    running = true;
    try { console.log('[groupware-sync]', JSON.stringify(await syncGroupwarePostgres())); }
    catch { console.error('[groupware-sync] source or synchronization unavailable'); }
    finally { running = false; }
  };
  void run();
  setInterval(run, 5 * 60 * 1000).unref();
}
