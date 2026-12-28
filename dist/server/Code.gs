// ── src/server/schema.js ──
// 저장하는 표와 칸. 글자 외의 값은 형식을 적어 두면 저장·읽기 때 바뀐다.
const TABLES = {
  stores: { id: 'text', storeName: 'text', fiveOrMore: 'json', posOn: 'json', payday: 'number', rates: 'json', createdAt: 'text' },
  members: { id: 'text', storeId: 'text', role: 'text', name: 'text', email: 'text', phone: 'text', birth: 'text', bank: 'text', status: 'text', hiredOn: 'text', wages: 'json', weeklyMin: 'number', deduction: 'text', createdAt: 'text', pinHash: 'text', pinTries: 'number', pinLockedUntil: 'text' },
  devices: { id: 'text', storeId: 'text', memberId: 'text', tokenHash: 'text', label: 'text', createdAt: 'text', kind: 'text' },
  codes: { id: 'text', storeId: 'text', memberId: 'text', codeHash: 'text', kind: 'text', expiresAt: 'text', createdAt: 'text', tries: 'number' },
  shifts: { id: 'text', storeId: 'text', memberId: 'text', date: 'text', start: 'text', end: 'text', memo: 'text', createdBy: 'text', change: 'json', source: 'text' },
  punches: { id: 'text', storeId: 'text', memberId: 'text', date: 'text', start: 'text', at: 'text' },
  edits: { id: 'text', storeId: 'text', shiftId: 'text', memberId: 'text', date: 'text', by: 'text', at: 'text', before: 'json', after: 'json' },
  weeks: { id: 'text', storeId: 'text', memberId: 'text', weekStart: 'text' },
  adjustments: { id: 'text', storeId: 'text', memberId: 'text', month: 'text', label: 'text', amount: 'number' },
  payslips: { id: 'text', storeId: 'text', memberId: 'text', month: 'text', sentAt: 'text', net: 'number', slip: 'json' },
};

// 표 이름으로 칸을 찾는다. shifts_2026 같은 연도별 표는 shifts와 칸이 같다.
const isArchive = (table) => /_\d{4}$/.test(table);
const columnsOf = (table) => TABLES[table.replace(/_\d{4}$/, '')];

function encodeCell(type, value) {
  if (value === undefined || value === null) return '';
  return type === 'json' ? JSON.stringify(value) : String(value);
}
function decodeCell(type, text) {
  if (type === 'json') return text === '' ? null : JSON.parse(text);
  return type === 'number' ? Number(text || 0) : String(text);
}

// ── src/server/sheet-store.js ──
// 구글 시트를 표처럼 쓰는 저장소


// 표마다 한 번만 읽는다. 칸은 첫 줄의 이름으로 찾아서, 나중에 칸이 늘어도 예전 자료를 그대로 쓴다.
function sheetStore(quick) {
  let opened = null;
  const book = () => (opened = opened || SpreadsheetApp.getActiveSpreadsheet()); // 임시 저장소로 충분하면 시트를 열지 않는다
  const cache = {}, changed = new Set();
  let sheetOnly = false, unsure = false;
  // 시트에 적다가 실패하면 복사본을 만들지 않는다
  const writing = (work) => (...args) => { try { work(...args); } catch (error) { unsure = true; throw error; } };
  const create = (table, keys) => {
    const sheet = book().insertSheet(table);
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
  const readSheet = (table, toWrite = false) => {
    const keep = sheetOnly || toWrite ? () => {} : quick.beforeRead(table);
    const keys = Object.keys(columnsOf(table));
    const sheet = book().getSheetByName(table) || create(table, keys);
    const [first, ...rows] = sheet.getDataRange().getDisplayValues();
    const header = addColumns(sheet, first, keys);
    cache[table] = { sheet, header, rows: rows.map((r) => header.map((_, i) => r[i] ?? '')) };
    keep([header, ...cache[table].rows]);
    return cache[table];
  };
  const open = (table) => {
    if (cache[table]) return cache[table];
    const copy = sheetOnly ? null : quick.read(table);
    if (!copy) return readSheet(table);
    return (cache[table] = { sheet: null, header: copy[0], rows: copy.slice(1) });
  };
  // 고칠 표는 줄 번호가 정확해야 하므로 복사본이 아니라 시트를 읽는다
  const openToWrite = (table) => {
    if (!changed.has(table)) { changed.add(table); quick.beforeWrite(table); }
    return cache[table]?.sheet ? cache[table] : readSheet(table, true);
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
    const t = openToWrite(table), first = t.rows.length, cells = list.map((row) => merge(table, t, [], row));
    t.rows.push(...cells);
    const lack = t.rows.length + 1 - t.sheet.getMaxRows();
    if (lack > 0) t.sheet.insertRowsAfter(t.sheet.getMaxRows(), lack + 200);
    t.sheet.getRange(first + 2, 1, cells.length, t.header.length).setNumberFormat('@').setValues(cells);
  };
  return {
    archives: (table) => book().getSheets().map((s) => s.getName()).filter((name) => isArchive(name) && name.startsWith(`${table}_`)),
    insertMany: writing(addRows),
    // 이어진 줄끼리 묶어 아래에서부터 지운다
    removeMany: writing((table, ids) => {
      const t = openToWrite(table), at = t.header.indexOf('id'), gone = new Set(ids);
      if (t.sheet.getMaxRows() <= t.rows.length + 1) t.sheet.insertRowsAfter(t.sheet.getMaxRows(), 10);
      for (let end = t.rows.length - 1; end >= 0; end--) {
        if (!gone.has(t.rows[end][at])) continue;
        let start = end;
        while (start > 0 && gone.has(t.rows[start - 1][at])) start--;
        t.sheet.deleteRows(start + 2, end - start + 1);
        end = start;
      }
      t.rows = t.rows.filter((r) => !gone.has(r[at]));
    }),
    // 쓴 것을 시트에 모두 적고, 다음에는 시트에서 다시 읽게 한다
    sync() { SpreadsheetApp.flush(); sheetOnly = true; for (const table of Object.keys(cache)) delete cache[table]; },
    // 고친 것을 시트에 모두 적은 뒤 복사본을 새로 바꾼다
    finish() {
      if (!changed.size) return;
      SpreadsheetApp.flush();
      for (const table of changed) if (cache[table] && !unsure) quick.afterWrite(table, [cache[table].header, ...cache[table].rows]);
      changed.clear();
    },
    all: (table) => {
      if (isArchive(table) && !cache[table] && !book().getSheetByName(table)) return [];
      const t = open(table);
      return t.rows.map((r) => Object.fromEntries(Object.entries(columnsOf(table)).map(([k, type]) => [k, decodeCell(type, r[t.header.indexOf(k)])])));
    },
    insert: writing((table, row) => addRows(table, [row])),
    update: writing((table, id, patch) => {
      const t = openToWrite(table), i = indexOf(t, id);
      t.rows[i] = merge(table, t, t.rows[i], patch);
      write(t, i);
    }),
    remove: writing((table, id) => {
      const t = openToWrite(table), i = indexOf(t, id);
      // 마지막 줄까지 지우면 시트가 거부하므로 여유 줄을 먼저 만든다
      if (t.sheet.getMaxRows() <= 2) t.sheet.insertRowsAfter(t.sheet.getMaxRows(), 10);
      t.sheet.deleteRow(i + 2);
      t.rows.splice(i, 1);
    }),
  };
}

// ── src/server/table-cache.js ──
// 표를 구글의 임시 저장소에 복사해 두고 시트 대신 읽는다. 시트는 표 하나 읽는 데 0.3초쯤 걸린다.
// 표마다 판 번호가 있다. 고치면 새 번호로 바꾸므로, 고치는 사이에 읽은 옛 내용은 다시 쓰이지 않는다.
const KEEP = 3600; // 초
const PIECE = 30000; // 한 칸은 100KB까지라, 한글이어도 넘지 않게 나눈다
const MAX_PIECES = 60;

// 이모지가 조각 사이에서 잘려 깨지지 않게 \\u 글자로 바꾼다
const plain = (text) => text.replace(/[\ud800-\udfff]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`);
const versionKey = (table) => `v:${table}`;

function createTableCache(cache, names, newId) {
  let versions = null, firsts = {};

  // 모든 표의 판 번호와 첫 조각을 두 번의 요청으로 받는다
  function start() {
    if (versions) return;
    versions = cache.getAll(names.map(versionKey));
    const keys = names.filter((t) => versions[versionKey(t)]).map((t) => `${t}:${versions[versionKey(t)]}:0`);
    firsts = keys.length ? cache.getAll(keys) : {};
  }

  // 임시 저장소가 고장 나도 시트로 계속 쓴다
  const orElse = (work, fallback) => { try { return work(); } catch (error) { return fallback; } };

  // 없거나 조각이 빠졌으면 null
  function read(table) {
    if (!names.includes(table)) return null;
    start();
    const base = `${table}:${versions[versionKey(table)]}`, first = firsts[`${base}:0`];
    if (!first) return null;
    const cut = first.indexOf('|'), count = Number(first.slice(0, cut));
    const keys = Array.from({ length: count - 1 }, (_, i) => `${base}:${i + 1}`), rest = keys.length ? cache.getAll(keys) : {};
    if (keys.some((k) => rest[k] === undefined)) return null;
    return JSON.parse(first.slice(cut + 1) + keys.map((k) => rest[k]).join(''));
  }

  function put(table, version, value) {
    const text = plain(JSON.stringify(value)), pieces = {}, count = Math.ceil(text.length / PIECE);
    if (count > MAX_PIECES) return;
    for (let i = 0; i < count; i++) pieces[`${table}:${version}:${i}`] = (i ? '' : `${count}|`) + text.slice(i * PIECE, (i + 1) * PIECE);
    cache.putAll(pieces, KEEP);
  }

  return {
    read: (table) => orElse(() => read(table), null),
    // 시트에서 읽기 전에 부른다. 판 번호를 먼저 정해 두어야 그 뒤에 고친 것이 이긴다.
    // 돌려준 함수로 읽은 내용을 넣는다.
    beforeRead: (table) => orElse(() => {
      if (!names.includes(table)) return () => {};
      start();
      const key = versionKey(table);
      if (!versions[key]) { versions[key] = newId(); cache.put(key, versions[key], KEEP); }
      return (value) => orElse(() => put(table, versions[key], value));
    }, () => {}),
    // 고치기 전에 부른다. 도중에 멈춰도 옛 내용이 남지 않는다.
    beforeWrite(table) { if (names.includes(table)) cache.remove(versionKey(table)); },
    // 시트에 다 적은 뒤에 부른다
    afterWrite(table, value) {
      if (!names.includes(table)) return;
      const version = newId();
      orElse(() => { put(table, version, value); cache.put(versionKey(table), version, KEEP); });
    },
    clear() { cache.removeAll(names.map(versionKey)); },
  };
}

// ── src/core/html.js ──
// 화면과 메일에 넣는 글자를 안전하게 바꾼다
const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]);

// ── src/core/time.js ──
// 날짜(YYYY-MM-DD)·시각(HH:MM)을 분 단위로 다루는 도구

const pad2 = (n) => String(n).padStart(2, '0');

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function addDays(date, days) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// 0=일요일 … 6=토요일
function dayOfWeek(date) {
  return new Date(date + 'T00:00:00Z').getUTCDay();
}

// 한 주는 월요일에 시작해 일요일에 끝난다
function weekStartOf(date) {
  return addDays(date, -((dayOfWeek(date) + 6) % 7));
}

function addMonths(month, count) {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + m - 1 + count;
  return `${Math.floor(total / 12)}-${pad2((total % 12) + 1)}`;
}

function daysInMonth(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function monthDates(month) {
  return Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${pad2(i + 1)}`);
}

