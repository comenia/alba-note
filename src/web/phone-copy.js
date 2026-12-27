// 앱을 열자마자 달력을 보여 주려고 이 폰에 남겨 두는 자료. 연결이 끊기면 지운다.
// 이메일, 전화번호, 생년월일, 계좌, 명세서 내용은 남기지 않는다.
const COPY = 'alba-note-data';

const forCalendar = ({ id, role, name, status, hiredOn, createdAt, wages, weeklyMin, deduction }) => ({ id, role, name, status, hiredOn, createdAt, wages, weeklyMin, deduction });

export function withoutPrivate(data) {
  return {
    partial: true, fetched: {}, months: data.months, settings: data.settings, me: forCalendar(data.me), members: data.members.map(forCalendar),
    devices: [], payslips: [], shifts: data.shifts, requests: data.requests, holidayWeeks: data.holidayWeeks, adjustments: data.adjustments,
  };
}

export const clearCopy = () => localStorage.removeItem(COPY);

// 저장 공간이 없어도 앱은 그대로 쓸 수 있어야 한다
export function saveCopy(data) {
  try { localStorage.setItem(COPY, JSON.stringify(withoutPrivate(data))); } catch { clearCopy(); }
}
export function readCopy() {
  try { return JSON.parse(localStorage.getItem(COPY)); } catch { return null; }
}
