// 달력 화면: 한 달 근무, 승인 대기, 고른 날의 근무
import { punchesBlock, sourceText } from './punches.js';
import { deletedIn, editMark, monthLogButton } from './edit-log.js';
import { app, isOwner, memberOf, memberColor, givenName, shiftsOn, payRows, todayText, visibleShifts, isLoaded } from '../state.js';
import { esc } from '../../core/html.js';
import { monthDates, dayOfWeek, formatDay, formatMinutes, formatShort, formatWon } from '../../core/time.js';
import { shiftNet } from '../../core/shift-time.js';

function chip(shift) {
  const waiting = shift.change ? ' waiting' : shift.saving ? ' saving' : '';
  const label = isOwner() ? `<b>${esc(givenName(memberOf(shift.memberId)?.name || ''))}</b> ` : '';
  return `<span class="chip c${memberColor(shift.memberId)}${waiting}">${label}${formatShort(shiftNet(shift))}</span>`;
}

function dayCell(date) {
  const list = shiftsOn(date), dow = dayOfWeek(date);
  const cls = [dow === 0 && 'sun', dow === 6 && 'sat', date === todayText() && 'today', date === app.day && 'picked'].filter(Boolean).join(' ');
  const names = list.map((s) => `${memberOf(s.memberId)?.name || ''} ${formatMinutes(shiftNet(s))}`).join(', ');
  return `<button class="day ${cls}" data-do="pickDay" data-day="${date}" aria-pressed="${date === app.day}" aria-label="${formatDay(date)} ${esc(names || '근무 없음')}"><span class="num">${Number(date.slice(8))}</span>${list.slice(0, list.length > 3 ? 2 : 3).map(chip).join('')}${list.length > 3 ? `<span class="more">+${list.length - 2}</span>` : ''}</button>`;
}

export function timeText(s) {
  return `${s.start}~${s.end}`;
}

// 승인을 받던 때의 요청이 남아 있을 때만 나온다
function requestCard(shift) {
  const c = shift.change, byMe = c.by === app.data.me.role;
  const who = isOwner() ? `${memberOf(shift.memberId)?.name || ''} · ` : '';
  const moved = c.kind === 'edit' && c.date !== shift.date ? `${formatDay(c.date)} ` : '';
  const memo = c.kind === 'edit' && c.memo !== shift.memo ? `<small>메모: ${esc(c.memo || '지움')}</small>` : '';
  return `<li class="request"><div><strong>${esc(who)}${formatDay(shift.date)}</strong>
    <span><s>${timeText(shift)}</s></span><span>${c.kind === 'delete' ? '삭제 요청' : `${moved}${timeText(c)}`}</span>${memo}</div>
    <div class="row">${byMe ? `<em>${shift.sending ? '요청을 보내는 중' : '상대 승인을 기다리는 중'}</em><button data-do="cancelChange" data-id="${shift.id}">요청 취소</button>`
      : `<button data-do="answer" data-id="${shift.id}">거절</button><button class="primary" data-do="answer" data-id="${shift.id}" data-accept="1">승인</button>`}</div></li>`;
}

function requestsBlock() {
  const list = [...app.data.requests].sort((a, b) => (a.change.by === app.data.me.role) - (b.change.by === app.data.me.role));
  if (!list.length) return '';
  const mine = list.filter((s) => s.change.by !== app.data.me.role).length;
  return `<section class="requests"><h2>${mine ? `승인할 수정 ${mine}건` : `승인 대기 ${list.length}건`}</h2><ul>${list.map(requestCard).join('')}</ul></section>`;
}