// 월을 걸치는 주까지 계산하도록 앞뒤 한 주를 더한 범위
function monthRange(month) {
  return { from: addDays(`${month}-01`, -7), to: addDays(`${month}-${pad2(daysInMonth(month))}`, 7) };
}

// 급여일: 근무한 달의 다음 달 n일 (말일보다 크면 말일)
function paydayOf(month, day) {
  const next = addMonths(month, 1);
  return `${next}-${pad2(Math.min(day, daysInMonth(next)))}`;
}

// 서버가 어디에 있든 한국 날짜로 본다
const koreaDate = (now) => new Date(now + 9 * 3600000).toISOString().slice(0, 10);
const koreaTime = (now) => new Date(now + 9 * 3600000).toISOString().slice(11, 16);

function isDate(text) {
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !isNaN(Date.parse(text)) && addDays(text, 0) === text;
}
const isTime = (text) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);
const isMonth = (text) => /^\d{4}-(0[1-9]|1[0-2])$/.test(text);

function formatMinutes(min) {
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${m}분`;
  return m ? `${h}시간 ${m}분` : `${h}시간`;
}
// 저장된 시각(ISO)을 한국 시각으로: 12월 28일 (월) 06:15
function formatMoment(iso) {
  const korea = new Date(Date.parse(iso) + 9 * 3600000).toISOString();
  return `${formatDay(korea.slice(0, 10))} ${korea.slice(11, 16)}`;
}
const formatShort = (min) => `${Math.floor(min / 60)}:${pad2(min % 60)}`;
const formatWon = (won) => `${String(Math.round(won)).replace(/\B(?=(\d{3})+$)/g, ',')}원`;
const formatMonth = (month) => `${Number(month.slice(0, 4))}년 ${Number(month.slice(5))}월`;
function formatDay(date) {
  return `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일 (${'일월화수목금토'[dayOfWeek(date)]})`;
}

// 숫자만 눌러 적은 시각을 HH:MM으로 바꾼다. 907→09:07, 1430→14:30, 9→09:00. 시각이 아니면 빈 글자.
function readTime(text) {
  const digits = String(text ?? '').replace(/\D/g, '');
  if (!digits || digits.length > 4) return '';
  const [h, m] = digits.length <= 2 ? [digits, '0'] : [digits.slice(0, -2), digits.slice(-2)];
  const time = `${pad2(Number(h) === 24 && Number(m) === 0 ? 0 : Number(h))}:${pad2(Number(m))}`;
  return isTime(time) ? time : '';
}

// 더 누를 숫자가 없는지. 3~9로 시작하면 세 자리로 끝난다(907).
function isTimeComplete(text) {
  const digits = String(text ?? '').replace(/\D/g, '');
  return digits.length === 4 || (digits.length === 3 && digits[0] >= '3');
}

// ── src/core/shift-time.js ──
// 근무 한 건의 길이와 야간 시간 계산


const DAY = 1440;

// 끝 시각이 시작보다 이르거나 같으면 다음 날 끝난 것으로 본다
function shiftSpan(shift) {
  const start = toMinutes(shift.start);
  let end = toMinutes(shift.end);
  if (end <= start) end += DAY;
  return { start, end, gross: end - start };
}

// 출근부터 퇴근까지 전부 근무시간으로 본다
function shiftNet(shift) {
  return shiftSpan(shift).gross;
}

// 22:00~06:00과 겹치는 분
function shiftNight(shift) {
  const { start, end } = shiftSpan(shift);
  const overlap = (a, b) => Math.max(0, Math.min(end, b) - Math.max(start, a));
  return overlap(0, 360) + overlap(1320, DAY + 360) + overlap(DAY + 1320, DAY * 2);
}

function shiftsOverlap(a, b, dayGap) {
  const x = shiftSpan(a), y = shiftSpan(b), shift = dayGap * DAY;
  return x.start < y.end + shift && y.start + shift < x.end;
}

// ── src/server/validate.js ──
// 들어온 값 검사. 문제가 있으면 사용자에게 보여 줄 문장으로 알린다.



class UserError extends Error {}
function need(ok, message) { if (!ok) throw new UserError(message); }

// 시트가 수식으로 읽지 않도록 앞의 = + - @ 를 뗀다
function cleanText(value, max = 60) {
  return String(value ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().replace(/^[=+\-@\s]+/, '').slice(0, max);
}
function cleanEmail(value) {
  const email = String(value ?? '').trim().toLowerCase();
  need(/^[a-z0-9_][^\s@,;<>"]*@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email) && email.length < 120, '이메일 주소를 확인해 주세요.');
  return email;
}
function cleanName(value) {
  const name = cleanText(value, 30);
  need(name, '이름을 입력해 주세요.');
  return name;
}
function cleanInt(value, min, max, message) {
  const n = Number(value);
  need(Number.isInteger(n) && n >= min && n <= max, message);
  return n;
}
function cleanDate(value) { need(isDate(String(value)), '날짜를 확인해 주세요.'); return value; }
function cleanMonth(value) { need(isMonth(String(value)), '월을 확인해 주세요.'); return value; }

// 알바생 본인이 채우는 정보
function cleanProfile(p) {
  if (p.birth) cleanDate(p.birth);
  return { phone: cleanText(p.phone, 20), birth: p.birth || '', bank: cleanText(p.bank, 60) };
}

function cleanShift(p) {
  need(isTime(String(p.start)) && isTime(String(p.end)), '시작과 끝 시각을 입력해 주세요.');
  need(p.start !== p.end, '시작과 끝 시각이 같습니다.');
  const shift = { date: cleanDate(p.date), start: p.start, end: p.end, memo: cleanText(p.memo) };
  need(shiftSpan(shift).gross <= 960, '한 번에 16시간까지만 입력할 수 있습니다.');
  return shift;
}

// ── src/core/pay-rates.js ──
// 해마다 바뀌는 최저임금과 근로자 부담 보험 요율. 새해에는 정부 고시를 확인해 여기에 한 줄 추가한다.
// 빌드하면 docs/rates.json으로도 나가고, 구글 서버가 매달 그 파일을 읽어 가므로 서버 코드를 바꾸지 않아도 된다.
// 2027 최저임금 10,700원은 2026-08-05 확정 고시.
// 2027 고용보험은 1.0% 인상안이 아직 공포 전이라 0.9%로 둔다(2026-12-27 확인).
const RATES_BY_YEAR = {
  2026: { minWage: 10320, pension: 4.75, health: 3.595, care: 13.14, employment: 0.9 },
  2027: { minWage: 10700, pension: 5.0, health: 3.595, care: 13.9, employment: 0.9 },
};

// 국민연금 기준소득월액 하한·상한 (적용 시작 월 순서)
const PENSION_LIMITS = [
  { from: '2025-07', min: 400000, max: 6370000 },
  { from: '2026-07', min: 410000, max: 6590000 },
];

// 서버가 받아 온 요율을 더한다. 모양이 이상하거나 최저임금이 전해보다 낮거나 30% 넘게 오른 해부터는 쓰지 않는다.
function addOfficialRates({ years = {}, pensionLimits = [] } = {}) {
  for (const year of Object.keys(years).map(Number).sort((a, b) => a - b)) {
    const next = years[year], before = RATES_BY_YEAR[year - 1];
    if (!before) continue;
    const percentsOk = ['pension', 'health', 'care', 'employment'].every((k) => typeof next[k] === 'number' && next[k] >= 0 && next[k] < 30);
    if (!percentsOk || !Number.isInteger(next.minWage) || next.minWage < before.minWage || next.minWage > before.minWage * 1.3) return;
    RATES_BY_YEAR[year] = next;
  }
  for (const l of pensionLimits) if (/^\d{4}-\d{2}$/.test(l.from) && l.min > 0 && l.max > l.min && !PENSION_LIMITS.some((p) => p.from >= l.from)) PENSION_LIMITS.push(l);
}

// 그해 최저임금. 고시를 확인하지 못했고 사장님도 적지 않은 해는 0
function minWageOf(year, overrides = {}) {
  return Math.max(RATES_BY_YEAR[year]?.minWage || 0, overrides?.[year]?.minWage || 0);
}

function ratesFor(year, overrides = {}) {
  const years = Object.keys(RATES_BY_YEAR).map(Number);
  const nearest = Math.max(Math.min(...years), Math.min(Number(year), Math.max(...years)));
  return { ...RATES_BY_YEAR[nearest], ...(overrides[year] || {}) };
}

function pensionBase(pay, month) {
  const limit = PENSION_LIMITS.filter((l) => l.from <= month).pop() || PENSION_LIMITS[0];
  return Math.min(limit.max, Math.max(limit.min, Math.floor(pay / 1000) * 1000));
}

// ── src/core/deductions.js ──
// 공제 방식별 공제 항목 계산 (원 단위, 10원 미만 버림)


const DEDUCTION_TYPES = {
  none: '공제 없음',
  biz33: '3.3% 공제',
  employment: '고용보험만',
  insured: '4대보험',
};

// 요율을 정수로 바꿔 곱해 소수 오차를 막는다
function percentOf(amount, percent) {
  return Math.floor((amount * Math.round(percent * 10000)) / 1000000 / 10) * 10;
}

function deductionsFor(type, pay, month, overrides) {
  if (pay <= 0) return [];
  const rate = ratesFor(month.slice(0, 4), overrides);
  const line = (label, amount, how) => ({ label, amount, how });

  if (type === 'biz33') {
    const income = percentOf(pay, 3);
    return [line('소득세', income, '지급액의 3%'), line('지방소득세', percentOf(income, 10), '소득세의 10%')];
  }
  const employment = line('고용보험', percentOf(pay, rate.employment), `지급액의 ${rate.employment}%`);
  if (type === 'employment') return [employment];
  if (type === 'insured') {
    const health = percentOf(pay, rate.health);
    return [
      line('국민연금', percentOf(pensionBase(pay, month), rate.pension), `기준소득월액의 ${rate.pension}%`),
      line('건강보험', health, `지급액의 ${rate.health}%`),
      line('장기요양보험', percentOf(health, rate.care), `건강보험료의 ${rate.care}%`),
      employment,
    ];
  }
  return [];
}

// ── src/server/settings.js ──
// 매장 설정 읽기와 저장



function readSettings(ctx) {
  const { id, createdAt, ...settings } = ctx.store.all('stores').find((s) => s.id === ctx.storeId);
  return { ...settings, rates: settings.rates || {} };
}

function cleanRates(input) {
  const values = {};
  for (const key of ['minWage', 'pension', 'health', 'care', 'employment']) {
    const n = Number(input[key]);
    need(Number.isFinite(n) && n >= 0 && n < (key === 'minWage' ? 1000000 : 100), '요율 숫자를 확인해 주세요.');
    values[key] = n;
  }
  // 고시된 값과 다른 것만 매장 값으로 남긴다. 그대로 저장하면 나중에 새로 고시된 값이 가려진다.
  const year = cleanInt(input.year, 2020, 2100, '연도를 확인해 주세요.'), official = ratesFor(year);
  return { [year]: Object.fromEntries(Object.entries(values).filter(([key, n]) => n !== official[key])) };
}

function saveSettings(ctx, me, p) {
  // 포스에서 포스 출퇴근을 끄면 다시 켤 화면이 없으므로 폰에서만 바꾼다
  const posOn = me.viaPos ? undefined : p.posOn;
  ctx.store.update('stores', ctx.storeId, {
    storeName: cleanName(p.storeName),
    fiveOrMore: Boolean(p.fiveOrMore),
    ...(posOn === undefined ? {} : { posOn: Boolean(posOn) }),
    payday: cleanInt(p.payday, 1, 31, '급여일을 골라 주세요.'),
    rates: { ...readSettings(ctx).rates, ...(p.rates ? cleanRates(p.rates) : {}) },
  });
}

// ── src/server/members.js ──
// 알바생 초대와 정보 수정






function findWorker(ctx, id) {
  const worker = ctx.store.all('members').find((m) => m.id === id && m.role === 'worker');
  need(worker, '알바생을 찾을 수 없습니다.');
  return worker;
}

function cleanWorkTerms(p) {
  need(p.deduction in DEDUCTION_TYPES, '공제 방식을 골라 주세요.');
  return { deduction: p.deduction, weeklyMin: cleanInt(p.weeklyMin || 0, 0, 3120, '주 근무시간을 확인해 주세요.') };
}
function needFreeEmail(ctx, email, exceptId) {
  need(!email || !ctx.store.all('members').some((m) => m.email === email && m.id !== exceptId && m.status !== 'left'), '이미 등록된 이메일입니다.');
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

function inviteMember(ctx, me, p) {
  const email = cleanEmail(p.email);
  needFreeEmail(ctx, email);
  const member = { id: ctx.newId(), role: 'worker', name: cleanName(p.name), email, status: 'invited', wages: [cleanWage(p)], ...cleanWorkTerms(p), ...cleanHiredOn(p), createdAt: new Date(ctx.now()).toISOString() };
  ctx.store.insert('members', member);
  return sendInvite(ctx, member);
}

// 폰 없이 포스만 쓰는 알바생. 이메일은 명세서를 받을 때만 있으면 된다.
function addPosWorker(ctx, me, p) {
  const email = p.email ? cleanEmail(p.email) : '';
  needFreeEmail(ctx, email);
  ctx.store.insert('members', { id: ctx.newId(), role: 'worker', name: cleanName(p.name), email, status: 'pos', wages: [cleanWage(p)], ...cleanWorkTerms(p), ...cleanHiredOn(p), createdAt: new Date(ctx.now()).toISOString() });
}

function reinviteMember(ctx, me, p) {
  const worker = findWorker(ctx, p.id);
  need(worker.email, '이메일을 먼저 저장해 주세요.');
  return sendInvite(ctx, worker);
}

function saveMember(ctx, me, p) {
  const worker = findWorker(ctx, p.id);
  const email = !p.email && worker.status === 'pos' ? '' : cleanEmail(p.email);
  needFreeEmail(ctx, email, worker.id);
  const wage = cleanWage(p);
  const wages = [...worker.wages.filter((w) => w.from !== wage.from), wage];
  ctx.store.update('members', worker.id, { ...cleanProfile(p), ...cleanWorkTerms(p), ...cleanHiredOn(p), name: cleanName(p.name), email, wages });
}

// 기록은 남기고 접속만 막는다
function leaveMember(ctx, me, p) {
  const worker = findWorker(ctx, p.id);
  need(!ctx.store.all('punches').some((x) => x.memberId === worker.id), '포스에 퇴근을 안 찍은 기록이 있습니다. 달력에서 먼저 정리해 주세요.');
  ctx.store.update('members', worker.id, { status: 'left' });
  for (const table of ['devices', 'codes']) for (const r of ctx.store.all(table)) if (r.memberId === worker.id) ctx.store.remove(table, r.id);
}

function saveProfile(ctx, me, p) {
  const email = cleanEmail(p.email);
  needFreeEmail(ctx, email, me.id);
  ctx.store.update('members', me.id, { ...cleanProfile(p), name: cleanName(p.name), email });
}

// ── src/server/pin.js ──
// 포스에서 본인을 확인하는 PIN 4자리. 처음 쓸 때 본인이 정하고, 5번 틀리면 10분 동안 막는다.



const MAX_TRIES = 5, REST = 10 * 60000;
const hashPin = (ctx, id, pin) => ctx.hash(`${id}:${pin}`);
const isDigits = (value, count) => new RegExp(`^\\d{${count}}$`).test(String(value ?? ''));
function savePin(ctx, id, pin) {
  ctx.store.update('members', id, { pinHash: hashPin(ctx, id, pin), pinTries: 0, pinLockedUntil: '' });
}

// 틀리면 멈춘다. help는 막혔을 때 다른 방법을 알려 주는 문장이다.
function verifyPin(ctx, member, pin, help) {
  const resting = member.pinLockedUntil && Date.parse(member.pinLockedUntil) > ctx.now();
  need(!resting, `여러 번 틀렸습니다. 10분 뒤 다시 하거나 ${help}`);
  const right = member.pinHash === hashPin(ctx, member.id, pin), tries = right ? 0 : member.pinTries + 1, lock = tries >= MAX_TRIES;
  if (!right || member.pinTries) ctx.store.update('members', member.id, { pinTries: lock ? 0 : tries, pinLockedUntil: lock ? new Date(ctx.now() + REST).toISOString() : '' });
  need(right, lock ? '5번 틀려 10분 동안 쓸 수 없습니다.' : `번호가 맞지 않습니다. ${MAX_TRIES - tries}번 더 틀리면 10분 동안 막힙니다.`);
}

// 알바생 PIN이 맞으면 그 사람을 돌려준다. 정한 PIN이 없으면 지금 것으로 정한다.
function checkPin(ctx, p) {
  const worker = findWorker(ctx, p.id);
  need(isDigits(p.pin, 4), 'PIN은 숫자 4자리입니다.');
  need(worker.status !== 'left', '퇴사한 알바생입니다.');
  if (worker.pinHash) verifyPin(ctx, worker, p.pin, '사장님께 PIN을 지워 달라고 하세요.');
  else { need(p.first, 'PIN이 지워졌습니다. 새 PIN을 정해 주세요.'); savePin(ctx, worker.id, p.pin); }
  return worker;
}

function changePin(ctx, p) {
  need(isDigits(p.next, 4), 'PIN은 숫자 4자리입니다.');
  savePin(ctx, checkPin(ctx, p).id, p.next);
}

// 사장님이 지우면 다음에 포스에서 새로 정한다
function clearPin(ctx, me, p) {
  ctx.store.update('members', findWorker(ctx, p.id).id, { pinHash: '', pinTries: 0, pinLockedUntil: '' });
}

// 화면으로 보낼 때 PIN 정보는 있는지 없는지만 알려 준다
function hidePin({ pinHash, pinTries, pinLockedUntil, ...member }) {
  return { ...member, hasPin: Boolean(pinHash) };
}

// ── src/server/owner-pos.js ──
// 포스의 "점주 전용": 비밀번호를 넣으면 1시간짜리 열쇠를 준다.
// 포스는 알바생도 쓰는 기기라, 사장님 계정을 다른 폰으로 옮기거나 이메일을 바꾸는 일은 할 수 없다.



const KIND = 'pos-owner', LIFE = 3600000;
const PHONE_ONLY = ['makeMoveCode', 'saveProfile'];

const storeOwner = (ctx) => ctx.store.all('members').find((m) => m.role === 'owner' && m.status === 'active');
// 전에 시트에 적던 점주 화면 열쇠. 이제 쓰지 않는다.
const isOwnerPos = (device) => device.kind === KIND;
const canUse = (me, action) => !me.viaPos || !PHONE_ONLY.includes(action);
const hasOwnerPin = (ctx) => Boolean(storeOwner(ctx)?.pinHash);

// 시트에 적지 않고 서버만 아는 값으로 서명한다. 시트에 적으면 여는 데 2초쯤 더 걸린다.
// 비밀번호를 바꾸거나 포스를 끊으면 서명이나 포스가 맞지 않아 저절로 못 쓰게 된다.
const signOwnerPos = (ctx, owner, posId, until) => ctx.hash([ctx.secret(), KIND, owner.id, posId, until, owner.pinHash].join(':'));
function startOwnerPos(ctx, owner) {
  const until = ctx.now() + LIFE;
  return { token: [KIND, owner.id, ctx.posId, until, signOwnerPos(ctx, owner, ctx.posId, until)].join('.') };
}
const isOwnerPosToken = (token) => String(token).startsWith(`${KIND}.`);
function ownerByPosToken(ctx, token) {
  const [, id, posId, until, sign] = String(token).split('.');
  const owner = ctx.store.all('members').find((m) => m.id === id && m.role === 'owner' && m.status === 'active');
  if (!owner?.pinHash || !(Number(until) > ctx.now()) || sign !== signOwnerPos(ctx, owner, posId, until)) return null;
  const pos = ctx.store.all('devices').some((d) => d.id === posId && d.kind === 'pos' && d.storeId === owner.storeId);
  const isOn = ctx.store.all('stores').some((s) => s.id === owner.storeId && s.posOn);
  return pos && isOn ? { ...owner, deviceId: posId, viaPos: true } : null;
}

// 폰에서는 바로 정하고, 포스에서는 지금 비밀번호를 먼저 확인한다. 열려 있던 점주 화면은 모두 잠긴다.
function setOwnerPin(ctx, me, p) {
  need(isDigits(p.pin, 6), '점주 비밀번호는 숫자 6자리입니다.');
  if (me.viaPos) verifyPin(ctx, me, p.old, '점주 전용에서 "비밀번호를 잊었어요"를 누르세요.');
  savePin(ctx, me.id, p.pin);
}

function openOwner(ctx, p) {
  const owner = storeOwner(ctx);
  need(owner?.pinHash, '점주 비밀번호를 먼저 정해 주세요.');
  need(isDigits(p.pin, 6), '점주 비밀번호는 숫자 6자리입니다.');
  verifyPin(ctx, owner, p.pin, '"비밀번호를 잊었어요"를 누르세요.');
  return startOwnerPos(ctx, owner);
}
// 예전 화면이 잠글 때 부른다. 열쇠를 시트에 두지 않으므로 할 일이 없다.
const lockOwner = () => {};

// ── src/server/devices.js ──
// 폰 기억하기: 등록한 폰에 임의의 열쇠를 주고, 서버에는 열쇠의 해시만 남긴다




const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const HOUR = 3600000;
const LIFETIME = { signup: 24 * 365 * HOUR, invite: 24 * 7 * HOUR, move: HOUR * 24, device: HOUR / 6, pos: HOUR / 6 };
const MAX_DEVICES = 3; // 아이폰은 카카오톡·사파리·홈 화면 앱이 따로 등록되므로 한 사람이 3곳까지 연결한다

function codeText(ctx, kind) {
  const digits = { device: 6, pos: 8 }[kind], letters = digits ? '0123456789' : CODE_LETTERS;
  return Array.from({ length: digits || 10 }, () => letters[ctx.randomInt(letters.length)]).join('');
}

// 같은 종류의 이전 코드는 지우고 새 코드를 만든다
function issueCode(ctx, member, kind) {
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
function registerDevice(ctx, member, label, alone = false) {
  const mine = ctx.store.all('devices').filter((d) => d.memberId === member.id && !d.kind);
  const keep = alone ? 0 : MAX_DEVICES - 1;
  for (const old of mine.slice(0, Math.max(0, mine.length - keep))) ctx.store.remove('devices', old.id);
  const token = ctx.newId() + ctx.newId();
  ctx.store.insert('devices', { id: ctx.newId(), memberId: member.id, storeId: member.storeId, tokenHash: ctx.hash(token), label: cleanText(label, 40), createdAt: new Date(ctx.now()).toISOString() });
  return { token };
}

function memberByToken(ctx, token) {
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

function findCode(ctx, text, kinds) {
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

function joinWithInvite(ctx, p) {
  const { code, member, used } = readInvite(ctx, p.code);
  need(!used, '이미 등록에 쓴 초대입니다. "폰을 바꿨어요"에서 이메일로 연결해 주세요.');
  // 비워 둔 칸은 저장된 값을 그대로 둔다
  const filled = Object.fromEntries(Object.entries(cleanProfile(p)).filter(([, value]) => value));
  ctx.store.update('members', member.id, { ...filled, name: cleanName(p.name), status: 'active' });
  ctx.store.update('codes', code.id, { tries: 1 });
  return registerDevice(ctx, member, p.label);
}

// 아이폰: 사파리에서 쓰던 사람이 홈 화면 앱으로 옮겨 갈 때 한 번 쓰는 코드
function makeMoveCode(ctx, me) {
  return { code: issueCode(ctx, me, 'move') };
}
function redeemMoveCode(ctx, p) {
  const code = findCode(ctx, p.code, ['move']);
  const member = ctx.store.all('members').find((m) => m.id === code.memberId && m.status === 'active');
  need(member, '이 코드는 더 이상 쓸 수 없습니다.');
  ctx.store.remove('codes', code.id);
  return registerDevice(ctx, member, p.label);
}

// 링크를 가진 누구나 볼 수 있으므로 전화번호, 생년월일, 계좌는 보내지 않는다
function inviteInfo(ctx, p) {
  const { member, used } = readInvite(ctx, p.code);
  if (used) return { used: true };
  const store = ctx.store.all('stores').find((x) => x.id === member.storeId);
  return { storeName: store.storeName, name: member.name, email: member.email.replace(/^([^@]{1,2})[^@]*/, '$1***'), hasProfile: Boolean(member.phone || member.birth || member.bank) };
}

// 번호를 받을 수 있는 사람: 등록을 마친 사람과, 가입 확인 중인 사장님
const canConnect = (m, email) => m.email === email && (m.status === 'active' || (m.role === 'owner' && m.status === 'invited'));

// 한 이메일이 여러 매장에 있으면 매장마다 번호를 하나씩 보낸다
function sendDeviceCodes(ctx, email, why = '') {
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
function requestDeviceCode(ctx, p) {
  sendDeviceCodes(ctx, cleanEmail(p.email));
}

// 새 폰 연결 2단계: 번호가 맞으면 폰을 등록한다. 번호 하나에 5번까지 틀릴 수 있다.
function connectDevice(ctx, p) {
  const email = cleanEmail(p.email);
  const member = takeDeviceCode(ctx, ctx.store.all('members').filter((m) => canConnect(m, email)), p.code);
  if (!member) return { failed: '번호가 맞지 않거나 시간이 지났습니다.' };
  if (member.status === 'invited') ctx.store.update('members', member.id, { status: 'active' });
  return registerDevice(ctx, member, p.label, member.role === 'worker');
}

// 메일로 보낸 번호가 members 중 누구의 것인지 찾는다. 맞으면 그 사람의 번호를 모두 못 쓰게 하고, 틀리면 횟수를 센다.
function takeDeviceCode(ctx, members, text) {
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

function disconnectDevice(ctx, me, p) {
  const device = ctx.store.all('devices').find((d) => d.id === p.id);
  need(device && (me.role === 'owner' || device.memberId === me.id), '연결된 폰을 찾을 수 없습니다.');
  need(!me.viaPos || device.memberId !== me.id, '사장님 폰은 포스에서 끊을 수 없습니다.');
  ctx.store.remove('devices', device.id);
}

// ── src/config.js ──
// 배포할 때 채우는 주소 두 개. 채운 뒤 npm run build를 다시 한다.
const SERVER_ID = 'AKfycbzF6B2a_1fhrWsQMccoU--Cm35azzhse-FwAJMlnMPQsLj9EsyL6INOYA-37Z1bjzdo'; // Apps Script 웹 앱 주소 /s/ 와 /exec 사이의 글자
const APP_URL = 'https://comenia.github.io/alba-note/'; // 앱 화면을 올린 https 주소

// ── src/server/archive.js ──
// 지난 기록 나눠 보관: 최근 3개월은 원래 표에, 그 전 기록은 shifts_2026 같은 연도별 표에 둔다.
// 옮길 때는 연도별 표에 먼저 적고, 다시 읽어 확인한 뒤에만 원래 표에서 지운다.


const DATE_OF = { shifts: (r) => r.date, edits: (r) => r.date, payslips: (r) => `${r.month}-01` };
const KOREA = 9 * 3600000;

const thisMonth = (ctx) => new Date(ctx.now() + KOREA).toISOString().slice(0, 7);
// 이 날짜부터가 최근 기록이다. 지지난달 첫 주를 온전히 계산하도록 한 주 더 앞에서 자른다.
const recentFrom = (ctx) => monthRange(addMonths(thisMonth(ctx), -2)).from;

// from~to 기록이 들어 있는 표만 읽는다. 옮기는 도중이라 양쪽에 있으면 원래 표의 것을 쓴다.
function rowsBetween(ctx, table, from, to) {
  const rows = ctx.store.all(table), limit = recentFrom(ctx);
  if (from >= limit) return rows;
  const seen = new Set(rows.map((r) => r.id)), lastYear = Number((to < limit ? to : limit).slice(0, 4));
  for (let year = Number(from.slice(0, 4)); year <= lastYear; year++) {
    rows.push(...ctx.store.all(`${table}_${year}`).filter((r) => !seen.has(r.id)));
  }
  return rows;
}

// 번호로 찾기: 최근 기록에 없으면 연도별 표를 새것부터 찾는다
function findAnywhere(ctx, table, id) {
  for (const place of [table, ...ctx.store.archives(table).sort().reverse()]) {
    const row = ctx.store.all(place).find((r) => r.id === id);
    if (row) return { row, place };
  }
  return { row: null, place: '' };
}

// 지난 기록을 고치려면 원래 표로 되돌린다. 다음 정리 때 다시 옮겨진다.
function bringBack(ctx, table, id) {
  const { row, place } = findAnywhere(ctx, table, id);
  if (place === table) return;
  ctx.store.insert(table, row);
  ctx.store.remove(place, id);
}

// 승인을 기다리는 근무는 옮기지 않는다
function archiveOldRows(ctx) {
  const limit = recentFrom(ctx), moved = {};
  for (const [table, dateOf] of Object.entries(DATE_OF)) {
    const old = ctx.store.all(table).filter((r) => dateOf(r) < limit && !r.change);
    for (const year of new Set(old.map((r) => dateOf(r).slice(0, 4)))) {
      moveRows(ctx.store, table, `${table}_${year}`, old.filter((r) => dateOf(r).startsWith(year)));
    }
    moved[table] = old.length;
  }
  return moved;
}

function moveRows(store, from, to, rows) {
  const there = new Set(store.all(to).map((r) => r.id));
  for (const r of rows) if (there.has(r.id)) store.update(to, r.id, r);
  store.insertMany(to, rows.filter((r) => !there.has(r.id)));
  store.sync();
  const written = new Map(store.all(to).map((r) => [r.id, JSON.stringify(r)]));
  if (rows.some((r) => written.get(r.id) !== JSON.stringify(r))) throw new Error(`${to}에 옮긴 기록이 원본과 달라 멈췄습니다. 원본은 그대로 있습니다.`);
  store.removeMany(from, rows.map((r) => r.id));
}

// ── src/server/edits.js ──
// 수정·삭제 내역: 누가 언제 무엇을 바꿨는지 남긴다. 근무와 다른 표에 두어 급여 계산에는 섞이지 않는다.


const partsOf = ({ date, start, end, memo }) => ({ date, start, end, memo: memo || '' });

// after가 null이면 삭제다. date는 근무가 지금 있는 날짜라, 달력에서 그 달과 함께 불러온다.
function recordEdit(ctx, by, shift, after) {
  if (after && after.date !== shift.date) moveEdits(ctx, shift.id, after.date);
  ctx.store.insert('edits', {
    id: ctx.newId(), shiftId: shift.id, memberId: shift.memberId, date: (after || shift).date, by,
    at: new Date(ctx.now()).toISOString(), before: partsOf(shift), after: after && partsOf(after),
  });
}

// 근무 날짜를 옮기면 전에 남긴 내역도 따라간다
function moveEdits(ctx, shiftId, date) {
  for (const place of ['edits', ...ctx.store.archives('edits')]) {
    for (const row of ctx.store.all(place).filter((r) => r.shiftId === shiftId)) {
      bringBack(ctx, 'edits', row.id);
      ctx.store.update('edits', row.id, { date });
    }
  }
}

// ── src/core/punch.js ──
// 포스에서 출근만 찍고 아직 퇴근하지 않은 기록
const LONGEST = 12 * 3600000;

// 12시간이 지나도 퇴근이 없으면 깜빡한 것으로 본다. 다음 날 눌러 긴 근무로 잘못 기록되는 것을 막는다.
const isMissingOut = (punch, now) => now - Date.parse(punch.at) > LONGEST;

// ── src/server/punches.js ──
// 포스 출근 기록과 폰에서 적은 근무를 맞춘다





const punchesOf = (ctx, memberId) => ctx.store.all('punches').filter((p) => p.memberId === memberId);
const openPunch = (ctx, memberId) => punchesOf(ctx, memberId).find((p) => !isMissingOut(p, ctx.now()));

const spanOf = (shift) => {
  const from = Date.parse(`${shift.date}T${shift.start}:00+09:00`);
  return { from, to: from + shiftNet(shift) * 60000 };
};

// 지금 포스에 출근해 있는 시간과 겹치지 않아야 한다
function needNoOpenPunch(ctx, memberId, shift, exceptId) {
  const open = openPunch(ctx, memberId), { from, to } = spanOf(shift);
  need(!open || open.id === exceptId || to <= Date.parse(open.at) || from >= ctx.now(), '포스에 출근 중인 시간과 겹칩니다. 포스에서 퇴근을 먼저 눌러 주세요.');
}

// 폰에서 적은 근무가 퇴근을 안 찍은 기록을 채우면 그 기록을 지운다. 근무에 남길 표시를 돌려준다.
function settlePunch(ctx, memberId, shift, punchId) {
  const list = punchesOf(ctx, memberId), { from, to } = spanOf(shift), chosen = list.find((p) => p.id === punchId);
  need(!punchId || chosen, '이미 처리된 기록입니다.');
  for (const p of list) {
    const at = Date.parse(p.at);
    if (p === chosen || (isMissingOut(p, ctx.now()) && at >= from && at < to)) ctx.store.remove('punches', p.id);
  }
  return chosen && chosen.date === shift.date && chosen.start === shift.start ? 'pos-in' : '';
}

// 잘못 찍은 출근을 지운다. 상대가 볼 수 있게 내역을 남긴다.
function removePunch(ctx, me, p) {
  const punch = ctx.store.all('punches').find((x) => x.id === p.id && (me.role === 'owner' || x.memberId === me.id));
  need(punch, '이미 처리된 기록입니다.');
  recordEdit(ctx, me.role, { ...punch, end: '', memo: '퇴근 안 찍음' }, null);
  ctx.store.remove('punches', punch.id);
}

// ── src/server/shifts.js ──
// 근무 입력, 수정, 삭제. 바로 반영하고, 수정·삭제는 내역을 남겨 상대가 볼 수 있게 한다.








function findShift(ctx, me, id) {
  const shift = findAnywhere(ctx, 'shifts', id).row;
  need(shift && (me.role === 'owner' || shift.memberId === me.id), '근무 기록을 찾을 수 없습니다.');
  return shift;
}

const needNotFuture = (ctx, date) => need(date <= koreaDate(ctx.now()), '오늘까지의 근무만 입력할 수 있습니다.');

function needNoOverlap(ctx, memberId, next, exceptId, message = '같은 시간에 이미 입력된 근무가 있습니다.') {
  const dayGap = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  const clash = rowsBetween(ctx, 'shifts', addDays(next.date, -1), addDays(next.date, 1)).some((s) => {
    if (s.memberId !== memberId || s.id === exceptId) return false;
    const gap = dayGap(next.date, s.date);
    return Math.abs(gap) <= 1 && shiftsOverlap(next, s, gap);
  });
  need(!clash, message);
}

function addShift(ctx, me, p) {
  const worker = findWorker(ctx, me.role === 'owner' ? p.memberId : me.id);
  need(worker.status !== 'left', '그만둔 알바생입니다.');
  const shift = cleanShift(p);
  needNotFuture(ctx, shift.date);
  need(!worker.hiredOn || shift.date >= worker.hiredOn, '입사일보다 앞선 날짜입니다.');
  needNoOverlap(ctx, worker.id, shift);
  needNoOpenPunch(ctx, worker.id, shift, p.punchId);
  const source = settlePunch(ctx, worker.id, shift, p.punchId) || (me.viaPos ? 'pos-owner' : '');
  ctx.store.insert('shifts', { id: ctx.newId(), memberId: worker.id, ...shift, createdBy: me.role, source, change: null });
}

function applyEdit(ctx, by, shift, next) {
  needNoOverlap(ctx, shift.memberId, next, shift.id);
  needNoOpenPunch(ctx, shift.memberId, next);
  bringBack(ctx, 'shifts', shift.id);
  recordEdit(ctx, by, shift, next);
  ctx.store.update('shifts', shift.id, { ...next, change: null });
}
function applyDelete(ctx, by, shift) {
  bringBack(ctx, 'shifts', shift.id);
  recordEdit(ctx, by, shift, null);
  ctx.store.remove('shifts', shift.id);
}

function editShift(ctx, me, p) {
  const shift = findShift(ctx, me, p.id), next = cleanShift(p);
  needNotFuture(ctx, next.date);
  need(Object.keys(next).some((k) => next[k] !== shift[k]), '바뀐 내용이 없습니다.');
  applyEdit(ctx, me.role, shift, next);
}
function deleteShift(ctx, me, p) {
  applyDelete(ctx, me.role, findShift(ctx, me, p.id));
}

// 승인을 받던 때에 남은 요청을 마무리한다. 새 요청은 더 생기지 않는다.
function answerChange(ctx, me, p) {
  const shift = findShift(ctx, me, p.id);
  need(shift.change, '이미 처리된 요청입니다.');
  need(shift.change.by !== me.role, '내가 요청한 수정은 상대가 승인해야 합니다.');
  // 화면에 보인 요청과 지금 요청이 같을 때만 처리한다
  need(JSON.stringify(shift.change) === p.seen, '요청 내용이 바뀌었습니다. 다시 확인해 주세요.');
  const { kind, by, ...next } = shift.change;
  if (!p.accept) ctx.store.update('shifts', shift.id, { change: null });
  else if (kind === 'delete') applyDelete(ctx, by, shift);
  else applyEdit(ctx, by, shift, next);
}

function cancelChange(ctx, me, p) {
  const shift = findShift(ctx, me, p.id);
  need(shift.change && shift.change.by === me.role, '취소할 요청이 없습니다.');
  ctx.store.update('shifts', shift.id, { change: null });
}

// ── src/core/payroll.js ──
// 알바생 한 명의 한 달 급여 계산: 기본급, 주휴수당, 가산수당, 추가 지급·공제





const FULL_WEEK = 2400; // 주 40시간
const FULL_DAY = 480; // 하루 8시간
const HOLIDAY_MIN_WEEK = 900; // 주휴수당 기준 주 15시간

// 그 날짜에 적용되는 시급과 시작일. 시급은 적용 시작일과 함께 쌓아 둔다.
// 해가 바뀌어 새 최저임금보다 낮아지면 1월 1일 근무분부터 최저임금으로 올린다. 금액을 모르는 해에는 올리지 않는다.
function wagePeriod(wages, date, rates) {
  const sorted = [...(wages || [])].sort((a, b) => (a.from < b.from ? -1 : 1));
  const set = sorted.filter((w) => w.from <= date).pop() || sorted[0] || { from: date, wage: 0 };
  let now = { from: set.from, wage: Number(set.wage), raised: false };
  for (let year = Number(set.from.slice(0, 4)) + 1; year <= Number(date.slice(0, 4)); year++) {
    const min = minWageOf(year, rates);
    if (min > now.wage) now = { from: `${year}-01-01`, wage: min, raised: true };
  }
  return now;
}
const wageOn = (wages, date, rates) => wagePeriod(wages, date, rates).wage;

// 같은 시급끼리 분을 모아 금액과 계산식을 만든다. 1원 미만은 올린다.
function wageLine(label, parts, rateNum = 1, rateDen = 1) {
  const byWage = new Map();
  for (const { wage, minutes } of parts) if (minutes > 0) byWage.set(wage, (byWage.get(wage) || 0) + minutes);
  let amount = 0, minutes = 0;
  const how = [];
  for (const [wage, min] of byWage) {
    amount += Math.ceil((min * wage * rateNum) / (60 * rateDen));
    minutes += min;
    how.push(`${formatWon(wage)} × ${formatMinutes(min)}${rateDen === 1 ? '' : ` × ${rateNum / rateDen}`}`);
  }
  return { label, amount, minutes, how: how.join(' + ') };
}

// 하루 8시간·한 주 기준을 넘은 분을 날짜별로 나눈다
function overtimeByDate(weekShifts, weekLimit) {
  const byDate = new Map();
  for (const s of weekShifts) byDate.set(s.date, (byDate.get(s.date) || 0) + shiftNet(s));
  const result = new Map();
  let regular = 0;
  for (const date of [...byDate.keys()].sort()) {
    const day = byDate.get(date);
    const dayRegular = Math.min(day, FULL_DAY);
    const allowed = Math.min(dayRegular, Math.max(0, weekLimit - regular));
    regular += allowed;
    result.set(date, day - allowed);
  }
  return result;
}

function groupByWeek(shifts) {
  const weeks = new Map();
  for (const s of shifts) {
    const start = weekStartOf(s.date);
    if (!weeks.has(start)) weeks.set(start, []);
    weeks.get(start).push(s);
  }
  return new Map([...weeks].sort(([a], [b]) => (a < b ? -1 : 1)));
}

// 주휴수당은 사장이 고른 주에만, 그 주 일요일이 속한 달에 준다
function listHolidayWeeks(wage, member, weeks, chosen, month) {
  const list = [];
  for (const [start, shifts] of weeks) {
    const sunday = addDays(start, 6);
    if (sunday.slice(0, 7) !== month) continue;
    const worked = shifts.reduce((sum, s) => sum + shiftNet(s), 0);
    const basis = member.weeklyMin > 0 ? member.weeklyMin : worked;
    const eligible = worked > 0 && basis >= HOLIDAY_MIN_WEEK;
    const paid = eligible && chosen.has(start);
    const minutes = paid ? Math.round(Math.min(basis, FULL_WEEK) / 5) : 0;
    list.push({ start, end: sunday, worked, basis, eligible, paid, minutes, wage: wage(sunday) });
  }
  return list;
}

function computePay({ member, shifts, holidayWeeks = [], adjustments = [], settings, month }) {
  const range = monthRange(month);
  const mine = shifts.filter((s) => s.memberId === member.id && s.date >= range.from && s.date <= range.to);
  const inMonth = mine.filter((s) => s.date.startsWith(month));
  const wage = (date) => wageOn(member.wages, date, settings.rates);
  const weeks = groupByWeek(mine);

  const base = wageLine('기본급', inMonth.map((s) => ({ wage: wage(s.date), minutes: shiftNet(s) })));
  const chosen = new Set(holidayWeeks.filter((w) => w.memberId === member.id).map((w) => w.weekStart));
  const holidays = listHolidayWeeks(wage, member, weeks, chosen, month);
  const earnings = [base, wageLine('주휴수당', holidays)];

  let overtimeMin = 0, nightMin = 0;
  const overtimeParts = [];
  const weekLimit = member.weeklyMin > 0 ? Math.min(member.weeklyMin, FULL_WEEK) : FULL_WEEK;
  for (const weekShifts of weeks.values())
    for (const [date, minutes] of overtimeByDate(weekShifts, weekLimit))
      if (date.startsWith(month)) { overtimeMin += minutes; overtimeParts.push({ wage: wage(date), minutes }); }
  const nightParts = inMonth.map((s) => ({ wage: wage(s.date), minutes: shiftNight(s) }));
  nightMin = nightParts.reduce((sum, p) => sum + p.minutes, 0);
  if (settings.fiveOrMore) earnings.push(wageLine('연장 가산수당', overtimeParts, 1, 2), wageLine('야간 가산수당', nightParts, 1, 2));

  const extras = adjustments.filter((a) => a.memberId === member.id && a.month === month);
  for (const a of extras) if (a.amount > 0) earnings.push({ label: a.label, amount: a.amount, minutes: 0, how: '추가 지급' });

  const shown = earnings.filter((e, i) => i === 0 || e.amount > 0);
  const gross = shown.reduce((sum, e) => sum + e.amount, 0);
  const deductions = deductionsFor(member.deduction, gross, month, settings.rates);
  for (const a of extras) if (a.amount < 0) deductions.push({ label: a.label, amount: -a.amount, how: '추가 공제' });
  const deducted = deductions.reduce((sum, d) => sum + d.amount, 0);

  return {
    month, earnings: shown, deductions, gross, deducted, net: gross - deducted,
    workDays: new Set(inMonth.map((s) => s.date)).size,
    workMin: base.minutes, overtimeMin, nightMin, holidays,
    pending: inMonth.filter((s) => s.change).length,
  };
}

// ── src/core/payslip.js ──
// 급여명세서 만들기: 법정 기재사항을 담은 자료와 메일용 HTML



function buildPayslip(member, pay, settings) {
  return {
    storeName: settings.storeName, month: pay.month, payday: paydayOf(pay.month, settings.payday),
    name: member.name, birth: member.birth, workDays: pay.workDays, workMin: pay.workMin,
    ...(settings.fiveOrMore ? { fiveOrMore: true, overtimeMin: pay.overtimeMin, nightMin: pay.nightMin } : {}), // 5인 이상 매장만
    earnings: pay.earnings, deductions: pay.deductions, gross: pay.gross, deducted: pay.deducted, net: pay.net,
  };
}

// 메일 앱은 <style>을 지우는 일이 많아 모양을 태그마다 직접 적는다
function payslipHtml(slip) {
  const cell = 'padding:10px 0;border-bottom:1px solid #dfe5f0;vertical-align:top;';
  const row = (label, value, how) =>
    `<tr><td style="${cell}text-align:left">${esc(label)}${how ? `<div style="font-size:12px;color:#5c6780">${esc(how)}</div>` : ''}</td>` +
    `<td style="${cell}text-align:right;white-space:nowrap">${esc(value)}</td></tr>`;
  const table = (title, rows) =>
    `<h3 style="margin:24px 0 4px;font-size:15px;color:#24407a">${title}</h3>` +
    `<table width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:15px;color:#141b2b">${rows}</table>`;
  const money = (list) => list.map((l) => row(l.label, formatWon(l.amount), l.how)).join('');

  return `<div style="max-width:520px;margin:0 auto;background:#fff;color:#141b2b;font-family:'Apple SD Gothic Neo','Malgun Gothic',sans-serif;line-height:1.5">
<div style="background:#24407a;color:#fff;padding:24px">
<div style="font-size:14px">${esc(slip.storeName)}</div>
<div style="font-size:20px;font-weight:700">${formatMonth(slip.month)} 급여명세서</div>
<div style="font-size:30px;font-weight:700;margin-top:12px">${formatWon(slip.net)}</div>
<div style="font-size:14px">${esc(slip.name)} 님 실수령액</div></div>
<div style="padding:8px 24px 24px">
${table('근무 정보', row('성명', slip.name) + (slip.birth ? row('생년월일', slip.birth) : '') + row('임금 지급일', slip.payday) +
    row('근무일수', `${slip.workDays}일`) + row('총 근로시간', formatMinutes(slip.workMin)) +
    (slip.fiveOrMore ? row('연장근로 / 야간근로', `${formatMinutes(slip.overtimeMin)} / ${formatMinutes(slip.nightMin)}`) : ''))}
${table('지급 내역', money(slip.earnings) + row('지급 합계', formatWon(slip.gross)))}
${table('공제 내역', (money(slip.deductions) || row('공제 없음', '0원')) + row('공제 합계', formatWon(slip.deducted)))}
</div></div>`;
}

