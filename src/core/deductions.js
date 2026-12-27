// 공제 방식별 공제 항목 계산 (원 단위, 10원 미만 버림)
import { ratesFor, pensionBase } from './pay-rates.js';

export const DEDUCTION_TYPES = {
  none: '공제 없음',
  biz33: '3.3% 공제',
  employment: '고용보험만',
  insured: '4대보험',
};

// 요율을 정수로 바꿔 곱해 소수 오차를 막는다
function percentOf(amount, percent) {
  return Math.floor((amount * Math.round(percent * 10000)) / 1000000 / 10) * 10;
}

export function deductionsFor(type, pay, month, overrides) {
  if (pay <= 0) return [];
  const rate = ratesFor(month.slice(0, 4), overrides);
  const line = (label, amount, how) => ({ label, amount, how });

  if (type === 'biz33') {
    const income = percentOf(pay, 3);
    return [line('소득세', income, '지급액의 3%'), line('지방소득세', percentOf(income, 10), '소득세의 10%')];
  }
  const employment = line('고용보험', percentOf(pay, rate.employment), `지급액의 ${rate.employment}%`);
  if (type === 'employment') return [employment];
  if (type === 'insured') {
    const health = percentOf(pay, rate.health);
    return [
      line('국민연금', percentOf(pensionBase(pay, month), rate.pension), `기준소득월액의 ${rate.pension}%`),
      line('건강보험', health, `지급액의 ${rate.health}%`),
      line('장기요양보험', percentOf(health, rate.care), `건강보험료의 ${rate.care}%`),
      employment,
    ];
  }
  return [];
}
