// 해마다 바뀌는 최저임금과 근로자 부담 보험 요율. 새해에는 여기에 한 줄 추가하거나 앱 설정에서 고친다.
// 2027 고용보험은 1.0% 인상안이 아직 공포 전이라 0.9%로 둔다(2026-12-27 확인).
export const RATES_BY_YEAR = {
  2026: { minWage: 10320, pension: 4.75, health: 3.595, care: 13.14, employment: 0.9 },
  2027: { minWage: 10700, pension: 5.0, health: 3.595, care: 13.9, employment: 0.9 },
};

// 국민연금 기준소득월액 하한·상한 (적용 시작 월 순서)
const PENSION_LIMITS = [
  { from: '2025-07', min: 400000, max: 6370000 },
  { from: '2026-07', min: 410000, max: 6590000 },
];

export function ratesFor(year, overrides = {}) {
  const years = Object.keys(RATES_BY_YEAR).map(Number);
  const nearest = Math.max(Math.min(...years), Math.min(Number(year), Math.max(...years)));
  return { ...RATES_BY_YEAR[nearest], ...(overrides[year] || {}) };
}

export function pensionBase(pay, month) {
  const limit = PENSION_LIMITS.filter((l) => l.from <= month).pop() || PENSION_LIMITS[0];
  return Math.min(limit.max, Math.max(limit.min, Math.floor(pay / 1000) * 1000));
}
