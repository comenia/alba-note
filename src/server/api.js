// 요청을 알맞은 기능으로 보낸다. 누가 쓸 수 있는지도 여기서 정한다.
import { UserError, need } from './validate.js';
import { joinWithInvite, inviteInfo, requestDeviceCode, connectDevice, disconnectDevice, memberByToken, makeMoveCode, redeemMoveCode } from './devices.js';
import { inviteMember, addPosWorker, reinviteMember, saveMember, leaveMember, saveProfile } from './members.js';
import { addShift, editShift, deleteShift, answerChange, cancelChange } from './shifts.js';
import { setHolidayWeek, addAdjustment, removeAdjustment, sendPayslips } from './settlement.js';
import { signUpStore } from './stores.js';
import { scopeStore } from './store-scope.js';
import { saveSettings } from './settings.js';
import { isMonth } from '../core/time.js';
import { loadMonth } from './load.js';
import { removePunch } from './punches.js';
import { clearPin } from './pin.js';
import { connectPos, makePosCode, posByToken } from './pos-devices.js';
import { connectPosByEmail } from './pos-setup.js';
import { canUse, lockOwner, setOwnerPin } from './owner-pos.js';
import { loadPos, POS_ACTIONS } from './pos.js';

const PUBLIC_ACTIONS = { signUpStore, joinWithInvite, inviteInfo, requestDeviceCode, connectDevice, redeemMoveCode, connectPos, connectPosByEmail };
// requestEdit·requestDelete는 승인을 받던 때의 이름이다. 새로 열지 않은 폰도 그대로 쓰도록 이름을 두었다.
const MEMBER_ACTIONS = { loadMonth, addShift, requestEdit: editShift, requestDelete: deleteShift, answerChange, cancelChange, removePunch, saveProfile, disconnectDevice, makeMoveCode };
const OWNER_ACTIONS = { inviteMember, addPosWorker, reinviteMember, saveMember, leaveMember, clearPin, setOwnerPin, lockOwner, makePosCode, setHolidayWeek, addAdjustment, removeAdjustment, sendPayslips, saveSettings };

const pick = (actions, name) => (Object.prototype.hasOwnProperty.call(actions, name) ? actions[name] : null);

// 포스에서 온 요청. 언제나 새 출퇴근 현황을 함께 보낸다.
function runPos(ctx, run, token, payload) {
  const pos = posByToken(ctx, token);
  if (!pos) return { ok: false, signedOut: true, error: '포스 연결이 끊겼습니다. 다시 연결해 주세요.' };
  const own = { ...ctx, storeId: pos.storeId, posId: pos.id, store: scopeStore(ctx.store, pos.storeId) };
  const data = run(own, payload) ?? null;
  return { ok: true, data, fresh: loadPos(own) };
}

export function handleRequest(ctx, request) {
  try {
    const { action, token, payload = {} } = request || {};
    const open = pick(PUBLIC_ACTIONS, action);
    if (open) return { ok: true, data: open(ctx, payload) ?? null };
    const forPos = pick(POS_ACTIONS, action);
    if (forPos) return runPos(ctx, forPos, token, payload);
    const me = memberByToken(ctx, token);
    if (!me) return { ok: false, signedOut: true, error: '이 화면의 연결이 끊겼습니다. 초대 코드를 다시 넣거나 "폰을 바꿨어요"로 연결해 주세요.' };
    const run = pick(MEMBER_ACTIONS, action) || (me.role === 'owner' ? pick(OWNER_ACTIONS, action) : null);
    need(run && canUse(me, action), '사용할 수 없는 기능입니다.');
    const own = { ...ctx, storeId: me.storeId, store: scopeStore(ctx.store, me.storeId) };
    const data = run(own, me, payload) ?? null;
    // 저장한 뒤의 새 자료를 같은 답에 실어 다시 묻지 않게 한다
    const after = isMonth(String(request.month)) && memberByToken(ctx, token);
    return { ok: true, data, ...(after ? { fresh: loadMonth(own, after, { month: request.month }) } : {}) };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    ctx.log(error);
    return { ok: false, error: '처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' };
  }
}
