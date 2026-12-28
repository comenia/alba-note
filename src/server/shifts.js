// 근무 입력, 수정, 삭제. 바로 반영하고, 수정·삭제는 내역을 남겨 상대가 볼 수 있게 한다.
import { addDays, koreaDate } from '../core/time.js';
import { shiftsOverlap } from '../core/shift-time.js';
import { cleanShift, need } from './validate.js';
import { bringBack, findAnywhere, rowsBetween } from './archive.js';
import { findWorker } from './members.js';
import { recordEdit } from './edits.js';
import { needNoOpenPunch, settlePunch } from './punches.js';

function findShift(ctx, me, id) {
  const shift = findAnywhere(ctx, 'shifts', id).row;
  need(shift && (me.role === 'owner' || shift.memberId === me.id), '근무 기록을 찾을 수 없습니다.');
  return shift;
}

const needNotFuture = (ctx, date) => need(date <= koreaDate(ctx.now()), '오늘까지의 근무만 입력할 수 있습니다.');

export function needNoOverlap(ctx, memberId, next, exceptId, message = '같은 시간에 이미 입력된 근무가 있습니다.') {
  const dayGap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  const clash = rowsBetween(ctx, 'shifts', addDays(next.date, -1), addDays(next.date, 1)).some((s) => {
    if (s.memberId !== memberId || s.id === exceptId) return false;
    const gap = dayGap(next.date, s.date);
    return Math.abs(gap) <= 1 && shiftsOverlap(next, s, gap);
  });
  need(!clash, message);
}

export function addShift(ctx, me, p) {
  const worker = findWorker(ctx, me.role === 'owner' ? p.memberId : me.id);
  need(worker.status !== 'left', '그만둔 알바생입니다.');
  const shift = cleanShift(p);
  needNotFuture(ctx, shift.date);
  need(!worker.hiredOn || shift.date >= worker.hiredOn, '입사일보다 앞선 날짜입니다.');
  needNoOverlap(ctx, worker.id, shift);
  needNoOpenPunch(ctx, worker.id, shift, p.punchId);
  const source = settlePunch(ctx, worker.id, shift, p.punchId) || (me.viaPos ? 'pos-owner' : '');
  ctx.store.insert('shifts', { id: ctx.newId(), memberId: worker.id, ...shift, createdBy: me.role, source, change: null });
}

function applyEdit(ctx, by, shift, next) {
  needNoOverlap(ctx, shift.memberId, next, shift.id);
  needNoOpenPunch(ctx, shift.memberId, next);
  bringBack(ctx, 'shifts', shift.id);
  recordEdit(ctx, by, shift, next);
  ctx.store.update('shifts', shift.id, { ...next, change: null });
}
function applyDelete(ctx, by, shift) {
  bringBack(ctx, 'shifts', shift.id);
  recordEdit(ctx, by, shift, null);
  ctx.store.remove('shifts', shift.id);
}

export function editShift(ctx, me, p) {
  const shift = findShift(ctx, me, p.id), next = cleanShift(p);
  needNotFuture(ctx, next.date);
  need(Object.keys(next).some((k) => next[k] !== shift[k]), '바뀐 내용이 없습니다.');
  applyEdit(ctx, me.role, shift, next);
}
export function deleteShift(ctx, me, p) {
  applyDelete(ctx, me.role, findShift(ctx, me, p.id));
}

// 승인을 받던 때에 남은 요청을 마무리한다. 새 요청은 더 생기지 않는다.
export function answerChange(ctx, me, p) {
  const shift = findShift(ctx, me, p.id);
  need(shift.change, '이미 처리된 요청입니다.');
  need(shift.change.by !== me.role, '내가 요청한 수정은 상대가 승인해야 합니다.');
  // 화면에 보인 요청과 지금 요청이 같을 때만 처리한다
  need(JSON.stringify(shift.change) === p.seen, '요청 내용이 바뀌었습니다. 다시 확인해 주세요.');
  const { kind, by, ...next } = shift.change;
  if (!p.accept) ctx.store.update('shifts', shift.id, { change: null });
  else if (kind === 'delete') applyDelete(ctx, by, shift);
  else applyEdit(ctx, by, shift, next);
}

export function cancelChange(ctx, me, p) {
  const shift = findShift(ctx, me, p.id);
  need(shift.change && shift.change.by === me.role, '취소할 요청이 없습니다.');
  ctx.store.update('shifts', shift.id, { change: null });
}
