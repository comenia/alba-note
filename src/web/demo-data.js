// 체험판 예시 자료
import { monthDates, dayOfWeek, addMonths } from '../core/time.js';

const PEOPLE = [
  { id: 'w1', name: '김민지', email: 'minji@example.com', wage: 10320, days: [1, 3, 5], start: '09:00', end: '14:07', weeklyMin: 0, bank: '예시은행 000-1111-2222' },
  { id: 'w2', name: '이서준', email: 'seojun@example.com', wage: 10500, days: [1, 2, 4, 5], start: '14:00', end: '19:35', weeklyMin: 1200, bank: '예시은행 000-3333-4444' },
  { id: 'w3', name: '박하은', email: 'haeun@example.com', wage: 10320, days: [6, 0], start: '10:00', end: '18:42', weeklyMin: 0, bank: '' },
];

export function demoRows(today) {
  const month = today.slice(0, 7);
  const members = [{ id: 'boss', role: 'owner', name: '사장님', email: 'boss@example.com', status: 'active', wages: [], weeklyMin: 0, deduction: 'none' },
    ...PEOPLE.map((p) => ({ id: p.id, role: 'worker', name: p.name, email: p.email, phone: '010-555-0100', birth: '2004-05-06', bank: p.bank, status: 'active', hiredOn: p.id === 'w3' ? `${month}-01` : `${addMonths(month, -3)}-02`, wages: [{ from: '2026-01-01', wage: p.wage }], weeklyMin: p.weeklyMin, deduction: 'none' }))];
  const dates = [...monthDates(addMonths(month, -1)), ...monthDates(month)].filter((d) => d <= today);
  const shifts = dates.flatMap((date) => PEOPLE.filter((p) => p.days.includes(dayOfWeek(date)) && (p.id !== 'w3' || date.startsWith(month))).map((p) => ({ id: `${p.id}-${date}`, memberId: p.id, date, start: p.start, end: p.end, memo: '', createdBy: 'worker', change: null })));
  const last = (id) => shifts.filter((s) => s.memberId === id).pop();
  const shift = last('w1'), before = { date: shift.date, start: shift.start, end: shift.end, memo: '' }, after = { ...before, end: '14:40', memo: '마감 정리' };
  Object.assign(shift, after);
  const edits = [{ id: 'e1', shiftId: shift.id, memberId: 'w1', date: shift.date, by: 'worker', at: new Date().toISOString(), before, after }];
  return { stores: [{ id: 'cafe', storeName: '우리 카페', fiveOrMore: false, payday: 1, rates: {} }], members, shifts, edits };
}
