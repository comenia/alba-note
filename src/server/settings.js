// 매장 설정 읽기와 저장
import { ratesFor } from '../core/pay-rates.js';
import { closeOwnerPos } from './owner-pos.js';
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
  // 고시된 값과 다른 것만 매장 값으로 남긴다. 그대로 저장하면 나중에 새로 고시된 값이 가려진다.
  const year = cleanInt(input.year, 2020, 2100, '연도를 확인해 주세요.'), official = ratesFor(year);
  return { [year]: Object.fromEntries(Object.entries(values).filter(([key, n]) => n !== official[key])) };
}

export function saveSettings(ctx, me, p) {
  // 포스에서 포스 출퇴근을 끄면 다시 켤 화면이 없으므로 폰에서만 바꾼다
  const posOn = me.viaPos ? undefined : p.posOn;
  if (posOn === false) closeOwnerPos(ctx);
  ctx.store.update('stores', ctx.storeId, {
    storeName: cleanName(p.storeName),
    fiveOrMore: Boolean(p.fiveOrMore),
    ...(posOn === undefined ? {} : { posOn: Boolean(posOn) }),
    payday: cleanInt(p.payday, 1, 31, '급여일을 골라 주세요.'),
    rates: { ...readSettings(ctx).rates, ...(p.rates ? cleanRates(p.rates) : {}) },
  });
}