// ── src/server/settlement.js ──
// 월 정산: 주휴수당 줄 주 고르기, 추가 지급·공제, 급여명세서 발송








function setHolidayWeek(ctx, me, p) {
  const worker = findWorker(ctx, p.memberId);
  const weekStart = weekStartOf(cleanDate(p.weekStart));
  const saved = ctx.store.all('weeks').find((w) => w.memberId === worker.id && w.weekStart === weekStart);
  if (p.paid && !saved) ctx.store.insert('weeks', { id: ctx.newId(), memberId: worker.id, weekStart });
  if (!p.paid && saved) ctx.store.remove('weeks', saved.id);
}

function addAdjustment(ctx, me, p) {
  const label = cleanText(p.label, 20);
  need(label, '항목 이름을 입력해 주세요.');
  const amount = cleanInt(p.amount, 1, 100000000, '금액을 확인해 주세요.');
  ctx.store.insert('adjustments', { id: ctx.newId(), memberId: findWorker(ctx, p.memberId).id, month: cleanMonth(p.month), label, amount: p.minus ? -amount : amount });
}

function removeAdjustment(ctx, me, p) {
  need(ctx.store.all('adjustments').some((a) => a.id === p.id), '항목을 찾을 수 없습니다.');
  ctx.store.remove('adjustments', p.id);
}

