// 답을 기다리지 않고 화면을 먼저 바꾸는 근무 저장
import { app } from './state.js';
import { save } from './client.js';
import { render } from './render.js';
import { addPending, changeShift, editWithLog } from './pending.js';

const findNow = (id) => [...app.data.shifts, ...app.data.requests].find((s) => s.id === id);

const withoutPunch = (id) => (data) => ({ ...data, punches: data.punches.filter((p) => p.id !== id) });
export const removePunchNow = (id) => saveOver(withoutPunch(id), 'removePunch', { id });

export async function addShiftNow(shift) {
  const temp = { ...shift, id: `new-${Math.random()}`, memberId: shift.memberId || app.data.me.id, saving: true, change: null };
  app.unsaved.push(temp);
  const showPunch = shift.punchId ? addPending(withoutPunch(shift.punchId)) : () => {};
  render();
  const drop = () => { app.unsaved = app.unsaved.filter((s) => s !== temp); showPunch(); };
  try {
    // 새 자료를 그리기 직전에 임시 근무를 뺀다
    await save('addShift', shift, drop);
  } finally { drop(); if (app.data) render(); }
}

async function saveOver(change, action, payload) {
  const drop = addPending(change);
  render();
  try { return await save(action, payload, drop); } finally { drop(); if (app.data) render(); }
}

const changeNow = (id, edit, action, payload) => saveOver(changeShift(id, edit), action, payload);

// 서버가 승인 없이 바로 반영하는 새 버전인지. 예전 서버면 상대에게 요청하는 방식으로 보여 준다.
export const isDirect = () => Boolean(app.data.edits);
export const editNow = (id, next) => (isDirect() ? saveOver(editWithLog(id, next), 'requestEdit', { ...next, id }) : askChangeNow(id, { kind: 'edit', ...next }, 'requestEdit', { ...next, id }));
export const deleteNow = (id) => (isDirect() ? saveOver(editWithLog(id, null), 'requestDelete', { id }) : askChangeNow(id, { kind: 'delete' }, 'requestDelete', { id }));

const asking = new Map(); // 아직 보내는 중인 요청
// 요청이 아직 살아 있는지. 보내는 중에 취소했으면 아니다.
export const isAsked = (id) => Boolean(findNow(id)?.change);

export async function askChangeNow(id, change, action, payload) {
  const by = app.data.me.role;
  const job = changeNow(id, (s) => ({ ...s, change: { ...change, by }, sending: true }), action, payload);
  asking.set(id, job);
  try { return await job; } finally { if (asking.get(id) === job) asking.delete(id); }
}

export function answerNow(id, accept) {
  const { change } = app.data.requests.find((s) => s.id === id), { date, start, end, memo } = change;
  const edit = (s) => (!accept ? { ...s, change: null, saving: true } : change.kind === 'delete' ? null : { ...s, date, start, end, memo, change: null, saving: true });
  return changeNow(id, edit, 'answerChange', { id, accept, seen: JSON.stringify(change) });
}

// 보내는 중인 요청도 취소할 수 있다. 저장은 누른 순서대로 가므로 요청 바로 뒤에 취소가 간다.
export async function cancelNow(id) {
  const asked = asking.get(id)?.then(() => true, () => false);
  try { return await changeNow(id, (s) => ({ ...s, change: null, sending: false }), 'cancelChange', { id }); } catch (error) {
    if (asked && !(await asked) && error.message === '취소할 요청이 없습니다.') return; // 요청부터 저장되지 않았다
    throw error;
  }
}
