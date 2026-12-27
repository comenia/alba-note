import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/web/state.js';
import { addPending, editWithLog, setSaved } from '../src/web/pending.js';
import { editMark, monthLogButton } from '../src/web/views/edit-log.js';

const shift = (id) => ({ id, memberId: 'w', date: '2026-12-01', start: '09:00', end: '10:00', memo: '', change: null });
function open() {
  setSaved({ me: { id: 'boss', role: 'owner' }, members: [{ id: 'w', name: '김민지' }], shifts: [shift('a'), shift('b')], requests: [], edits: [] });
  Object.assign(app, { month: '2026-12', seenAt: '' });
}
test('고치거나 지우면 답을 기다리지 않고 바로 바뀌고 표시가 붙으며, 실패하면 되돌아간다', () => {
  open();
  const dropA = addPending(editWithLog('a', { date: '2026-12-02', start: '09:00', end: '12:00', memo: '' })), dropB = addPending(editWithLog('b', null));
  assert.deepEqual(app.data.shifts.map((s) => [s.id, s.date, s.end]), [['a', '2026-12-02', '12:00']]);
  assert.match(editMark('a'), /수정됨/); assert.match(editMark('b'), /삭제됨/);
  dropA(); dropB();
  assert.equal(app.data.shifts.length, 2); assert.equal(editMark('a'), '');
});
test('상대가 새로 고친 것만 눈에 띄게 알린다', () => {
  open();
  assert.equal(monthLogButton(), '');
  addPending(editWithLog('a', null));
  assert.match(monthLogButton(), /수정·삭제 1건/);
  app.data.edits.push({ id: 'x', shiftId: 'b', memberId: 'w', date: '2026-12-01', by: 'worker', at: '2026-12-02T00:00:00.000Z', before: shift('b'), after: null });
  assert.match(monthLogButton(), /새로 수정·삭제된 근무 1건/);
});
