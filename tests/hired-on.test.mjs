import test from 'node:test';
import assert from 'node:assert/strict';
import { app, hiredOnOf, isHired } from '../src/web/state.js';

test('입사일이 비어 있으면 처음 초대한 날, 더 앞선 근무가 있으면 그 날로 본다', () => {
  const m = { id: 'a', hiredOn: '', createdAt: '2026-12-20T03:00:00.000Z' };
  app.data = { shifts: [{ memberId: 'b', date: '2026-10-01' }] };
  assert.equal(hiredOnOf(m), '2026-12-20');
  assert.equal(hiredOnOf({ ...m, hiredOn: '2026-12-25' }), '2026-12-25');
  app.month = '2026-11';
  assert.equal(isHired(m), false);
  app.data.shifts.push({ memberId: 'a', date: '2026-11-28' }, { memberId: 'a', date: '2026-12-21' });
  assert.equal(hiredOnOf(m), '2026-11-28');
  assert.equal(isHired(m), true);
});
