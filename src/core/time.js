// 날짜(YYYY-MM-DD)·시각(HH:MM)을 분 단위로 다루는 도구

const pad2 = (n) => String(n).padStart(2, '0');

export function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function addDays(date, days) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// 0=일요일 … 6=토요일
export function dayOfWeek(date) {
  return new Date(date + 'T00:00:00Z').getUTCDay();
}

// 한 주는 월요일에 시작해 일요일에 끝난다
export function weekStartOf(date) {
  return addDays(date, -((dayOfWeek(date) + 6) % 7));
}

export function addMonths(month, count) {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + m - 1 + count;
  return `${Math.floor(total / 12)}-${pad2((total % 12) + 1)}`;
}

export function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function monthDates(month) {
  return Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${pad2(i + 1)}`);
}

// 월을 걸치는 주까지 계산하도록 앞뒤 한 주를 더한 범위
export function monthRange(month) {
  return { from: addDays(`${month}-01`, -7), to: addDays(`${month}-${pad2(daysInMonth(month))}`, 7) };
}

// 급여일: 근무한 달의 다음 달 n일 (말일보다 크면 말일)
export function paydayOf(month, day) {
  const next = addMonths(month, 1);
  return `${next}-${pad2(Math.min(day, daysInMonth(next)))}`;
}

export function isDate(text) {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !isNaN(Date.parse(text)) && addDays(text, 0) === text;
}
export const isTime = (text) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);
export const isMonth = (text) => /^\d{4}-(0[1-9]|1[0-2])$/.test(text);

export function formatMinutes(min) {
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${m}분`;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}
export const formatShort = (min) => `${Math.floor(min / 60)}:${pad2(min % 60)}`;
export const formatWon = (won) => `${String(Math.round(won)).replace(/\B(?=(\d{3})+$)/g, ',')}원`;
export const formatMonth = (month) => `${Number(month.slice(0, 4))}년 ${Number(month.slice(5))}월`;
export function formatDay(date) {
  return `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일 (${'일월화수목금토'[dayOfWeek(date)]})`;
}
