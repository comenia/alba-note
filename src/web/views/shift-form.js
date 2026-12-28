// 근무 입력·수정 창
import { app, isOnPos, isPosLimited, isOwner, activeWorkers, memberOf, isHired, visibleShifts, todayText } from '../state.js';
import { openSheet, field, select, val, $ } from '../ui.js';
import { timeField } from '../time-input.js';
import { formatMinutes, readTime } from '../../core/time.js';
import { shiftNet } from '../../core/shift-time.js';
import { isDirect } from '../optimistic.js';
import { timeText } from './calendar.js';

// 이 알바생이 최근 쓴 시간대 3개
function recentTimes(memberId) {
  const seen = new Map();
  for (const s of visibleShifts().filter((x) => x.memberId === memberId).sort((a, b) => (a.date > b.date ? -1 : 1))) if (!seen.has(timeText(s))) seen.set(timeText(s), s);
  return [...seen.values()].slice(0, 3).map((s) => `<button type="button" data-do="useTime" data-start="${s.start}" data-end="${s.end}">${timeText(s)}</button>`).join('');
}

export function updateShiftHint() {
  const s = { start: readTime($('#start').value), end: readTime($('#end').value) };
  const out = $('#shift-sum');
  if (!s.start || !s.end || s.start === s.end) { out.textContent = '오전 9시 7분은 0907, 오후 2시 30분은 1430으로 누르세요.'; return; }
  out.textContent = `근무 ${formatMinutes(shiftNet(s))}${s.end < s.start ? ' (다음 날 끝남)' : ''}`;
}
export function updateRecentTimes() {
  if ($('#memberId') && $('#recent')) $('#recent').innerHTML = recentTimes($('#memberId').value);
}

// draft: 저장하지 못한 내용을 다시 보여 줄 때
// punch: 포스에서 출근만 찍은 기록을 채울 때
export function openShiftForm(shift, draft, punch) {
  const workers = activeWorkers().filter(isHired);
  if (isOwner() && !shift && !punch && !workers.length) return openSheet('근무 입력', `<p>이 달에 일하는 알바생이 없습니다. 먼저 초대하거나 입사일을 확인해 주세요.</p>${isPosLimited() ? '' : isOnPos() ? '<button class="primary big" data-do="openPosWorker">알바생 등록</button>' : '<button class="primary big" data-do="openInvite">알바생 초대</button>'}`);
  const memberId = shift?.memberId || punch?.memberId || draft?.memberId || (isOwner() ? workers[0].id : app.data.me.id);
  const who = !isOwner() ? '' : shift || punch ? `<p class="lead">${memberOf(memberId).name.replace(/[<&]/g, '')}</p>` : select('memberId', '알바생', workers.map((m) => [m.id, m.name]), memberId);
  const s = draft || shift || (punch && { date: punch.date, start: punch.start, end: '', memo: '' }) || { date: app.day || (app.month < todayText().slice(0, 7) ? `${app.month}-01` : todayText()), start: '', end: '', memo: '' };
  const locked = !isDirect() && shift?.change && shift.change.by !== app.data.me.role;
  openSheet(shift ? '근무 수정' : punch ? '퇴근 시각 넣기' : '근무 입력', `<form data-form="shift" data-id="${shift?.id || ''}" data-punch="${punch?.id || ''}">${who}
    ${field('date', '날짜', `type="date" required max="${todayText()}" ${val(s.date)}`)}
    <div class="pair">${timeField('start', '시작', s.start)}${timeField('end', '끝', s.end)}</div>
    ${shift || punch ? '' : `<div class="quick" id="recent">${recentTimes(memberId)}</div>`}
    ${field('memo', '메모 (선택)', `maxlength="60" ${val(s.memo)}`)}
    <p id="shift-sum" class="sum" aria-live="polite"></p>
    ${locked ? '<p class="note">상대가 요청한 수정을 먼저 승인하거나 거절해 주세요.</p>' : `<button class="primary big">${shift ? (isDirect() ? '수정 저장' : '수정 승인 요청') : '저장'}</button>
    ${shift ? `<p class="note">${isDirect() ? '바로 바뀌고, 상대에게 수정됨으로 표시됩니다.' : `${isOwner() ? '알바생' : '사장님'}이 승인하면 바뀝니다.`}</p><button type="button" class="plain danger" data-do="deleteShift" data-id="${shift.id}">${isDirect() ? '삭제' : '삭제 요청'}</button>` : ''}${punch ? `<button type="button" class="plain danger" data-do="removePunch" data-id="${punch.id}">출근 기록 지우기</button>` : ''}`}</form>`);
  updateShiftHint();
}
