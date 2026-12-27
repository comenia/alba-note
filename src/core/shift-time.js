// 근무 한 건의 길이와 야간 시간 계산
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

// 22:00~06:00과 겹치는 분
export function shiftNight(shift) {
  const { start, end } = shiftSpan(shift);
  const overlap = (a, b) => Math.max(0, Math.min(end, b) - Math.max(start, a));
  return overlap(0, 360) + overlap(1320, DAY + 360) + overlap(DAY + 1320, DAY * 2);
}

export function shiftsOverlap(a, b, dayGap) {
  const x = shiftSpan(a), y = shiftSpan(b), shift = dayGap * DAY;
  return x.start < y.end + shift && y.start + shift < x.end;
}
