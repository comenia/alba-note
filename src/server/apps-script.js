// Google Apps Script 연결부: 시트에 저장하고 구글 계정으로 메일을 보낸다
import { TABLES, encodeCell, decodeCell } from './schema.js';
import { issueCode } from './devices.js';
import { APP_URL } from '../config.js';
import { handleRequest } from './api.js';

function sheetStore() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const cache = {};
  const open = (table) => {
    if (cache[table]) return cache[table];
    const keys = Object.keys(TABLES[table]);
    let sheet = book.getSheetByName(table);
    if (!sheet) {
      sheet = book.insertSheet(table);
      sheet.getRange(1, 1, sheet.getMaxRows(), keys.length).setNumberFormat('@');
      sheet.getRange(1, 1, 1, keys.length).setValues([keys]);
      sheet.setFrozenRows(1);
    }
    const last = sheet.getLastRow();
    const rows = last > 1 ? sheet.getRange(2, 1, last - 1, keys.length).getDisplayValues() : [];
    return (cache[table] = { sheet, keys, rows });
  };
  const toCells = (table, row) => open(table).keys.map((k) => encodeCell(TABLES[table][k], row[k]));
  const write = (t, index, cells) => t.sheet.getRange(index + 2, 1, 1, cells.length).setNumberFormat('@').setValues([cells]);
  const indexOf = (t, id) => {
    const i = t.rows.findIndex((r) => r[0] === id);
    if (i < 0) throw new Error('row not found');
    return i;
  };
  return {
    all: (table) => {
      const t = open(table);
      return t.rows.map((r) => Object.fromEntries(t.keys.map((k, i) => [k, decodeCell(TABLES[table][k], r[i])])));
    },
    insert(table, row) {
      const t = open(table), cells = toCells(table, row);
      t.rows.push(cells);
      if (t.rows.length + 1 > t.sheet.getMaxRows()) t.sheet.insertRowsAfter(t.sheet.getMaxRows(), 200);
      write(t, t.rows.length - 1, cells);
    },
    update(table, id, patch) {
      const t = open(table), i = indexOf(t, id);
      t.rows[i] = t.keys.map((k, c) => (k in patch ? encodeCell(TABLES[table][k], patch[k]) : t.rows[i][c]));
      write(t, i, t.rows[i]);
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

function appsScriptContext() {
  const hash = (text) => Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8).map((b) => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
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

// 앱에서 오는 요청. 동시에 저장해도 섞이지 않게 한 번에 하나씩 처리한다.
function doPost(e) {
  const reply = (body) => ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return reply({ ok: false, error: '지금 사용이 많습니다. 다시 시도해 주세요.' });
  try {
    const response = handleRequest(appsScriptContext(), JSON.parse(e.postData.contents));
    SpreadsheetApp.flush();
    return reply(response);
  } catch (error) {
    console.error(error);
    return reply({ ok: false, error: '요청을 읽지 못했습니다.' });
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
