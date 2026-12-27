import test from 'node:test';
import assert from 'node:assert/strict';
import { computePay, wageOn } from '../src/core/payroll.js';
import { deductionsFor } from '../src/core/deductions.js';
import { shiftNet, shiftNight, shiftsOverlap } from '../src/core/shift-time.js';
import { weekStartOf, paydayOf, addMonths, isDate, readTime, isTimeComplete } from '../src/core/time.js';
import { payslipHtml, buildPayslip } from '../src/core/payslip.js';

const settings = { fiveOrMore: false, rates: {}, storeName: '매장', payday: 10 };
const member = (x = {}) => ({ id: 'm', name: '민지', wages: [{ from: '2026-01-01', wage: 10320 }], weeklyMin: 0, deduction: 'none', ...x });
const shift = (date, start, end, x = {}) => ({ memberId: 'm', date, start, end, ...x });
const pay = (m, shifts, x = {}) => computePay({ member: m, shifts, settings, month: '2026-12', ...x });
const line = (p, label) => p.earnings.find((e) => e.label === label)?.amount ?? 0;

test('분 단위 근무와 자정 넘김', () => {
  assert.equal(shiftNet(shift('2026-12-01', '09:07', '14:22')), 315);
  assert.equal(shiftNet(shift('2026-12-01', '20:00', '01:30')), 330);
  assert.equal(shiftNight(shift('2026-12-01', '20:00', '01:30')), 210);
  assert.equal(shiftNight(shift('2026-12-01', '05:00', '12:00')), 60);
});
test('겹친 근무 찾기', () => {
  assert.ok(shiftsOverlap(shift('', '09:00', '12:00'), shift('', '11:59', '13:00'), 0));
  assert.ok(!shiftsOverlap(shift('', '09:00', '12:00'), shift('', '12:00', '13:00'), 0));
  assert.ok(shiftsOverlap(shift('', '01:00', '05:00'), shift('', '22:00', '02:00'), -1));
});
test('날짜 도구', () => {
  assert.equal(weekStartOf('2026-12-27'), '2026-12-21');
  assert.equal(paydayOf('2027-01', 31), '2027-02-28');
  assert.equal(addMonths('2026-12', 1), '2027-01');
  assert.ok(!isDate('2026-02-30'));
});
test('숫자만 눌러 시각 입력', () => {
  for (const [typed, time] of [['0907', '09:07'], ['907', '09:07'], ['1430', '14:30'], ['9', '09:00'], ['14:05', '14:05'], ['2400', '00:00'], ['2560', ''], ['960', ''], ['', '']]) assert.equal(readTime(typed), time);
  assert.ok(isTimeComplete('907') && isTimeComplete('1430') && !isTimeComplete('143') && !isTimeComplete('09'));
});
test('기본급은 분까지 계산하고 1원 미만은 올린다', () => {
  assert.equal(line(pay(member(), [shift('2026-12-01', '09:00', '10:07')]), '기본급'), Math.ceil((67 * 10320) / 60));
});
const chosen = (...starts) => ({ holidayWeeks: starts.map((weekStart) => ({ memberId: 'm', weekStart })) });
test('주휴수당: 사장이 고른 주만, 15시간 이상, 비례 계산', () => {
  const week = ['07', '08', '09'].map((d) => shift(`2026-12-${d}`, '09:00', '14:00'));
  assert.equal(line(pay(member(), week, chosen('2026-12-07')), '주휴수당'), 3 * 10320);
  assert.equal(line(pay(member(), week.slice(1), chosen('2026-12-07')), '주휴수당'), 0);
  assert.equal(line(pay(member({ weeklyMin: 1200 }), week, chosen('2026-12-07')), '주휴수당'), 4 * 10320);
  assert.equal(line(pay(member(), week), '주휴수당'), 0);
});
test('월을 걸친 주의 주휴수당은 일요일이 있는 달에 한 번만', () => {
  const shifts = [shift('2026-12-29', '09:00', '17:00'), shift('2026-12-30', '09:00', '17:00')];
  assert.equal(line(pay(member(), shifts, chosen('2026-12-28')), '주휴수당'), 0);
  const jan = pay(member({ wages: [{ from: '2026-01-01', wage: 10320 }, { from: '2027-01-01', wage: 10700 }] }), shifts, { month: '2027-01', ...chosen('2026-12-28') });
  assert.equal(line(jan, '기본급'), 0);
  assert.equal(line(jan, '주휴수당'), Math.ceil((192 * 10700) / 60));
});
test('시급은 적용일부터 바뀐다', () => {
  const wages = [{ from: '2027-01-01', wage: 10700 }, { from: '2026-01-01', wage: 10320 }];
  assert.equal(wageOn(wages, '2026-12-31'), 10320);
  assert.equal(wageOn(wages, '2027-01-01'), 10700);
});
test('가산수당은 5인 이상일 때만', () => {
  const s = [shift('2026-12-08', '13:00', '23:00')];
  assert.equal(pay(member(), s).gross, 103200);
  const five = pay(member(), s, { settings: { ...settings, fiveOrMore: true } });
  assert.equal(line(five, '연장 가산수당'), 10320);
  assert.equal(line(five, '야간 가산수당'), 5160);
  assert.match(payslipHtml(buildPayslip(member(), five, { ...settings, fiveOrMore: true })), /연장근로.*2시간 \/ 1시간/);
  assert.doesNotMatch(payslipHtml(buildPayslip(member(), pay(member(), s), settings)), /연장|야간|가산/);
});
test('주 40시간 초과 연장을 하루 초과와 겹쳐 세지 않는다', () => {
  const s = ['07', '08', '09', '10', '11', '12'].map((d) => shift(`2026-12-${d}`, '09:00', '18:00'));
  assert.equal(pay(member(), s).overtimeMin, 6 * 60 + 480);
});
test('승인을 기다리는 수정은 원래 시간으로 계산한다', () => {
  const p = pay(member(), [shift('2026-12-08', '09:00', '12:00', { change: { kind: 'edit', start: '08:00' } })]);
  assert.equal(p.gross, 30960); assert.equal(p.pending, 1);
});
test('공제: 3.3%와 4대보험', () => {
  assert.deepEqual(deductionsFor('biz33', 1000000, '2026-12', {}).map((d) => d.amount), [30000, 3000]);
  assert.deepEqual(deductionsFor('insured', 1000000, '2027-01', {}).map((d) => d.amount), [50000, 35950, 4990, 9000]);
  assert.equal(deductionsFor('employment', 1000000, '2027-01', { 2027: { employment: 1 } })[0].amount, 10000);
});
test('추가 지급·공제와 명세서', () => {
  const adjustments = [{ memberId: 'm', month: '2026-12', label: '식대', amount: 50000 }, { memberId: 'm', month: '2026-12', label: '가불', amount: -20000 }];
  const p = pay(member({ name: '<b>' }), [shift('2026-12-08', '09:00', '10:00')], { adjustments });
  assert.equal(p.net, 10320 + 30000);
  const html = payslipHtml(buildPayslip(member({ name: '<b>' }), p, settings));
  assert.ok(html.includes('40,320원') && html.includes('&lt;b&gt;') && html.includes('2027-01-10'));
});
