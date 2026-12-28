// 포스의 "점주 전용": 비밀번호를 넣으면 1시간짜리 열쇠를 주고, 근무와 정산만 할 수 있게 한다.
// 포스는 알바생도 쓰는 기기라 연락처와 계좌는 보내지 않고, 알바생 정보와 설정은 폰에서만 바꾼다.
import { need } from './validate.js';
import { isDigits, savePin, verifyPin } from './pin.js';

const KIND = 'pos-owner', LIFE = 3600000;
const ALLOWED = ['loadMonth', 'addShift', 'requestEdit', 'requestDelete', 'answerChange', 'cancelChange', 'removePunch', 'setHolidayWeek', 'addAdjustment', 'removeAdjustment', 'sendPayslips', 'lockOwner'];
const ownerOf = (ctx) => ctx.store.all('members').find((m) => m.role === 'owner' && m.status === 'active');

export const isOwnerPos = (device) => device.kind === KIND;
export const isExpired = (ctx, device) => isOwnerPos(device) && Date.parse(device.createdAt) + LIFE < ctx.now();
export const canUse = (me, action) => !me.viaPos || ALLOWED.includes(action);
export const hasOwnerPin = (ctx) => Boolean(ownerOf(ctx)?.pinHash);

// 사장님 폰에서만 정한다
export function setOwnerPin(ctx, me, p) {
  need(isDigits(p.pin, 6), '점주 비밀번호는 숫자 6자리입니다.');
  closeOwnerPos(ctx);
  savePin(ctx, me.id, p.pin);
}

export function openOwner(ctx, p) {
  const owner = ownerOf(ctx);
  need(owner?.pinHash, '사장님 폰의 설정에서 점주 비밀번호를 먼저 정해 주세요.');
  need(isDigits(p.pin, 6), '점주 비밀번호는 숫자 6자리입니다.');
  verifyPin(ctx, owner, p.pin, '사장님 폰에서 비밀번호를 새로 정하세요.');
  closeOwnerPos(ctx);
  const token = ctx.newId() + ctx.newId();
  ctx.store.insert('devices', { id: ctx.newId(), memberId: owner.id, kind: KIND, label: '포스 점주 화면', tokenHash: ctx.hash(token), createdAt: new Date(ctx.now()).toISOString() });
  return { token };
}

// 매장의 점주 화면을 모두 잠근다
export function closeOwnerPos(ctx) {
  for (const d of ctx.store.all('devices')) if (isOwnerPos(d)) ctx.store.remove('devices', d.id);
}
export function lockOwner(ctx, me) {
  if (me.viaPos) ctx.store.remove('devices', me.deviceId);
}

export const hidePrivate = ({ phone, birth, bank, ...member }) => member;