// 한 명이 실패해도 나머지는 계속 보내고, 사람별 결과를 돌려준다
function sendPayslips(ctx, me, p) {
  const month = cleanMonth(p.month);
  const settings = readSettings(ctx);
  const { from, to } = monthRange(month), shifts = rowsBetween(ctx, 'shifts', from, to);
  const [holidayWeeks, adjustments] = ['weeks', 'adjustments'].map((t) => ctx.store.all(t));
  need(Array.isArray(p.memberIds) && p.memberIds.length, '보낼 사람을 골라 주세요.');
  const results = [...new Set(p.memberIds)].map((id) => {
    const member = findWorker(ctx, id);
    const pay = computePay({ member, shifts, holidayWeeks, adjustments, settings, month });
    const slip = buildPayslip(member, pay, settings);
    if (pay.gross <= 0) return { name: member.name, ok: false, reason: '지급할 급여가 없음' };
    if (!member.email) return { name: member.name, ok: false, reason: '이메일이 없음' };
    if (pay.net < 0) return { name: member.name, ok: false, reason: '공제가 지급액보다 많음' };
    try {
      ctx.mail({ to: member.email, replyTo: me.email, fromName: settings.storeName, subject: `${settings.storeName} ${formatMonth(month)} 급여명세서`, html: payslipHtml(slip) });
    } catch (error) {
      return { name: member.name, ok: false, reason: '메일 발송 실패' };
    }
    ctx.store.insert('payslips', { id: ctx.newId(), memberId: id, month, sentAt: new Date(ctx.now()).toISOString(), net: pay.net, slip });
    return { name: member.name, ok: true };
  });
  return { results };
}

