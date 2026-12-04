/**
 * 감사 조회: 감사 권한자만 사용자·기간·대화방을 지정해 대화와 첨부 파일(삭제·만료로 숨겨진 원본 포함)을
 * 조회하고 내보낸다. 조회·내보내기·파일 내려받기는 모두 AuditAccessLog에 남는다.
 */
import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import { prisma } from '../db.js';
import { authMiddleware } from '../auth.js';
import { assertAuditor } from '../lib/admin.js';
import { auditLimiter } from '../lib/authRateLimit.js';
import { UPLOAD_DIR } from '../upload.js';
import { sendStoredFile } from '../lib/storedFile.js';
import { createAuditRowQuery, parseAuditCursor } from '../lib/auditRows.js';
import {
  AUDIT_CSV_HEADER,
  AUDIT_EXPORT_MAX,
  auditParamsForLog,
  auditRowToCsv,
  parseAuditFilter,
  parseAuditLimit,
} from '../lib/auditQuery.js';

export const auditRouter = Router();
auditRouter.use(auditLimiter);
auditRouter.use(authMiddleware);

const queryAuditRows = createAuditRowQuery(prisma);

const STATUS_LABEL = { NORMAL: '정상', DELETED: '삭제됨', EXPIRED: '파일 만료', ORPHAN: '계정·대화방 삭제 등' };

async function logAccess(userId, action, params, resultCount) {
  await prisma.auditAccessLog.create({ data: { userId, action, params, resultCount } });
}

const FILTER_ERRORS = {
  AUDIT_TARGET_REQUIRED: '사용자 또는 대화방을 지정해 주세요',
  AUDIT_PERIOD_REQUIRED: '조회 기간(시작·끝)을 지정해 주세요',
  AUDIT_PERIOD_INVALID: '조회 기간이 올바르지 않습니다',
  AUDIT_PERIOD_TOO_LONG: '조회 기간은 최대 1년까지 지정할 수 있습니다',
};

function filterOrFail(req, res) {
  const parsed = parseAuditFilter(req.query);
  if (parsed.error) {
    res.status(400).json({ error: parsed.error, message: FILTER_ERRORS[parsed.error] });
    return null;
  }
  return parsed.filter;
}

/** 사용자 검색(조회 대상 선택용) */
auditRouter.get('/users', async (req, res) => {
  try {
    if (!(await assertAuditor(req, res))) return;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 1) return res.json({ users: [] });
    const users = await prisma.user.findMany({
      where: { OR: [{ name: { contains: q, mode: 'insensitive' } }, { email: { contains: q, mode: 'insensitive' } }] },
      select: { id: true, name: true, email: true },
      orderBy: { name: 'asc' },
      take: 20,
    });
    return res.json({ users });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'AUDIT_USERS_FAILED' });
  }
});

/** 대화방 검색(조회 대상 선택용): 방 이름 또는 참여자 이름 */
auditRouter.get('/rooms', async (req, res) => {
  try {
    if (!(await assertAuditor(req, res))) return;
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q.length < 1) return res.json({ rooms: [] });
    const rooms = await prisma.room.findMany({
      where: {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { members: { some: { user: { name: { contains: q, mode: 'insensitive' } } } } },
        ],
      },
      select: { id: true, name: true, isGroup: true, members: { select: { user: { select: { name: true } } }, take: 6 } },
      orderBy: { updatedAt: 'desc' },
      take: 20,
    });
    return res.json({
      rooms: rooms.map((r) => ({
        id: r.id,
        name: r.name || '',
        isGroup: r.isGroup,
        memberNames: r.members.map((m) => m.user?.name).filter(Boolean),
      })),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'AUDIT_ROOMS_FAILED' });
  }
});

/** 대화 조회. ?userId=&roomId=&from=&to=&q=&limit=&before= (사용자·대화방 중 하나와 기간은 필수) */
auditRouter.get('/messages', async (req, res) => {
  try {
    const me = await assertAuditor(req, res);
    if (!me) return;
    const filter = filterOrFail(req, res);
    if (!filter) return;
    const limit = parseAuditLimit(req.query.limit);
    const before = req.query.before == null ? null : String(req.query.before);
    try { parseAuditCursor(before); } catch {
      return res.status(400).json({ error: 'AUDIT_CURSOR_INVALID' });
    }
    const result = await queryAuditRows(filter, limit, before);
    await logAccess(me.id, 'SEARCH', auditParamsForLog(filter, { limit, before: before || undefined }), result.rows.length);
    return res.json({ ...result, statusLabels: STATUS_LABEL });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'AUDIT_SEARCH_FAILED' });
  }
});

