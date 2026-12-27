// 알바생 초대와 정보 수정
import { esc } from '../core/html.js';
import { DEDUCTION_TYPES } from '../core/deductions.js';
import { cleanDate, cleanEmail, cleanInt, cleanName, cleanProfile, need } from './validate.js';
import { issueCode } from './devices.js';
import { readSettings } from './settings.js';

export function findWorker(ctx, id) {
  const worker = ctx.store.all('members').find((m) => m.id === id && m.role === 'worker');
  need(worker, '알바생을 찾을 수 없습니다.');
  return worker;
}

function cleanWorkTerms(p) {
  need(p.deduction in DEDUCTION_TYPES, '공제 방식을 골라 주세요.');
  return { deduction: p.deduction, weeklyMin: cleanInt(p.weeklyMin || 0, 0, 3120, '주 근무시간을 확인해 주세요.') };
}
function needFreeEmail(ctx, email, exceptId) {
  need(!ctx.store.all('members').some((m) => m.email === email && m.id !== exceptId && m.status !== 'left'), '이미 등록된 이메일입니다.');
}
const cleanHiredOn = (p) => (p.hiredOn === undefined ? {} : { hiredOn: p.hiredOn ? cleanDate(p.hiredOn) : '' });
const cleanWage = (p) => ({ from: cleanDate(p.wageFrom), wage: cleanInt(p.wage, 1, 1000000, '시급을 확인해 주세요.') });

function sendInvite(ctx, member) {
  const code = issueCode(ctx, { ...member, storeId: ctx.storeId }, 'invite');
  const link = `${ctx.appUrl}#c=${code}`;
  const store = readSettings(ctx).storeName;
  let mailed = true;
  try {
    ctx.mail({ to: member.email, subject: `${store} 근무기록 앱 초대`, html: `<p>${esc(member.name)} 님, ${esc(store)} 근무기록 앱에 초대합니다.</p><p><a href="${esc(link)}">여기를 눌러 폰 등록하기</a></p><p>초대 코드 <b>${code}</b> (7일 동안, 한 번만 사용 가능)</p><p>본인만 쓰는 링크이니 다른 사람에게 전달하지 마세요.</p><p>아이폰은 사파리에서 링크를 연 뒤 홈 화면에 추가하고, 그 아이콘에서 초대 코드를 넣어 주세요.</p>` });
  } catch (error) { mailed = false; }
  return { link, code, mailed };
}

export function inviteMember(ctx, me, p) {
  const email = cleanEmail(p.email);
  needFreeEmail(ctx, email);
  const member = { id: ctx.newId(), role: 'worker', name: cleanName(p.name), email, status: 'invited', wages: [cleanWage(p)], ...cleanWorkTerms(p), ...cleanHiredOn(p), createdAt: new Date(ctx.now()).toISOString() };
  ctx.store.insert('members', member);
  return sendInvite(ctx, member);
}

export function reinviteMember(ctx, me, p) {
  return sendInvite(ctx, findWorker(ctx, p.id));
}

export function saveMember(ctx, me, p) {
  const worker = findWorker(ctx, p.id);
  const email = cleanEmail(p.email);
  needFreeEmail(ctx, email, worker.id);
  const wage = cleanWage(p);
  const wages = [...worker.wages.filter((w) => w.from !== wage.from), wage];
  ctx.store.update('members', worker.id, { ...cleanProfile(p), ...cleanWorkTerms(p), ...cleanHiredOn(p), name: cleanName(p.name), email, wages });
}

// 기록은 남기고 접속만 막는다
export function leaveMember(ctx, me, p) {
  const worker = findWorker(ctx, p.id);
  ctx.store.update('members', worker.id, { status: 'left' });
  for (const table of ['devices', 'codes']) for (const r of ctx.store.all(table)) if (r.memberId === worker.id) ctx.store.remove(table, r.id);
}

export function saveProfile(ctx, me, p) {
  const email = cleanEmail(p.email);
  needFreeEmail(ctx, email, me.id);
  ctx.store.update('members', me.id, { ...cleanProfile(p), name: cleanName(p.name), email });
}
