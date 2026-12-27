// 매장별 자료 분리: 로그인한 사람의 매장 자료만 읽고 쓰게 감싼다
export function scopeStore(store, storeId) {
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