// ── src/server/stores.js ──
// 사장님 가입: 운영자가 나눠 준 가입 코드로 매장을 만들고, 이메일 번호로 본인 확인을 한다



function signUpStore(ctx, p) {
  findCode(ctx, p.code, ['signup']);
  const storeName = cleanName(p.storeName), name = cleanName(p.name), email = cleanEmail(p.email);
  const createdAt = new Date(ctx.now()).toISOString();
  // 번호를 입력하지 않고 다시 가입하면 먼저 만든 매장을 이어 쓴다
  const waiting = ctx.store.all('members').find((m) => m.role === 'owner' && m.status === 'invited' && m.email === email);
  if (waiting) {
    ctx.store.update('stores', waiting.storeId, { storeName });
    ctx.store.update('members', waiting.id, { name });
  } else {
    const storeId = ctx.newId();
    ctx.store.insert('stores', { id: storeId, storeName, fiveOrMore: false, payday: 1, rates: {}, createdAt });
    ctx.store.insert('members', { id: ctx.newId(), storeId, role: 'owner', name, email, status: 'invited', wages: [], weeklyMin: 0, deduction: 'none', createdAt });
  }
  sendDeviceCodes(ctx, email);
}

// ── src/server/store-scope.js ──
// 매장별 자료 분리: 로그인한 사람의 매장 자료만 읽고 쓰게 감싼다
function scopeStore(store, storeId) {
  const belongs = (table, row) => (table === 'stores' ? row.id : row.storeId) === storeId;
  const check = (table, id) => {
    if (!store.all(table).some((r) => r.id === id && belongs(table, r))) throw new Error(`다른 매장 자료: ${table}`);
  };
  return {
    all: (table) => store.all(table).filter((r) => belongs(table, r)),
    archives: (table) => store.archives(table),
    insert: (table, row) => store.insert(table, { ...row, storeId }),
    update(table, id, patch) { check(table, id); store.update(table, id, patch); },
    remove(table, id) { check(table, id); store.remove(table, id); },
  };
}

