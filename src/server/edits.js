// 수정·삭제 내역: 누가 언제 무엇을 바꿨는지 남긴다. 근무와 다른 표에 두어 급여 계산에는 섞이지 않는다.
import { bringBack } from './archive.js';

const partsOf = ({ date, start, end, memo }) => ({ date, start, end, memo: memo || '' });

// after가 null이면 삭제다. date는 근무가 지금 있는 날짜라, 달력에서 그 달과 함께 불러온다.
export function recordEdit(ctx, by, shift, after) {
  if (after && after.date !== shift.date) moveEdits(ctx, shift.id, after.date);
  ctx.store.insert('edits', {
    id: ctx.newId(), shiftId: shift.id, memberId: shift.memberId, date: (after || shift).date, by,
    at: new Date(ctx.now()).toISOString(), before: partsOf(shift), after: after && partsOf(after),
  });
}

// 근무 날짜를 옮기면 전에 남긴 내역도 따라간다
function moveEdits(ctx, shiftId, date) {
  for (const place of ['edits', ...ctx.store.archives('edits')]) {
    for (const row of ctx.store.all(place).filter((r) => r.shiftId === shiftId)) {
      bringBack(ctx, 'edits', row.id);
      ctx.store.update('edits', row.id, { date });
    }
  }
}
