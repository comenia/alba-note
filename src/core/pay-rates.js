// 해마다 바뀌는 최저임금과 근로자 부담 보험 요율. 새해에는 정부 고시를 확인해 여기에 한 줄 추가한다.
// 빌드하면 docs/rates.json으로도 나가고, 구글 서버가 매달 그 파일을 읽어 가므로 서버 코드를 바꾸지 않아도 된다.
// 2027 최저임금 10,700원은 2026-08-05 확정 고시.
// 2027 고용보험은 1.0% 인상안이 아직 공포 전이라 0.9%로 둔다(2026-12-27 확인).
export const RATES_BY_YEAR = {
  2026: { minWage: 10320, pension: 4.75, health: 3.595, care: 13.14, employment: 0.9 },
  2027: { minWage: 10700, pension: 5.0, health: 3.595, care: 13.9, employment: 0.9 },
};

// 국민연금 기준소득월액 하한·상한 (적용 시작 월 순서)
export const PENSION_LIMITS = [
  { from: '2025-07', min: 400000, max: 6370000 },
  { from: '2026-07', min: 410000, max: 6590000 },
];

// 서버가 받아 온 요율을 더한다. 모양이 이상하거나 최저임금이 전해보다 낮거나 30% 넘게 오른 해부터는 쓰지 않는다.
export function addOfficialRates({ years = {}, pensionLimits = [] } = {}) {
  for (const year of Object.keys(years).map(Number).sort((a, b) => a - b)) {
    const next = years[year], before = RATES_BY_YEAR[year - 1];
    if (!before) continue;
    const percentsOk = ['pension', 'health', 'care', 'employment'].every((k) => typeof next[k] === 'number' && next[k] >= 0 && next[k] < 30);
    if (!percentsOk || !Number.isInteger(next.minWage) || next.minWage < before.minWage || next.minWage > before.minWage * 1.3) return;
    RATES_BY_YEAR[year] = next;
  }
  for (const l of pensionLimits) if (/^\d{4}-\d{2}$/.test(l.from) && l.min > 0 && l.max > l.min && !PENSION_LIMITS.some((p) => p.from >= l.from)) PENSION_LIMITS.push(l);
}

// 그해 최저임금. 고시를 확인하지 못했고 사장님도 적지 않은 해는 0
export function minWageOf(year, overrides = {}) {
  return Math.max(RATES_BY_YEAR[year]?.minWage || 0, overrides?.[year]?.minWage || 0);
}

export function ratesFor(year, overrides = {}) {
  const years = Object.keys(RATES_BY_YEAR).map(Number);
  const nearest = Math.max(Math.min(...years), Math.min(Number(year), Math.max(...years)));
  return { ...RATES_BY_YEAR[nearest], ...(overrides[year] || {}) };
}

export function pensionBase(pay, month) {
  const limit = PENSION_LIMITS.filter((l) => l.from <= month).pop() || PENSION_LIMITS[0];
  return Math.min(limit.max, Math.max(limit.min, Math.floor(pay / 1000) * 1000));
}
