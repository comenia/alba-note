// 들어온 값 검사. 문제가 있으면 사용자에게 보여 줄 문장으로 알린다.
import { isDate, isTime, isMonth } from '../core/time.js';
import { shiftNet, shiftSpan } from '../core/shift-time.js';

export class UserError extends Error {}
export function need(ok, message) { if (!ok) throw new UserError(message); }

// 시트가 수식으로 읽지 않도록 앞의 = + - @ 를 뗀다
export function cleanText(value, max = 60) {
  return String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().replace(/^[=+\-@\s]+/, '').slice(0, max);
}
export function cleanEmail(value) {
  const email = String(value ?? '').trim().toLowerCase();
  need(/^[a-z0-9_][^\s@,;<>"]*@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email) && email.length < 120, '이메일 주소를 확인해 주세요.');
  return email;
}
export function cleanName(value) {
  const name = cleanText(value, 30);
  need(name, '이름을 입력해 주세요.');
  return name;
}
export function cleanInt(value, min, max, message) {
  const n = Number(value);
  need(Number.isInteger(n) && n >= min && n <= max, message);
  return n;
}
export function cleanDate(value) { need(isDate(String(value)), '날짜를 확인해 주세요.'); return value; }
export function cleanMonth(value) { need(isMonth(String(value)), '월을 확인해 주세요.'); return value; }

// 알바생 본인이 채우는 정보
export function cleanProfile(p) {
  if (p.birth) cleanDate(p.birth);
  return { phone: cleanText(p.phone, 20), birth: p.birth || '', bank: cleanText(p.bank, 60) };
}

export function cleanShift(p) {
  need(isTime(String(p.start)) && isTime(String(p.end)), '시작과 끝 시각을 입력해 주세요.');
  need(p.start !== p.end, '시작과 끝 시각이 같습니다.');
  const shift = { date: cleanDate(p.date), start: p.start, end: p.end, breakMin: cleanInt(p.breakMin || 0, 0, 600, '휴게시간을 확인해 주세요.'), memo: cleanText(p.memo) };
  need(shiftSpan(shift).gross <= 960, '한 번에 16시간까지만 입력할 수 있습니다.');
  need(shiftNet(shift) > 0, '휴게시간이 근무시간보다 깁니다.');
  return shift;
}
