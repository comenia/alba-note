// 근무 입력과 수정 승인. 새 입력은 바로 반영하고, 수정·삭제는 상대가 승인해야 반영된다.
import { esc } from '../core/html.js';
import { addDays, formatDay, koreaDate } from '../core/time.js';
import { shiftsOverlap } from '../core/shift-time.js';
import { cleanShift, need } from './validate.js';
import { bringBack, findAnywhere, rowsBetween } from './archive.js';
import { findWorker } from './members.js';

function findShift(ctx, me, id) {
  const shift = findAnywhere(ctx, 'shifts', id).row;
  need(shift && (me.role === 'owner' || shift.memberId === me.id), '근무 기록을 찾을 수 없습니다.');
  return shift;
}

const needNotFuture = (ctx, date) => need(date <= koreaDate(ctx.now()), '오늘까지의 근무만 입력할 수 있습니다.');

function needNoOverlap(ctx, memberId, next, exceptId) {
  const dayGap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  const clash = rowsBetween(ctx, 'shifts', addDays(next.date, -1), addDays(next.date, 1)).some((s) => {
    if (s.memberId !== memberId || s.id === exceptId) return false;
    const gap = dayGap(next.date, s.date);
    return Math.abs(gap) <= 1 && shiftsOverlap(next, s, gap);
  });
  need(!clash, '같은 시간에 이미 입력된 근무가 있습니다.');
}

export function addShift(ctx, me, p) {
  const worker = findWorker(ctx, me.role === 'owner' ? p.memberId : me.id);
  need(worker.status !== 'left', '그만둔 알바생입니다.');
  const shift = cleanShift(p);
  needNotFuture(ctx, shift.date);
  need(!worker.hiredOn || shift.date >= worker.hiredOn, '입사일보다 앞선 날짜입니다.');
  needNoOverlap(ctx, worker.id, shift);
  ctx.store.insert('shifts', { id: ctx.newId(), memberId: worker.id, ...shift, createdBy: me.role, change: null });
}

// 요청 사실을 상대에게 메일로 알린다. 메일이 실패해도 요청은 남는다.
function notifyOther(ctx, me, shift) {
  const other = ctx.store.all('members').find((m) => (me.role === 'owner' ? m.id === shift.memberId : m.role === 'owner'));
  if (!other || other.status !== 'active') return;
  try {
    ctx.mail({ to: other.email, subject: '근무 수정 승인 요청', html: `<p>${esc(me.name)} 님이 ${formatDay(shift.date)} 근무 수정을 요청했습니다. 앱에서 확인해 주세요.</p>` });
  } catch (error) { /* 앱 화면의 승인 대기 표시로 알 수 있다 */ }
}

function requestChange(ctx, me, shift, change, later) {
  need(!shift.change || shift.change.by === me.role, '상대가 먼저 요청한 수정이 있습니다. 그것부터 확인해 주세요.');
  bringBack(ctx, 'shifts', shift.id);
  ctx.store.update('shifts', shift.id, { change: { ...change, by: me.role } });
  if (!shift.change && !later) notifyOther(ctx, me, shift);
}

// 메일은 1초쯤 걸려서, 앱이 요청을 저장한 뒤에 따로 부탁한다
export function notifyChange(ctx, me, p) {
  const shift = findShift(ctx, me, p.id);
  if (shift.change?.by === me.role) notifyOther(ctx, me, shift);
}

export function requestEdit(ctx, me, p) {
  const shift = findShift(ctx, me, p.id);
  const next = cleanShift(p);
  needNotFuture(ctx, next.date);
  need(Object.keys(next).some((k) => next[k] !== shift[k]), '바뀐 내용이 없습니다.');
  needNoOverlap(ctx, shift.memberId, next, shift.id);
  requestChange(ctx, me, shift, { kind: 'edit', ...next }, p.notifyLater);
}

export function requestDelete(ctx, me, p) {
  requestChange(ctx, me, findShift(ctx, me, p.id), { kind: 'delete' }, p.notifyLater);
}

export function answerChange(ctx, me, p) {
  const shift = findShift(ctx, me, p.id);
  need(shift.change, '이미 처리된 요청입니다.');
  need(shift.change.by !== me.role, '내가 요청한 수정은 상대가 승인해야 합니다.');
  // 화면에 보인 요청과 지금 요청이 같을 때만 처리한다
  need(JSON.stringify(shift.change) === p.seen, '요청 내용이 바뀌었습니다. 다시 확인해 주세요.');
  if (!p.accept) return ctx.store.update('shifts', shift.id, { change: null });
  if (shift.change.kind === 'delete') return ctx.store.remove('shifts', shift.id);
  const { date, start, end, memo } = shift.change;
  needNoOverlap(ctx, shift.memberId, { date, start, end }, shift.id);
  ctx.store.update('shifts', shift.id, { date, start, end, memo, change: null });
}

export function cancelChange(ctx, me, p) {
  const shift = findShift(ctx, me, p.id);
  need(shift.change && shift.change.by === me.role, '취소할 요청이 없습니다.');
  ctx.store.update('shifts', shift.id, { change: null });
}
