import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuditRowQuery, parseAuditCursor } from './auditRows.js';

const at = new Date('2026-12-01T00:00:00.000Z');
const filter = { roomId: 'room', from: new Date('2026-11-01'), to: new Date('2027-01-01') };
function message(id, content = 'match') {
  return { id, createdAt: at, roomId: 'room', senderId: 'sender', content, sender: { name: 'Test', email: 'test@example.com' } };
}
function archived(id, messageId) {
  return { id, messageId, messageCreatedAt: at, roomId: 'room', senderId: 'sender', content: 'match', reason: 'DELETED' };
}

// In-memory DB adapter: exercise the production query, including where/orderBy/take.
function matches(row, where = {}) {
  return Object.entries(where).every(([key, value]) => {
    if (key === 'AND') return value.every(part => matches(row, part));
    if (key === 'OR') return value.some(part => matches(row, part));
    const actual = row[key];
    if (value instanceof Date) return actual?.getTime() === value.getTime();
    if (!value || typeof value !== 'object') return actual === value;
    return Object.entries(value).every(([op, wanted]) => {
      if (op === 'lt') return actual < wanted;
      if (op === 'gte') return actual >= wanted;
      if (op === 'lte') return actual <= wanted;
      if (op === 'in') return wanted.includes(actual);
      if (op === 'contains') return String(actual).toLowerCase().includes(wanted.toLowerCase());
      if (op === 'mode') return true;
      throw new Error(`Unexpected operator: ${op}`);
    });
  });
}
function model(rows) {
  return { findMany: async ({ where, orderBy = [], take } = {}) => {
    const found = rows.filter(row => matches(row, where)).sort((a, b) => {
      for (const order of orderBy) {
        const [key, direction] = Object.entries(order)[0];
        if (a[key] < b[key]) return direction === 'desc' ? 1 : -1;
        if (a[key] > b[key]) return direction === 'desc' ? -1 : 1;
      }
      return 0;
    });
    return take === undefined ? found : found.slice(0, take);
  } };
}
function queryFor(live, archives = [], encryptionEnabled = false) {
  return createAuditRowQuery({
    message: model(live), messageArchive: model(archives), user: model([]), room: model([]),
  }, { encryptionEnabled: () => encryptionEnabled });
}
async function allPages(query, conditions, size) {
  let before = null;
  const rows = [];
  do {
    const page = await query(conditions, size, before);
    rows.push(...page.rows);
    before = page.nextBefore;
    assert.ok(rows.length < 10000, 'pagination must terminate');
  } while (before);
  return rows;
}

test('same-timestamp messages survive the page boundary exactly once', async () => {
  const rows = await allPages(queryFor(['a', 'b', 'c'].map(id => message(id))), filter, 2);
  assert.deepEqual(rows.map(row => row.id), ['c', 'b', 'a']);
});

test('mixed live and orphan records use original message IDs, not archive IDs', async () => {
  const query = queryFor([message('b'), message('d')], [archived('z', 'a'), archived('a', 'c'), archived('y', 'b')]);
  const rows = await allPages(query, filter, 2);
  assert.deepEqual(rows.map(row => row.id), ['d', 'c', 'b', 'a']);
});

test('CSV-sized pages retain every record sharing a timestamp', async () => {
  const live = Array.from({ length: 1003 }, (_, i) => message(`m${String(i).padStart(4, '0')}`));
  const rows = await allPages(queryFor(live), filter, 1000);
  assert.equal(rows.length, 1003);
  assert.equal(new Set(rows.map(row => row.id)).size, 1003);
});

test('encrypted-content search continues through scan and result page boundaries', async () => {
  const live = Array.from({ length: 1003 }, (_, i) => message(`m${String(i).padStart(4, '0')}`, i % 2 ? 'other' : 'needle'));
  const rows = await allPages(queryFor(live, [], true), { ...filter, q: 'needle' }, 100);
  assert.equal(rows.length, 502);
  assert.equal(new Set(rows.map(row => row.id)).size, 502);
  assert.ok(rows.every(row => row.content === 'needle'));
});

test('opaque cursor round trips, legacy timestamps work and malformed cursors fail', async () => {
  const page = await queryFor([message('b'), message('a')])(filter, 1, null);
  assert.deepEqual(parseAuditCursor(page.nextBefore), { at, id: 'b' });
  assert.deepEqual(parseAuditCursor(at.toISOString()), { at, id: null });
  for (const raw of ['invalid', 'v1.bad', 'v1.' + Buffer.from(JSON.stringify(['bad-date', 'id'])).toString('base64url')]) {
    assert.throws(() => parseAuditCursor(raw), /AUDIT_CURSOR_INVALID/);
  }
});
