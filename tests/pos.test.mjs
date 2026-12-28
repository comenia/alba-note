import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createMemoryStore } from '../src/server/memory-store.js';
import { handleRequest } from '../src/server/api.js';
import { dropPosCopy, keepPosCopy, readPosCopy } from '../src/pos/pos-copy.js';
import { createStamps } from '../src/pos/pos-stamps.js';
import { issueCode, registerDevice } from '../src/server/devices.js';

const terms = { deduction: 'none', wage: 10320, wageFrom: '2026-01-01', hiredOn: '2026-01-01' };
const MIN = 60000, HOUR = 60 * MIN;
// 2026-12-28 09:07:30 한국 시각에 시작하는 매장. 포스가 연결되어 있다.
function world() {
  let time = Date.parse('2026-12-28T09:07:30+09:00'), n = 0;
  const store = createMemoryStore(), mails = [];
  const ctx = { store, appUrl: 'https://a.test/', now: () => time, newId: () => `id${++n}`, randomInt: (max) => (n * 7 + ++n) % max, secret: () => 'test', hash: (t) => createHash('sha256').update(t).digest('hex'), log: (e) => { throw e; }, mail: (m) => mails.push(m) };
  for (const s of ['a', 'b']) {
    store.insert('stores', { id: s, storeName: `매장${s}`, payday: 1, rates: {} });
    store.insert('members', { id: `boss-${s}`, storeId: s, role: 'owner', name: '사장', email: `${s}@b.com`, status: 'active', wages: [] });
  }
  const tokenOf = (id) => registerDevice(ctx, store.all('members').find((m) => m.id === id), '폰').token;
  const raw = (action, payload, token) => handleRequest(ctx, { action, payload, token, month: '2026-12' });
  const ok = (action, payload, token) => { const r = raw(action, payload, token); assert.ok(r.ok, `${action}: ${r.error}`); return r; };
  const fails = (pattern, ...args) => { const r = raw(...args); assert.equal(r.ok, false, args[0]); assert.match(r.error, pattern); return r; };
  const boss = tokenOf('boss-a'), other = tokenOf('boss-b');
  ok('saveSettings', { storeName: '매장a', payday: 1, posOn: true }, boss);
  for (const name of ['민지', '서준']) ok('addPosWorker', { ...terms, name }, boss);
  const [minji, seojun] = store.all('members').filter((m) => m.role === 'worker').map((m) => m.id);
  const connect = () => ok('connectPos', { code: ok('makePosCode', {}, boss).data.code }).data.token;
  const pos = connect(), see = (token = boss) => ok('loadMonth', { month: '2026-12' }, token).data;
  return { ctx, store, mails, raw, ok, fails, boss, other, pos, minji, seojun, see, tokenOf, wait: (ms) => { time += ms; }, first: { id: minji, pin: '1234', first: true }, me: { id: minji, pin: '1234' } };
}

