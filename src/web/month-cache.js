// 받아 둔 달을 모아 두는 규칙: 새로 받은 달만 바꾸고, 다음에 미리 받을 달을 고른다
import { addMonths } from '../core/time.js';

const OLD_AFTER = 5 * 60000; // 이보다 오래된 달은 보여 주면서 뒤에서 다시 받는다
const WANTED = [0, -1, 1, -2]; // 보고 있는 달과 넘길 만한 달. 처음에는 최근 3개월만 받고, 넘기면 더 앞을 받는다

// 서버는 한 번에 앞 2달부터 뒤 1달까지 보낸다
export const monthsAround = (center) => [-2, -1, 0, 1].map((n) => addMonths(center, n));

// 새 자료를 기본으로 하고, 이번에 받지 않은 달의 근무·추가금·명세서는 전에 받은 것을 남긴다
export function mergeMonths(old, fresh, now) {
  const got = fresh.months || [fresh.month];
  const fetched = { ...old?.fetched, ...Object.fromEntries(got.map((m) => [m, now])) };
  if (!old) return { ...fresh, months: got, fetched };
  const keep = (table, monthOf) => {
    const ids = new Set(fresh[table].map((r) => r.id));
    return [...(old[table] || []).filter((r) => !got.includes(monthOf(r)) && !ids.has(r.id)), ...fresh[table]];
  };
  return {
    ...fresh, fetched,
    months: [...new Set([...old.months, ...got])],
    shifts: keep('shifts', (s) => s.date.slice(0, 7)),
    edits: fresh.edits && keep('edits', (e) => e.date.slice(0, 7)),
    adjustments: keep('adjustments', (a) => a.month),
    payslips: keep('payslips', (p) => p.month),
  };
}

// 다음에 요청할 달. 받는 중이거나 방금 받은 달은 건너뛰고, 더 받을 것이 없으면 ''
export function nextCenter(month, fetched, loading, now) {
  for (const n of WANTED) {
    const m = addMonths(month, n);
    if (loading.has(m) || now - (fetched[m] || 0) < OLD_AFTER) continue;
    return n === 0 ? m : addMonths(m, n < 0 ? -1 : 2);
  }
  return '';
}
