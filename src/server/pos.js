// 포스 출퇴근: 누른 시각을 서버 시계로 기록한다. 포스에는 이름과 오늘 출퇴근만 보낸다.
import { koreaDate, koreaTime } from '../core/time.js';
import { isMissingOut } from '../core/punch.js';
import { need } from './validate.js';
import { changePin, checkPin } from './pin.js';
import { needNoOverlap } from './shifts.js';
import { hasOwnerPin, openOwner, ownerByPosToken } from './owner-pos.js';
import { askOwnerCode, resetOwnerPin } from './pos-setup.js';
import { openPunch } from './punches.js';
import { readSettings } from './settings.js';
import { loadMonth } from './load.js';
import { rowsBetween } from './archive.js';

const MINUTE = 60000;

export function loadPos(ctx) {
  const now = ctx.now(), today = koreaDate(now), punches = ctx.store.all('punches');
  const done = rowsBetween(ctx, 'shifts', today, today).filter((s) => s.date === today);
  const workers = ctx.store.all('members').filter((m) => m.role === 'worker' && m.status !== 'left' && (!m.hiredOn || m.hiredOn <= today)).map((m) => {
    const open = openPunch(ctx, m.id);
    return {
      id: m.id, name: m.name, hasPin: Boolean(m.pinHash),
      open: open ? { date: open.date, start: open.start } : null,
      missing: punches.filter((p) => p.memberId === m.id && isMissingOut(p, now)).map(({ date, start }) => ({ date, start })),
      done: done.filter((s) => s.memberId === m.id).map(({ start, end }) => ({ start, end })).sort((a, b) => (a.start < b.start ? -1 : 1)),
    };
  });
  return { storeName: readSettings(ctx).storeName, today, ownerReady: hasOwnerPin(ctx), canReset: true, workers };
}

export function clockIn(ctx, p) {
  const worker = checkPin(ctx, p), at = Math.floor(ctx.now() / MINUTE) * MINUTE;
  need(!openPunch(ctx, worker.id), '이미 출근했습니다.');
  const date = koreaDate(at), start = koreaTime(at);
  need(!worker.hiredOn || date >= worker.hiredOn, '아직 입사일 전입니다.');
  needNoOverlap(ctx, worker.id, { date, start, end: koreaTime(at + MINUTE) });
  ctx.store.insert('punches', { id: ctx.newId(), memberId: worker.id, date, start, at: new Date(at).toISOString() });
  return { did: 'in', name: worker.name, time: start };
}

export function clockOut(ctx, p) {
  const worker = checkPin(ctx, p), punch = openPunch(ctx, worker.id);
  need(punch, '출근 기록이 없습니다.');
  const { date, start } = punch, end = koreaTime(ctx.now());
  // 잘못 눌러 1분 안에 다시 누르면 출근을 없던 일로 한다
  if (end === start) { ctx.store.remove('punches', punch.id); return { did: 'cancel', name: worker.name, time: end }; }
  needNoOverlap(ctx, worker.id, { date, start, end }, '', '폰에서 입력한 근무와 시간이 겹칩니다. 폰 달력에서 고쳐 주세요.');
  ctx.store.insert('shifts', { id: ctx.newId(), memberId: worker.id, date, start, end, memo: '', createdBy: 'worker', source: 'pos', change: null });
  ctx.store.remove('punches', punch.id);
  return { did: 'out', name: worker.name, time: end };
}

// 점주 화면을 열 때 그 달 자료까지 한 번에 보내, 연 뒤에 다시 기다리지 않게 한다
const withMonth = (open) => (ctx, p) => {
  const { token } = open(ctx, p);
  return { token, ...(p.month ? { data: loadMonth(ctx, ownerByPosToken(ctx, token), p) } : {}) };
};

export const POS_ACTIONS = { loadPos: () => null, clockIn, clockOut, changePin, openOwner: withMonth(openOwner), askOwnerCode, resetOwnerPin: withMonth(resetOwnerPin) };
