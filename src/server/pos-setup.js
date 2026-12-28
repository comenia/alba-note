// 폰 없이 포스만으로 시작하기: 사장님 이메일로 받은 번호로 포스를 연결하고 점주 비밀번호를 정한다
import { cleanEmail, need } from './validate.js';
import { sendDeviceCodes, takeDeviceCode } from './devices.js';
import { addPosDevice } from './pos-devices.js';
import { startOwnerPos, storeOwner } from './owner-pos.js';
import { isDigits, savePin } from './pin.js';

const WRONG = '번호가 맞지 않거나 시간이 지났습니다. 메일을 다시 확인해 주세요.';
const needOwnerPin = (pin) => need(isDigits(pin, 6), '점주 비밀번호는 숫자 6자리입니다.');

// 가입 확인 번호나 연결 번호가 맞으면 이 포스를 매장에 연결하고 포스 출퇴근을 켠다
export function connectPosByEmail(ctx, p) {
  const email = cleanEmail(p.email);
  needOwnerPin(p.pin);
  const owners = ctx.store.all('members').filter((m) => m.role === 'owner' && m.email === email && m.status !== 'left');
  const owner = takeDeviceCode(ctx, owners, p.code);
  need(owner, WRONG);
  ctx.store.update('members', owner.id, { status: 'active' });
  ctx.store.update('stores', owner.storeId, { posOn: true });
  savePin(ctx, owner.id, p.pin);
  return addPosDevice(ctx, owner.storeId);
}

// 비밀번호가 없거나 잊었을 때: 이 매장 사장님 이메일로만 번호를 보낸다
export function askOwnerCode(ctx) {
  const { email } = storeOwner(ctx);
  sendDeviceCodes(ctx, email, '포스에서 점주 비밀번호를 새로 정하려고 합니다. 번호를 넣으면 정할 수 있습니다.');
  return { sentTo: email.replace(/^([^@]{1,2})[^@]*/, '$1***') };
}

// 번호가 맞으면 비밀번호를 정하고 점주 화면을 바로 연다
export function resetOwnerPin(ctx, p) {
  needOwnerPin(p.pin);
  const owner = takeDeviceCode(ctx, [storeOwner(ctx)], p.code);
  need(owner, WRONG);
  savePin(ctx, owner.id, p.pin);
  return startOwnerPos(ctx, storeOwner(ctx)); // 새 비밀번호로 서명한다
}
