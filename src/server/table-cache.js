// 표를 구글의 임시 저장소에 복사해 두고 시트 대신 읽는다. 시트는 표 하나 읽는 데 0.3초쯤 걸린다.
// 표마다 판 번호가 있다. 고치면 새 번호로 바꾸므로, 고치는 사이에 읽은 옛 내용은 다시 쓰이지 않는다.
const KEEP = 3600; // 초
const PIECE = 30000; // 한 칸은 100KB까지라, 한글이어도 넘지 않게 나눈다
const MAX_PIECES = 60;

// 이모지가 조각 사이에서 잘려 깨지지 않게 \\u 글자로 바꾼다
const plain = (text) => text.replace(/[\ud800-\udfff]/g, (c) => `\\u${c.charCodeAt(0).toString(16)}`);
const versionKey = (table) => `v:${table}`;

export function createTableCache(cache, names, newId) {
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
