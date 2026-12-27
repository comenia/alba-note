// 근무 한 건의 길이와 겹침 계산
import { toMinutes } from './time.js';

const DAY = 1440;

// 끝 시각이 시작보다 이르거나 같으면 다음 날 끝난 것으로 본다
export function shiftSpan(shift) {
  const start = toMinutes(shift.start);
  let end = toMinutes(shift.end);
  if (end <= start) end += DAY;
  return { start, end, gross: end - start };
}

// 출근부터 퇴근까지 전부 근무시간으로 본다
export function shiftNet(shift) {
  return shiftSpan(shift).gross;
}

export function shiftsOverlap(a, b, dayGap) {
  const x = shiftSpan(a), y = shiftSpan(b), shift = dayGap * DAY;
  return x.start < y.end + shift && y.start + shift < x.end;
}
