// 서버 답을 기다리는 변경: 서버에서 받은 자료(app.saved) 위에 덧그려 보여 준다.
// 답이 오거나 실패하면 덧그린 것만 떼므로, 실패하면 저절로 원래대로 돌아간다.
import { app } from './state.js';

let changes = [];

export function drawPending() {
  app.data = app.saved && changes.reduce((data, change) => change(data), app.saved);
}
export function setSaved(data) {
  if (!data) changes = [];
  app.saved = data;
  drawPending();
}
// 덧그리고, 떼는 함수를 돌려준다
export function addPending(change) {
  changes.push(change);
  drawPending();
  return () => { changes = changes.filter((c) => c !== change); drawPending(); };
}

// 근무 하나를 바꾼다. edit이 null을 돌려주면 지운다. 승인 대기 목록도 함께 맞춘다.
// 근무를 고치거나 지우고 내역에도 바로 보여 준다. next가 null이면 삭제다.
export const editWithLog = (id, next) => (data) => {
  const shift = data.shifts.find((s) => s.id === id);
  if (!shift) return data;
  const at = new Date().toISOString(), entry = { id: `new-${id}-${at}`, shiftId: id, memberId: shift.memberId, date: (next || shift).date, by: data.me.role, at, before: shift, after: next };
  const changed = changeShift(id, (s) => next && { ...s, ...next, change: null, saving: true })(data);
  return { ...changed, edits: [...data.edits.map((e) => (e.shiftId === id ? { ...e, date: entry.date } : e)), entry] };
};

export const changeShift = (id, edit) => (data) => {
  const shift = [...data.shifts, ...data.requests].find((s) => s.id === id);
  if (!shift) return data;
  const next = edit(shift);
  return {
    ...data,
    shifts: data.shifts.flatMap((s) => (s.id !== id ? [s] : next ? [next] : [])),
    requests: [...data.requests.filter((s) => s.id !== id), ...(next?.change ? [next] : [])],
  };
};
