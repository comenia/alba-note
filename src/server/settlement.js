// 월 정산: 주휴수당 줄 주 고르기, 추가 지급·공제, 급여명세서 발송
import { computePay } from '../core/payroll.js';
import { buildPayslip, payslipHtml } from '../core/payslip.js';
import { formatMonth, monthRange, weekStartOf } from '../core/time.js';
import { cleanDate, cleanInt, cleanMonth, cleanText, need } from './validate.js';
import { rowsBetween } from './archive.js';
import { findWorker } from './members.js';
import { readSettings } from './settings.js';

export function setHolidayWeek(ctx, me, p) {
  const worker = findWorker(ctx, p.memberId);
  const weekStart = weekStartOf(cleanDate(p.weekStart));
  const saved = ctx.store.all('weeks').find((w) => w.memberId === worker.id && w.weekStart === weekStart);
  if (p.paid && !saved) ctx.store.insert('weeks', { id: ctx.newId(), memberId: worker.id, weekStart });
  if (!p.paid && saved) ctx.store.remove('weeks', saved.id);
}

export function addAdjustment(ctx, me, p) {
  const label = cleanText(p.label, 20);
  need(label, '항목 이름을 입력해 주세요.');
  const amount = cleanInt(p.amount, 1, 100000000, '금액을 확인해 주세요.');
  ctx.store.insert('adjustments', { id: ctx.newId(), memberId: findWorker(ctx, p.memberId).id, month: cleanMonth(p.month), label, amount: p.minus ? -amount : amount });
}

export function removeAdjustment(ctx, me, p) {
  need(ctx.store.all('adjustments').some((a) => a.id === p.id), '항목을 찾을 수 없습니다.');
  ctx.store.remove('adjustments', p.id);
}

// 한 명이 실패해도 나머지는 계속 보내고, 사람별 결과를 돌려준다
export function sendPayslips(ctx, me, p) {
  const month = cleanMonth(p.month);
  const settings = readSettings(ctx);
  const { from, to } = monthRange(month), shifts = rowsBetween(ctx, 'shifts', from, to);
  const [holidayWeeks, adjustments] = ['weeks', 'adjustments'].map((t) => ctx.store.all(t));
  need(Array.isArray(p.memberIds) && p.memberIds.length, '보낼 사람을 골라 주세요.');
  const results = [...new Set(p.memberIds)].map((id) => {
    const member = findWorker(ctx, id);
    const pay = computePay({ member, shifts, holidayWeeks, adjustments, settings, month });
    const slip = buildPayslip(member, pay, settings);
    if (pay.gross <= 0) return { name: member.name, ok: false, reason: '지급할 급여가 없음' };
    if (!member.email) return { name: member.name, ok: false, reason: '이메일이 없음' };
    if (pay.net < 0) return { name: member.name, ok: false, reason: '공제가 지급액보다 많음' };
    try {
      ctx.mail({ to: member.email, replyTo: me.email, fromName: settings.storeName, subject: `${settings.storeName} ${formatMonth(month)} 급여명세서`, html: payslipHtml(slip) });
    } catch (error) {
      return { name: member.name, ok: false, reason: '메일 발송 실패' };
    }
    ctx.store.insert('payslips', { id: ctx.newId(), memberId: id, month, sentAt: new Date(ctx.now()).toISOString(), net: pay.net, slip });
    return { name: member.name, ok: true };
  });
  return { results };
}