function shiftRow(s, title, detail) {
  const note = s.saving ? '저장 중' : s.sending ? '요청을 보내는 중' : s.change ? '수정 승인 대기' : '';
  const small = [detail, sourceText(s), s.memo].filter(Boolean).map(esc).join(' · ') + (note ? `<br>${note}` : '');
  return `<li><button class="shift" ${s.saving || s.sending ? 'disabled' : `data-do="editShift" data-id="${s.id}"`}><i class="dot c${memberColor(s.memberId)}"></i>
    <span><strong>${esc(title)}</strong><small>${small}</small></span><b>${formatMinutes(shiftNet(s))}</b></button>${editMark(s.id)}</li>`;
}
// 삭제된 근무도 자리에 남겨 보여 준다. 시간 합계에는 들어가지 않는다.
const deletedRow = (e, title) => `<li><div class="shift gone"><i class="dot c${memberColor(e.memberId)}"></i><span><strong>${esc(title)}</strong><small>${timeText(e.before)}</small></span></div>${editMark(e.shiftId)}</li>`;
// 내일부터는 입력할 수 없으므로 버튼 대신 안내를 보여 준다
const newButton = (label) => ((app.day || `${app.month}-01`) > todayText() ? '<p class="note">오늘까지의 근무만 입력할 수 있습니다.</p>' : `<button class="primary big" data-do="newShift">${label}</button>`);

// 사장님: 평소에는 알바생별 총 시간, 날짜를 누르면 그날 근무
function ownerPanel(rows) {
  if (app.day) return `<section class="panel"><h2>${formatDay(app.day)}</h2><ul>${shiftsOn(app.day).map((s) => shiftRow(s, memberOf(s.memberId)?.name, timeText(s))).join('') + deletedIn(app.day).map((e) => deletedRow(e, memberOf(e.memberId)?.name || '')).join('') || '<li class="empty">기록된 근무가 없습니다.</li>'}</ul>
    <button class="big" data-do="closeDay">확인 완료</button>${newButton('근무 입력')}</section>`;
  return `<section class="panel"><h2>알바생별 총 근무시간</h2><ul>${rows.map(({ member, pay }) => `<li class="total"><i class="dot c${memberColor(member.id)}"></i><span><strong>${esc(member.name)}</strong><small>${pay.workDays}일 근무</small></span><b>${formatMinutes(pay.workMin)}</b></li>`).join('') || '<li class="empty">이 달에 일하는 알바생이 없습니다.</li>'}</ul>${newButton('근무 입력')}</section>`;
}

// 알바생: 입력 버튼 아래에 이 달 근무 내역을 최근 날짜부터
function workerPanel() {
  const rows = [...visibleShifts().filter((s) => s.date.startsWith(app.month)).map((s) => ({ at: s.date + s.start, html: shiftRow(s, formatDay(s.date), timeText(s)) })),
    ...deletedIn(app.month).map((e) => ({ at: e.date + e.before.start, html: deletedRow(e, formatDay(e.date)) }))].sort((a, b) => (a.at > b.at ? -1 : 1));
  return `<section class="panel">${newButton(app.day ? `${formatDay(app.day)} 근무 입력` : '근무 입력')}<h2 class="after">근무 내역</h2>
    <ul>${rows.map((r) => r.html).join('') || '<li class="empty">이 달에 기록된 근무가 없습니다.</li>'}</ul></section>`;
}

export function calendarView() {
  const dates = monthDates(app.month), rows = payRows(), ready = isLoaded();
  const minutes = rows.reduce((t, r) => t + r.pay.workMin, 0), net = rows.reduce((t, r) => t + r.pay.net, 0);
  const wait = '<strong>불러오는 중</strong>';
  return `<div class="summary"><div><small>총 근무</small>${ready ? `<strong>${formatMinutes(minutes)}</strong>` : wait}</div><div><small>${isOwner() ? '지급할 알바비' : '예상 급여'}</small>${ready ? `<strong>${formatWon(net)}</strong>` : wait}</div></div>
    <div class="cols"><div>${requestsBlock()}${punchesBlock()}${ready ? monthLogButton() : ''}<div class="cal"><div class="dow">${[...'일월화수목금토'].map((d) => `<span>${d}</span>`).join('')}</div>
    <div class="grid">${'<span></span>'.repeat(dayOfWeek(dates[0]))}${dates.map(dayCell).join('')}</div></div></div>${!ready ? '' : isOwner() ? ownerPanel(rows) : workerPanel()}</div>`;
}
