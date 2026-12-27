// 알바생 한 명의 한 달 급여 계산: 기본급, 주휴수당, 가산수당, 추가 지급·공제
import { addDays, weekStartOf, formatMinutes, formatWon, monthRange } from './time.js';
import { shiftNet, shiftNight } from './shift-time.js';
import { deductionsFor } from './deductions.js';
import { minWageOf } from './pay-rates.js';

const FULL_WEEK = 2400; // 주 40시간
const FULL_DAY = 480; // 하루 8시간
const HOLIDAY_MIN_WEEK = 900; // 주휴수당 기준 주 15시간

// 그 날짜에 적용되는 시급과 시작일. 시급은 적용 시작일과 함께 쌓아 둔다.
// 해가 바뀌어 새 최저임금보다 낮아지면 1월 1일 근무분부터 최저임금으로 올린다. 금액을 모르는 해에는 올리지 않는다.
export function wagePeriod(wages, date, rates) {
  const sorted = [...(wages || [])].sort((a, b) => (a.from < b.from ? -1 : 1));
  const set = sorted.filter((w) => w.from <= date).pop() || sorted[0] || { from: date, wage: 0 };
  let now = { from: set.from, wage: Number(set.wage), raised: false };
  for (let year = Number(set.from.slice(0, 4)) + 1; year <= Number(date.slice(0, 4)); year++) {
    const min = minWageOf(year, rates);
    if (min > now.wage) now = { from: `${year}-01-01`, wage: min, raised: true };
  }
  return now;
}
export const wageOn = (wages, date, rates) => wagePeriod(wages, date, rates).wage;

// 같은 시급끼리 분을 모아 금액과 계산식을 만든다. 1원 미만은 올린다.
function wageLine(label, parts, rateNum = 1, rateDen = 1) {
  const byWage = new Map();
  for (const { wage, minutes } of parts) if (minutes > 0) byWage.set(wage, (byWage.get(wage) || 0) + minutes);
  let amount = 0, minutes = 0;
  const how = [];
  for (const [wage, min] of byWage) {
    amount += Math.ceil((min * wage * rateNum) / (60 * rateDen));
    minutes += min;
    how.push(`${formatWon(wage)} × ${formatMinutes(min)}${rateDen === 1 ? '' : ` × ${rateNum / rateDen}`}`);
  }
  return { label, amount, minutes, how: how.join(' + ') };
}

// 하루 8시간·한 주 기준을 넘은 분을 날짜별로 나눈다
function overtimeByDate(weekShifts, weekLimit) {
  const byDate = new Map();
  for (const s of weekShifts) byDate.set(s.date, (byDate.get(s.date) || 0) + shiftNet(s));
  const result = new Map();
  let regular = 0;
  for (const date of [...byDate.keys()].sort()) {
    const day = byDate.get(date);
    const dayRegular = Math.min(day, FULL_DAY);
    const allowed = Math.min(dayRegular, Math.max(0, weekLimit - regular));
    regular += allowed;
    result.set(date, day - allowed);
  }
  return result;
}

function groupByWeek(shifts) {
  const weeks = new Map();
  for (const s of shifts) {
    const start = weekStartOf(s.date);
    if (!weeks.has(start)) weeks.set(start, []);
    weeks.get(start).push(s);
  }
  return new Map([...weeks].sort(([a], [b]) => (a < b ? -1 : 1)));
}

// 주휴수당은 사장이 고른 주에만, 그 주 일요일이 속한 달에 준다
function listHolidayWeeks(wage, member, weeks, chosen, month) {
  const list = [];
  for (const [start, shifts] of weeks) {
    const sunday = addDays(start, 6);
    if (sunday.slice(0, 7) !== month) continue;
    const worked = shifts.reduce((sum, s) => sum + shiftNet(s), 0);
    const basis = member.weeklyMin > 0 ? member.weeklyMin : worked;
    const eligible = worked > 0 && basis >= HOLIDAY_MIN_WEEK;
    const paid = eligible && chosen.has(start);
    const minutes = paid ? Math.round(Math.min(basis, FULL_WEEK) / 5) : 0;
    list.push({ start, end: sunday, worked, basis, eligible, paid, minutes, wage: wage(sunday) });
  }
  return list;
}

export function computePay({ member, shifts, holidayWeeks = [], adjustments = [], settings, month }) {
  const range = monthRange(month);
  const mine = shifts.filter((s) => s.memberId === member.id && s.date >= range.from && s.date <= range.to);
  const inMonth = mine.filter((s) => s.date.startsWith(month));
  const wage = (date) => wageOn(member.wages, date, settings.rates);
  const weeks = groupByWeek(mine);

  const base = wageLine('기본급', inMonth.map((s) => ({ wage: wage(s.date), minutes: shiftNet(s) })));
  const chosen = new Set(holidayWeeks.filter((w) => w.memberId === member.id).map((w) => w.weekStart));
  const holidays = listHolidayWeeks(wage, member, weeks, chosen, month);
  const earnings = [base, wageLine('주휴수당', holidays)];

  let overtimeMin = 0, nightMin = 0;
  const overtimeParts = [];
  const weekLimit = member.weeklyMin > 0 ? Math.min(member.weeklyMin, FULL_WEEK) : FULL_WEEK;
  for (const weekShifts of weeks.values())
    for (const [date, minutes] of overtimeByDate(weekShifts, weekLimit))
      if (date.startsWith(month)) { overtimeMin += minutes; overtimeParts.push({ wage: wage(date), minutes }); }
  const nightParts = inMonth.map((s) => ({ wage: wage(s.date), minutes: shiftNight(s) }));
  nightMin = nightParts.reduce((sum, p) => sum + p.minutes, 0);
  if (settings.fiveOrMore) earnings.push(wageLine('연장 가산수당', overtimeParts, 1, 2), wageLine('야간 가산수당', nightParts, 1, 2));

  const extras = adjustments.filter((a) => a.memberId === member.id && a.month === month);
  for (const a of extras) if (a.amount > 0) earnings.push({ label: a.label, amount: a.amount, minutes: 0, how: '추가 지급' });

  const shown = earnings.filter((e, i) => i === 0 || e.amount > 0);
  const gross = shown.reduce((sum, e) => sum + e.amount, 0);
  const deductions = deductionsFor(member.deduction, gross, month, settings.rates);
  for (const a of extras) if (a.amount < 0) deductions.push({ label: a.label, amount: -a.amount, how: '추가 공제' });
  const deducted = deductions.reduce((sum, d) => sum + d.amount, 0);

  return {
    month, earnings: shown, deductions, gross, deducted, net: gross - deducted,
    workDays: new Set(inMonth.map((s) => s.date)).size,
    workMin: base.minutes, overtimeMin, nightMin, holidays,
    pending: inMonth.filter((s) => s.change).length,
  };
}