// ── src/server/load.js ──
// 고른 달과 앞 2달, 뒤 1달을 한 번에 보내 달력을 바로 넘길 수 있게 한다. 알바생에게는 본인 자료만 보낸다.







function loadMonth(ctx, me, p) {
  const month = cleanMonth(p.month);
  const months = [-2, -1, 0, 1].map((n) => addMonths(month, n));
  const from = monthRange(months[0]).from, to = monthRange(months[3]).to;
  const isOwner = me.role === 'owner';
  const mine = (r) => isOwner || r.memberId === me.id;
  const shifts = rowsBetween(ctx, 'shifts', from, to).filter(mine);
  return {
    me: hidePin(me), posFull: true, month, months, settings: readSettings(ctx),
    members: ctx.store.all('members').filter((m) => m.role === 'worker' && (isOwner || m.id === me.id)).map(hidePin),
    devices: ctx.store.all('devices').filter((d) => mine(d) && !isOwnerPos(d)).map(({ tokenHash, ...d }) => d),
    shifts: shifts.filter((s) => s.date >= from && s.date <= to),
    edits: rowsBetween(ctx, 'edits', from, to).filter((e) => mine(e) && e.date >= from && e.date <= to),
    requests: shifts.filter((s) => s.change),
    punches: ctx.store.all('punches').filter(mine),
    holidayWeeks: ctx.store.all('weeks').filter(mine),
    adjustments: ctx.store.all('adjustments').filter((a) => mine(a) && months.includes(a.month)),
    payslips: rowsBetween(ctx, 'payslips', from, to).filter((s) => mine(s) && months.includes(s.month)),
  };
}

