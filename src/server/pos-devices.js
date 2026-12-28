// 포스 연결: 사장님 화면에 뜬 번호를 포스에 한 번 넣는다. 알바생 계정과는 이어지지 않는다.
import { need } from './validate.js';
import { findCode, issueCode } from './devices.js';

const isOn = (ctx, storeId) => Boolean(ctx.store.all('stores').find((s) => s.id === storeId)?.posOn);
const OFF = '매장 설정에서 포스 출퇴근이 꺼져 있습니다.';

export function makePosCode(ctx, me) {
  need(isOn(ctx, ctx.storeId), OFF);
  return { code: issueCode(ctx, me, 'pos') };
}

export function connectPos(ctx, p) {
  const { id, storeId } = findCode(ctx, p.code, ['pos']);
  need(isOn(ctx, storeId), OFF);
  ctx.store.remove('codes', id);
  return addPosDevice(ctx, storeId);
}

export function addPosDevice(ctx, storeId) {
  const token = ctx.newId() + ctx.newId();
  ctx.store.insert('devices', { id: ctx.newId(), storeId, memberId: '', kind: 'pos', label: '포스', tokenHash: ctx.hash(token), createdAt: new Date(ctx.now()).toISOString() });
  return { token };
}

// 연결이 끊겼으면 null
export function storeByPosToken(ctx, token) {
  const tokenHash = token && ctx.hash(String(token));
  const device = token && ctx.store.all('devices').find((d) => d.kind === 'pos' && d.tokenHash === tokenHash);
  if (!device) return null;
  need(isOn(ctx, device.storeId), OFF);
  return device.storeId;
}
