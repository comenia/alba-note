// 포스의 "점주 전용": 비밀번호를 넣으면 1시간짜리 열쇠를 준다.
// 포스는 알바생도 쓰는 기기라, 사장님 계정을 다른 폰으로 옮기거나 이메일을 바꾸는 일은 할 수 없다.
import { need } from './validate.js';
import { isDigits, savePin, verifyPin } from './pin.js';

const KIND = 'pos-owner', LIFE = 3600000;
const PHONE_ONLY = ['makeMoveCode', 'saveProfile'];

export const storeOwner = (ctx) => ctx.store.all('members').find((m) => m.role === 'owner' && m.status === 'active');
export const isOwnerPos = (device) => device.kind === KIND;
export const isExpired = (ctx, device) => isOwnerPos(device) && Date.parse(device.createdAt) + LIFE < ctx.now();
export const canUse = (me, action) => !me.viaPos || !PHONE_ONLY.includes(action);
export const hasOwnerPin = (ctx) => Boolean(storeOwner(ctx)?.pinHash);

// 폰에서는 바로 정하고, 포스에서는 지금 비밀번호를 먼저 확인한다
export function setOwnerPin(ctx, me, p) {
  need(isDigits(p.pin, 6), '점주 비밀번호는 숫자 6자리입니다.');
  if (me.viaPos) verifyPin(ctx, me, p.old, '점주 전용에서 "비밀번호를 잊었어요"를 누르세요.');
  closeOwnerPos(ctx, me.deviceId);
  savePin(ctx, me.id, p.pin);
}

export function openOwner(ctx, p) {
  const owner = storeOwner(ctx);
  need(owner?.pinHash, '점주 비밀번호를 먼저 정해 주세요.');
  need(isDigits(p.pin, 6), '점주 비밀번호는 숫자 6자리입니다.');
  verifyPin(ctx, owner, p.pin, '"비밀번호를 잊었어요"를 누르세요.');
  return startOwnerPos(ctx, owner);
}

export function startOwnerPos(ctx, owner) {
  closeOwnerPos(ctx);
  const token = ctx.newId() + ctx.newId();
  ctx.store.insert('devices', { id: ctx.newId(), memberId: owner.id, kind: KIND, label: '포스 점주 화면', tokenHash: ctx.hash(token), createdAt: new Date(ctx.now()).toISOString() });
  return { token };
}

// 매장의 점주 화면을 모두 잠근다. exceptId는 지금 쓰고 있는 화면이다.
export function closeOwnerPos(ctx, exceptId) {
  for (const d of ctx.store.all('devices')) if (isOwnerPos(d) && d.id !== exceptId) ctx.store.remove('devices', d.id);
}
export function lockOwner(ctx, me) {
  if (me.viaPos) ctx.store.remove('devices', me.deviceId);
}
