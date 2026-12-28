// 버튼을 눌렀을 때 하는 일
import { app, memberOf, payRows, isOwner } from './state.js';
import { addMonths } from '../core/time.js';
import { esc } from '../core/html.js';
import { refresh, run, save, showMonth } from './client.js';
import { render } from './render.js';
import { $, askConfirm, closeSheet, openSheet, toast } from './ui.js';
import { plainUrl } from './links.js';
import { install } from './install.js';
import { openTab } from './back-key.js';
import { answerNow, cancelNow, deleteNow, isAsked, isDirect, removePunchNow } from './optimistic.js';
import { openShiftForm, updateShiftHint } from './views/shift-form.js';
import { openMonthLog, openShiftLog } from './views/edit-log.js';
import { punchById } from './views/punches.js';
import { openOwnerPinForm, openPosCode } from './views/pos-settings.js';
import { openPayDetail } from './views/settlement.js';
import { openInviteForm, openInviteResult, openMemberForm, openPosWorkerForm } from './views/people.js';

const findShiftById = (id) => [...app.data.shifts, ...app.data.requests].find((s) => s.id === id);

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('복사했습니다.'); }
  catch { toast('복사하지 못했습니다. 길게 눌러 복사해 주세요.', true); }
}

async function sendTo(ids, message) {
  if (!(await askConfirm(message, '보내기'))) return;
  const reply = await run(() => save('sendPayslips', { month: app.month, memberIds: ids }), '', '명세서를 보내는 중입니다.');
  if (!reply) return;
  const failed = reply.results.filter((r) => !r.ok), sent = reply.results.length - failed.length;
  if (!failed.length) { closeSheet(); return toast(`${sent}명에게 명세서를 보냈습니다.`); }
  openSheet('발송 결과', `<p class="lead">${sent}명에게 보냈고 ${failed.length}명은 보내지 못했습니다.</p><ul class="weeks">${failed.map((r) => `<li><span>${esc(r.name)}</span><em class="warn">${esc(r.reason)}</em></li>`).join('')}</ul>`);
}

export const ACTIONS = {
  closeSheet,
  reload: () => run(refresh, '', '불러오는 중입니다.'),
  registerHere: () => { app.registerHere = true; render(); },
  welcome: (d) => { app.welcome = d.to; render(); },
  tab: (d) => { openTab(d.to); render(); scrollTo(0, 0); },
  pickDay: (d) => {
    app.day = d.day;
    render();
    $(`[data-day="${d.day}"]`)?.focus({ preventScroll: true });
    if (isOwner()) $('.panel')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  },
  closeDay: () => { app.day = ''; render(); },
  install,
  moveMonth: (d) => {
    app.month = addMonths(app.month, Number(d.by));
    app.day = '';
    showMonth();
    $('main').classList.add(Number(d.by) > 0 ? 'from-right' : 'from-left');
  },
  newShift: () => openShiftForm(null),
  editShift: (d) => openShiftForm(findShiftById(d.id)),
  useTime: (d) => { $('#start').value = d.start; $('#end').value = d.end; $('#start').setCustomValidity(''); $('#end').setCustomValidity(''); updateShiftHint(); },
  deleteShift: async (d) => {
    const direct = isDirect();
    if (!(await askConfirm(direct ? '이 근무를 삭제할까요? 상대에게 삭제됨으로 표시됩니다.' : '이 근무를 삭제하도록 상대에게 요청할까요?', direct ? '삭제하기' : '요청하기'))) return;
    closeSheet();
    if (direct) await run(() => deleteNow(d.id), '삭제했습니다.', '삭제하는 중입니다.');
    else await run(() => deleteNow(d.id), () => isAsked(d.id) && '삭제를 요청했습니다.', '요청을 보내는 중입니다.');
  },
  openPunch: (d) => openShiftForm(null, null, punchById(d.id)),
  removePunch: async (d) => {
    if (!(await askConfirm('이 출근 기록을 지울까요? 상대에게 삭제됨으로 표시됩니다.', '지우기'))) return;
    closeSheet();
    await run(() => removePunchNow(d.id), '지웠습니다.');
  },
  disconnectPos: async (d) => {
    if (await askConfirm('이 포스의 연결을 끊을까요? 다시 쓰려면 새로 연결해야 합니다.', '연결 끊기')) await run(() => save('disconnectDevice', { id: d.id }), '연결을 끊었습니다.');
  },
  makePosCode: async () => { const reply = await run(() => save('makePosCode', {})); if (reply) openPosCode(reply); },
  openPosWorker: openPosWorkerForm,
  lockOwner: () => app.lock(),
  openOwnerPin: openOwnerPinForm,
  clearPin: async (d) => {
    if (await askConfirm(`${esc(memberOf(d.id).name)} 님의 포스 PIN을 지울까요? 다음에 포스에서 새로 정합니다.`, '지우기') && await run(() => save('clearPin', { id: d.id }), 'PIN을 지웠습니다.')) closeSheet();
  },
  openShiftLog: (d) => openShiftLog(d.id),
  openMonthLog: () => { openMonthLog(); render(); },
  answer: (d) => run(() => answerNow(d.id, Boolean(d.accept)), d.accept ? '승인했습니다.' : '거절했습니다.', '저장하는 중입니다.'),
  cancelChange: (d) => run(() => { toast('요청을 취소했습니다.'); return cancelNow(d.id); }, '', ''),
  openPay: (d) => openPayDetail(d.id),
  sendOne: (d) => sendTo([d.id], `${esc(memberOf(d.id).name)} 님에게 급여명세서를 보낼까요?`),
  sendAll: () => {
    const rows = payRows().filter((r) => r.pay.gross > 0), pending = rows.reduce((t, r) => t + r.pay.pending, 0);
    return sendTo(rows.map((r) => r.member.id), `${rows.map((r) => esc(r.member.name)).join(', ')} 님에게 급여명세서를 보낼까요?${pending ? `<br>승인을 기다리는 수정 ${pending}건은 원래 시간으로 계산됩니다.` : ''}`);
  },
  removeAdjustment: async (d) => { if (await run(() => save('removeAdjustment', { id: d.id }), '삭제했습니다.')) openPayDetail(d.member); },
  openInvite: openInviteForm,
  openMember: (d) => run(async () => { if (app.data.fromPhone) await refresh(); openMemberForm(d.id); }, '', app.data.fromPhone ? '불러오는 중입니다.' : ''),
  reinvite: async (d) => {
    const invite = await run(() => save('reinviteMember', { id: d.id }));
    if (invite) openInviteResult(invite);
  },
  leave: async (d) => {
    if (await askConfirm(`${esc(memberOf(d.id).name)} 님을 퇴사 처리할까요? 근무 기록은 남고 앱 접속은 끊깁니다.`, '처리하기') && await run(() => save('leaveMember', { id: d.id }), '처리했습니다.')) closeSheet();
  },
  disconnect: (d) => run(() => save('disconnectDevice', { id: d.id }), '연결을 끊었습니다.'),
  copy: (d) => copyText(d.text),
  copyAppLink: () => copyText(plainUrl(location.href)),
};

export const CHANGES = {
  week: async (d, input) => {
    await run(() => save('setHolidayWeek', { memberId: d.id, weekStart: d.week, paid: input.checked }));
    openPayDetail(d.id);
  },
};
