import test from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/web/state.js';
import { setSaved } from '../src/web/pending.js';

// 화면 없이 돌린다
const el = { append() {}, classList: { toggle() {}, add() {} }, set innerHTML(v) {}, get open() { return false; } };
globalThis.document = { querySelector: () => el, body: el, hidden: false, addEventListener() {} };
const { askChangeNow, cancelNow, isAsked } = await import('../src/web/optimistic.js');

function start(answer) {
  const sent = [];
  let change = null;
  const state = () => ({ me: { id: 'w', role: 'worker', name: '김' }, settings: { storeName: '매장' }, members: [{ id: 'w', name: '김', status: 'active', wages: [] }], shifts: [{ id: 'a', memberId: 'w', date: '2026-12-01', start: '09:00', end: '10:00', memo: '', change }], requests: change ? [{ id: 'a', memberId: 'w', date: '2026-12-01', start: '09:00', end: '10:00', memo: '', change }] : [], payslips: [], adjustments: [], holidayWeeks: [], devices: [], month: '2026-12', months: ['2026-12'], fetched: {} });
  Object.assign(app, { session: { token: '' }, month: '2026-12', saveData: null });
  app.send = async ({ action }) => {
    sent.push(action);
    await new Promise((r) => setTimeout(r, 5));
    const error = answer(action, change);
    if (error) return { ok: false, error };
    if (action === 'requestDelete') change = { kind: 'delete', by: 'worker' };
    if (action === 'cancelChange') change = null;
    return { ok: true, fresh: state() };
  };
  setSaved(state());
  return sent;
}
test('보내는 중에 취소하면 바로 사라지고, 요청 뒤에 취소가 가며 메일은 보내지 않는다', async () => {
  const sent = start(() => '');
  const asked = askChangeNow('a', { kind: 'delete' }, 'requestDelete', { id: 'a' });
  assert.equal(isAsked('a'), true);
  const cancelled = cancelNow('a');
  assert.equal(isAsked('a'), false);
  await asked; assert.equal(isAsked('a'), false);
  await cancelled; assert.equal(isAsked('a'), false);
  assert.deepEqual(sent, ['requestDelete', 'cancelChange']);
});
test('요청부터 실패했으면 취소는 에러가 아니고, 이미 처리된 요청이면 알려 준다', async () => {
  start((action) => (action === 'requestDelete' ? '연결 실패' : '취소할 요청이 없습니다.'));
  const asked = askChangeNow('a', { kind: 'delete' }, 'requestDelete', { id: 'a' });
  const cancelled = cancelNow('a');
  await assert.rejects(asked); await cancelled;
  await assert.rejects(cancelNow('a'), /취소할 요청/);
});
