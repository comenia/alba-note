// 구글 시트를 표처럼 쓰는 저장소
import { columnsOf, isArchive, encodeCell, decodeCell } from './schema.js';

// 표마다 한 번만 읽는다. 칸은 첫 줄의 이름으로 찾아서, 나중에 칸이 늘어도 예전 자료를 그대로 쓴다.
export function sheetStore(quick) {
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
