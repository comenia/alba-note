// 폰 기억하기: 등록한 폰에 임의의 열쇠를 주고, 서버에는 열쇠의 해시만 남긴다
import { esc } from '../core/html.js';
import { cleanEmail, cleanName, cleanProfile, cleanText, need } from './validate.js';
import { isOwnerPos, isOwnerPosToken, ownerByPosToken } from './owner-pos.js';

const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const HOUR = 3600000;
const LIFETIME = { signup: 24 * 365 * HOUR, invite: 24 * 7 * HOUR, move: HOUR * 24, device: HOUR / 6, pos: HOUR / 6 };
const MAX_DEVICES = 3; // 아이폰은 카카오톡·사파리·홈 화면 앱이 따로 등록되므로 한 사람이 3곳까지 연결한다

export function codeText(ctx, kind) {
  const digits = { device: 6, pos: 8 }[kind], letters = digits ? '0123456789' : CODE_LETTERS;
  return Array.from({ length: digits || 10 }, () => letters[ctx.randomInt(letters.length)]).join('');
}

// 같은 종류의 이전 코드는 지우고 새 코드를 만든다
export function issueCode(ctx, member, kind) {
  if (kind !== 'device') for (const c of ctx.store.all('codes')) if (c.memberId === member.id && c.kind === kind) ctx.store.remove('codes', c.id);
  const code = codeText(ctx, kind);
  ctx.store.insert('codes', {
    id: ctx.newId(), memberId: member.id, storeId: member.storeId, kind, codeHash: ctx.hash(code), tries: 0,
    createdAt: new Date(ctx.now()).toISOString(), expiresAt: new Date(ctx.now() + LIFETIME[kind]).toISOString(),
  });
  return code;
}

const isLive = (ctx, code) => Date.parse(code.expiresAt) > ctx.now();

// alone: 폰을 바꾼 알바생은 새 폰만 남기고 이전 연결을 모두 끊는다
export function registerDevice(ctx, member, label, alone = false) {
  const mine = ctx.store.all('devices').filter((d) => d.memberId === member.id && !d.kind);
  const keep = alone ? 0 : MAX_DEVICES - 1;
  for (const old of mine.slice(0, Math.max(0, mine.length - keep))) ctx.store.remove('devices', old.id);
  const token = ctx.newId() + ctx.newId();
  ctx.store.insert('devices', { id: ctx.newId(), memberId: member.id, storeId: member.storeId, tokenHash: ctx.hash(token), label: cleanText(label, 40), createdAt: new Date(ctx.now()).toISOString() });
  return { token };
}

export function memberByToken(ctx, token) {
  if (!token) return null;
  if (isOwnerPosToken(token)) return ownerByPosToken(ctx, token);
  const tokenHash = ctx.hash(String(token));
  const device = ctx.store.all('devices').find((d) => d.tokenHash === tokenHash && !isOwnerPos(d));
  const member = device && ctx.store.all('members').find((m) => m.id === device.memberId && m.status !== 'left');
  return member ? { ...member, deviceId: device.id, viaPos: false } : null;
}

// 코드를 다른 칸에 넣었을 때의 안내
const WRONG_PLACE = {
  signup: '사장님 가입 코드입니다. 처음 화면의 "사장님 가입"에 넣어 주세요.',
  pos: '포스를 연결하는 번호입니다. 포스 화면에 넣어 주세요.',
  invite: '알바생 초대 코드입니다. 처음 화면의 "초대 코드로 시작하기"에 넣어 주세요.',
};

export function findCode(ctx, text, kinds) {
  const codeHash = ctx.hash(String(text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''));
  const found = ctx.store.all('codes').filter((c) => c.codeHash === codeHash);
  const code = found.find((c) => kinds.includes(c.kind) && isLive(ctx, c));
  if (!code && found.length) need(kinds.includes(found[0].kind), WRONG_PLACE[found[0].kind] || '다른 곳에 쓰는 코드입니다.');
  need(code || !found.length, '기간이 지난 코드입니다. 새 코드를 받아 주세요.');
  need(code, '코드가 맞지 않습니다. 새 코드를 받았다면 마지막에 받은 코드를 넣어 주세요.');
  return code;
}

// 초대 링크는 한 번만 등록에 쓸 수 있다. 등록 뒤 링크를 받은 다른 사람이 자리를 차지하지 못하게 한다.
function readInvite(ctx, text) {
  const code = findCode(ctx, text, ['invite']);
  const member = ctx.store.all('members').find((m) => m.id === code.memberId && m.status !== 'left');
  need(member, '이 초대는 더 이상 쓸 수 없습니다.');
  const used = code.tries > 0 || ctx.store.all('devices').some((d) => d.memberId === member.id && d.createdAt > code.createdAt);
  return { code, member, used };
}

