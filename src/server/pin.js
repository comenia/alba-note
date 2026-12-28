// 포스에서 본인을 확인하는 PIN 4자리. 처음 쓸 때 본인이 정하고, 5번 틀리면 10분 동안 막는다.
import { need } from './validate.js';
import { findWorker } from './members.js';

const MAX_TRIES = 5, REST = 10 * 60000;
const hashPin = (ctx, id, pin) => ctx.hash(`${id}:${pin}`);
export const isDigits = (value, count) => new RegExp(`^\\d{${count}}$`).test(String(value ?? ''));
export function savePin(ctx, id, pin) {
  ctx.store.update('members', id, { pinHash: hashPin(ctx, id, pin), pinTries: 0, pinLockedUntil: '' });
}

// 틀리면 멈춘다. help는 막혔을 때 다른 방법을 알려 주는 문장이다.
export function verifyPin(ctx, member, pin, help) {
  const resting = member.pinLockedUntil && Date.parse(member.pinLockedUntil) > ctx.now();
  need(!resting, `여러 번 틀렸습니다. 10분 뒤 다시 하거나 ${help}`);
  const right = member.pinHash === hashPin(ctx, member.id, pin), tries = right ? 0 : member.pinTries + 1, lock = tries >= MAX_TRIES;
  if (!right || member.pinTries) ctx.store.update('members', member.id, { pinTries: lock ? 0 : tries, pinLockedUntil: lock ? new Date(ctx.now() + REST).toISOString() : '' });
  need(right, lock ? '5번 틀려 10분 동안 쓸 수 없습니다.' : `번호가 맞지 않습니다. ${MAX_TRIES - tries}번 더 틀리면 10분 동안 막힙니다.`);
}

// 알바생 PIN이 맞으면 그 사람을 돌려준다. 정한 PIN이 없으면 지금 것으로 정한다.
export function checkPin(ctx, p) {
  const worker = findWorker(ctx, p.id);
  need(isDigits(p.pin, 4), 'PIN은 숫자 4자리입니다.');
  need(worker.status !== 'left', '퇴사한 알바생입니다.');
  if (worker.pinHash) verifyPin(ctx, worker, p.pin, '사장님께 PIN을 지워 달라고 하세요.');
  else { need(p.first, 'PIN이 지워졌습니다. 새 PIN을 정해 주세요.'); savePin(ctx, worker.id, p.pin); }
  return worker;
}

export function changePin(ctx, p) {
  need(isDigits(p.next, 4), 'PIN은 숫자 4자리입니다.');
  savePin(ctx, checkPin(ctx, p).id, p.next);
}

// 사장님이 지우면 다음에 포스에서 새로 정한다
export function clearPin(ctx, me, p) {
  ctx.store.update('members', findWorker(ctx, p.id).id, { pinHash: '', pinTries: 0, pinLockedUntil: '' });
}

// 화면으로 보낼 때 PIN 정보는 있는지 없는지만 알려 준다
export function hidePin({ pinHash, pinTries, pinLockedUntil, ...member }) {
  return { ...member, hasPin: Boolean(pinHash) };
}
