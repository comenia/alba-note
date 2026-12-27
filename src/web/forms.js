// 입력 창을 보냈을 때 하는 일
import { readTime } from '../core/time.js';
import { app } from './state.js';
import { call, run } from './client.js';
import { render } from './render.js';
import { closeSheet } from './ui.js';
import { deviceLabel } from './links.js';
import { openPayDetail } from './views/settlement.js';
import { openInviteResult } from './views/people.js';

const signIn = ({ token }) => { app.saveSession({ token }); app.tab = 'calendar'; };
const label = () => deviceLabel(navigator.userAgent);
const termsOf = (v) => ({ wage: Number(v.wage), wageFrom: v.wageFrom, weeklyMin: Math.round(Number(v.weeklyHours || 0) * 60), deduction: v.deduction });

export const FORMS = {
  findInvite: (v) => run(async () => {
    app.invite = { ...(await call('inviteInfo', { code: v.code })), code: v.code };
    app.welcome = 'join'; render();
  }),
  join: (v) => run(async () => signIn(await call('joinWithInvite', { ...v, code: app.invite.code, label: label() })), '등록했습니다. 다음부터 바로 열립니다.'),
  askNumber: (v) => run(async () => {
    await call('requestDeviceCode', { email: v.email });
    app.connectEmail = v.email; app.welcome = 'number'; render();
  }, '등록된 이메일이면 번호가 갑니다.'),
  connect: (v) => run(async () => {
    const reply = await call('connectDevice', { email: app.connectEmail, code: v.code, label: label() });
    if (reply.failed) throw new Error(reply.failed);
    signIn(reply);
  }, '이 폰을 연결했습니다.'),
  signUp: (v) => run(async () => {
    await call('signUpStore', v);
    app.connectEmail = v.email; app.welcome = 'number'; render();
  }, '메일로 확인 번호를 보냈습니다.'),
  shift: async (v, form) => {
    const id = form.dataset.id, payload = { ...v, start: readTime(v.start), end: readTime(v.end), breakMin: Number(v.breakMin || 0), id };
    const done = await run(async () => {
      await call(id ? 'requestEdit' : 'addShift', payload);
      if (!id && v.date.startsWith(app.month)) app.day = v.date;
    }, id ? '상대에게 승인을 요청했습니다.' : '저장했습니다.');
    if (done) closeSheet();
  },
  adjustment: async (v, form) => {
    if (await run(() => call('addAdjustment', { label: v.label, amount: Number(v.amount), minus: Boolean(v.minus), month: app.month, memberId: form.dataset.id }))) openPayDetail(form.dataset.id);
  },
  invite: async (v) => {
    const invite = await run(() => call('inviteMember', { name: v.name, email: v.email, ...termsOf(v) }));
    if (invite) openInviteResult(invite);
  },
  member: async (v, form) => { if (await run(() => call('saveMember', { ...v, ...termsOf(v), id: form.dataset.id }), '저장했습니다.')) closeSheet(); },
  profile: (v) => run(() => call('saveProfile', v), '저장했습니다.'),
  ownerProfile: (v) => run(() => call('saveProfile', { ...app.data.me, ...v }), '저장했습니다.'),
  settings: (v, form) => run(() => call('saveSettings', { storeName: v.storeName, payday: Number(v.payday), fiveOrMore: v.fiveOrMore === 'on',
    rates: { year: Number(form.dataset.year), minWage: v.minWage, pension: v.pension, health: v.health, care: v.care, employment: v.employment } }), '저장했습니다.'),
};