export function joinWithInvite(ctx, p) {
  const { code, member, used } = readInvite(ctx, p.code);
  need(!used, '이미 등록에 쓴 초대입니다. "폰을 바꿨어요"에서 이메일로 연결해 주세요.');
  // 비워 둔 칸은 저장된 값을 그대로 둔다
  const filled = Object.fromEntries(Object.entries(cleanProfile(p)).filter(([, value]) => value));
  ctx.store.update('members', member.id, { ...filled, name: cleanName(p.name), status: 'active' });
  ctx.store.update('codes', code.id, { tries: 1 });
  return registerDevice(ctx, member, p.label);
}

// 아이폰: 사파리에서 쓰던 사람이 홈 화면 앱으로 옮겨 갈 때 한 번 쓰는 코드
export function makeMoveCode(ctx, me) {
  return { code: issueCode(ctx, me, 'move') };
}
export function redeemMoveCode(ctx, p) {
  const code = findCode(ctx, p.code, ['move']);
  const member = ctx.store.all('members').find((m) => m.id === code.memberId && m.status === 'active');
  need(member, '이 코드는 더 이상 쓸 수 없습니다.');
  ctx.store.remove('codes', code.id);
  return registerDevice(ctx, member, p.label);
}

// 링크를 가진 누구나 볼 수 있으므로 전화번호, 생년월일, 계좌는 보내지 않는다
export function inviteInfo(ctx, p) {
  const { member, used } = readInvite(ctx, p.code);
  if (used) return { used: true };
  const store = ctx.store.all('stores').find((x) => x.id === member.storeId);
  return { storeName: store.storeName, name: member.name, email: member.email.replace(/^([^@]{1,2})[^@]*/, '$1***'), hasProfile: Boolean(member.phone || member.birth || member.bank) };
}

// 번호를 받을 수 있는 사람: 등록을 마친 사람과, 가입 확인 중인 사장님
const canConnect = (m, email) => m.email === email && (m.status === 'active' || (m.role === 'owner' && m.status === 'invited'));

// 한 이메일이 여러 매장에 있으면 매장마다 번호를 하나씩 보낸다
export function sendDeviceCodes(ctx, email, why = '') {
  const members = ctx.store.all('members').filter((m) => canConnect(m, email));
  if (!members.length) return;
  const all = ctx.store.all('codes');
  for (const c of all) if (!isLive(ctx, c)) ctx.store.remove('codes', c.id);
  const recent = all.filter((c) => c.memberId === members[0].id && c.kind === 'device' && isLive(ctx, c));
  need(recent.length < 3, '번호를 여러 번 보냈습니다. 10분 뒤 다시 시도해 주세요.');
  const stores = ctx.store.all('stores');
  const lines = members.map((m) => `<p>${esc(stores.find((s) => s.id === m.storeId).storeName)} <b style="font-size:24px">${issueCode(ctx, m, 'device')}</b></p>`).join('');
  ctx.mail({ to: email, subject: '알바노트 확인 번호', html: `${why ? `<p>${why}</p>` : ''}<p>폰이나 포스에 입력할 번호입니다. 10분 안에 입력해 주세요.</p>${lines}<p>직접 요청하지 않았다면 이 번호를 아무에게도 알려 주지 마세요.</p>` });
}

// 새 폰 연결 1단계: 등록된 이메일로 6자리 번호를 보낸다. 등록 여부는 알려 주지 않는다.
export function requestDeviceCode(ctx, p) {
  sendDeviceCodes(ctx, cleanEmail(p.email));
}

// 새 폰 연결 2단계: 번호가 맞으면 폰을 등록한다. 번호 하나에 5번까지 틀릴 수 있다.
export function connectDevice(ctx, p) {
  const email = cleanEmail(p.email);
  const member = takeDeviceCode(ctx, ctx.store.all('members').filter((m) => canConnect(m, email)), p.code);
  if (!member) return { failed: '번호가 맞지 않거나 시간이 지났습니다.' };
  if (member.status === 'invited') ctx.store.update('members', member.id, { status: 'active' });
  return registerDevice(ctx, member, p.label, member.role === 'worker');
}

// 메일로 보낸 번호가 members 중 누구의 것인지 찾는다. 맞으면 그 사람의 번호를 모두 못 쓰게 하고, 틀리면 횟수를 센다.
export function takeDeviceCode(ctx, members, text) {
  const codes = ctx.store.all('codes').filter((c) => c.kind === 'device' && isLive(ctx, c) && c.tries < 5 && members.some((m) => m.id === c.memberId));
  const match = codes.find((c) => c.codeHash === ctx.hash(String(text ?? '').trim()));
  if (!match) {
    for (const c of codes) ctx.store.update('codes', c.id, { tries: c.tries + 1 });
    return null;
  }
  const member = members.find((m) => m.id === match.memberId);
  for (const c of codes) if (c.memberId === member.id) ctx.store.update('codes', c.id, { tries: 5 });
  return member;
}

export function disconnectDevice(ctx, me, p) {
  const device = ctx.store.all('devices').find((d) => d.id === p.id);
  need(device && (me.role === 'owner' || device.memberId === me.id), '연결된 폰을 찾을 수 없습니다.');
  need(!me.viaPos || device.memberId !== me.id, '사장님 폰은 포스에서 끊을 수 없습니다.');
  ctx.store.remove('devices', device.id);
}
