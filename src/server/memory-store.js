// 시험과 체험판에서 쓰는 저장소. 실제 시트처럼 모든 값을 글자로 바꿔 저장한다.
import { columnsOf, isArchive, encodeCell, decodeCell } from './schema.js';

export function createMemoryStore(data = {}, onChange = () => {}) {
  const rows = (table) => (data[table] ||= []);
  const encode = (table, row) =>
    Object.fromEntries(Object.entries(columnsOf(table)).filter(([k]) => k in row).map(([k, type]) => [k, encodeCell(type, row[k])]));
  const decode = (table, row) =>
    Object.fromEntries(Object.entries(columnsOf(table)).map(([k, type]) => [k, decodeCell(type, row[k] ?? '')]));
  const keyOf = (table) => Object.keys(columnsOf(table))[0];
  return {
    archives: (table) => Object.keys(data).filter((name) => isArchive(name) && name.startsWith(`${table}_`)),
    insertMany(table, list) { rows(table).push(...list.map((r) => encode(table, r))); onChange(); },
    removeMany(table, ids) { const gone = new Set(ids); data[table] = rows(table).filter((r) => !gone.has(r.id)); onChange(); },
    sync() {},
    all: (table) => (data[table] || []).map((r) => decode(table, r)),
    insert(table, row) { rows(table).push(encode(table, row)); onChange(); },
    update(table, id, patch) { Object.assign(rows(table).find((r) => r[keyOf(table)] === id), encode(table, patch)); onChange(); },
    remove(table, id) { data[table] = rows(table).filter((r) => r[keyOf(table)] !== id); onChange(); },
  };
}
