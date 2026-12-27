import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/web/state.js';
import { myPayView } from '../src/web/views/settlement.js';

const shift = (id, date, end) => ({ id, memberId: 'w', date, start: '09:00', end, memo: '', change: null });
function open(shifts) {
  const me = { id: 'w', role: 'worker', name: '김민지', status: 'active', wages: [{ from: '2026-01-01', wage: 10000 }], deduction: 'none' };
  Object.assign(app, { month: '2026-12', unsaved: [], data: { me, members: [me], settings: { storeName: '매장', payday: 1, rates: {} }, shifts, holidayWeeks: [], adjustments: [], payslips: [], months: ['2026-12'], month: '2026-12' } });
}
test('근무를 입력하면 저장 답을 기다리지 않고 급여가 바뀐다', () => {
  open([shift('a', '2026-12-01', '10:00')]);
  assert.match(myPayView(), /10,000원/);
  app.unsaved.push(shift('new', '2026-12-02', '10:00'));
  assert.match(myPayView(), /20,000원/);
});
test('명세서를 받은 뒤 근무가 늘면 받은 금액에 머물지 않고 새로 계산한다', () => {
  open([shift('a', '2026-12-01', '10:00')]);
  app.data.payslips.push({ memberId: 'w', month: '2026-12', sentAt: '2026-12-20T03:00:00.000Z', net: 10000, slip: { month: '2026-12', name: '김민지', net: 10000, gross: 10000, deducted: 0, earnings: [], deductions: [], workDays: 1, workMin: 60, overtimeMin: 0, nightMin: 0 } });
  assert.match(myPayView(), /받은 명세서입니다/);
  app.data.shifts.push(shift('b', '2026-12-21', '11:00'));
  const view = myPayView();
  assert.match(view, /30,000원/); assert.match(view, /받은 명세서는 10,000원/);
});
