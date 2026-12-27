// 누르기·입력·보내기를 한곳에서 받아 알맞은 기능으로 넘긴다
import { ACTIONS, CHANGES } from './actions.js';
import { FORMS } from './forms.js';
import { updateShiftHint, updateRecentTimes } from './views/shift-form.js';
import { onTimeTyped, onTimeLeft } from './time-input.js';

let working = false; // 저장 중 두 번 눌러도 한 번만 처리
async function once(work) {
  if (working) return;
  working = true;
  try { await work(); } finally { working = false; }
}

export function listen() {
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-do]');
    if (el) once(() => ACTIONS[el.dataset.do]({ ...el.dataset }, el));
  });
  document.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-form]');
    if (!form) return;
    e.preventDefault();
    const values = Object.fromEntries(new FormData(form, e.submitter?.name ? e.submitter : undefined));
    once(() => FORMS[form.dataset.form](values, form));
  });
  document.addEventListener('change', (e) => {
    const name = e.target.dataset.doChange;
    if (name) once(() => CHANGES[name]({ ...e.target.dataset }, e.target));
    if (e.target.matches('.time')) onTimeLeft(e.target);
    if (e.target.id === 'memberId') updateRecentTimes();
  });
  document.addEventListener('input', (e) => {
    if (e.target.matches('.time')) { e.target.setCustomValidity(''); onTimeTyped(e.target, e.inputType); }
    if (['start', 'end', 'breakMin'].includes(e.target.id)) updateShiftHint(); });
}
