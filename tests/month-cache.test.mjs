import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeMonths, monthsAround, nextCenter } from '../src/web/month-cache.js';
import { withoutPrivate } from '../src/web/phone-copy.js';

const pack = (center, shifts, more = {}) => ({ month: center, months: monthsAround(center), shifts, adjustments: [], payslips: [], ...more });
const s = (id, date) => ({ id, date });

test('새로 받은 달만 바뀌고 전에 받은 달은 남는다', () => {
  const old = mergeMonths(null, pack('2026-12', [s('a', '2026-10-05'), s('b', '2026-12-01'), s('c', '2026-12-02')]), 1);
  const next = mergeMonths(old, pack('2026-08', [s('d', '2026-08-01')]), 2);
  assert.deepEqual(next.shifts.map((x) => x.id), ['a', 'b', 'c', 'd']);
  assert.equal(next.fetched['2026-12'], 1);
  // 지워진 근무는 사라지고, 다른 달로 옮긴 근무는 한 번만 나온다
  const last = mergeMonths(next, pack('2026-12', [s('b', '2026-12-01'), s('d', '2026-12-09')]), 3);
  assert.deepEqual(last.shifts.map((x) => x.id), ['b', 'd']);
});
test('넘길 만한 달을 겹치지 않게 미리 고른다', () => {
  const loading = new Set(), asked = [], now = 1e9;
  for (let c; (c = nextCenter('2026-12', {}, loading, now));) { asked.push(c); monthsAround(c).forEach((m) => loading.add(m)); }
  assert.deepEqual(asked, ['2026-12', '2026-08']);
  const fetched = Object.fromEntries([...loading].map((m) => [m, now]));
  for (const m of ['2026-12', '2026-11', '2026-10', '2026-09']) assert.equal(nextCenter(m, fetched, new Set(), now + 1000), '');
  assert.equal(nextCenter('2026-08', fetched, new Set(), now + 1000), '2026-04');
  assert.equal(nextCenter('2027-01', fetched, new Set(), now + 1000), '2027-04');
  assert.equal(nextCenter('2026-12', fetched, new Set(), now + 10 * 60000), '2026-12');
});
test('폰에 남기는 자료에는 연락처, 생년월일, 계좌, 명세서가 없다', () => {
  const person = { id: 'm', role: 'worker', name: '민지', email: 'E-SECRET', phone: 'P-SECRET', birth: 'B-SECRET', bank: 'K-SECRET', wages: [] };
  const text = JSON.stringify(withoutPrivate({ months: [], settings: {}, me: person, members: [person], devices: [{ label: 'D-SECRET' }], payslips: [{ slip: 'S-SECRET' }], shifts: [], requests: [], holidayWeeks: [], adjustments: [] }));
  assert.ok(text.includes('민지') && !text.includes('SECRET'));
});