// ── src/server/pos-devices.js ──
// 포스 연결: 사장님 화면에 뜬 번호를 포스에 한 번 넣는다. 알바생 계정과는 이어지지 않는다.



const isOn = (ctx, storeId) => Boolean(ctx.store.all('stores').find((s) => s.id === storeId)?.posOn);
const OFF = '매장 설정에서 포스 출퇴근이 꺼져 있습니다.';

function makePosCode(ctx, me) {
  need(isOn(ctx, ctx.storeId), OFF);
  return { code: issueCode(ctx, me, 'pos') };
}

function connectPos(ctx, p) {
  const { id, storeId } = findCode(ctx, p.code, ['pos']);
  need(isOn(ctx, storeId), OFF);
  ctx.store.remove('codes', id);
  return addPosDevice(ctx, storeId);
}

function addPosDevice(ctx, storeId) {
  const token = ctx.newId() + ctx.newId();
  ctx.store.insert('devices', { id: ctx.newId(), storeId, memberId: '', kind: 'pos', label: '포스', tokenHash: ctx.hash(token), createdAt: new Date(ctx.now()).toISOString() });
  return { token };
}

// 연결이 끊겼으면 null
function posByToken(ctx, token) {
  const tokenHash = token && ctx.hash(String(token));
  const device = token && ctx.store.all('devices').find((d) => d.kind === 'pos' && d.tokenHash === tokenHash);
  if (!device) return null;
  need(isOn(ctx, device.storeId), OFF);
  return device;
}

