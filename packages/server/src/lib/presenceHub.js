/**
 * 접속 상태(PC/모바일 온라인 여부) 알림을 모아서 보내는 허브.
 *
 * 예전에는 누가 접속·종료·기기 전환할 때마다 서버가 접속자 전원에게 이벤트를 1건씩
 * 보냈다(io.emit). 1,000명이 출근하는 시간이면 1,000명 × 1,000건이 몰린다.
 *
 * 1) 모아 보내기: 변경을 flushMs(기본 2초) 동안 모았다가 한 번에 보낸다.
 *    - 새 클라이언트(묶음 지원): presence_batch 1건
 *    - 구버전 클라이언트: 기존 user_online / user_presence / user_offline (사용자별 1건)
 * 2) 잠깐 끊김 유예: 연결이 끊겨도 graceMs(기본 8초) 동안은 알리지 않는다.
 *    그 안에 다시 붙으면(네트워크 순간 끊김, 서버 재시작 직후 재접속) 아무 알림도 안 나간다.
 *
 * 실제 접속 수(onlineUsers)는 바로 반영하고, '다른 사람에게 마지막으로 알린 상태'(announced)와
 * 비교해 달라졌을 때만 보낸다. 타이머·전송 함수는 주입받아 DB·소켓 없이 단위 테스트한다.
 */

const NONE = Object.freeze({ desktop: false, mobile: false });

function same(a, b) {
  return !!a.desktop === !!b.desktop && !!a.mobile === !!b.mobile;
}

function present(d) {
  return !!d.desktop || !!d.mobile;
}

/**
 * @param {object} opts
 * @param {(userId: string) => {desktop: boolean, mobile: boolean}} opts.getDevices 현재 실제 접속 상태
 * @param {(changes: Array<{userId: string, desktop: boolean, mobile: boolean}>) => void} opts.emitBatch 새 클라이언트용
 * @param {(event: string, payload: object) => void} opts.emitLegacy 구버전 클라이언트용(사용자별 이벤트)
 * @param {number} [opts.flushMs]
 * @param {number} [opts.graceMs]
 * @param {Function} [opts.setTimer]
 * @param {Function} [opts.clearTimer]
 */
export function createPresenceHub({
  getDevices,
  emitBatch,
  emitLegacy,
  flushMs = 2000,
  graceMs = 8000,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  /** userId -> 다른 사람들에게 마지막으로 알린 상태 */
  const announced = new Map();
  /** 보낼 후보 userId (값은 보내는 시점에 다시 계산) */
  const pending = new Map();
  /** userId -> 끊김 유예 타이머 */
  const graceTimers = new Map();
  let flushTimer = null;

  /**
   * 다른 사람에게 보여 줄 상태. 끊김 유예 중인 사용자는 이전에 알린 기기를 아직 접속 중으로 본다
   * (유예가 끝나야 종료로 알린다).
   */
  function effective(userId) {
    const cur = getDevices(userId);
    if (!graceTimers.has(userId)) return { desktop: !!cur.desktop, mobile: !!cur.mobile };
    const before = announced.get(userId) || NONE;
    return { desktop: !!cur.desktop || !!before.desktop, mobile: !!cur.mobile || !!before.mobile };
  }

  function schedule(userId) {
    const now = effective(userId);
    const before = announced.get(userId) || NONE;
    if (same(now, before)) {
      // 알린 상태로 되돌아왔으면(유예 중 재접속 등) 보낼 필요가 없다
      pending.delete(userId);
      return;
    }
    pending.set(userId, true);
    if (!flushTimer) flushTimer = setTimer(flush, flushMs);
  }

  function flush() {
    flushTimer = null;
    if (pending.size === 0) return;
    const changes = [];
    for (const userId of pending.keys()) {
      // 모아 두는 동안 또 바뀌었을 수 있으니 보내는 시점의 상태로 판단한다
      const now = effective(userId);
      const before = announced.get(userId) || NONE;
      if (same(now, before)) continue;
      changes.push({ userId, desktop: now.desktop, mobile: now.mobile });
      if (!present(before) && present(now)) {
        emitLegacy('user_online', { userId, userName: null, device: now.desktop ? 'desktop' : 'mobile', devices: now });
      } else if (present(before) && !present(now)) {
        emitLegacy('user_offline', { userId, device: before.desktop ? 'desktop' : 'mobile' });
      } else {
        emitLegacy('user_presence', { userId, device: now.desktop ? 'desktop' : 'mobile', devices: now });
      }
      if (present(now)) announced.set(userId, now);
      else announced.delete(userId);
    }
    pending.clear();
    if (changes.length > 0) emitBatch(changes);
  }

  return {
    /** 소켓 연결 직후(onlineUsers.add 다음)에 부른다. */
    connected(userId) {
      const id = String(userId);
      const t = graceTimers.get(id);
      if (t) {
        clearTimer(t);
        graceTimers.delete(id);
      }
      schedule(id);
    },
    /** 소켓 종료 직후(onlineUsers.remove 다음)에 부른다. 유예 시간 뒤에 상태를 다시 본다. */
    disconnected(userId) {
      const id = String(userId);
      const t = graceTimers.get(id);
      if (t) clearTimer(t);
      graceTimers.set(
        id,
        setTimer(() => {
          graceTimers.delete(id);
          schedule(id);
        }, graceMs),
      );
    },
    /** 테스트·종료용: 모인 변경을 바로 보낸다. */
    flushNow() {
      if (flushTimer) {
        clearTimer(flushTimer);
        flushTimer = null;
      }
      flush();
    },
  };
}
