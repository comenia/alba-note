import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomInt, createHash } from 'node:crypto';
import { createMemoryStore } from '../src/server/memory-store.js';
import { handleRequest } from '../src/server/api.js';
import { issueCode } from '../src/server/devices.js';

function world() {
  const mails = [], logs = [];
  let time = Date.parse('2026-12-27T03:00:00Z');
  const ctx = { appUrl: 'https://app.test/', store: createMemoryStore(), now: () => time, newId: () => randomBytes(16).toString('hex'), randomInt: (n) => randomInt(n), hash: (t) => createHash('sha256').update(t).digest('hex'), log: (e) => logs.push(e), mail: (m) => { if (m.to.startsWith('fail')) throw new Error('mail'); mails.push(m); } };
  const raw = (action, payload, token) => handleRequest(ctx, { action, payload, token });
  const ok = (action, payload, token) => { const r = raw(action, payload, token); assert.ok(r.ok, `${action}: ${r.error} ${logs.at(-1)?.stack ?? ''}`); return r.data; };
  const fails = (pattern, action, payload, token) => { const r = raw(action, payload, token); assert.equal(r.ok, false); assert.match(r.error, pattern); return r; };
  const signup = issueCode(ctx, { id: 'operator', storeId: '' }, 'signup');
  const numberIn = (mail) => mail.html.match(/>(\d{6})</)[1];
  const open = (email, storeName) => { ok('signUpStore', { code: signup, name: '사장', email, storeName }); return ok('connectDevice', { email, code: numberIn(mails.at(-1)) }).token; };
  const owner = open('boss@naver.com', '매장');
  const terms = { deduction: 'none', wage: 10320, wageFrom: '2026-12-01', weeklyMin: 0 };
  const hire = (name, email, boss = owner) => {
    const { code, link } = ok('inviteMember', { ...terms, name, email }, boss);
    const { token } = ok('joinWithInvite', { code, name, birth: '2004-05-06', phone: '010-1234-5678', bank: '' });
    return { code, link, token, id: ok('loadMonth', { month: '2026-12' }, token).me.id };
  };
  return { ctx, mails, raw, ok, fails, owner, open, signup, hire, terms, wait: (ms) => { time += ms; } };
}
const work = { date: '2026-12-08', start: '09:00', end: '14:07', memo: '' };

