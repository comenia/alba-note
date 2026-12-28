// 입력 창을 보냈을 때 하는 일
import { readTime } from '../core/time.js';
import { app, isOnPos, todayText } from './state.js';
import { call, refresh, run, save } from './client.js';
import { render } from './render.js';
import { closeSheet, saveBehind, toast } from './ui.js';
import { cleanCode, deviceLabel } from './links.js';
import { addShiftNow, editNow, isAsked, isDirect } from './optimistic.js';
import { openShiftForm } from './views/shift-form.js';
import { punchById } from './views/punches.js';
import { openPayDetail } from './views/settlement.js';
import { openInviteResult } from './views/people.js';

const signIn = ({ token }) => { app.saveSession({ token }); app.tab = 'calendar'; app.tabsBefore = []; return refresh(); };
const label = () => deviceLabel(navigator.userAgent);
const termsOf = (v) => ({ wage: Number(v.wage), wageFrom: v.wageFrom, weeklyMin: Math.round(Number(v.weeklyHours || 0) * 60), deduction: v.deduction, hiredOn: v.hiredOn });

export const FORMS = {
  findInvite: (v) => run(async () => {
    v.code = cleanCode(v.code);
    const { used, storeName, name, email, hasProfile } = await save('inviteInfo', { code: v.code });
    if (used) {
      app.welcome = 'phone'; app.registerHere = true; render();
      throw new Error('이미 등록에 쓴 초대입니다. 본인이면 아래에서 이메일로 번호를 받아 연결해 주세요.');
    }
    app.invite = { storeName, name, email, hasProfile, code: v.code };
    app.welcome = 'join'; render();
  }),
  join: (v) => run(async () => signIn(await save('joinWithInvite', { ...v, code: app.invite.code, label: label() })), '등록했습니다. 다음부터 바로 열립니다.'),
  askNumber: (v) => run(async () => {
    await save('requestDeviceCode', { email: v.email });
    app.connectEmail = v.email; app.welcome = 'number'; render();
  }, '등록된 이메일이면 번호가 갑니다.'),
  connect: (v) => run(async () => {
    const reply = await save('connectDevice', { email: app.connectEmail, code: cleanCode(v.code), label: label() });
    if (reply.failed) throw new Error(reply.failed);
    signIn(reply);
  }, '이 폰을 연결했습니다.'),
  signUp: (v) => run(async () => {
    await save('signUpStore', { ...v, code: cleanCode(v.code) });
    app.connectEmail = v.email; app.welcome = 'number'; render();
  }, '메일로 확인 번호를 보냈습니다.'),
  // 창을 바로 닫고 뒤에서 저장한다. 실패하면 적은 내용 그대로 다시 연다.
  shift: async (v, form) => {
    const id = form.dataset.id, punch = punchById(form.dataset.punch), shift = { date: v.date, start: readTime(v.start), end: readTime(v.end), memo: v.memo };
    if (shift.date > todayText()) return toast('오늘까지의 근무만 입력할 수 있습니다.', true);
    const old = id && [...app.data.shifts, ...app.data.requests].find((s) => s.id === id);
    if (old && Object.keys(shift).every((k) => shift[k] === old[k])) return toast('바뀐 내용이 없습니다.', true);
    closeSheet();
    const saved = !id ? await run(() => addShiftNow({ ...shift, memberId: v.memberId || punch?.memberId, punchId: punch?.id }), '저장했습니다.', '저장하는 중입니다.')
      : isDirect() ? await run(() => editNow(id, shift), '수정했습니다.', '저장하는 중입니다.')
        : await run(() => editNow(id, shift), () => isAsked(id) && '상대에게 승인을 요청했습니다.', '요청을 보내는 중입니다.');
    if (!saved && app.data) openShiftForm(old || null, { ...shift, memberId: v.memberId }, punch);
  },
  adjustment: async (v, form) => {
    if (await run(() => save('addAdjustment', { label: v.label, amount: Number(v.amount), minus: Boolean(v.minus), month: app.month, memberId: form.dataset.id }))) openPayDetail(form.dataset.id);
  },
  invite: async (v) => {
    const invite = await run(() => save('inviteMember', { name: v.name, email: v.email, ...termsOf(v) }));
    if (invite) openInviteResult(invite);
  },
  addPosWorker: (v) => saveBehind(() => run(() => save('addPosWorker', { name: v.name, email: v.email, ...termsOf(v) }), '등록했습니다. 포스에 이름이 나옵니다.', '등록하는 중입니다.')),
  ownerPin: async (v) => {
    if (v.pin !== v.again) return toast('두 번 적은 비밀번호가 다릅니다.', true);
    // 포스에서는 바꾸면 화면이 잠기므로 바로 출퇴근 화면으로 나간다
    if (isOnPos()) { if (await run(() => call('setOwnerPin', { pin: v.pin, old: v.old }), '바꿨습니다. 새 비밀번호로 다시 열어 주세요.')) { closeSheet(); setTimeout(() => app.lock(), 1200); } return; }
    if (await run(() => save('setOwnerPin', { pin: v.pin }), '점주 비밀번호를 정했습니다.')) closeSheet();
  },
  member: (v, form) => saveBehind(() => run(() => save('saveMember', { ...v, ...termsOf(v), id: form.dataset.id }), '저장했습니다.', '저장하는 중입니다.')),
  profile: (v) => run(() => save('saveProfile', v), '저장했습니다.'),
  ownerProfile: (v) => run(() => save('saveProfile', { ...app.data.me, ...v }), '저장했습니다.'),
  settings: (v, form) => run(() => save('saveSettings', { storeName: v.storeName, payday: Number(v.payday), fiveOrMore: v.fiveOrMore === 'on', ...(form.elements.posOn ? { posOn: v.posOn === 'on' } : {}),
    rates: { year: Number(form.dataset.year), minWage: v.minWage, pension: v.pension, health: v.health, care: v.care, employment: v.employment } }), '저장했습니다.'),
};
