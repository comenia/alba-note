// 사장님 가입: 운영자가 나눠 준 가입 코드로 매장을 만들고, 이메일 번호로 본인 확인을 한다
import { cleanEmail, cleanName } from './validate.js';
import { findCode, sendDeviceCodes } from './devices.js';

export function signUpStore(ctx, p) {
  findCode(ctx, p.code, ['signup']);
  const storeName = cleanName(p.storeName), name = cleanName(p.name), email = cleanEmail(p.email);
  const createdAt = new Date(ctx.now()).toISOString();
  // 번호를 입력하지 않고 다시 가입하면 먼저 만든 매장을 이어 쓴다
  const waiting = ctx.store.all('members').find((m) => m.role === 'owner' && m.status === 'invited' && m.email === email);
  if (waiting) {
    ctx.store.update('stores', waiting.storeId, { storeName });
    ctx.store.update('members', waiting.id, { name });
  } else {
    const storeId = ctx.newId();
    ctx.store.insert('stores', { id: storeId, storeName, fiveOrMore: false, payday: 1, rates: {}, createdAt });
    ctx.store.insert('members', { id: ctx.newId(), storeId, role: 'owner', name, email, status: 'invited', wages: [], weeklyMin: 0, deduction: 'none', createdAt });
  }
  sendDeviceCodes(ctx, email);
}
