import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/web/state.js';
import { addPending, changeShift, setSaved } from '../src/web/pending.js';

const shift = (id, change = null) => ({ id, date: '2026-12-01', change });
const ids = (list) => list.map((s) => s.id).join();

test('보내는 중인 변경은 새 자료가 와도 남고, 떼면 서버 자료로 돌아간다', () => {
  setSaved({ shifts: [shift('a', { kind: 'delete' }), shift('b', { kind: 'edit' })], requests: [shift('a', { kind: 'delete' }), shift('b', { kind: 'edit' })] });
  const dropA = addPending(changeShift('a', () => null)), dropB = addPending(changeShift('b', (s) => ({ ...s, change: null })));
  assert.deepEqual([ids(app.data.shifts), ids(app.data.requests)], ['b', '']);
  // 먼저 보낸 a만 저장된 자료가 와도, 아직 답이 없는 b의 요청이 다시 나타나지 않는다
  setSaved({ shifts: [shift('b', { kind: 'edit' })], requests: [shift('b', { kind: 'edit' })] });
  dropA();
  assert.deepEqual([ids(app.data.shifts), ids(app.data.requests)], ['b', '']);
  dropB();
  assert.equal(ids(app.data.requests), 'b');
});
test('요청하면 승인 대기 목록에 한 번만 들어간다', () => {
  setSaved({ shifts: [shift('a')], requests: [] });
  const ask = changeShift('a', (s) => ({ ...s, change: { kind: 'delete' }, sending: true }));
  const drop = addPending(ask);
  assert.deepEqual([ids(app.data.shifts), ids(app.data.requests)], ['a', 'a']);
  drop();
  assert.equal(app.data, app.saved);
  setSaved(null);
  assert.equal(app.data, null);
});
