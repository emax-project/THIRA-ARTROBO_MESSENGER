import { scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
export const GROUPWARE_PASSWORD_MANAGED = '비밀번호는 그룹웨어에서 변경하거나 초기화해 주세요.';
export function usesGroupwarePassword(user, env = process.env) {
  return env.GROUPWARE_AUTH_ENABLED === 'true' && /^gw:\d+:\d+$/.test(user?.externalEmpId || '');
}

/** PostgreSQL groupware's s2$N$r$p$base64-salt$base64-key format.
 * Bound the parameters before invoking scrypt. Legacy SHA512 is not a PostgreSQL login format.
 */
export async function verifyGroupwarePassword(password, hash) {
  if (typeof password !== 'string' || !password || password.length > 256 || typeof hash !== 'string') return false;
  const parts = hash.split('$');
  if (parts.length !== 6 || parts[0] !== 's2') return false;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  if (N !== 16384 || r !== 8 || p !== 1) return false;
  if (!/^[A-Za-z0-9+/]{22}==$/.test(parts[4]) || !/^[A-Za-z0-9+/]{43}=$/.test(parts[5])) return false;
  const salt = Buffer.from(parts[4], 'base64');
  const key = Buffer.from(parts[5], 'base64');
  if (salt.length !== 16 || key.length !== 32) return false;
  try {
    const actual = await derive(password, salt, key.length, { N, r, p, maxmem: 64 * 1024 * 1024 });
    return timingSafeEqual(actual, key);
  } catch { return false; }
}
