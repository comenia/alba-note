// 폰 기억하기: 등록한 폰에 임의의 열쇠를 주고, 서버에는 열쇠의 해시만 남긴다
import { esc } from '../core/html.js';
import { cleanEmail, cleanName, cleanProfile, cleanText, need } from './validate.js';

const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const HOUR = 3600000;
const LIFETIME = { signup: 24 * 365 * HOUR, invite: 24 * 7 * HOUR, move: HOUR * 24, device: HOUR / 6 };
const OWNER_DEVICES = 3; // 사장은 폰·PC 등 3대, 알바생은 1대

export function codeText(ctx, kind) {
  const letters = kind === 'device' ? '0123456789' : CODE_LETTERS;
  return Array.from({ length: kind === 'device' ? 6 : 10 }, () => letters[ctx.randomInt(letters.length)]).join('');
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

export function registerDevice(ctx, member, label) {
  const mine = ctx.store.all('devices').filter((d) => d.memberId === member.id);
  const keep = member.role === 'owner' ? OWNER_DEVICES - 1 : 0;
  for (const old of mine.slice(0, Math.max(0, mine.length - keep))) ctx.store.remove('devices', old.id);
  const token = ctx.newId() + ctx.newId();
  ctx.store.insert('devices', { id: ctx.newId(), memberId: member.id, storeId: member.storeId, tokenHash: ctx.hash(token), label: cleanText(label, 40), createdAt: new Date(ctx.now()).toISOString() });
  return { token };
}

export function memberByToken(ctx, token) {
  if (!token) return null;
  const tokenHash = ctx.hash(String(token));
  const device = ctx.store.all('devices').find((d) => d.tokenHash === tokenHash);
  const member = device && ctx.store.all('members').find((m) => m.id === device.memberId && m.status !== 'left');
  return member ? { ...member, deviceId: device.id } : null;
}

export function findCode(ctx, text, kinds) {
  const codeHash = ctx.hash(String(text ?? '').trim().toUpperCase());
  const code = ctx.store.all('codes').find((c) => c.codeHash === codeHash && kinds.includes(c.kind) && isLive(ctx, c));
  need(code, '코드가 맞지 않거나 기간이 지났습니다. 새 코드를 받아 주세요.');
  return code;
}

// 초대 코드는 7일 동안 다시 쓸 수 있다. 아이폰은 홈 화면 앱이 사파리와 저장 공간을 따로 써서 두 번 등록해야 하기 때문.
export function joinWithInvite(ctx, p) {
  const code = findCode(ctx, p.code, ['invite']);
  const member = ctx.store.all('members').find((m) => m.id === code.memberId && m.status !== 'left');
  need(member, '이 초대는 더 이상 쓸 수 없습니다.');
  ctx.store.update('members', member.id, { ...cleanProfile(p), name: cleanName(p.name), status: 'active' });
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

export function inviteInfo(ctx, p) {
  const code = findCode(ctx, p.code, ['invite']);
  const m = ctx.store.all('members').find((x) => x.id === code.memberId && x.status !== 'left');
  need(m, '이 초대는 더 이상 쓸 수 없습니다.');
  const store = ctx.store.all('stores').find((x) => x.id === m.storeId);
  return { storeName: store.storeName, name: m.name, email: m.email, phone: m.phone, birth: m.birth, bank: m.bank };
}

// 번호를 받을 수 있는 사람: 등록을 마친 사람과, 가입 확인 중인 사장님
const canConnect = (m, email) => m.email === email && (m.status === 'active' || (m.role === 'owner' && m.status === 'invited'));

// 한 이메일이 여러 매장에 있으면 매장마다 번호를 하나씩 보낸다
export function sendDeviceCodes(ctx, email) {
  const members = ctx.store.all('members').filter((m) => canConnect(m, email));
  if (!members.length) return;
  const all = ctx.store.all('codes');
  for (const c of all) if (!isLive(ctx, c)) ctx.store.remove('codes', c.id);
  const recent = all.filter((c) => c.memberId === members[0].id && c.kind === 'device' && isLive(ctx, c));
  need(recent.length < 3, '번호를 여러 번 보냈습니다. 10분 뒤 다시 시도해 주세요.');
  const stores = ctx.store.all('stores');
  const lines = members.map((m) => `<p>${esc(stores.find((s) => s.id === m.storeId).storeName)} <b style="font-size:24px">${issueCode(ctx, m, 'device')}</b></p>`).join('');
  ctx.mail({ to: email, subject: '폰 연결 번호', html: `<p>폰에 입력할 번호입니다. 10분 안에 입력해 주세요.</p>${lines}<p>직접 요청하지 않았다면 이 번호를 아무에게도 알려 주지 마세요.</p>` });
}

// 새 폰 연결 1단계: 등록된 이메일로 6자리 번호를 보낸다. 등록 여부는 알려 주지 않는다.
export function requestDeviceCode(ctx, p) {
  sendDeviceCodes(ctx, cleanEmail(p.email));
}

// 새 폰 연결 2단계: 번호가 맞으면 폰을 등록한다. 번호 하나에 5번까지 틀릴 수 있다.
export function connectDevice(ctx, p) {
  const email = cleanEmail(p.email);
  const members = ctx.store.all('members').filter((m) => canConnect(m, email));
  const codes = ctx.store.all('codes').filter((c) => c.kind === 'device' && isLive(ctx, c) && c.tries < 5 && members.some((m) => m.id === c.memberId));
  const match = codes.find((c) => c.codeHash === ctx.hash(String(p.code ?? '').trim()));
  if (!match) {
    for (const c of codes) ctx.store.update('codes', c.id, { tries: c.tries + 1 });
    return { failed: '번호가 맞지 않거나 시간이 지났습니다.' };
  }
  const member = members.find((m) => m.id === match.memberId);
  for (const c of codes) if (c.memberId === member.id) ctx.store.update('codes', c.id, { tries: 5 });
  if (member.status === 'invited') ctx.store.update('members', member.id, { status: 'active' });
  return registerDevice(ctx, member, p.label);
}

export function disconnectDevice(ctx, me, p) {
  const device = ctx.store.all('devices').find((d) => d.id === p.id);
  need(device && (me.role === 'owner' || device.memberId === me.id), '연결된 폰을 찾을 수 없습니다.');
  ctx.store.remove('devices', device.id);
}