test('출근·퇴근을 누르면 그 시각이 같은 달력에 포스 근무로 들어간다', () => {
  const w = world();
  assert.deepEqual(w.ok('clockIn', w.first, w.pos).data, { did: 'in', name: '민지', time: '09:07' });
  w.fails(/이미 출근/, 'clockIn', w.me, w.pos);
  assert.equal(w.see().punches.length, 1); assert.equal(w.see().shifts.length, 0);
  w.wait(5 * HOUR);
  const reply = w.ok('clockOut', w.me, w.pos);
  assert.deepEqual(reply.fresh.workers.find((x) => x.id === w.minji).done, [{ start: '09:07', end: '14:07' }]);
  const { shifts, punches } = w.see();
  assert.deepEqual(shifts.map((s) => [s.memberId, s.date, s.start, s.end, s.source]), [[w.minji, '2026-12-28', '09:07', '14:07', 'pos']]);
  assert.equal(punches.length, 0);
  w.fails(/출근 기록이 없/, 'clockOut', w.me, w.pos);
});
test('자정을 넘겨도 출근한 날 근무이고, 1분 안에 다시 누르면 출근을 취소한다', () => {
  const w = world();
  w.ok('clockIn', w.first, w.pos);
  assert.equal(w.ok('clockOut', w.me, w.pos).data.did, 'cancel');
  assert.equal(w.see().shifts.length + w.see().punches.length, 0);
  w.wait(13 * HOUR); w.ok('clockIn', w.me, w.pos); w.wait(3 * HOUR); w.ok('clockOut', w.me, w.pos);
  assert.deepEqual(w.see().shifts.map((s) => [s.date, s.start, s.end]), [['2026-12-28', '22:07', '01:07']]);
});
test('포스에는 급여·연락처가 가지 않고, 폰에는 PIN 정보가 가지 않는다', () => {
  const w = world();
  w.store.update('members', w.minji, { bank: '비밀은행', phone: '010-9999', email: 'secret@a.com' });
  const reply = JSON.stringify(w.ok('clockIn', w.first, w.pos));
  assert.doesNotMatch(reply, /비밀은행|010-9999|secret|10320|pinHash/);
  assert.doesNotMatch(JSON.stringify(w.see()), /pinHash|pinTries/);
  assert.equal(w.see().members[0].hasPin, true);
});
test('포스 열쇠로는 폰 기능을, 폰 열쇠로는 포스 기능을 쓸 수 없고 다른 매장에도 닿지 않는다', () => {
  const w = world();
  for (const action of ['loadMonth', 'addShift', 'saveSettings', 'makeMoveCode']) assert.equal(w.raw(action, { month: '2026-12' }, w.pos).signedOut, true);
  assert.equal(w.raw('clockIn', w.first, w.boss).signedOut, true);
  w.fails(/꺼져/, 'makePosCode', {}, w.other);
  w.ok('saveSettings', { storeName: '매장b', payday: 1, posOn: true }, w.other);
  const posB = w.ok('connectPos', { code: w.ok('makePosCode', {}, w.other).data.code }).data.token;
  assert.equal(w.ok('loadPos', {}, posB).fresh.workers.length, 0);
  w.fails(/찾을 수 없/, 'clockIn', w.first, posB);
});
test('연결 번호는 한 번만, 10분 동안만 쓰고, 끊거나 끄면 포스를 쓸 수 없다', () => {
  const w = world(), code = w.ok('makePosCode', {}, w.boss).data.code;
  assert.match(code, /^\d{8}$/);
  w.ok('connectPos', { code: `${code.slice(0, 4)} ${code.slice(4)}` });
  w.fails(/코드/, 'connectPos', { code });
  const late = w.ok('makePosCode', {}, w.boss).data.code; w.wait(11 * MIN);
  w.fails(/기간이 지난/, 'connectPos', { code: late });
  w.ok('saveSettings', { storeName: '매장a', payday: 1, posOn: false }, w.boss);
  assert.equal(w.fails(/꺼져/, 'loadPos', {}, w.pos).signedOut, undefined);
  w.ok('saveSettings', { storeName: '매장a', payday: 1 }, w.boss); // 예전 화면이 저장해도 그대로
  w.ok('saveSettings', { storeName: '매장a', payday: 1, posOn: true }, w.boss);
  w.ok('loadPos', {}, w.pos);
  for (const d of w.see().devices.filter((x) => x.kind === 'pos')) w.ok('disconnectDevice', { id: d.id }, w.boss);
  assert.equal(w.raw('loadPos', {}, w.pos).signedOut, true);
});
test('PIN: 5번 틀리면 10분 막히고, 바꾸거나 사장님이 지울 수 있다', () => {
  const w = world(), wrong = { id: w.minji, pin: '0000' };
  w.ok('clockIn', w.first, w.pos);
  w.fails(/맞지 않습니다/, 'clockOut', { ...wrong, first: true }, w.pos);
  for (let i = 0; i < 3; i++) w.fails(/더 틀리면/, 'clockOut', wrong, w.pos);
  w.fails(/10분 동안/, 'clockOut', wrong, w.pos);
  w.fails(/여러 번/, 'clockOut', w.me, w.pos);
  w.wait(11 * MIN);
  w.ok('changePin', { ...w.me, next: '5678' }, w.pos);
  w.fails(/맞지 않습니다/, 'clockOut', w.me, w.pos);
  w.ok('clearPin', { id: w.minji }, w.boss);
  w.fails(/새 PIN을 정해/, 'clockOut', w.me, w.pos);
  w.ok('clockOut', w.first, w.pos);
  w.fails(/숫자 4자리/, 'clockIn', { id: w.seojun, pin: '12', first: true }, w.pos);
});
test('퇴근을 안 찍으면 12시간 뒤 안 찍음이 되고, 폰에서 채우거나 지운다', () => {
  const w = world();
  w.ok('clockIn', w.first, w.pos); w.ok('clockIn', { ...w.first, id: w.seojun }, w.pos);
  w.fails(/퇴근을 먼저/, 'addShift', { memberId: w.minji, date: '2026-12-28', start: '09:00', end: '12:00' }, w.boss);
  w.ok('addShift', { memberId: w.minji, date: '2026-12-28', start: '06:00', end: '09:00' }, w.boss);
  w.wait(24 * HOUR);
  assert.equal(w.ok('loadPos', {}, w.pos).fresh.workers[0].missing.length, 1);
  w.fails(/출근 기록이 없/, 'clockOut', w.me, w.pos);
  w.ok('clockIn', w.me, w.pos); w.wait(HOUR); w.ok('clockOut', w.me, w.pos);
  w.fails(/먼저 정리/, 'leaveMember', { id: w.minji }, w.boss);
  const [first, second] = w.see().punches;
  w.ok('addShift', { punchId: first.id, memberId: w.minji, date: first.date, start: first.start, end: '14:00' }, w.boss);
  assert.equal(w.see().shifts.find((s) => s.end === '14:00').source, 'pos-in');
  w.fails(/이미 처리된/, 'addShift', { punchId: first.id, memberId: w.minji, date: '2026-12-01', start: '10:00', end: '14:00' }, w.boss);
  w.ok('removePunch', { id: second.id }, w.boss);
  const { punches, edits } = w.see();
  assert.equal(punches.length, 0); assert.equal(edits[0].before.memo, '퇴근 안 찍음'); assert.equal(edits[0].after, null);
  w.ok('leaveMember', { id: w.minji }, w.boss);
});
test('폰에서 새로 적은 근무가 안 찍은 기록을 덮으면 그 기록은 사라진다', () => {
  const w = world();
  w.ok('clockIn', w.first, w.pos); w.wait(13 * HOUR);
  w.ok('addShift', { memberId: w.minji, date: '2026-12-28', start: '09:00', end: '15:00' }, w.boss);
  assert.equal(w.see().punches.length, 0);
});
test('포스만 쓰는 알바생은 스스로 폰을 연결할 수 없고, 사장님이 초대해야 한다', () => {
  const w = world();
  w.fails(/이메일을 먼저/, 'reinviteMember', { id: w.minji }, w.boss);
  w.ok('saveMember', { ...terms, id: w.minji, name: '민지', email: 'm@m.com' }, w.boss);
  w.ok('requestDeviceCode', { email: 'm@m.com' });
  assert.equal(w.mails.length, 0);
  const { code } = w.ok('reinviteMember', { id: w.minji }, w.boss).data;
  const { token } = w.ok('joinWithInvite', { code, name: '민지' }).data;
  assert.equal(w.see(token).me.id, w.minji);
  w.ok('clockIn', w.first, w.pos); // 폰을 연결해도 포스는 그대로 쓴다
  assert.equal(w.see(token).punches.length, 1);
});
const numberIn = (mail) => mail.html.match(/>(\d{6})</)[1];
test('점주 전용: 비밀번호로 열어 근무·정산·알바생·설정을 하고, 계정을 옮기는 일은 못 한다', () => {
  const w = world(), open = (pin) => ['openOwner', { pin }, w.pos];
  assert.equal(w.ok('loadPos', {}, w.pos).fresh.ownerReady, false);
  w.fails(/먼저 정해/, ...open('123456'));
  w.fails(/숫자 6자리/, 'setOwnerPin', { pin: '1234' }, w.boss);
  w.ok('setOwnerPin', { pin: '123456' }, w.boss);
  w.fails(/4번 더/, ...open('000000'));
  const { token } = w.ok(...open('123456')).data;
  w.ok('addShift', { memberId: w.minji, date: '2026-12-27', start: '09:00', end: '12:00' }, token);
  assert.equal(w.see(token).me.viaPos, true); assert.equal(w.see(token).shifts[0].source, 'pos-owner');
  assert.doesNotMatch(JSON.stringify(w.see(token)), /pinHash|tokenHash/);
  w.ok('addPosWorker', { ...terms, name: '새사람' }, token);
  w.ok('saveMember', { ...terms, id: w.minji, name: '민지', email: 'm@m.com', birth: '2001-02-03', bank: '은행 1' }, token);
  assert.equal(w.see(token).members[0].bank, '은행 1');
  w.ok('clearPin', { id: w.minji }, token);
  w.ok('saveSettings', { storeName: '새이름', payday: 5, posOn: false }, token);
  assert.deepEqual([w.see(token).settings.storeName, w.see(token).settings.posOn], ['새이름', true]); // 포스에서 포스를 끄지 못한다
  for (const action of ['makeMoveCode', 'saveProfile']) w.fails(/사용할 수 없는/, action, { email: 'x@x.com', name: '남' }, token);
  w.fails(/사장님 폰은/, 'disconnectDevice', { id: w.see().devices.find((d) => d.memberId === 'boss-a').id }, token);
  assert.equal(w.ok('sendPayslips', { month: '2026-12', memberIds: [w.minji] }, token).data.results[0].ok, true);
  assert.ok(w.see().devices.every((d) => d.kind !== 'pos-owner'));
  w.fails(/번 더 틀리면/, 'setOwnerPin', { pin: '222222', old: '999999' }, token);
  w.ok('setOwnerPin', { pin: '222222', old: '123456' }, token);
  assert.equal(w.raw('loadMonth', { month: '2026-12' }, token).signedOut, true); // 비밀번호를 바꾸면 열려 있던 화면이 잠긴다
  w.ok(...open('222222')); w.see();
});
test('사장님 폰 없이 포스에서 가입하고, 비밀번호를 정하고, 알바생을 등록한다', () => {
  const w = world(), code = issueCode(w.ctx, { id: 'operator', storeId: '' }, 'signup'), email = 'new@b.com';
  w.ok('signUpStore', { code, storeName: '새매장', name: '새사장', email });
  const mailed = numberIn(w.mails.at(-1)), wrong = mailed === '111111' ? '222222' : '111111';
  w.fails(/숫자 6자리/, 'connectPosByEmail', { email, code: mailed, pin: '12' });
  w.fails(/맞지 않/, 'connectPosByEmail', { email, code: wrong, pin: '654321' });
  w.fails(/맞지 않/, 'connectPosByEmail', { email: 'a@b.com', code: mailed, pin: '654321' });
  const pos = w.ok('connectPosByEmail', { email, code: mailed, pin: '654321' }).data.token;
  w.fails(/맞지 않/, 'connectPosByEmail', { email, code: mailed, pin: '654321' }); // 번호는 한 번만
  assert.deepEqual([w.ok('loadPos', {}, pos).fresh.storeName, w.ok('loadPos', {}, pos).fresh.ownerReady], ['새매장', true]);
  const { token } = w.ok('openOwner', { pin: '654321' }, pos).data;
  w.ok('addPosWorker', { ...terms, name: '하늘' }, token);
  assert.deepEqual(w.ok('loadPos', {}, pos).fresh.workers.map((x) => x.name), ['하늘']);
});
test('이미 가입한 매장은 이메일로 포스를 다시 연결한다. 알바생 이메일로는 안 된다', () => {
  const w = world();
  w.ok('requestDeviceCode', { email: 'b@b.com' });
  const pos = w.ok('connectPosByEmail', { email: 'b@b.com', code: numberIn(w.mails.at(-1)), pin: '654321' }).data.token;
  assert.equal(w.ok('loadPos', {}, pos).fresh.storeName, '매장b');
  w.store.update('members', w.minji, { email: 'm@m.com', status: 'active' });
  w.ok('requestDeviceCode', { email: 'm@m.com' });
  w.fails(/맞지 않/, 'connectPosByEmail', { email: 'm@m.com', code: numberIn(w.mails.at(-1)), pin: '654321' });
});
test('점주 비밀번호를 잊으면 사장님 이메일로 간 번호로만 새로 정한다', () => {
  const w = world();
  assert.deepEqual(w.ok('askOwnerCode', {}, w.pos).data, { sentTo: 'a***@b.com' });
  assert.equal(w.mails.at(-1).to, 'a@b.com'); assert.match(w.mails.at(-1).html, /점주 비밀번호/);
  const mailed = numberIn(w.mails.at(-1)), wrong = mailed === '111111' ? '222222' : '111111';
  for (let i = 0; i < 5; i++) w.fails(/맞지 않/, 'resetOwnerPin', { code: wrong, pin: '654321' }, w.pos);
  w.fails(/맞지 않/, 'resetOwnerPin', { code: mailed, pin: '654321' }, w.pos); // 5번 틀리면 맞는 번호도 못 쓴다
  assert.equal(w.ok('loadPos', {}, w.pos).fresh.ownerReady, false);
  w.ok('askOwnerCode', {}, w.pos);
  const { token } = w.ok('resetOwnerPin', { code: numberIn(w.mails.at(-1)), pin: '654321' }, w.pos).data;
  assert.equal(w.see(token).me.viaPos, true);
  w.ok('openOwner', { pin: '654321' }, w.pos);
  w.ok('askOwnerCode', {}, w.pos); w.fails(/10분 뒤/, 'askOwnerCode', {}, w.pos);
  w.see(); // 사장님 폰은 그대로 연결되어 있다
});
test('점주 전용 열쇠는 1시간 뒤, 포스를 끊거나 끌 때, 비밀번호를 바꿀 때 끝나고 사장님 폰은 끊기지 않는다', () => {
  const w = world();
  w.ok('setOwnerPin', { pin: '123456' }, w.boss);
  const open = () => w.ok('openOwner', { pin: '123456' }, w.pos).data.token, gone = (token) => assert.equal(w.raw('loadMonth', { month: '2026-12' }, token).signedOut, true);
  const b = open(); w.wait(61 * MIN); gone(b);
  const c = open(); w.ok('setOwnerPin', { pin: '654321' }, w.boss); gone(c); w.ok('setOwnerPin', { pin: '123456' }, w.boss);
  const d = open(); w.ok('saveSettings', { storeName: '매장a', payday: 1, posOn: false }, w.boss); gone(d);
  w.ok('saveSettings', { storeName: '매장a', payday: 1, posOn: true }, w.boss);
  const e = open(); w.ok('disconnectDevice', { id: w.see().devices.find((x) => x.kind === 'pos').id }, w.boss); gone(e);
  assert.equal(w.see().devices.filter((x) => x.memberId === 'boss-a').length, 1);
});
test('점주 전용을 열면 그 달 자료가 함께 오고, 여는 데 시트를 고치지 않으며, 열쇠는 꾸며 낼 수 없다', () => {
  const w = world();
  w.ok('setOwnerPin', { pin: '123456' }, w.boss);
  const before = JSON.stringify(w.store.all('devices').concat(w.store.all('members')));
  const { token, data } = w.ok('openOwner', { pin: '123456', month: '2026-12' }, w.pos).data;
  assert.equal(JSON.stringify(w.store.all('devices').concat(w.store.all('members'))), before);
  assert.deepEqual([data.me.viaPos, data.month, data.members.length], [true, '2026-12', 2]);
  assert.doesNotMatch(JSON.stringify(data), /pinHash|tokenHash/);
  const parts = token.split('.'), fake = (at, value) => parts.map((x, i) => (i === at ? value : x)).join('.');
  for (const bad of [fake(1, 'boss-b'), fake(2, 'other'), fake(3, String(Number(parts[3]) + 1)), fake(4, ''), 'pos-owner.boss-a', 'pos-owner....']) assert.equal(w.raw('loadMonth', { month: '2026-12' }, bad).signedOut, true, bad);
});
test('포스 현황 사본: 날이 바뀌면 어제 근무는 빼고, 깨진 사본은 쓰지 않는다', () => {
  const kept = {}, box = { setItem: (k, v) => { kept[k] = v; }, getItem: (k) => kept[k] ?? null, removeItem: (k) => delete kept[k] };
  const data = { storeName: '매장', today: '2026-12-28', workers: [{ id: 'a', name: '민지', done: [{ start: '09:00', end: '12:00' }], missing: [] }] };
  keepPosCopy(box, data);
  assert.deepEqual(readPosCopy(box, '2026-12-28'), data);
  assert.deepEqual(readPosCopy(box, '2026-12-29').workers[0].done, []);
  kept['alba-note-pos-data'] = '{'; assert.equal(readPosCopy(box, '2026-12-28'), null);
  dropPosCopy(box); assert.equal(readPosCopy(box, '2026-12-28'), null); assert.equal(readPosCopy(null, '2026-12-28'), null);
});
test('포스 기록: 여러 명이 겹쳐 찍어도 각자 결과가 남고, 모두 끝나면 현황을 한 번 다시 받는다', async () => {
  const rows = {}, waiting = {}; let reloads = 0;
  const stamps = createStamps({ show() {}, reload() { reloads += 1; }, setWorker: (id, fresh) => { rows[id] = fresh; }, send: (action, { id }) => new Promise((ok, no) => { waiting[id] = { ok, no }; }) });
  const a = stamps.add('a', 'in', '09:00', 'clockIn', { id: 'a' }), b = stamps.add('b', 'in', '09:00', 'clockIn', { id: 'b' }).catch((e) => e.message);
  let settled = false; stamps.settled().then(() => { settled = true; });
  waiting.a.ok({ data: { did: 'in' }, fresh: 1 });
  assert.deepEqual(await a, { did: 'in' }); assert.equal(reloads, 0); assert.equal(settled, false); assert.deepEqual(Object.keys(stamps.busy), ['b']);
  waiting.b.no(new Error('번호가 틀림'));
  assert.equal(await b, '번호가 틀림'); assert.equal(stamps.failed.b, '번호가 틀림'); assert.equal(reloads, 1); assert.equal(settled, true); assert.deepEqual(rows, { a: 1 });
});
