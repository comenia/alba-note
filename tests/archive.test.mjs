import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStore } from '../src/server/memory-store.js';
import { scopeStore } from '../src/server/store-scope.js';
import { archiveOldRows } from '../src/server/archive.js';
import { loadMonth } from '../src/server/load.js';
import { addShift, requestEdit, requestDelete, answerChange } from '../src/server/shifts.js';
import { sendPayslips } from '../src/server/settlement.js';
import { addMonths } from '../src/core/time.js';

// 3년 동안 다섯 명이 한 달에 8번씩 일한 매장
function world() {
  const data = {}, reads = [], raw = createMemoryStore(data);
  const store = { ...raw, all: (t) => { reads.push(t); return raw.all(t); } };
  let time = Date.parse('2029-12-15T03:00:00Z'), n = 0;
  const base = { store, now: () => time, newId: () => `n${++n}`, mail() {} };
  raw.insert('stores', { id: 's', storeName: '매장', payday: 1, rates: {}, fiveOrMore: false });
  raw.insert('members', { id: 'boss', storeId: 's', role: 'owner', name: '사장', email: 'b@b.com', status: 'active', wages: [] });
  for (let w = 1; w <= 5; w++) {
    raw.insert('members', { id: `w${w}`, storeId: 's', role: 'worker', name: `알바${w}`, email: `w${w}@a.com`, status: 'active', deduction: 'none', wages: [{ from: '2026-01-01', wage: 10320 }] });
    for (let m = 0; m < 36; m++) for (let d = 0; d < 8; d++) raw.insert('shifts', { id: `${w}-${m}-${d}`, storeId: 's', memberId: `w${w}`, date: `${addMonths('2027-01', m)}-${String(3 + d * 3).padStart(2, '0')}`, start: '09:00', end: '12:07', memo: '', createdBy: 'worker', change: null });
  }
  const ctx = { ...base, storeId: 's', store: scopeStore(store, 's') };
  const boss = { id: 'boss', role: 'owner', name: '사장', email: 'b@b.com' }, worker = { id: 'w1', role: 'worker', name: '알바1' };
  const see = (month, me = boss) => { const { shifts, payslips, requests } = loadMonth(ctx, me, { month }); return JSON.stringify([shifts, payslips, requests].map((t) => [...t].sort((a, b) => (a.id < b.id ? -1 : 1)))); };
  return { ctx, base, data, reads, raw, boss, worker, see, later: (ms) => { time += ms; } };
}
const months = Array.from({ length: 38 }, (_, m) => addMonths('2026-12', m));

test('3년 치를 옮겨도 모든 달이 그대로 보이고, 최근 달은 최근 표만 읽는다', () => {
  const w = world();
  sendPayslips(w.ctx, w.boss, { month: '2027-05', memberIds: ['w1', 'w2'] });
  const before = months.map((m) => w.see(m)), mine = w.see('2028-01', w.worker);
  assert.equal(archiveOldRows(w.base).shifts, 5 * 8 * 33 - 5); // 9월 마지막 주는 10월 첫 주 계산에 쓰여 남는다
  assert.deepEqual(months.map((m) => w.see(m)), before);
  assert.equal(w.see('2028-01', w.worker), mine);
  assert.deepEqual(Object.keys(w.data).filter((t) => /_/.test(t)).sort(), ['payslips_2027', 'shifts_2027', 'shifts_2028', 'shifts_2029']);
  assert.equal(w.data.shifts.length, 125);
  w.reads.length = 0; w.see('2029-12');
  assert.ok(w.reads.every((t) => !/_\d/.test(t)));
  w.reads.length = 0; w.see('2028-06');
  assert.deepEqual(w.reads.filter((t) => t.startsWith('shifts')), ['shifts', 'shifts_2028']);
  assert.deepEqual(archiveOldRows(w.base), { shifts: 0, payslips: 0 });
});
test('지난 근무도 고치고 지울 수 있고, 승인을 기다리는 동안은 옮기지 않는다', () => {
  const w = world();
  archiveOldRows(w.base);
  const edit = { id: '1-0-0', date: '2027-01-04', start: '10:00', end: '13:00', memo: '' };
  requestEdit(w.ctx, w.worker, edit);
  assert.equal(archiveOldRows(w.base).shifts, 0);
  const waiting = loadMonth(w.ctx, w.boss, { month: '2029-12' }).requests;
  assert.deepEqual(waiting.map((s) => s.id), ['1-0-0']);
  answerChange(w.ctx, w.boss, { id: '1-0-0', accept: true, seen: JSON.stringify(waiting[0].change) });
  assert.equal(archiveOldRows(w.base).shifts, 1);
  const saved = loadMonth(w.ctx, w.boss, { month: '2027-01' }).shifts.filter((s) => s.id === '1-0-0');
  assert.deepEqual(saved.map((s) => [s.date, s.start]), [['2027-01-04', '10:00']]);
  requestDelete(w.ctx, w.worker, { id: '1-0-1' });
  answerChange(w.ctx, w.boss, { id: '1-0-1', accept: true, seen: JSON.stringify({ kind: 'delete', by: 'worker' }) });
  assert.ok(!loadMonth(w.ctx, w.boss, { month: '2027-01' }).shifts.some((s) => s.id === '1-0-1'));
  assert.throws(() => addShift(w.ctx, w.worker, { date: '2027-02-03', start: '11:00', end: '13:00' }), /이미 입력된/);
  assert.throws(() => requestEdit(w.ctx, w.worker, { ...edit, id: '2-0-0' }), /찾을 수 없/);
});
test('옮긴 내용이 원본과 다르면 원본을 지우지 않고, 다시 하면 이어서 옮긴다', () => {
  const w = world(), before = w.see('2027-03');
  const broken = { ...w.base, store: { ...w.base.store, insertMany: (t, rows) => w.raw.insertMany(t, rows.slice(1)) } };
  assert.throws(() => archiveOldRows(broken), /원본은 그대로/);
  assert.equal(w.data.shifts.length, 5 * 8 * 36);
  assert.equal(w.see('2027-03'), before);
  archiveOldRows(w.base);
  assert.equal(w.see('2027-03'), before);
  assert.equal(w.data.shifts.length + w.data.shifts_2027.length + w.data.shifts_2028.length + w.data.shifts_2029.length, 5 * 8 * 36);
});
