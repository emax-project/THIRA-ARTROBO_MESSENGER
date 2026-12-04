import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createPresenceHub } from './presenceHub.js';

/** 가짜 시계: setTimer/clearTimer를 흉내 내고 advance(ms)로 시간을 돌린다. */
function fakeClock() {
  let now = 0;
  let seq = 0;
  const timers = new Map();
  return {
    setTimer(fn, ms) {
      const id = ++seq;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimer(id) {
      timers.delete(id);
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let next = null;
        for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next[1].at)) next = [id, t];
        if (!next) break;
        timers.delete(next[0]);
        now = next[1].at;
        next[1].fn();
      }
      now = end;
    },
  };
}

/** onlineUsers를 흉내 내는 접속 수 저장소 */
function fakeOnline() {
  const m = new Map();
  return {
    add(id, d) {
      const c = m.get(id) || { desktop: 0, mobile: 0 };
      c[d] += 1;
      m.set(id, c);
    },
    remove(id, d) {
      const c = m.get(id);
      if (!c) return;
      c[d] = Math.max(0, c[d] - 1);
      if (!c.desktop && !c.mobile) m.delete(id);
    },
    getDevices(id) {
      const c = m.get(id) || { desktop: 0, mobile: 0 };
      return { desktop: c.desktop > 0, mobile: c.mobile > 0 };
    },
  };
}

let clock;
let online;
let batches;
let legacy;
let hub;

beforeEach(() => {
  clock = fakeClock();
  online = fakeOnline();
  batches = [];
  legacy = [];
  hub = createPresenceHub({
    getDevices: (id) => online.getDevices(id),
    emitBatch: (changes) => batches.push(changes),
    emitLegacy: (event, payload) => legacy.push({ event, payload }),
    flushMs: 2000,
    graceMs: 8000,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
  });
});

const connect = (id, d = 'desktop') => {
  online.add(id, d);
  hub.connected(id);
};
const disconnect = (id, d = 'desktop') => {
  online.remove(id, d);
  hub.disconnected(id);
};

describe('presenceHub: 모아 보내기', () => {
  it('sends nothing before flushMs, then one batch', () => {
    connect('u1');
    connect('u2');
    clock.advance(1999);
    assert.equal(batches.length, 0);
    clock.advance(1);
    assert.equal(batches.length, 1);
    assert.deepEqual(batches[0].map((c) => c.userId).sort(), ['u1', 'u2']);
  });

  it('still emits per-user legacy events for old clients', () => {
    connect('u1');
    clock.advance(2000);
    assert.deepEqual(legacy.map((e) => e.event), ['user_online']);
    assert.deepEqual(legacy[0].payload.devices, { desktop: true, mobile: false });
  });

  it('reports a device switch as user_presence', () => {
    connect('u1', 'desktop');
    clock.advance(2000);
    connect('u1', 'mobile');
    clock.advance(2000);
    assert.equal(legacy[1].event, 'user_presence');
    assert.deepEqual(batches[1], [{ userId: 'u1', desktop: true, mobile: true }]);
  });
});

describe('presenceHub: 잠깐 끊김 유예', () => {
  it('does not announce offline until graceMs has passed', () => {
    connect('u1');
    clock.advance(2000);
    disconnect('u1');
    clock.advance(7999);
    assert.equal(legacy.filter((e) => e.event === 'user_offline').length, 0);
    clock.advance(1 + 2000);
    assert.equal(legacy.filter((e) => e.event === 'user_offline').length, 1);
    assert.deepEqual(batches.at(-1), [{ userId: 'u1', desktop: false, mobile: false }]);
  });

  it('sends nothing at all when the user reconnects within the grace period', () => {
    connect('u1');
    clock.advance(2000);
    const before = { b: batches.length, l: legacy.length };
    disconnect('u1');
    clock.advance(3000);
    connect('u1');
    clock.advance(20000);
    assert.equal(batches.length, before.b);
    assert.equal(legacy.length, before.l);
  });

  it('a quick connect-then-disconnect inside one window sends nothing', () => {
    connect('u1');
    disconnect('u1');
    clock.advance(20000);
    assert.equal(batches.length, 0);
    assert.equal(legacy.length, 0);
  });
});

describe('presenceHub: 유예 중 기기 전환', () => {
  it('PC가 끊기고 모바일이 붙으면, 유예 동안은 PC도 접속으로 두었다가 끝나면 모바일만 남긴다', () => {
    connect('u1', 'desktop');
    clock.advance(2000);
    connect('u1', 'mobile');
    disconnect('u1', 'desktop');
    clock.advance(2000);
    assert.deepEqual(batches.at(-1), [{ userId: 'u1', desktop: true, mobile: true }]);
    clock.advance(8000 + 2000);
    assert.deepEqual(batches.at(-1), [{ userId: 'u1', desktop: false, mobile: true }]);
  });
});

describe('presenceHub: 1,000명 시뮬레이션', () => {
  it('출근 시간: 1,000명이 10초에 걸쳐 접속해도 묶음 이벤트는 몇 건뿐이다', () => {
    for (let i = 0; i < 1000; i += 1) {
      connect(`u${i}`);
      clock.advance(10); // 10초 동안 고르게 접속
    }
    clock.advance(2000);
    // 예전: 접속자마다 이벤트 1건 → 1,000건을 '각 클라이언트가' 받음
    // 지금: 2초마다 묶음 1건 → 약 5~6건
    assert.ok(batches.length <= 6, `batches=${batches.length}`);
    assert.equal(batches.flat().length, 1000);
  });

  it('서버 재시작: 1,000명이 끊겼다가 5초 안에 다시 붙으면 알림이 0건이다', () => {
    for (let i = 0; i < 1000; i += 1) connect(`u${i}`);
    clock.advance(2000);
    const after = batches.length;
    for (let i = 0; i < 1000; i += 1) disconnect(`u${i}`);
    for (let i = 0; i < 1000; i += 1) {
      clock.advance(5); // 5초 안에 전원 재접속
      connect(`u${i}`);
    }
    clock.advance(30000);
    assert.equal(batches.length, after);
  });
});
