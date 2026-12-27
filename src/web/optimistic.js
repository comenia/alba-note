// 답을 기다리지 않고 화면을 먼저 바꾸는 근무 저장
import { app } from './state.js';
import { save } from './client.js';
import { render } from './render.js';

const copiesOf = (id) => [...app.data.shifts, ...app.data.requests].filter((s) => s.id === id);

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

export function askChangeNow(id, change, action, payload) {
  const copies = copiesOf(id), first = !copies[0].change;
  for (const s of copies) s.change = { ...change, by: app.data.me.role };
  if (first) app.data.requests.push({ ...copies[0] });
  render();
  return save(action, payload);
}

export function answerNow(id, accept) {
  const shift = copiesOf(id)[0], seen = JSON.stringify(shift.change), change = shift.change;
  app.data.requests = app.data.requests.filter((s) => s.id !== id);
  if (accept && change.kind === 'delete') app.data.shifts = app.data.shifts.filter((s) => s.id !== id);
  for (const s of copiesOf(id)) {
    if (accept) for (const k of ['date', 'start', 'end', 'memo']) s[k] = change[k];
    s.change = null;
  }
  render();
  return save('answerChange', { id, accept, seen });
}
