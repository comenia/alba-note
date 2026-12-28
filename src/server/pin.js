// 포스에서 본인을 확인하는 PIN 4자리. 처음 쓸 때 본인이 정하고, 5번 틀리면 10분 동안 막는다.
import { need } from './validate.js';
import { findWorker } from './members.js';

const MAX_TRIES = 5, REST = 10 * 60000;
const hashPin = (ctx, id, pin) => ctx.hash(`${id}:${pin}`);
function cleanPin(value) {
  need(/^\d{4}$/.test(String(value ?? '')), 'PIN은 숫자 4자리입니다.');
  return String(value);
}

// 맞으면 알바생을 돌려준다
export function checkPin(ctx, p) {
  const worker = findWorker(ctx, p.id), pin = cleanPin(p.pin);
  need(worker.status !== 'left', '퇴사한 알바생입니다.');
  if (!worker.pinHash) {
    need(p.first, 'PIN이 지워졌습니다. 새 PIN을 정해 주세요.');
    ctx.store.update('members', worker.id, { pinHash: hashPin(ctx, worker.id, pin), pinTries: 0, pinLockedUntil: '' });
    return worker;
  }
  const resting = worker.pinLockedUntil && Date.parse(worker.pinLockedUntil) > ctx.now();
  need(!resting, 'PIN을 여러 번 틀렸습니다. 10분 뒤 다시 하거나 사장님께 PIN을 지워 달라고 하세요.');
  const right = worker.pinHash === hashPin(ctx, worker.id, pin), tries = right ? 0 : worker.pinTries + 1, lock = tries >= MAX_TRIES;
  if (!right || worker.pinTries) ctx.store.update('members', worker.id, { pinTries: lock ? 0 : tries, pinLockedUntil: lock ? new Date(ctx.now() + REST).toISOString() : '' });
  need(right, lock ? 'PIN을 5번 틀려 10분 동안 쓸 수 없습니다.' : `PIN이 맞지 않습니다. ${MAX_TRIES - tries}번 더 틀리면 10분 동안 막힙니다.`);
  return worker;
}

export function changePin(ctx, p) {
  const next = cleanPin(p.next), worker = checkPin(ctx, p);
  ctx.store.update('members', worker.id, { pinHash: hashPin(ctx, worker.id, next) });
}

// 사장님이 지우면 다음에 포스에서 새로 정한다
export function clearPin(ctx, me, p) {
  ctx.store.update('members', findWorker(ctx, p.id).id, { pinHash: '', pinTries: 0, pinLockedUntil: '' });
}

// 화면으로 보낼 때 PIN 정보는 있는지 없는지만 알려 준다
export function hidePin({ pinHash, pinTries, pinLockedUntil, ...member }) {
  return { ...member, hasPin: Boolean(pinHash) };
}
