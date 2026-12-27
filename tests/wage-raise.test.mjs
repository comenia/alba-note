import test from 'node:test';
import assert from 'node:assert/strict';
import { computePay, wagePeriod, wageOn } from '../src/core/payroll.js';
import { addOfficialRates, minWageOf, ratesFor } from '../src/core/pay-rates.js';
import { saveSettings } from '../src/server/settings.js';

const from2026 = (wage) => [{ from: '2026-12-01', wage }];
const percents = { pension: 5, health: 3.6, care: 13.9, employment: 1 };

test('해가 바뀌면 최저시급보다 낮은 시급만 1월 1일 근무분부터 오른다', () => {
  assert.equal(wageOn(from2026(10320), '2026-12-31'), 10320);
  assert.deepEqual(wagePeriod(from2026(10320), '2027-01-01'), { from: '2027-01-01', wage: 10700, raised: true });
  assert.equal(wageOn(from2026(11000), '2027-01-01'), 11000);
  const shift = (date) => ({ memberId: 'a', date, start: '09:00', end: '10:00' });
  const pay = (month) => computePay({ member: { id: 'a', wages: from2026(10320), deduction: 'none' }, shifts: [shift('2026-12-31'), shift('2027-01-01')], settings: { rates: {} }, month }).gross;
  assert.deepEqual([pay('2026-12'), pay('2027-01')], [10320, 10700]);
});
test('금액을 모르는 해에는 올리지 않고, 사장님이 적은 금액은 쓴다', () => {
  assert.equal(minWageOf(2028), 0);
  assert.equal(wageOn(from2026(10320), '2028-03-01'), 10700);
  assert.equal(wageOn(from2026(10320), '2028-03-01', { 2028: { minWage: 11000 } }), 11000);
});
test('설정을 그대로 저장하면 모르는 해의 최저시급이 정해진 것으로 남지 않는다', () => {
  const store = { id: 's', storeName: '매장', payday: 1, rates: {} };
  const ctx = { storeId: 's', store: { all: () => [store], update: (t, id, patch) => Object.assign(store, patch) } };
  const save = (rates) => { saveSettings(ctx, {}, { storeName: '매장', payday: 1, rates: { year: 2028, ...rates } }); return store.rates[2028]; };
  assert.deepEqual(save(ratesFor(2028)), {});
  assert.deepEqual(save({ ...ratesFor(2028), minWage: '11000' }), { minWage: 11000 });
});
test('받아 온 요율은 이상하면 쓰지 않고, 맞으면 그해부터 쓴다', () => {
  for (const minWage of [10000, 20000, '11000', undefined]) { addOfficialRates({ years: { 2028: { minWage, ...percents } } }); assert.equal(minWageOf(2028), 0); }
  addOfficialRates({ years: { 2029: { minWage: 11500, ...percents } } });
  assert.equal(minWageOf(2029), 0);
  addOfficialRates({ years: { 2028: { minWage: 11000, ...percents } } });
  assert.equal(wageOn(from2026(10320), '2028-01-01'), 11000);
  assert.equal(wageOn(from2026(10320), '2027-12-31'), 10700);
});
