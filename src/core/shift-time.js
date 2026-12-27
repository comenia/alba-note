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

export function shiftNet(shift) {
  return Math.max(0, shiftSpan(shift).gross - (shift.breakMin || 0));
}

// 22:00~06:00과 겹치는 분. 휴게가 언제였는지는 모르므로 야간에서 빼지 않는다(실근무 시간까지만 인정)
export function shiftNight(shift) {
  const { start, end } = shiftSpan(shift);
  const overlap = (a, b) => Math.max(0, Math.min(end, b) - Math.max(start, a));
  const night = overlap(0, 360) + overlap(1320, DAY + 360) + overlap(DAY + 1320, DAY * 2);
  return Math.min(night, shiftNet(shift));
}

// 법정 최소 휴게시간: 4시간 이상 30분, 8시간 이상 60분
export function legalBreak(netMin) {
  return netMin >= 480 ? 60 : netMin >= 240 ? 30 : 0;
}

export function shiftsOverlap(a, b, dayGap) {
  const x = shiftSpan(a), y = shiftSpan(b), shift = dayGap * DAY;
  return x.start < y.end + shift && y.start + shift < x.end;
}
