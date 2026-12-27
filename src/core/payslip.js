// 급여명세서 만들기: 법정 기재사항을 담은 자료와 메일용 HTML
import { esc } from './html.js';
import { formatWon, formatMinutes, formatMonth, paydayOf } from './time.js';

export function buildPayslip(member, pay, settings) {
  return {
    storeName: settings.storeName, month: pay.month, payday: paydayOf(pay.month, settings.payday),
    name: member.name, birth: member.birth, workDays: pay.workDays, workMin: pay.workMin,
    ...(settings.fiveOrMore ? { fiveOrMore: true, overtimeMin: pay.overtimeMin, nightMin: pay.nightMin } : {}), // 5인 이상 매장만
    earnings: pay.earnings, deductions: pay.deductions, gross: pay.gross, deducted: pay.deducted, net: pay.net,
  };
}

// 메일 앱은 <style>을 지우는 일이 많아 모양을 태그마다 직접 적는다
export function payslipHtml(slip) {
  const cell = 'padding:10px 0;border-bottom:1px solid #dfe5f0;vertical-align:top;';
  const row = (label, value, how) =>
    `<tr><td style="${cell}text-align:left">${esc(label)}${how ? `<div style="font-size:12px;color:#5c6780">${esc(how)}</div>` : ''}</td>` +
    `<td style="${cell}text-align:right;white-space:nowrap">${esc(value)}</td></tr>`;
  const table = (title, rows) =>
    `<h3 style="margin:24px 0 4px;font-size:15px;color:#24407a">${title}</h3>` +
    `<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:15px;color:#141b2b">${rows}</table>`;
  const money = (list) => list.map((l) => row(l.label, formatWon(l.amount), l.how)).join('');

  return `<div style="max-width:520px;margin:0 auto;background:#fff;color:#141b2b;font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;line-height:1.5">
<div style="background:#24407a;color:#fff;padding:24px">
<div style="font-size:14px">${esc(slip.storeName)}</div>
<div style="font-size:20px;font-weight:700">${formatMonth(slip.month)} 급여명세서</div>
<div style="font-size:30px;font-weight:700;margin-top:12px">${formatWon(slip.net)}</div>
<div style="font-size:14px">${esc(slip.name)} 님 실수령액</div></div>
<div style="padding:8px 24px 24px">
${table('근무 정보', row('성명', slip.name) + (slip.birth ? row('생년월일', slip.birth) : '') + row('임금 지급일', slip.payday) +
    row('근무일수', `${slip.workDays}일`) + row('총 근로시간', formatMinutes(slip.workMin)) +
    (slip.fiveOrMore ? row('연장근로 / 야간근로', `${formatMinutes(slip.overtimeMin)} / ${formatMinutes(slip.nightMin)}`) : ''))}
${table('지급 내역', money(slip.earnings) + row('지급 합계', formatWon(slip.gross)))}
${table('공제 내역', (money(slip.deductions) || row('공제 없음', '0원')) + row('공제 합계', formatWon(slip.deducted)))}
</div></div>`;
}
