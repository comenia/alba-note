// Google Apps Script 연결부: 시트에 저장하고 구글 계정으로 메일을 보낸다
import { TABLES, columnsOf, isArchive, encodeCell, decodeCell } from './schema.js';
import { issueCode } from './devices.js';
import { addOfficialRates } from '../core/pay-rates.js';
import { APP_URL } from '../config.js';
import { handleRequest } from './api.js';
import { archiveOldRows } from './archive.js';

// 표마다 한 번만 읽는다. 칸은 첫 줄의 이름으로 찾아서, 나중에 칸이 늘어도 예전 자료를 그대로 쓴다.
function sheetStore() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const cache = {};
  const create = (table, keys) => {
    const sheet = book.insertSheet(table);
    sheet.getRange(1, 1, sheet.getMaxRows(), keys.length).setNumberFormat('@');
    sheet.getRange(1, 1, 1, keys.length).setValues([keys]);
    sheet.setFrozenRows(1);
    return sheet;
  };
  const addColumns = (sheet, header, keys) => {
    const missing = keys.filter((k) => !header.includes(k));
    if (!missing.length) return header;
    const width = header.length + missing.length;
    if (sheet.getMaxColumns() < width) sheet.insertColumnsAfter(sheet.getMaxColumns(), width - sheet.getMaxColumns());
    sheet.getRange(1, header.length + 1, 1, missing.length).setValues([missing]);
    return [...header, ...missing];
  };
  const open = (table) => {
    if (cache[table]) return cache[table];
    const keys = Object.keys(columnsOf(table));
    const sheet = book.getSheetByName(table) || create(table, keys);
    const [first, ...rows] = sheet.getDataRange().getDisplayValues();
    const header = addColumns(sheet, first, keys);
    return (cache[table] = { sheet, header, rows: rows.map((r) => header.map((_, i) => r[i] ?? '')) });
  };
  const write = (t, index) => t.sheet.getRange(index + 2, 1, 1, t.header.length).setNumberFormat('@').setValues([t.rows[index]]);
  const indexOf = (t, id) => {
    const at = t.header.indexOf('id'), i = t.rows.findIndex((r) => r[at] === id);
    if (i < 0) throw new Error('row not found');
    return i;
  };
  const merge = (table, t, cells, patch) => t.header.map((k, i) => (k in patch && columnsOf(table)[k] ? encodeCell(columnsOf(table)[k], patch[k]) : cells[i] ?? ''));
  const addRows = (table, list) => {
    if (!list.length) return;
    const t = open(table), first = t.rows.length, cells = list.map((row) => merge(table, t, [], row));
    t.rows.push(...cells);
    const lack = t.rows.length + 1 - t.sheet.getMaxRows();
    if (lack > 0) t.sheet.insertRowsAfter(t.sheet.getMaxRows(), lack + 200);
    t.sheet.getRange(first + 2, 1, cells.length, t.header.length).setNumberFormat('@').setValues(cells);
  };
  return {
    archives: (table) => book.getSheets().map((s) => s.getName()).filter((name) => isArchive(name) && name.startsWith(`${table}_`)),
    insertMany: addRows,
    // 이어진 줄끼리 묶어 아래에서부터 지운다
    removeMany(table, ids) {
      const t = open(table), at = t.header.indexOf('id'), gone = new Set(ids);
      if (t.sheet.getMaxRows() <= t.rows.length + 1) t.sheet.insertRowsAfter(t.sheet.getMaxRows(), 10);
      for (let end = t.rows.length - 1; end >= 0; end--) {
        if (!gone.has(t.rows[end][at])) continue;
        let start = end;
        while (start > 0 && gone.has(t.rows[start - 1][at])) start--;
        t.sheet.deleteRows(start + 2, end - start + 1);
        end = start;
      }
      t.rows = t.rows.filter((r) => !gone.has(r[at]));
    },
    // 쓴 것을 시트에 모두 적고, 다음에는 시트에서 다시 읽게 한다
    sync() { SpreadsheetApp.flush(); for (const table of Object.keys(cache)) delete cache[table]; },
    all: (table) => {
      if (isArchive(table) && !cache[table] && !book.getSheetByName(table)) return [];
      const t = open(table);
      return t.rows.map((r) => Object.fromEntries(Object.entries(columnsOf(table)).map(([k, type]) => [k, decodeCell(type, r[t.header.indexOf(k)])])));
    },
    insert(table, row) { addRows(table, [row]); },
    update(table, id, patch) {
      const t = open(table), i = indexOf(t, id);
      t.rows[i] = merge(table, t, t.rows[i], patch);
      write(t, i);
    },
    remove(table, id) {
      const t = open(table), i = indexOf(t, id);
      // 마지막 줄까지 지우면 시트가 거부하므로 여유 줄을 먼저 만든다
      if (t.sheet.getMaxRows() <= 2) t.sheet.insertRowsAfter(t.sheet.getMaxRows(), 10);
      t.sheet.deleteRow(i + 2);
      t.rows.splice(i, 1);
    },
  };
}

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

function appsScriptContext() {
  const hash = (text) => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8).map((b) => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
  useSavedRates();
  return {
    store: sheetStore(),
    appUrl: APP_URL,
    now: () => Date.now(),
    newId: () => Utilities.getUuid().replace(/-/g, ''),
    randomInt: (max) => parseInt(hash(Utilities.getUuid() + Utilities.getUuid()).slice(0, 12), 16) % max,
    hash,
    log: (error) => console.error(error && error.stack ? error.stack : error),
    mail: ({ to, subject, html, replyTo, fromName }) => MailApp.sendEmail({ to, subject, htmlBody: html, ...(replyTo ? { replyTo } : {}), ...(fromName ? { name: fromName } : {}) }),
  };
}

// 앱에서 오는 요청. 저장은 섞이지 않게 한 번에 하나씩 하고, 보기만 하는 요청은 기다리지 않는다.
function doPost(e) {
  const reply = (body) => ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
  let request;
  try { request = JSON.parse(e.postData.contents); } catch (error) { return reply({ ok: false, error: '요청을 읽지 못했습니다.' }); }
  if (request && request.action === 'loadMonth') return reply(handleRequest(appsScriptContext(), request));
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return reply({ ok: false, error: '지금 사용이 많습니다. 다시 시도해 주세요.' });
  try {
    const response = handleRequest(appsScriptContext(), request);
    SpreadsheetApp.flush();
    return reply(response);
  } finally {
    lock.releaseLock();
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
  console.log('사장님 가입 코드: ' + issueCode(ctx, { id: 'operator', storeId: '' }, 'signup'));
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
    const moved = archiveOldRows(ctx);
    SpreadsheetApp.flush();
    const rates = fetchRates();
    console.log(`백업 완료: ${backup.getName()} / 옮긴 근무 ${moved.shifts}건, 명세서 ${moved.payslips}건 / 최저시급 ${rates ? '받음' : '받지 못함'}`);
  } finally {
    lock.releaseLock();
  }
}

// 운영자가 한 번 실행: 매달 자동 백업을 켜고 첫 백업을 만든다. 다시 실행해도 하나만 남는다.
function startMonthlyCare() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'monthlyCare').forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('monthlyCare').timeBased().onMonthDay(1).atHour(4).create();
  monthlyCare();
  console.log('매달 자동 백업을 켰습니다.');
}
