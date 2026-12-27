// 누르기·입력·보내기를 한곳에서 받아 알맞은 기능으로 넘긴다
import { ACTIONS, CHANGES } from './actions.js';
import { FORMS } from './forms.js';
import { updateShiftHint, updateRecentTimes } from './views/shift-form.js';
import { listenSwipe } from './swipe.js';
import { onTimeTyped, onTimeLeft } from './time-input.js';

const working = new Set(); // 같은 버튼을 두 번 눌러도 한 번만 처리하고, 다른 버튼은 막지 않는다
async function once(name, work) {
  if (working.has(name)) return;
  working.add(name);
  try { await work(); } finally { working.delete(name); }
}

export function listen() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-do]');
    if (el) once(`${el.dataset.do} ${el.dataset.id || ''}`, () => ACTIONS[el.dataset.do]({ ...el.dataset }, el));
  });
  listenSwipe((by) => ACTIONS.moveMonth({ by }));
  document.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-form]');
    if (!form) return;
    e.preventDefault();
    const values = Object.fromEntries(new FormData(form, e.submitter?.name ? e.submitter : undefined));
    once(form.dataset.form === 'shift' ? Symbol('shift') : form.dataset.form, () => FORMS[form.dataset.form](values, form));
  });
  document.addEventListener('change', (e) => {
    const name = e.target.dataset.doChange;
    if (name) once(e.target.id, () => CHANGES[name]({ ...e.target.dataset }, e.target));
    if (e.target.matches('.time')) onTimeLeft(e.target);
    if (e.target.id === 'memberId') updateRecentTimes();
  });
  document.addEventListener('input', (e) => {
    if (e.target.matches('.time')) { e.target.setCustomValidity(''); onTimeTyped(e.target, e.inputType); }
    if (['start', 'end'].includes(e.target.id)) updateShiftHint(); });
}
