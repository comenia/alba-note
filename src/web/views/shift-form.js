// 근무 입력·수정 창
import { app, isOwner, activeWorkers, memberOf } from '../state.js';
import { openSheet, field, select, val, $ } from '../ui.js';
import { timeField } from '../time-input.js';
import { formatMinutes, readTime } from '../../core/time.js';
import { shiftNet, legalBreak } from '../../core/shift-time.js';
import { timeText } from './calendar.js';

// 이 알바생이 최근 쓴 시간대 3개
function recentTimes(memberId) {
  const seen = new Map();
  for (const s of app.data.shifts.filter((x) => x.memberId === memberId).sort((a, b) => (a.date > b.date ? -1 : 1))) if (!seen.has(timeText(s))) seen.set(timeText(s), s);
  return [...seen.values()].slice(0, 3).map((s) => `<button type="button" data-do="useTime" data-start="${s.start}" data-end="${s.end}" data-break="${s.breakMin}">${timeText(s)}</button>`).join('');
}

export function updateShiftHint() {
  const s = { start: readTime($('#start').value), end: readTime($('#end').value), breakMin: Number($('#breakMin').value) || 0 };
  const out = $('#shift-sum');
  if (!s.start || !s.end || s.start === s.end) { out.textContent = '오전 9시 7분은 0907, 오후 2시 30분은 1430으로 누르세요.'; return; }
  const net = shiftNet(s), need = legalBreak(net);
  out.textContent = `근무 ${formatMinutes(net)}${s.end < s.start ? ' (다음 날 끝남)' : ''}${s.breakMin < need ? `. 이만큼 일하면 휴게 ${need}분이 필요합니다.` : ''}`;
}
export function updateRecentTimes() {
  if ($('#memberId') && $('#recent')) $('#recent').innerHTML = recentTimes($('#memberId').value);
}

export function openShiftForm(shift) {
  const workers = activeWorkers();
  if (isOwner() && !shift && !workers.length) return openSheet('근무 입력', '<p>먼저 알바생을 초대해 주세요.</p><button class="primary big" data-do="openInvite">알바생 초대</button>');
  const memberId = shift?.memberId || (isOwner() ? workers[0].id : app.data.me.id);
  const who = !isOwner() ? '' : shift ? `<p class="lead">${memberOf(memberId).name.replace(/[<&]/g, '')}</p>` : select('memberId', '알바생', workers.map((m) => [m.id, m.name]), memberId);
  const s = shift || { date: app.day, start: '', end: '', breakMin: 0, memo: '' };
  const locked = shift?.change && shift.change.by !== app.data.me.role;
  openSheet(shift ? '근무 수정' : '근무 입력', `<form data-form="shift" data-id="${shift?.id || ''}">${who}
    ${field('date', '날짜', `type="date" required ${val(s.date)}`)}
    <div class="pair">${timeField('start', '시작', s.start)}${timeField('end', '끝', s.end)}</div>
    ${shift ? '' : `<div class="quick" id="recent">${recentTimes(memberId)}</div>`}
    ${field('breakMin', '휴게시간 (분)', `type="number" inputmode="numeric" min="0" max="600" ${val(s.breakMin)}`)}
    <div class="quick">${[0, 30, 60].map((m) => `<button type="button" data-do="useBreak" data-min="${m}">${m ? `${m}분` : '없음'}</button>`).join('')}</div>
    ${field('memo', '메모 (선택)', `maxlength="60" ${val(s.memo)}`)}
    <p id="shift-sum" class="sum" aria-live="polite"></p>
    ${locked ? '<p class="note">상대가 요청한 수정을 먼저 승인하거나 거절해 주세요.</p>' : `<button class="primary big">${shift ? '수정 승인 요청' : '저장'}</button>
    ${shift ? `<p class="note">${isOwner() ? '알바생' : '사장님'}이 승인하면 바뀝니다.</p><button type="button" class="plain danger" data-do="deleteShift" data-id="${shift.id}">삭제 요청</button>` : ''}`}</form>`);
  updateShiftHint();
}
