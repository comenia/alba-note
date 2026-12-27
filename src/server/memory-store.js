// 시험과 체험판에서 쓰는 저장소. 실제 시트처럼 모든 값을 글자로 바꿔 저장한다.
import { TABLES, encodeCell, decodeCell } from './schema.js';

export function createMemoryStore(data = {}, onChange = () => {}) {
  const rows = (table) => (data[table] ||= []);
  const encode = (table, row) =>
    Object.fromEntries(Object.entries(TABLES[table]).filter(([k]) => k in row).map(([k, type]) => [k, encodeCell(type, row[k])]));
  const decode = (table, row) =>
    Object.fromEntries(Object.entries(TABLES[table]).map(([k, type]) => [k, decodeCell(type, row[k] ?? '')]));
  const keyOf = (table) => Object.keys(TABLES[table])[0];
  return {
    all: (table) => rows(table).map((r) => decode(table, r)),
    insert(table, row) { rows(table).push(encode(table, row)); onChange(); },
    update(table, id, patch) { Object.assign(rows(table).find((r) => r[keyOf(table)] === id), encode(table, patch)); onChange(); },
    remove(table, id) { data[table] = rows(table).filter((r) => r[keyOf(table)] !== id); onChange(); },
  };
}