/** 같은 조건의 대화를 CSV로 내보내기(최대 5만 건). 첨부 파일은 파일명만 담기며 파일은 개별로 내려받는다. */
auditRouter.get('/export', async (req, res) => {
  try {
    const me = await assertAuditor(req, res);
    if (!me) return;
    const filter = filterOrFail(req, res);
    if (!filter) return;

    const lines = [AUDIT_CSV_HEADER.join(',')];
    let before = null;
    let total = 0;
    let truncated = false;
    while (total < AUDIT_EXPORT_MAX) {
      const { rows, nextBefore } = await queryAuditRows(filter, 1000, before);
      for (const row of rows) {
        if (total >= AUDIT_EXPORT_MAX) { truncated = true; break; }
        lines.push(auditRowToCsv({ ...row, status: STATUS_LABEL[row.status] }));
        total += 1;
      }
      if (!nextBefore) break;
      before = nextBefore;
      if (total >= AUDIT_EXPORT_MAX) { truncated = true; break; }
    }
    await logAccess(me.id, 'EXPORT', auditParamsForLog(filter, { truncated: truncated || undefined }), total);

    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="audit-${stamp}.csv"`);
    res.setHeader('X-Audit-Truncated', truncated ? '1' : '0');
    return res.send(`\uFEFF${lines.join('\r\n')}\r\n`);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'AUDIT_EXPORT_FAILED' });
  }
});

/** 첨부 파일 내려받기(만료·삭제된 파일 포함). 대화방 참여 여부·다운로드 제한과 무관하게 감사 권한으로 허용하고 이력을 남긴다. */
auditRouter.get('/files/:messageId', async (req, res) => {
  try {
    const me = await assertAuditor(req, res);
    if (!me) return;
    const messageId = String(req.params.messageId);
    const [message, archive] = await Promise.all([
      prisma.message.findUnique({ where: { id: messageId }, select: { fileUrl: true, fileName: true, fileMimeType: true, roomId: true } }),
      prisma.messageArchive.findUnique({ where: { messageId } }),
    ]);
    const fileUrl = message?.fileUrl || archive?.fileUrl;
    if (!fileUrl) return res.status(404).json({ error: 'FILE_NOT_FOUND' });
    const filePath = path.join(UPLOAD_DIR, path.basename(fileUrl));
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'FILE_MISSING_ON_DISK' });

    const downloadName = message?.fileName || archive?.fileName || path.basename(fileUrl);
    const mime = message?.fileMimeType || archive?.fileMimeType;
    await logAccess(me.id, 'FILE_DOWNLOAD', JSON.stringify({ messageId, roomId: message?.roomId || archive?.roomId, fileName: downloadName }), 1);

    const asciiFallback = /^[\x20-\x7e]*$/.test(downloadName) ? downloadName : 'download';
    const escapedFallback = asciiFallback.replace(/([\\"])/g, '\\$1');
    res.setHeader('Content-Disposition', `attachment; filename="${escapedFallback}"; filename*=UTF-8''${encodeURIComponent(downloadName)}`);
    if (mime) res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    await sendStoredFile(res, filePath);
    return;
  } catch (err) {
    console.error(err);
    if (res.headersSent) return res.destroy(err);
    return res.status(500).json({ error: 'AUDIT_FILE_FAILED' });
  }
});

/** 감사 조회 이력(누가 언제 무엇을 조회·내보냈는지). 최근순. */
auditRouter.get('/logs', async (req, res) => {
  try {
    if (!(await assertAuditor(req, res))) return;
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const logs = await prisma.auditAccessLog.findMany({ orderBy: { createdAt: 'desc' }, take: limit });
    const users = new Map(
      (await prisma.user.findMany({ where: { id: { in: [...new Set(logs.map((l) => l.userId))] } }, select: { id: true, name: true, email: true } })).map((u) => [u.id, u]),
    );
    return res.json({
      logs: logs.map((l) => ({
        id: l.id,
        action: l.action,
        params: l.params,
        resultCount: l.resultCount,
        createdAt: l.createdAt,
        userName: users.get(l.userId)?.name || '',
        userEmail: users.get(l.userId)?.email || '',
      })),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'AUDIT_LOGS_FAILED' });
  }
});
