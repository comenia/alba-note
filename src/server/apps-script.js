// Google Apps Script 연결부: 앱의 요청을 받고, 구글 계정으로 메일을 보내고, 매달 관리를 한다
import { TABLES } from './schema.js';
import { sheetStore } from './sheet-store.js';
import { createTableCache } from './table-cache.js';
import { issueCode } from './devices.js';
import { addOfficialRates } from '../core/pay-rates.js';
import { APP_URL } from '../config.js';
import { handleRequest } from './api.js';
import { archiveOldRows } from './archive.js';

// 앱 주소에 올려 둔 최신 최저임금과 요율을 받아 둔다. 실패하면 전에 받아 둔 것을 계속 쓴다.
function fetchRates() {
  try {
    const text = UrlFetchApp.fetch(APP_URL + 'rates.json').getContentText();
    JSON.parse(text);
    PropertiesService.getScriptProperties().setProperty('rates', text);
    return true;
  } catch (error) {
    console.error('요율을 받지 못했습니다. ' + error);
    return false;
  }
}
function useSavedRates() {
  try {
    const text = PropertiesService.getScriptProperties().getProperty('rates');
    if (text) addOfficialRates(JSON.parse(text));
  } catch (error) { console.error('받아 둔 요율을 읽지 못했습니다. ' + error); }
}

// 점주 화면 열쇠를 서명하는 값. 처음 쓸 때 만들고 밖으로 보내지 않는다.
function serverSecret() {
  const props = PropertiesService.getScriptProperties(), kept = props.getProperty('secret');
  if (kept) return kept;
  const made = Utilities.getUuid() + Utilities.getUuid();
  props.setProperty('secret', made);
  return made;
}

const tableCache = () => createTableCache(CacheService.getScriptCache(), Object.keys(TABLES), () => Utilities.getUuid());

function appsScriptContext() {
  const hash = (text) => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8).map((b) => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
  useSavedRates();
  return {
    store: sheetStore(tableCache()),
    appUrl: APP_URL,
    now: () => Date.now(),
    newId: () => Utilities.getUuid().replace(/-/g, ''),
    randomInt: (max) => parseInt(hash(Utilities.getUuid() + Utilities.getUuid()).slice(0, 12), 16) % max,
    hash,
    secret: serverSecret,
    log: (error) => console.error(error && error.stack ? error.stack : error),
    mail: ({ to, subject, html, replyTo, fromName }) => MailApp.sendEmail({ to, subject, htmlBody: html, ...(replyTo ? { replyTo } : {}), ...(fromName ? { name: fromName } : {}) }),
  };
}

// 앱에서 오는 요청. 저장은 섞이지 않게 한 번에 하나씩 하고, 보기만 하는 요청은 기다리지 않는다.
function doPost(e) {
  const reply = (body) => ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
  let request;
  try { request = JSON.parse(e.postData.contents); } catch (error) { return reply({ ok: false, error: '요청을 읽지 못했습니다.' }); }
  // 시트를 고치지 않는 요청
  if (request && ['loadMonth', 'loadPos'].includes(request.action)) return reply(handleRequest(appsScriptContext(), request));
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return reply({ ok: false, error: '지금 사용이 많습니다. 다시 시도해 주세요.' });
  const ctx = appsScriptContext();
  try {
    return reply(handleRequest(ctx, request));
  } finally {
    try { ctx.store.finish(); } finally { lock.releaseLock(); }
  }
}

function doGet() {
  return ContentService.createTextOutput('근무기록 서버가 켜져 있습니다.');
}

// 운영자가 실행: 표를 만들고 사장님들에게 나눠 줄 가입 코드를 실행 로그에 보여 준다.
// 다시 실행하면 새 코드가 나오고 이전 가입 코드는 쓸 수 없게 된다.
function setup() {
  const ctx = appsScriptContext();
  Object.keys(TABLES).forEach((table) => ctx.store.all(table));
  const code = issueCode(ctx, { id: 'operator', storeId: '' }, 'signup');
  ctx.store.finish();
  console.log('사장님 가입 코드: ' + code);
  console.log('오늘 남은 메일 발송 수: ' + MailApp.getRemainingDailyQuota());
}

// 매달 1일 새벽에 저절로 실행: 시트를 통째로 복사해 백업하고, 지난 기록을 연도별 표로 옮기고, 최신 최저시급을 받는다.
// 백업에 실패하면 여기서 멈추므로 기록은 옮기지 않는다.
function monthlyCare() {
  const lock = LockService.getScriptLock();
  lock.waitLock(60000);
  try {
    const ctx = appsScriptContext();
    const backup = SpreadsheetApp.getActiveSpreadsheet().copy('알바노트 백업 ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd'));
    let moved;
    try { moved = archiveOldRows(ctx); } finally { ctx.store.finish(); }
    const rates = fetchRates();
    console.log(`백업 완료: ${backup.getName()} / 옮긴 근무 ${moved.shifts}건, 명세서 ${moved.payslips}건 / 최저시급 ${rates ? '받음' : '받지 못함'}`);
  } finally {
    lock.releaseLock();
  }
}

// 시트를 손으로 고치면 저절로 실행: 복사본을 버리고 시트를 다시 읽게 한다
function sheetChanged() {
  tableCache().clear();
}

// 운영자가 한 번 실행: 매달 자동 백업을 켜고 첫 백업을 만든다. 다시 실행해도 하나만 남는다.
function startMonthlyCare() {
  ScriptApp.getProjectTriggers().filter((t) => ['monthlyCare', 'sheetChanged'].includes(t.getHandlerFunction())).forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('monthlyCare').timeBased().onMonthDay(1).atHour(4).create();
  ScriptApp.newTrigger('sheetChanged').forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet()).onChange().create();
  sheetChanged();
  const ctx = appsScriptContext();
  Object.keys(TABLES).forEach((table) => ctx.store.all(table)); // 새로 생긴 표와 칸을 미리 만든다
  monthlyCare();
  console.log('매달 자동 백업을 켰습니다.');
}
