// 화면이 함께 쓰는 상태와 자주 쓰는 계산
import { computePay } from '../core/payroll.js';

export const app = { send: null, session: null, saveSession: null, saveData: null, saved: null, data: null, month: '', day: '', unsaved: [], tab: 'calendar', tabsBefore: [], welcome: 'home', invite: null, demo: false, lock: null };

export function todayText(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
// 포스의 점주 전용 화면인지
export const isOnPos = () => Boolean(app.data.me.viaPos);
// 예전 서버는 포스에 근무와 정산만 보낸다
export const isPosLimited = () => isOnPos() && !app.data.posFull;
export const isOwner = () => app.data.me.role === 'owner';
export const memberOf = (id) => app.data.members.find((m) => m.id === id);
export const memberColor = (id) => app.data.members.findIndex((m) => m.id === id) % 8;
export const activeWorkers = () => app.data.members.filter((m) => m.status !== 'left');
export const givenName = (name) => (/^[가-힣]{3}$/.test(name) ? name.slice(1) : name);

export function payOf(member) {
  const { holidayWeeks, adjustments, settings } = app.data;
  return computePay({ member, shifts: visibleShifts(), holidayWeeks, adjustments, settings, month: app.month });
}
// 입사일이 비어 있으면 처음 초대한 날로 본다. 그보다 앞선 근무가 있으면 그 첫 근무일로 본다.
export function hiredOnOf(m) {
  if (m.hiredOn || !m.createdAt) return m.hiredOn || '';
  return app.data.shifts.filter((s) => s.memberId === m.id).map((s) => s.date).reduce((a, b) => (b < a ? b : a), todayText(new Date(m.createdAt)));
}
// 입사일이 이 달 말일보다 뒤면 아직 입사 전이다
export const isHired = (m) => hiredOnOf(m).slice(0, 7) <= app.month;
// 이번 달에 보여 줄 알바생: 입사해서 일하는 사람과, 그 밖에 받을 돈이 있는 사람
export const payRows = () => app.data.members.map((member) => ({ member, pay: payOf(member) })).filter((r) => (r.member.status !== 'left' && isHired(r.member)) || r.pay.gross > 0);
export const lastPayslip = (memberId) => app.data.payslips.filter((p) => p.memberId === memberId && p.month === app.month).sort((a, b) => (a.sentAt < b.sentAt ? -1 : 1)).pop();
// 저장 중인 근무도 바로 보여 준다
export const visibleShifts = () => [...app.data.shifts, ...app.unsaved];
// 이 달 자료를 받아 두었는지
export const isLoaded = () => (app.data.months || [app.data.month]).includes(app.month);
export const shiftsOn = (date) => visibleShifts().filter((s) => s.date === date).sort((a, b) => (a.start < b.start ? -1 : 1));
