// 포스의 "점주 전용": 비밀번호를 넣으면 1시간짜리 열쇠를 준다.
// 포스는 알바생도 쓰는 기기라, 사장님 계정을 다른 폰으로 옮기거나 이메일을 바꾸는 일은 할 수 없다.
import { need } from './validate.js';
import { isDigits, savePin, verifyPin } from './pin.js';

const KIND = 'pos-owner', LIFE = 3600000;
const PHONE_ONLY = ['makeMoveCode', 'saveProfile'];

export const storeOwner = (ctx) => ctx.store.all('members').find((m) => m.role === 'owner' && m.status === 'active');
// 전에 시트에 적던 점주 화면 열쇠. 이제 쓰지 않는다.
export const isOwnerPos = (device) => device.kind === KIND;
export const canUse = (me, action) => !me.viaPos || !PHONE_ONLY.includes(action);
export const hasOwnerPin = (ctx) => Boolean(storeOwner(ctx)?.pinHash);

// 시트에 적지 않고 서버만 아는 값으로 서명한다. 시트에 적으면 여는 데 2초쯤 더 걸린다.
// 비밀번호를 바꾸거나 포스를 끊으면 서명이나 포스가 맞지 않아 저절로 못 쓰게 된다.
const signOwnerPos = (ctx, owner, posId, until) => ctx.hash([ctx.secret(), KIND, owner.id, posId, until, owner.pinHash].join(':'));
export function startOwnerPos(ctx, owner) {
  const until = ctx.now() + LIFE;
  return { token: [KIND, owner.id, ctx.posId, until, signOwnerPos(ctx, owner, ctx.posId, until)].join('.') };
}
export const isOwnerPosToken = (token) => String(token).startsWith(`${KIND}.`);
export function ownerByPosToken(ctx, token) {
  const [, id, posId, until, sign] = String(token).split('.');
  const owner = ctx.store.all('members').find((m) => m.id === id && m.role === 'owner' && m.status === 'active');
  if (!owner?.pinHash || !(Number(until) > ctx.now()) || sign !== signOwnerPos(ctx, owner, posId, until)) return null;
  const pos = ctx.store.all('devices').some((d) => d.id === posId && d.kind === 'pos' && d.storeId === owner.storeId);
  const isOn = ctx.store.all('stores').some((s) => s.id === owner.storeId && s.posOn);
  return pos && isOn ? { ...owner, deviceId: posId, viaPos: true } : null;
}

// 폰에서는 바로 정하고, 포스에서는 지금 비밀번호를 먼저 확인한다. 열려 있던 점주 화면은 모두 잠긴다.
export function setOwnerPin(ctx, me, p) {
  need(isDigits(p.pin, 6), '점주 비밀번호는 숫자 6자리입니다.');
  if (me.viaPos) verifyPin(ctx, me, p.old, '점주 전용에서 "비밀번호를 잊었어요"를 누르세요.');
  savePin(ctx, me.id, p.pin);
}

export function openOwner(ctx, p) {
  const owner = storeOwner(ctx);
  need(owner?.pinHash, '점주 비밀번호를 먼저 정해 주세요.');
  need(isDigits(p.pin, 6), '점주 비밀번호는 숫자 6자리입니다.');
  verifyPin(ctx, owner, p.pin, '"비밀번호를 잊었어요"를 누르세요.');
  return startOwnerPos(ctx, owner);
}
// 예전 화면이 잠글 때 부른다. 열쇠를 시트에 두지 않으므로 할 일이 없다.
export const lockOwner = () => {};
