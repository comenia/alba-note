// 포스 출근 기록과 폰에서 적은 근무를 맞춘다
import { isMissingOut } from '../core/punch.js';
import { shiftNet } from '../core/shift-time.js';
import { need } from './validate.js';
import { recordEdit } from './edits.js';

const punchesOf = (ctx, memberId) => ctx.store.all('punches').filter((p) => p.memberId === memberId);
export const openPunch = (ctx, memberId) => punchesOf(ctx, memberId).find((p) => !isMissingOut(p, ctx.now()));

const spanOf = (shift) => {
  const from = Date.parse(`${shift.date}T${shift.start}:00+09:00`);
  return { from, to: from + shiftNet(shift) * 60000 };
};

// 지금 포스에 출근해 있는 시간과 겹치지 않아야 한다
export function needNoOpenPunch(ctx, memberId, shift, exceptId) {
  const open = openPunch(ctx, memberId), { from, to } = spanOf(shift);
  need(!open || open.id === exceptId || to <= Date.parse(open.at) || from >= ctx.now(), '포스에 출근 중인 시간과 겹칩니다. 포스에서 퇴근을 먼저 눌러 주세요.');
}

// 폰에서 적은 근무가 퇴근을 안 찍은 기록을 채우면 그 기록을 지운다. 근무에 남길 표시를 돌려준다.
export function settlePunch(ctx, memberId, shift, punchId) {
  const list = punchesOf(ctx, memberId), { from, to } = spanOf(shift), chosen = list.find((p) => p.id === punchId);
  need(!punchId || chosen, '이미 처리된 기록입니다.');
  for (const p of list) {
    const at = Date.parse(p.at);
    if (p === chosen || (isMissingOut(p, ctx.now()) && at >= from && at < to)) ctx.store.remove('punches', p.id);
  }
  return chosen && chosen.date === shift.date && chosen.start === shift.start ? 'pos-in' : '';
}

// 잘못 찍은 출근을 지운다. 상대가 볼 수 있게 내역을 남긴다.
export function removePunch(ctx, me, p) {
  const punch = ctx.store.all('punches').find((x) => x.id === p.id && (me.role === 'owner' || x.memberId === me.id));
  need(punch, '이미 처리된 기록입니다.');
  recordEdit(ctx, me.role, { ...punch, end: '', memo: '퇴근 안 찍음' }, null);
  ctx.store.remove('punches', punch.id);
}
