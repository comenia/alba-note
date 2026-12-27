// 화면이 함께 쓰는 상태와 자주 쓰는 계산
import { computePay } from '../core/payroll.js';

export const app = { send: null, session: null, saveSession: null, data: null, month: '', day: '', tab: 'calendar', welcome: 'home', invite: null, demo: false };

export function todayText(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const isOwner = () => app.data.me.role === 'owner';
export const memberOf = (id) => app.data.members.find((m) => m.id === id);
export const memberColor = (id) => app.data.members.findIndex((m) => m.id === id) % 8;
export const activeWorkers = () => app.data.members.filter((m) => m.status !== 'left');
export const givenName = (name) => (/^[가-힣]{3}$/.test(name) ? name.slice(1) : name);

export function payOf(member) {
  const { shifts, holidayWeeks, adjustments, settings, month } = app.data;
  return computePay({ member, shifts, holidayWeeks, adjustments, settings, month });
}
// 이번 달에 보여 줄 알바생: 일하는 사람과, 그만뒀어도 받을 돈이 있는 사람
export const payRows = () => app.data.members.map((member) => ({ member, pay: payOf(member) })).filter((r) => r.member.status !== 'left' || r.pay.gross > 0);
export const lastPayslip = (memberId) => app.data.payslips.filter((p) => p.memberId === memberId).sort((a, b) => (a.sentAt < b.sentAt ? -1 : 1)).pop();
export const shiftsOn = (date) => app.data.shifts.filter((s) => s.date === date).sort((a, b) => (a.start < b.start ? -1 : 1));