test('초대 → 정보 입력 → 폰 자동 로그인', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  assert.equal(a.link, `https://app.test/#c=${a.code}`);
  assert.match(w.mails[1].html, new RegExp(a.code));
  const data = w.ok('loadMonth', { month: '2026-12' }, a.token);
  assert.equal(data.me.birth, '2004-05-06');
  assert.equal(data.me.phone, '010-1234-5678');
  assert.ok(!JSON.stringify(data).includes('tokenHash'));
});
test('초대 코드는 7일', () => {
  const w = world();
  const { code } = w.ok('inviteMember', { ...w.terms, name: '민지', email: 'm@a.com' }, w.owner);
  w.wait(8 * 86400000);
  w.fails(/코드/, 'joinWithInvite', { code, name: '민지' });
});
test('폰 변경: 이메일 번호로 연결하면 이전 폰은 끊긴다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  w.ok('requestDeviceCode', { email: 'MINJI@a.com' });
  const code = w.mails.at(-1).html.match(/>(\d{6})</)[1];
  const wrong = code === '000000' ? '111111' : '000000';
  assert.ok(w.ok('connectDevice', { email: 'minji@a.com', code: wrong }).failed);
  const { token } = w.ok('connectDevice', { email: 'minji@a.com', code });
  assert.ok(w.raw('loadMonth', { month: '2026-12' }, a.token).signedOut);
  w.ok('loadMonth', { month: '2026-12' }, token);
  assert.ok(w.ok('connectDevice', { email: 'minji@a.com', code }).failed);
});
test('번호는 5번 틀리면 막히고, 없는 이메일도 티 내지 않는다', () => {
  const w = world(); w.hire('민지', 'minji@a.com');
  w.ok('requestDeviceCode', { email: 'minji@a.com' });
  const code = w.mails.at(-1).html.match(/>(\d{6})</)[1];
  for (let i = 0; i < 5; i++) w.ok('connectDevice', { email: 'minji@a.com', code: 'xxxxxx' });
  assert.ok(w.ok('connectDevice', { email: 'minji@a.com', code }).failed);
  const count = w.mails.length;
  w.ok('requestDeviceCode', { email: 'nobody@a.com' });
  assert.equal(w.mails.length, count);
});
test('양쪽 모두 바로 고치고 지우며, 내역이 상대에게도 보인다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com'), b = w.hire('서준', 'sj@a.com');
  w.ok('addShift', work, a.token);
  w.ok('addShift', { ...work, date: '2026-12-09', memberId: a.id }, w.owner);
  const get = (token = w.owner) => w.ok('loadMonth', { month: '2026-12' }, token), count = w.mails.length;
  const [mine, bosses] = get().shifts;
  w.ok('requestEdit', { ...work, id: mine.id, end: '15:00' }, a.token);
  w.ok('requestEdit', { ...work, id: mine.id, end: '15:00', date: '2026-11-30' }, w.owner);
  w.fails(/바뀐 내용/, 'requestEdit', { ...work, id: mine.id, end: '15:00', date: '2026-11-30' }, w.owner);
  w.ok('requestDelete', { id: bosses.id }, a.token);
  const { shifts, edits, requests } = get();
  assert.deepEqual(shifts.map((s) => [s.date, s.end, s.change]), [['2026-11-30', '15:00', null]]);
  assert.deepEqual(edits.map((e) => [e.by, e.date, e.before.end, e.after?.end ?? null]), [['worker', '2026-11-30', '14:07', '15:00'], ['owner', '2026-11-30', '15:00', '15:00'], ['worker', '2026-12-09', '14:07', null]]);
  assert.deepEqual(get(a.token).edits, edits); assert.equal(get(b.token).edits.length, 0);
  assert.equal(requests.length, 0); assert.equal(w.mails.length, count);
  w.fails(/찾을 수/, 'requestEdit', { ...work, id: bosses.id }, w.owner);
});
test('전에 남은 승인 요청은 승인하거나 거절해 마무리하고, 바로 고치면 사라진다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  for (const date of ['2026-12-07', '2026-12-08', '2026-12-09']) w.ok('addShift', { ...work, date }, a.token);
  const get = () => w.ok('loadMonth', { month: '2026-12' }, w.owner), [x, y, z] = get().shifts;
  const change = (s) => ({ kind: 'edit', date: s.date, start: '09:00', end: '18:00', memo: '', by: 'worker' });
  for (const s of [x, y, z]) w.ctx.store.update('shifts', s.id, { change: change(s) });
  assert.equal(get().requests.length, 3);
  w.fails(/상대가 승인/, 'answerChange', { id: x.id, accept: true, seen: JSON.stringify(change(x)) }, a.token);
  w.fails(/바뀌었/, 'answerChange', { id: x.id, accept: true, seen: '{}' }, w.owner);
  w.ok('answerChange', { id: x.id, accept: true, seen: JSON.stringify(change(x)) }, w.owner);
  w.ok('answerChange', { id: y.id, accept: false, seen: JSON.stringify(change(y)) }, w.owner);
  w.ok('requestEdit', { ...work, date: z.date, id: z.id, end: '16:00' }, w.owner);
  assert.deepEqual(get().shifts.map((s) => s.end), ['18:00', '14:07', '16:00']);
  assert.deepEqual(get().edits.map((e) => e.by), ['worker', 'owner']);
  assert.equal(get().requests.length, 0);
});
test('알바생은 남의 자료와 사장 기능에 닿지 못한다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com'), b = w.hire('서준', 'sj@a.com');
  w.ok('addShift', { ...work, memberId: a.id }, b.token);
  const shiftB = w.ok('loadMonth', { month: '2026-12' }, b.token).shifts[0];
  assert.equal(shiftB.memberId, b.id);
  const seen = w.ok('loadMonth', { month: '2026-12' }, a.token);
  assert.equal(seen.shifts.length, 0); assert.equal(seen.members.length, 1);
  w.fails(/찾을 수/, 'requestDelete', { id: shiftB.id }, a.token);
  w.fails(/사용할 수 없는/, 'sendPayslips', { month: '2026-12', memberIds: [a.id] }, a.token);
  w.fails(/사용할 수 없는/, 'constructor', {}, a.token);
});
test('겹침·잘못된 값 거부', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  w.ok('addShift', { ...work, start: '20:00', end: '02:00' }, a.token);
  w.fails(/이미 입력/, 'addShift', { ...work, date: '2026-12-09', start: '01:59', end: '05:00' }, a.token);
  w.ok('addShift', { ...work, date: '2026-12-09', start: '02:00', end: '05:00' }, a.token);
  w.fails(/시각/, 'addShift', { ...work, start: '9시' }, a.token);
  w.fails(/이미 등록/, 'inviteMember', { ...w.terms, name: 'x', email: 'minji@a.com' }, w.owner);
});
test('전체 발송: 한 명 실패해도 나머지는 간다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com'), b = w.hire('서준', 'fail@a.com'), c = w.hire('하은', 'he@a.com');
  w.ok('addShift', work, a.token); w.ok('addShift', work, b.token);
  const { results } = w.ok('sendPayslips', { month: '2026-12', memberIds: [b.id, a.id, c.id] }, w.owner);
  assert.deepEqual(results.map((r) => r.ok), [false, true, false]);
  const sent = w.mails.at(-1);
  assert.equal(sent.replyTo, 'boss@naver.com'); assert.match(sent.html, /52,804원/);
  assert.equal(w.ok('loadMonth', { month: '2026-12' }, a.token).payslips.length, 1);
});
test('시급 변경 이력과 퇴사 처리', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  w.ok('saveMember', { ...w.terms, id: a.id, name: '민지', email: 'minji@a.com', wage: 10700, wageFrom: '2027-01-01', deduction: 'biz33' }, w.owner);
  assert.equal(w.ok('loadMonth', { month: '2026-12' }, a.token).me.wages.length, 2);
  w.ok('leaveMember', { id: a.id }, w.owner);
  assert.ok(w.raw('loadMonth', { month: '2026-12' }, a.token).signedOut);
  w.fails(/코드/, 'joinWithInvite', { code: a.code, name: '민지' });
});
test('사장은 3대까지 연결', () => {
  const w = world();
  const tokens = [w.owner];
  for (let i = 0; i < 3; i++) {
    w.ok('requestDeviceCode', { email: 'boss@naver.com' });
    tokens.push(w.ok('connectDevice', { email: 'boss@naver.com', code: w.mails.at(-1).html.match(/>(\d{6})</)[1] }).token);
    w.wait(700000);
  }
  assert.deepEqual(tokens.map((t) => w.raw('loadMonth', { month: '2026-12' }, t).ok), [false, true, true, true]);
});
test('매장끼리 자료가 섞이지 않는다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  w.ok('addShift', work, a.token);
  const other = w.open('other@b.com', '옆 매장');
  const load = (t) => w.ok('loadMonth', { month: '2026-12' }, t);
  assert.equal(load(other).members.length, 0); assert.equal(load(other).shifts.length, 0); assert.equal(load(other).devices.length, 1);
  assert.equal(load(other).settings.storeName, '옆 매장'); assert.equal(load(other).settings.payday, 1);
  const shift = load(a.token).shifts[0];
  w.fails(/찾을 수/, 'requestDelete', { id: shift.id }, other);
  w.fails(/찾을 수/, 'saveMember', { ...w.terms, id: a.id, name: 'x', email: 'x@x.com' }, other);
  w.fails(/찾을 수/, 'sendPayslips', { month: '2026-12', memberIds: [a.id] }, other);
  w.fails(/찾을 수/, 'disconnectDevice', { id: load(w.owner).devices.find((d) => d.memberId === a.id).id }, other);
  w.ok('saveSettings', { storeName: '바꿈', payday: 31 }, other);
  assert.equal(load(w.owner).settings.storeName, '매장');
});
test('두 매장에서 일하는 알바생은 매장별 번호를 받는다', () => {
  const w = world(), other = w.open('other@b.com', '옆 매장');
  const a = w.hire('민지', 'minji@a.com'), b = w.hire('민지', 'minji@a.com', other);
  w.ok('requestDeviceCode', { email: 'minji@a.com' });
  const code = w.mails.at(-1).html.match(/옆 매장 <b[^>]*>(\d{6})</)[1];
  const { token } = w.ok('connectDevice', { email: 'minji@a.com', code });
  assert.equal(w.ok('loadMonth', { month: '2026-12' }, token).settings.storeName, '옆 매장');
  assert.ok(w.raw('loadMonth', { month: '2026-12' }, a.token).ok);
  assert.ok(w.raw('loadMonth', { month: '2026-12' }, b.token).signedOut);
});
test('가입 코드가 없으면 매장을 만들 수 없고, 다시 뽑으면 이전 코드는 막힌다', () => {
  const w = world(), form = { name: 'x', email: 'x@x.com', storeName: 'x' };
  w.fails(/코드/, 'signUpStore', { ...form, code: 'AAAAAAAAAA' });
  issueCode(w.ctx, { id: 'operator', storeId: '' }, 'signup');
  w.fails(/코드/, 'signUpStore', { ...form, code: w.signup });
});
test('입사일: 저장되고, 그 전 날짜 근무는 막는다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  const save = { ...w.terms, id: a.id, name: '민지', email: 'minji@a.com' };
  w.ok('saveMember', { ...save, hiredOn: '2026-12-08' }, w.owner);
  w.fails(/입사일/, 'addShift', { ...work, date: '2026-12-07' }, a.token);
  w.ok('addShift', work, a.token);
  w.ok('saveMember', save, w.owner);
  assert.equal(w.ok('loadMonth', { month: '2026-12' }, a.token).me.hiredOn, '2026-12-08');
});
test('저장 답에 앞뒤 달까지 새 자료가 함께 온다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  const reply = handleRequest(w.ctx, { action: 'addShift', payload: { ...work, date: '2026-11-20' }, token: a.token, month: '2026-12' });
  assert.deepEqual(reply.fresh.months, ['2026-10', '2026-11', '2026-12', '2027-01']);
  assert.equal(reply.fresh.shifts.length, 1);
  assert.ok(!JSON.stringify(reply.fresh).includes('tokenHash'));
});
test('홈 화면 앱으로 옮기는 코드는 한 번만 쓴다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  const { code } = w.ok('makeMoveCode', {}, a.token);
  const { token } = w.ok('redeemMoveCode', { code });
  w.ok('loadMonth', { month: '2026-12' }, token);
  w.ok('loadMonth', { month: '2026-12' }, a.token);
  w.fails(/코드/, 'redeemMoveCode', { code });
});
test('초대 링크로는 저장된 개인정보가 보이지 않는다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  assert.deepEqual(w.ok('inviteInfo', { code: a.code }), { used: true });
  w.wait(1000);
  const { code } = w.ok('reinviteMember', { id: a.id }, w.owner);
  const info = w.ok('inviteInfo', { code: ` ${code.toLowerCase()} ` });
  assert.deepEqual(Object.keys(info).sort(), ['email', 'hasProfile', 'name', 'storeName']);
  assert.equal(info.email, 'mi***@a.com');
});
test('초대는 한 번만 쓰고, 다시 등록할 때 빈칸은 기존 값을 지우지 않는다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  w.fails(/이미 등록/, 'joinWithInvite', { code: a.code, name: '남' });
  w.ok('loadMonth', { month: '2026-12' }, a.token);
  w.wait(1000);
  const { code } = w.ok('reinviteMember', { id: a.id }, w.owner);
  const { token } = w.ok('joinWithInvite', { code, name: '민지', phone: '', birth: '', bank: '새 계좌' });
  const { me } = w.ok('loadMonth', { month: '2026-12' }, token);
  assert.deepEqual([me.phone, me.birth, me.bank], ['010-1234-5678', '2004-05-06', '새 계좌']);
  w.fails(/이미 등록/, 'joinWithInvite', { code, name: '남' });
});
test('예전 서버에서 이미 쓴 초대도 새 서버에서는 막힌다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  const code = w.ctx.store.all('codes').find((c) => c.kind === 'invite');
  w.ctx.store.update('codes', code.id, { tries: 0, createdAt: '2026-12-27T02:00:00.000Z' });
  w.fails(/이미 등록/, 'joinWithInvite', { code: a.code, name: '남' });
});
test('폰을 바꾸면 이전 연결은 모두 끊긴다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  const moved = w.ok('redeemMoveCode', { code: w.ok('makeMoveCode', {}, a.token).code }).token;
  w.ok('requestDeviceCode', { email: 'minji@a.com' });
  w.ok('connectDevice', { email: 'minji@a.com', code: w.mails.at(-1).html.match(/>(\d{6})</)[1] });
  for (const t of [a.token, moved]) assert.ok(w.raw('loadMonth', { month: '2026-12' }, t).signedOut);
});
test('코드를 다른 칸에 넣으면 어디에 넣을지 알려 준다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  w.fails(/사장님 가입 코드/, 'inviteInfo', { code: w.signup });
  w.fails(/알바생 초대 코드/, 'signUpStore', { code: a.code, name: 'x', email: 'x@x.com', storeName: 'x' });
  w.wait(8 * 86400000);
  w.fails(/기간이 지난/, 'inviteInfo', { code: a.code });
});
test('근무는 한국 날짜로 오늘까지만 입력하고 고칠 수 있다', () => {
  const w = world(), a = w.hire('민지', 'minji@a.com');
  for (const token of [a.token, w.owner]) w.fails(/오늘까지/, 'addShift', { ...work, memberId: a.id, date: '2026-12-28' }, token);
  w.ok('addShift', { ...work, date: '2026-12-27' }, a.token);
  const { id } = w.ok('loadMonth', { month: '2026-12' }, a.token).shifts[0];
  w.fails(/오늘까지/, 'requestEdit', { ...work, id, date: '2026-12-28' }, a.token);
  w.wait(12 * 3600000); // 한국은 28일 0시
  w.ok('addShift', { ...work, date: '2026-12-28' }, a.token);
});
