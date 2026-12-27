// 버튼을 눌렀을 때 하는 일
import { app, memberOf, payRows, todayText } from './state.js';
import { addMonths } from '../core/time.js';
import { esc } from '../core/html.js';
import { call, run } from './client.js';
import { render } from './render.js';
import { $, askConfirm, closeSheet, openSheet, toast } from './ui.js';
import { plainUrl } from './links.js';
import { openShiftForm, updateShiftHint } from './views/shift-form.js';
import { openPayDetail } from './views/settlement.js';
import { openInviteForm, openInviteResult, openMemberForm } from './views/people.js';

const findShiftById = (id) => [...app.data.shifts, ...app.data.requests].find((s) => s.id === id);

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('복사했습니다.'); }
  catch { toast('복사하지 못했습니다. 길게 눌러 복사해 주세요.', true); }
}

async function sendTo(ids, message) {
  if (!(await askConfirm(message, '보내기'))) return;
  const reply = await run(() => call('sendPayslips', { month: app.month, memberIds: ids }));
  if (!reply) return;
  const failed = reply.results.filter((r) => !r.ok), sent = reply.results.length - failed.length;
  if (!failed.length) { closeSheet(); return toast(`${sent}명에게 명세서를 보냈습니다.`); }
  openSheet('발송 결과', `<p class="lead">${sent}명에게 보냈고 ${failed.length}명은 보내지 못했습니다.</p><ul class="weeks">${failed.map((r) => `<li><span>${esc(r.name)}</span><em class="warn">${esc(r.reason)}</em></li>`).join('')}</ul>`);
}

export const ACTIONS = {
  closeSheet,
  reload: () => run(async () => {}),
  welcome: (d) => { app.welcome = d.to; render(); },
  tab: (d) => { app.tab = d.to; render(); scrollTo(0, 0); },
  pickDay: (d) => { app.day = d.day; render(); $(`[data-day="${d.day}"]`)?.focus({ preventScroll: true }); },
  moveMonth: (d) => {
    app.month = addMonths(app.month, Number(d.by));
    app.day = todayText().startsWith(app.month) ? todayText() : `${app.month}-01`;
    return run(async () => {});
  },
  newShift: () => openShiftForm(null),
  editShift: (d) => openShiftForm(findShiftById(d.id)),
  useTime: (d) => { $('#start').value = d.start; $('#end').value = d.end; $('#start').setCustomValidity(''); $('#end').setCustomValidity(''); $('#breakMin').value = d.break; updateShiftHint(); },
  useBreak: (d) => { $('#breakMin').value = d.min; updateShiftHint(); },
  deleteShift: async (d) => {
    if (await askConfirm('이 근무를 삭제하도록 상대에게 요청할까요?', '요청하기') && await run(() => call('requestDelete', { id: d.id }), '삭제를 요청했습니다.')) closeSheet();
  },
  answer: (d) => run(() => call('answerChange', { id: d.id, accept: Boolean(d.accept), seen: JSON.stringify(findShiftById(d.id).change) }), d.accept ? '승인했습니다.' : '거절했습니다.'),
  cancelChange: (d) => run(() => call('cancelChange', { id: d.id }), '요청을 취소했습니다.'),
  openPay: (d) => openPayDetail(d.id),
  sendOne: (d) => sendTo([d.id], `${esc(memberOf(d.id).name)} 님에게 급여명세서를 보낼까요?`),
  sendAll: () => {
    const rows = payRows().filter((r) => r.pay.gross > 0), pending = rows.reduce((t, r) => t + r.pay.pending, 0);
    return sendTo(rows.map((r) => r.member.id), `${rows.map((r) => esc(r.member.name)).join(', ')} 님에게 급여명세서를 보낼까요?${pending ? `<br>승인을 기다리는 수정 ${pending}건은 원래 시간으로 계산됩니다.` : ''}`);
  },
  removeAdjustment: async (d) => { if (await run(() => call('removeAdjustment', { id: d.id }), '삭제했습니다.')) openPayDetail(d.member); },
  openInvite: openInviteForm,
  openMember: (d) => openMemberForm(d.id),
  reinvite: async (d) => {
    const invite = await run(() => call('reinviteMember', { id: d.id }));
    if (invite) openInviteResult(invite);
  },
  leave: async (d) => {
    if (await askConfirm(`${esc(memberOf(d.id).name)} 님을 그만둠으로 처리할까요? 근무 기록은 남고 앱 접속은 끊깁니다.`, '처리하기') && await run(() => call('leaveMember', { id: d.id }), '처리했습니다.')) closeSheet();
  },
  disconnect: (d) => run(() => call('disconnectDevice', { id: d.id }), '연결을 끊었습니다.'),
  copy: (d) => copyText(d.text),
  copyAppLink: () => copyText(plainUrl(location.href)),
};

export const CHANGES = {
  week: async (d, input) => {
    await run(() => call('setHolidayWeek', { memberId: d.id, weekStart: d.week, paid: input.checked }));
    openPayDetail(d.id);
  },
};
