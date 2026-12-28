// 완성된 Code.gs를 가짜 구글 환경에서 돌려 본다 (npm run build 뒤에 의미가 있다)
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createHash, randomUUID } from 'node:crypto';
import { bundle } from '../scripts/bundle.mjs';

const reads = []; // 시트에서 읽은 표
// 구글 임시 저장소처럼 한 칸에 100KB까지, UTF-8로 저장한다
function fakeCache() {
  const kept = new Map();
  const put = (k, v) => { const bytes = Buffer.from(v, 'utf8'); assert.ok(bytes.length <= 100000 && k.length <= 250); kept.set(k, bytes); };
  return { kept, put, putAll: (all) => Object.entries(all).forEach(([k, v]) => put(k, v)), remove: (k) => kept.delete(k), removeAll: (ks) => ks.forEach((k) => kept.delete(k)), getAll: (ks) => Object.fromEntries(ks.filter((k) => kept.has(k)).map((k) => [k, kept.get(k).toString('utf8')])) };
}
function fakeSheet(name) {
  let rows = [], max = 1000;
  return {
    rows: () => rows, getMaxColumns: () => 26, getDataRange: () => ({ getDisplayValues: () => { reads.push(name); return rows.map((x) => [...x]); } }),
    getMaxRows: () => max, getLastRow: () => rows.length, setFrozenRows() {}, insertRowsAfter(_, n) { max += n; },
    getName: () => name, deleteRows(n, k) { assert.ok(n >= 2 && n + k - 1 <= rows.length); rows.splice(n - 1, k); max -= k; assert.ok(max >= 2); },
    deleteRow(n) { assert.ok(n <= rows.length); rows.splice(n - 1, 1); max--; },
    getRange(r, c, h, w) {
      assert.ok(r + h - 1 <= max);
      const range = { setNumberFormat: () => range, getDisplayValues: () => rows.slice(r - 1, r - 1 + h).map((x) => x.slice(0, w)), setValues(v) { v.forEach((cells, i) => { assert.ok(cells.every((x) => typeof x === 'string') && cells.length === w); const row = (rows[r - 1 + i] ||= []); cells.forEach((x, k) => { row[c - 1 + k] = x; }); }); return range; } };
      return range;
    },
  };
}
test('Code.gs: setup → 사장 가입 → 초대 → 근무 → 발송', () => {
  const sheets = {}, logs = [], mails = [], copies = [], triggers = [], props = {};
  let ratesFile = '<html>404</html>';
  const text = (t) => ({ body: t, setMimeType() { return this; } });
  const quick = fakeCache();
  const env = vm.createContext({
    CacheService: { getScriptCache: () => quick },
    console: { log: (m) => logs.push(m), error: (m) => logs.push(m) },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: (n) => sheets[n] || null, insertSheet: (n) => (sheets[n] = fakeSheet(n)), getSheets: () => Object.values(sheets), copy: (n) => { copies.push([n, sheets.shifts.rows().length]); return { getName: () => n }; } }), flush() {} },
    Utilities: { DigestAlgorithm: {}, Charset: {}, getUuid: randomUUID, formatDate: () => '2026-12-27', computeDigest: (_, t) => [...createHash('sha256').update(t).digest()].map((b) => (b > 127 ? b - 256 : b)) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; } }) },
    UrlFetchApp: { fetch: (url) => { assert.ok(url.endsWith('/rates.json')); return { getContentText: () => ratesFile } } },
    ScriptApp: { getProjectTriggers: () => triggers, deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1), newTrigger: (n) => { const t = { getHandlerFunction: () => n, timeBased: () => t, onMonthDay: () => t, forSpreadsheet: () => t, onChange: () => t, atHour: () => t, create: () => triggers.push(t) }; return t; } },
    ContentService: { MimeType: {}, createTextOutput: text },
    MailApp: { getRemainingDailyQuota: () => 100, sendEmail: (m) => mails.push(m) },
  });
  vm.runInContext(bundle('src/server/apps-script.js'), env);
  env.setup();
  const code = logs[0].match(/: (\w{10})$/)[1];
  const ask = (action, payload, token) => { const r = JSON.parse(env.doPost({ postData: { contents: JSON.stringify({ action, payload, token }) } }).body); assert.ok(r.ok, r.error + logs.join()); return r.data; };
  let boss = '';
  // 무엇을 하든 복사본으로 본 내용과 시트에서 새로 읽은 내용이 같아야 한다
  const post = (action, payload, token) => {
    const data = ask(action, payload, token);
    if (boss) {
      const look = () => JSON.stringify(ask('loadMonth', { month: '2026-12' }, boss)), copy = look();
      quick.kept.clear();
      assert.equal(copy, look());
    }
    return data;
  };
  post('signUpStore', { code, name: '사장', email: 'b@b.com', storeName: '매장' });
  const { token } = post('connectDevice', { email: 'b@b.com', code: mails.at(-1).htmlBody.match(/>(\d{6})</)[1] });
  boss = token;
  const invite = post('inviteMember', { name: '민지', email: 'm@m.com', wage: 10320, wageFrom: '2026-12-01', deduction: 'none' }, token);
  const worker = post('joinWithInvite', { code: invite.code, name: '민지', phone: '010-1' });
  post('addShift', { date: '2026-12-08', start: '09:00', end: '10:01' }, worker.token);
  // 예전 시트처럼 칸을 빼도 다시 생기고 자료는 남는다
  const old = sheets.members.rows(), at = old[0].indexOf('hiredOn');
  old.forEach((row) => row.splice(at, 1));
  sheets.shifts.rows().forEach((row, i) => row.splice(5, 0, i ? '30' : 'breakMin'));
  const data = post('loadMonth', { month: '2026-12' }, token);
  assert.equal(data.shifts[0].end, '10:01'); assert.equal(data.members[0].phone, '010-1');
  assert.ok(post('sendPayslips', { month: '2026-12', memberIds: [data.members[0].id] }, token).results[0].ok);
  assert.equal(mails.at(-1).name, '매장'); assert.ok(mails.at(-1).htmlBody.includes('10,492원'));
  assert.equal(old[0].at(-1), 'hiredOn');
  post('addShift', { date: '2026-12-09', start: '09:00', end: '10:00', memo: '메모😀' }, worker.token);
  const [first, second] = post('loadMonth', { month: '2026-12' }, token).shifts;
  assert.equal(second.memo, '메모😀');
  post('requestEdit', { id: first.id, date: first.date, start: '09:00', end: '10:01', memo: '고침' }, token);
  assert.equal(post('loadMonth', { month: '2026-12' }, worker.token).edits[0].after.memo, '고침');
  post('requestEdit', { id: first.id, date: first.date, start: first.start, end: first.end, memo: first.memo }, token);
  // 다시 볼 때는 시트를 읽지 않고, 시트를 손으로 고치면 다시 읽는다
  ask('loadMonth', { month: '2026-12' }, token); reads.length = 0;
  ask('loadMonth', { month: '2026-12' }, token); assert.deepEqual(reads, []);
  const memoAt = sheets.shifts.rows()[0].indexOf('memo'), kept = sheets.shifts.rows()[2][memoAt];
  sheets.shifts.rows()[2][memoAt] = '손으로'; env.sheetChanged();
  assert.equal(ask('loadMonth', { month: '2026-12' }, token).shifts[1].memo, '손으로');
  sheets.shifts.rows()[2][memoAt] = kept; env.sheetChanged();
  // 최근 근무가 3개월 치 쌓여도 조각으로 나눠 담긴다
  const small = sheets.shifts.rows().length;
  for (let i = 0; i < 2000; i++) sheets.shifts.rows().push(sheets.shifts.rows()[1].map((x, k) => (k === 0 ? `many${i}` : x)));
  env.sheetChanged(); post('loadMonth', { month: '2026-12' }, token);
  ask('loadMonth', { month: '2026-12' }, token); reads.length = 0;
  assert.equal(ask('loadMonth', { month: '2026-12' }, token).shifts.length, 2002); assert.deepEqual(reads, []);
  sheets.shifts.rows().length = small; env.sheetChanged();
  // 매달 관리: 백업하고, 지난 기록은 연도별 표로 옮겨도 그대로 보인다
  for (let i = 0; i < 1200; i++) sheets.shifts.rows().splice(1 + (i % 2), 0, sheets.shifts.rows()[1].map((x, k) => (k === 0 ? `old${i}` : k === 3 ? `${2024 + (i % 2)}-03-0${1 + (i % 9)}` : x)));
  sheets.shifts.insertRowsAfter(0, 1200); env.sheetChanged();
  const seeOld = () => post('loadMonth', { month: '2025-03' }, token).shifts.map((x) => JSON.stringify(x)).sort();
  const before = seeOld();
  env.startMonthlyCare(); assert.equal(props.rates, undefined); // 받지 못해도 백업은 끝난다
  ratesFile = JSON.stringify({ years: { 2028: { minWage: 11100, pension: 5, health: 3.6, care: 13.9, employment: 1 } } });
  env.startMonthlyCare();
  post('loadMonth', { month: '2026-12' }, token); assert.equal(vm.runInContext('minWageOf(2028)', env), 11100);
  assert.deepEqual(triggers.map((t) => t.getHandlerFunction()), ['monthlyCare', 'sheetChanged']); assert.deepEqual(copies.map((c) => c[1]), [1203, 3]);
  assert.equal(sheets.shifts_2024.rows().length, 601); assert.equal(sheets.shifts_2025.rows().length, 601);
  assert.equal(before.length, 600); assert.deepEqual(seeOld(), before);
  assert.equal(post('loadMonth', { month: '2026-12' }, token).shifts.length, 2);
});
test('Code.gs에는 구글 편집기가 저장하지 못하는 ||= &&= ??= 문법이 없다', () => {
  assert.doesNotMatch(bundle('src/server/apps-script.js'), /(\|\||&&|\?\?)=/);
});
