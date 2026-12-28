// 정산 화면(사장)과 급여 화면(알바생), 명세서 상세
import { app, isPosLimited, isOwner, memberOf, memberColor, payRows, payOf, lastPayslip, todayText, isLoaded } from '../state.js';
import { esc } from '../../core/html.js';
import { formatWon, formatMinutes, formatMonth, formatDay, daysInMonth, paydayOf } from '../../core/time.js';
import { minWageOf, ratesFor } from '../../core/pay-rates.js';
import { wageOn } from '../../core/payroll.js';
import { buildPayslip, payslipHtml } from '../../core/payslip.js';
import { openSheet, field } from '../ui.js';

function sentLabel(memberId, pay) {
  const slip = lastPayslip(memberId);
  if (!slip) return pay.gross > 0 ? '<em>미발송</em>' : '<em>근무 없음</em>';
  return slip.net === pay.net ? '<em class="ok">발송함</em>' : '<em class="warn">발송 뒤 금액 바뀜</em>';
}
const lowWage = (m) => wageOn(m.wages, `${app.month}-28`, app.data.settings.rates) < ratesFor(app.month.slice(0, 4), app.data.settings.rates).minWage;

// 급여일이 며칠이든 한 달(1일~말일) 근무분을 다음 달 급여일에 준다
function periodText() {
  const m = Number(app.month.slice(5)), pay = paydayOf(app.month, app.data.settings.payday);
  return `${m}월 1일~${daysInMonth(app.month)}일 근무분, ${Number(pay.slice(5, 7))}월 ${Number(pay.slice(8))}일 지급`;
}
const loading = '<section class="page"><p>불러오는 중입니다.</p></section>';

// 급여를 보낼 때 바로 쓰는 계좌
const bankRow = (m) => (isPosLimited() ? '' : `<div class="bank"><span>${m.bank ? esc(m.bank) : '등록된 계좌가 없습니다'}</span>${m.bank ? `<button data-do="copy" data-text="${esc(m.bank)}" aria-label="${esc(m.name)} 계좌 복사">계좌 복사</button>` : ''}</div>`);

export function settlementView() {
  if (!isLoaded()) return loading;
  const year = app.month.slice(0, 4), rows = payRows(), total = rows.reduce((t, r) => t + r.pay.net, 0);
  const payable = rows.filter((r) => r.pay.gross > 0);
  return `<div class="summary one"><div><small>지급할 알바비</small><strong>${formatWon(total)}</strong><small>${periodText()}</small></div></div>
    <section class="page">${minWageOf(year, app.data.settings.rates) ? '' : `<p class="note warn">${year}년 최저시급을 아직 확인하지 못해 이전 시급으로 계산했습니다. 정해진 금액은 설정에서 직접 적을 수도 있습니다.</p>`}<ul class="list">${rows.map(({ member, pay }) => `<li><button class="shift" data-do="openPay" data-id="${member.id}"><i class="dot c${memberColor(member.id)}"></i>
      <span><strong>${esc(member.name)}</strong><small>${pay.workDays}일, ${formatMinutes(pay.workMin)}${lowWage(member) ? ' · 시급이 최저임금보다 낮음' : ''}</small></span><span class="end"><b>${formatWon(pay.net)}</b>${sentLabel(member.id, pay)}</span></button>${bankRow(member)}</li>`).join('') || '<li class="empty">이 달에 정산할 알바생이 없습니다.</li>'}</ul>
    ${payable.length ? `<button class="primary big" data-do="sendAll">명세서 전체 발송 (${payable.length}명)</button>` : ''}</section>`;
}

function weeksBlock(member, pay) {
  const weeks = pay.holidays.filter((w) => w.eligible);
  if (!weeks.length) return '';
  return `<h3>주휴수당</h3><p class="note">자동으로 넣지 않습니다. 지급할 주만 골라 주세요.</p><ul class="weeks">${weeks.map((w) => `<li><span>${formatDay(w.start)}부터 한 주<small>근무 ${formatMinutes(w.worked)}</small></span>
    <label class="check"><input type="checkbox" id="week-${w.start}" data-do-change="week" data-id="${member.id}" data-week="${w.start}" ${w.paid ? 'checked' : ''}>지급</label></li>`).join('')}</ul>`;
}

function adjustmentsBlock(member) {
  const list = app.data.adjustments.filter((a) => a.memberId === member.id && a.month === app.month);
  return `<h3>추가 지급·공제</h3><ul class="weeks">${list.map((a) => `<li><span>${esc(a.label)}</span><b>${a.amount < 0 ? '-' : '+'}${formatWon(Math.abs(a.amount))}</b><button data-do="removeAdjustment" data-id="${a.id}" data-member="${member.id}">삭제</button></li>`).join('')}</ul>
    <form data-form="adjustment" data-id="${member.id}">${field('label', '항목', 'required maxlength="20" placeholder="식대, 가불 등"')}${field('amount', '금액 (원)', 'type="number" inputmode="numeric" min="1" required')}
    <div class="row"><button name="minus" value="1">공제로 추가</button><button name="minus" value="">지급으로 추가</button></div></form>`;
}

export function openPayDetail(memberId) {
  const member = memberOf(memberId), pay = payOf(member);
  openSheet(`${member.name} ${formatMonth(app.month)}`, `${pay.pending ? `<p class="note warn">승인을 기다리는 수정 ${pay.pending}건은 원래 시간으로 계산했습니다.</p>` : ''}
    <div class="slip">${payslipHtml(buildPayslip(member, pay, app.data.settings))}</div>
    ${pay.gross > 0 && !member.email ? '<p class="note">알바생 정보에 이메일을 적으면 명세서를 보낼 수 있습니다.</p>' : pay.gross > 0 ? `<button class="primary big" data-do="sendOne" data-id="${member.id}">${esc(member.email)}로 보내기</button>` : ''}
    ${weeksBlock(member, pay)}${adjustmentsBlock(member)}`);
}

const sentDay = (slip) => todayText(new Date(slip.sentAt));

export function myPayView() {
  if (!isLoaded()) return loading;
  const pay = payOf(app.data.members[0]), sent = lastPayslip(app.data.me.id);
  // 명세서를 받은 뒤에 근무가 바뀌면 받은 것 대신 다시 계산한 금액을 보여 준다
  const same = sent && sent.net === pay.net, now = same ? sent.slip : buildPayslip(app.data.me, pay, app.data.settings);
  const lead = !sent ? '지금까지 입력한 근무로 계산한 예상 금액입니다.' : same ? `${sentDay(sent)}에 받은 명세서입니다.`
    : `명세서를 받은 뒤 바뀐 내용으로 다시 계산한 예상 금액입니다. ${sentDay(sent)}에 받은 명세서는 ${formatWon(sent.net)}입니다.`;
  return `<section class="page"><p class="lead">${lead}</p>${pay.pending ? `<p class="note warn">승인을 기다리는 수정 ${pay.pending}건은 원래 시간으로 계산했습니다.</p>` : ''}
    <div class="slip">${payslipHtml(now)}</div></section>`;
}
