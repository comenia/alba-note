// 매장 설정 읽기와 저장
import { cleanInt, cleanName, need } from './validate.js';

export function readSettings(ctx) {
  const { id, createdAt, ...settings } = ctx.store.all('stores').find((s) => s.id === ctx.storeId);
  return { ...settings, rates: settings.rates || {} };
}

function cleanRates(input) {
  const values = {};
  for (const key of ['minWage', 'pension', 'health', 'care', 'employment']) {
    const n = Number(input[key]);
    need(Number.isFinite(n) && n >= 0 && n < (key === 'minWage' ? 1000000 : 100), '요율 숫자를 확인해 주세요.');
    values[key] = n;
  }
  return { [cleanInt(input.year, 2020, 2100, '연도를 확인해 주세요.')]: values };
}

export function saveSettings(ctx, me, p) {
  ctx.store.update('stores', ctx.storeId, {
    storeName: cleanName(p.storeName),
    fiveOrMore: Boolean(p.fiveOrMore),
    payday: cleanInt(p.payday, 1, 31, '급여일을 골라 주세요.'),
    rates: { ...readSettings(ctx).rates, ...(p.rates ? cleanRates(p.rates) : {}) },
  });
}
