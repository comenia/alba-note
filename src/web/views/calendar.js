// 달력 화면: 한 달 근무, 승인 대기, 고른 날의 근무
import { app, isOwner, memberOf, memberColor, givenName, shiftsOn, payRows, todayText } from '../state.js';
import { esc } from '../../core/html.js';
import { monthDates, dayOfWeek, formatDay, formatMinutes, formatShort, formatWon } from '../../core/time.js';
import { shiftNet } from '../../core/shift-time.js';

function chip(shift) {
  const waiting = shift.change ? ' waiting' : '';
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
  return `${s.start}~${s.end}${s.breakMin ? `, 휴게 ${s.breakMin}분` : ''}`;
}

function requestCard(shift) {
  const c = shift.change, byMe = c.by === app.data.me.role;
  const who = isOwner() ? `${memberOf(shift.memberId)?.name || ''} · ` : '';
  const moved = c.kind === 'edit' && c.date !== shift.date ? `${formatDay(c.date)} ` : '';
  const memo = c.kind === 'edit' && c.memo !== shift.memo ? `<small>메모: ${esc(c.memo || '지움')}</small>` : '';
  return `<li class="request"><div><strong>${esc(who)}${formatDay(shift.date)}</strong>
    <span><s>${timeText(shift)}</s></span><span>${c.kind === 'delete' ? '삭제 요청' : `${moved}${timeText(c)}`}</span>${memo}</div>
    <div class="row">${byMe ? `<em>상대 승인을 기다리는 중</em><button data-do="cancelChange" data-id="${shift.id}">요청 취소</button>`
      : `<button data-do="answer" data-id="${shift.id}">거절</button><button class="primary" data-do="answer" data-id="${shift.id}" data-accept="1">승인</button>`}</div></li>`;
}

function requestsBlock() {
  const list = [...app.data.requests].sort((a, b) => (a.change.by === app.data.me.role) - (b.change.by === app.data.me.role));
  if (!list.length) return '';
  const mine = list.filter((s) => s.change.by !== app.data.me.role).length;
  return `<section class="requests"><h2>${mine ? `승인할 수정 ${mine}건` : `승인 대기 ${list.length}건`}</h2><ul>${list.map(requestCard).join('')}</ul></section>`;
}

function dayPanel() {
  const list = shiftsOn(app.day);
  const rows = list.map((s) => `<li><button class="shift" data-do="editShift" data-id="${s.id}"><i class="dot c${memberColor(s.memberId)}"></i>
    <span><strong>${isOwner() ? esc(memberOf(s.memberId)?.name) : timeText(s)}</strong><small>${isOwner() ? timeText(s) : ''}${s.memo ? ` ${esc(s.memo)}` : ''}${s.change ? '<br>수정 승인 대기' : ''}</small></span><b>${formatMinutes(shiftNet(s))}</b></button></li>`).join('');
  return `<section class="panel"><h2>${formatDay(app.day)}</h2><ul>${rows || '<li class="empty">기록된 근무가 없습니다.</li>'}</ul>
    <button class="primary big" data-do="newShift">근무 입력</button></section>`;
}

export function calendarView() {
  const dates = monthDates(app.month), rows = payRows();
  const minutes = rows.reduce((t, r) => t + r.pay.workMin, 0), net = rows.reduce((t, r) => t + r.pay.net, 0);
  return `<div class="summary"><div><small>총 근무</small><strong>${formatMinutes(minutes)}</strong></div><div><small>${isOwner() ? '지급할 알바비' : '예상 급여'}</small><strong>${formatWon(net)}</strong></div></div>
    <div class="cols"><div>${requestsBlock()}<div class="cal"><div class="dow">${[...'일월화수목금토'].map((d) => `<span>${d}</span>`).join('')}</div>
    <div class="grid">${'<span></span>'.repeat(dayOfWeek(dates[0]))}${dates.map(dayCell).join('')}</div></div></div>${dayPanel()}</div>`;
}
