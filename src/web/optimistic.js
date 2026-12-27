// 답을 기다리지 않고 화면을 먼저 바꾸는 근무 저장
import { app } from './state.js';
import { save, tell } from './client.js';
import { render } from './render.js';
import { addPending, changeShift } from './pending.js';

const findNow = (id) => [...app.data.shifts, ...app.data.requests].find((s) => s.id === id);

export async function addShiftNow(shift) {
  const temp = { ...shift, id: `new-${Math.random()}`, memberId: shift.memberId || app.data.me.id, saving: true, change: null };
  app.unsaved.push(temp);
  render();
  const drop = () => { app.unsaved = app.unsaved.filter((s) => s !== temp); };
  try {
    // 새 자료를 그리기 직전에 임시 근무를 뺀다
    await save('addShift', shift, drop);
  } finally { drop(); if (app.data) render(); }
}

async function changeNow(id, edit, action, payload) {
  const drop = addPending(changeShift(id, edit));
  render();
  try { return await save(action, payload, drop); } finally { drop(); if (app.data) render(); }
}

export async function askChangeNow(id, change, action, payload) {
  const by = app.data.me.role, first = !findNow(id).change;
  const reply = await changeNow(id, (s) => ({ ...s, change: { ...change, by }, sending: true }), action, { ...payload, notifyLater: true });
  if (first) tell('notifyChange', { id }); // 상대에게 가는 메일은 기다리지 않는다
  return reply;
}

export function answerNow(id, accept) {
  const { change } = app.data.requests.find((s) => s.id === id), { date, start, end, memo } = change;
  const edit = (s) => (!accept ? { ...s, change: null, saving: true } : change.kind === 'delete' ? null : { ...s, date, start, end, memo, change: null, saving: true });
  return changeNow(id, edit, 'answerChange', { id, accept, seen: JSON.stringify(change) });
}

export const cancelNow = (id) => changeNow(id, (s) => ({ ...s, change: null, saving: true }), 'cancelChange', { id });
