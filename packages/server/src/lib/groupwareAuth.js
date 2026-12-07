import { groupwareQuery } from './groupwarePostgres.js';
import { verifyGroupwarePassword } from './groupwarePassword.js';

function corporationCode() {
  const code = String(process.env.GROUPWARE_CORPORATION_CODE || '').trim();
  if (!code) throw new Error('GROUPWARE_CORPORATION_REQUIRED');
  return code;
}

export async function findGroupwareIdentity(identifier) {
  const rows = await groupwareQuery(`SELECT u.comm_user_id::text AS id, u.comm_corporation_id::text AS corp
    FROM comm_user u JOIN comm_corporation c USING (comm_corporation_id)
    WHERE c.corporation_code=$1 AND (u.login_id=$2 OR lower(u.email)=lower($2)) LIMIT 2`, corporationCode(), String(identifier).trim());
  return rows.length === 1 ? `gw:${rows[0].corp}:${rows[0].id}` : null;
}

export async function authenticateGroupware(user, password, { query = groupwareQuery, corpCode = corporationCode } = {}) {
  try {
    const match = /^gw:(\d+):(\d+)$/.exec(user.externalEmpId || '');
    if (!match) return { ok: false, status: 401, code: 'PASSWORD_MISMATCH' };
    const rows = await query(`SELECT u.login_password AS "passwordHash", u.use_yn AS "useYn", u.user_lock_yn AS "lockYn"
      FROM comm_user u JOIN comm_corporation c USING (comm_corporation_id)
      WHERE u.comm_user_id::text=$1 AND u.comm_corporation_id::text=$2 AND c.corporation_code=$3
      AND EXISTS (SELECT 1 FROM comm_auth_user_assign a WHERE a.comm_user_id=u.comm_user_id)
      AND (u.employee_id IS NULL OR EXISTS (SELECT 1 FROM hr_employee_master m
        WHERE m.hr_employee_master_id=u.employee_id AND m.retire_date IS NULL)) LIMIT 2`, match[2], match[1], corpCode());
    if (rows.length !== 1) return { ok: false, status: 401, code: 'PASSWORD_MISMATCH' };
    const row = rows[0];
    if (String(row.useYn).trim() !== '1') return { ok: false, status: 403, code: 'GROUPWARE_ACCOUNT_DISABLED' };
    if (row.lockYn != null && String(row.lockYn).trim() !== '0') return { ok: false, status: 423, code: 'GROUPWARE_ACCOUNT_LOCKED' };
    return await verifyGroupwarePassword(password, row.passwordHash)
      ? { ok: true } : { ok: false, status: 401, code: 'PASSWORD_MISMATCH' };
  } catch {
    console.error('[groupware-auth] authentication source unavailable');
    return { ok: false, status: 503, code: 'GROUPWARE_UNAVAILABLE' };
  }
}