// ── src/server/pos-setup.js ──
// 폰 없이 포스만으로 시작하기: 사장님 이메일로 받은 번호로 포스를 연결하고 점주 비밀번호를 정한다






const WRONG = '번호가 맞지 않거나 시간이 지났습니다. 메일을 다시 확인해 주세요.';
const needOwnerPin = (pin) => need(isDigits(pin, 6), '점주 비밀번호는 숫자 6자리입니다.');

// 가입 확인 번호나 연결 번호가 맞으면 이 포스를 매장에 연결하고 포스 출퇴근을 켠다
function connectPosByEmail(ctx, p) {
  const email = cleanEmail(p.email);
  needOwnerPin(p.pin);
  const owners = ctx.store.all('members').filter((m) => m.role === 'owner' && m.email === email && m.status !== 'left');
  const owner = takeDeviceCode(ctx, owners, p.code);
  need(owner, WRONG);
  ctx.store.update('members', owner.id, { status: 'active' });
  ctx.store.update('stores', owner.storeId, { posOn: true });
  savePin(ctx, owner.id, p.pin);
  return addPosDevice(ctx, owner.storeId);
}

// 비밀번호가 없거나 잊었을 때: 이 매장 사장님 이메일로만 번호를 보낸다
function askOwnerCode(ctx) {
  const { email } = storeOwner(ctx);
  sendDeviceCodes(ctx, email, '포스에서 점주 비밀번호를 새로 정하려고 합니다. 번호를 넣으면 정할 수 있습니다.');
  return { sentTo: email.replace(/^([^@]{1,2})[^@]*/, '$1***') };
}

// 번호가 맞으면 비밀번호를 정하고 점주 화면을 바로 연다
function resetOwnerPin(ctx, p) {
  needOwnerPin(p.pin);
  const owner = takeDeviceCode(ctx, [storeOwner(ctx)], p.code);
  need(owner, WRONG);
  savePin(ctx, owner.id, p.pin);
  return startOwnerPos(ctx, storeOwner(ctx)); // 새 비밀번호로 서명한다
}

// ── src/server/pos.js ──
// 포스 출퇴근: 누른 시각을 서버 시계로 기록한다. 포스에는 이름과 오늘 출퇴근만 보낸다.












const MINUTE = 60000;

function loadPos(ctx) {
  const now = ctx.now(), today = koreaDate(now), punches = ctx.store.all('punches');
  const done = rowsBetween(ctx, 'shifts', today, today).filter((s) => s.date === today);
  const workers = ctx.store.all('members').filter((m) => m.role === 'worker' && m.status !== 'left' && (!m.hiredOn || m.hiredOn <= today)).map((m) => {
    const open = openPunch(ctx, m.id);
    return {
      id: m.id, name: m.name, hasPin: Boolean(m.pinHash),
      open: open ? { date: open.date, start: open.start } : null,
      missing: punches.filter((p) => p.memberId === m.id && isMissingOut(p, now)).map(({ date, start }) => ({ date, start })),
      done: done.filter((s) => s.memberId === m.id).map(({ start, end }) => ({ start, end })).sort((a, b) => (a.start < b.start ? -1 : 1)),
    };
  });
  return { storeName: readSettings(ctx).storeName, today, ownerReady: hasOwnerPin(ctx), canReset: true, workers };
}

function clockIn(ctx, p) {
  const worker = checkPin(ctx, p), at = Math.floor(ctx.now() / MINUTE) * MINUTE;
  need(!openPunch(ctx, worker.id), '이미 출근했습니다.');
  const date = koreaDate(at), start = koreaTime(at);
  need(!worker.hiredOn || date >= worker.hiredOn, '아직 입사일 전입니다.');
  needNoOverlap(ctx, worker.id, { date, start, end: koreaTime(at + MINUTE) });
  ctx.store.insert('punches', { id: ctx.newId(), memberId: worker.id, date, start, at: new Date(at).toISOString() });
  return { did: 'in', name: worker.name, time: start };
}

function clockOut(ctx, p) {
  const worker = checkPin(ctx, p), punch = openPunch(ctx, worker.id);
  need(punch, '출근 기록이 없습니다.');
  const { date, start } = punch, end = koreaTime(ctx.now());
  // 잘못 눌러 1분 안에 다시 누르면 출근을 없던 일로 한다
  if (end === start) { ctx.store.remove('punches', punch.id); return { did: 'cancel', name: worker.name, time: end }; }
  needNoOverlap(ctx, worker.id, { date, start, end }, '', '폰에서 입력한 근무와 시간이 겹칩니다. 폰 달력에서 고쳐 주세요.');
  ctx.store.insert('shifts', { id: ctx.newId(), memberId: worker.id, date, start, end, memo: '', createdBy: 'worker', source: 'pos', change: null });
  ctx.store.remove('punches', punch.id);
  return { did: 'out', name: worker.name, time: end };
}

// 점주 화면을 열 때 그 달 자료까지 한 번에 보내, 연 뒤에 다시 기다리지 않게 한다
const withMonth = (open) => (ctx, p) => {
  const { token } = open(ctx, p);
  return { token, ...(p.month ? { data: loadMonth(ctx, ownerByPosToken(ctx, token), p) } : {}) };
};

const POS_ACTIONS = { loadPos: () => null, clockIn, clockOut, changePin, openOwner: withMonth(openOwner), askOwnerCode, resetOwnerPin: withMonth(resetOwnerPin) };

// ── src/server/api.js ──
// 요청을 알맞은 기능으로 보낸다. 누가 쓸 수 있는지도 여기서 정한다.

















const PUBLIC_ACTIONS = { signUpStore, joinWithInvite, inviteInfo, requestDeviceCode, connectDevice, redeemMoveCode, connectPos, connectPosByEmail };
// requestEdit·requestDelete는 승인을 받던 때의 이름이다. 새로 열지 않은 폰도 그대로 쓰도록 이름을 두었다.
const MEMBER_ACTIONS = { loadMonth, addShift, requestEdit: editShift, requestDelete: deleteShift, answerChange, cancelChange, removePunch, saveProfile, disconnectDevice, makeMoveCode };
const OWNER_ACTIONS = { inviteMember, addPosWorker, reinviteMember, saveMember, leaveMember, clearPin, setOwnerPin, lockOwner, makePosCode, setHolidayWeek, addAdjustment, removeAdjustment, sendPayslips, saveSettings };

const pick = (actions, name) => (Object.prototype.hasOwnProperty.call(actions, name) ? actions[name] : null);

// 포스에서 온 요청. 언제나 새 출퇴근 현황을 함께 보낸다.
function runPos(ctx, run, token, payload) {
  const pos = posByToken(ctx, token);
  if (!pos) return { ok: false, signedOut: true, error: '포스 연결이 끊겼습니다. 다시 연결해 주세요.' };
  const own = { ...ctx, storeId: pos.storeId, posId: pos.id, store: scopeStore(ctx.store, pos.storeId) };
  const data = run(own, payload) ?? null;
  return { ok: true, data, fresh: loadPos(own) };
}

function handleRequest(ctx, request) {
  try {
    const { action, token, payload = {} } = request || {};
    const open = pick(PUBLIC_ACTIONS, action);
    if (open) return { ok: true, data: open(ctx, payload) ?? null };
    const forPos = pick(POS_ACTIONS, action);
    if (forPos) return runPos(ctx, forPos, token, payload);
    const me = memberByToken(ctx, token);
    if (!me) return { ok: false, signedOut: true, error: '이 화면의 연결이 끊겼습니다. 초대 코드를 다시 넣거나 "폰을 바꿨어요"로 연결해 주세요.' };
    const run = pick(MEMBER_ACTIONS, action) || (me.role === 'owner' ? pick(OWNER_ACTIONS, action) : null);
    need(run && canUse(me, action), '사용할 수 없는 기능입니다.');
    const own = { ...ctx, storeId: me.storeId, store: scopeStore(ctx.store, me.storeId) };
    const data = run(own, me, payload) ?? null;
    // 저장한 뒤의 새 자료를 같은 답에 실어 다시 묻지 않게 한다
    const after = isMonth(String(request.month)) && memberByToken(ctx, token);
    return { ok: true, data, ...(after ? { fresh: loadMonth(own, after, { month: request.month }) } : {}) };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    ctx.log(error);
    return { ok: false, error: '처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' };
  }
}

// ── src/server/apps-script.js ──
// Google Apps Script 연결부: 앱의 요청을 받고, 구글 계정으로 메일을 보내고, 매달 관리를 한다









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
