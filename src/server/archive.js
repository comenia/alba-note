// 지난 기록 나눠 보관: 최근 3개월은 원래 표에, 그 전 기록은 shifts_2026 같은 연도별 표에 둔다.
// 옮길 때는 연도별 표에 먼저 적고, 다시 읽어 확인한 뒤에만 원래 표에서 지운다.
import { addMonths, monthRange } from '../core/time.js';

const DATE_OF = { shifts: (r) => r.date, edits: (r) => r.date, payslips: (r) => `${r.month}-01` };
const KOREA = 9 * 3600000;

const thisMonth = (ctx) => new Date(ctx.now() + KOREA).toISOString().slice(0, 7);
// 이 날짜부터가 최근 기록이다. 지지난달 첫 주를 온전히 계산하도록 한 주 더 앞에서 자른다.
const recentFrom = (ctx) => monthRange(addMonths(thisMonth(ctx), -2)).from;

// from~to 기록이 들어 있는 표만 읽는다. 옮기는 도중이라 양쪽에 있으면 원래 표의 것을 쓴다.
export function rowsBetween(ctx, table, from, to) {
  const rows = ctx.store.all(table), limit = recentFrom(ctx);
  if (from >= limit) return rows;
  const seen = new Set(rows.map((r) => r.id)), lastYear = Number((to < limit ? to : limit).slice(0, 4));
  for (let year = Number(from.slice(0, 4)); year <= lastYear; year++) {
    rows.push(...ctx.store.all(`${table}_${year}`).filter((r) => !seen.has(r.id)));
  }
  return rows;
}

// 번호로 찾기: 최근 기록에 없으면 연도별 표를 새것부터 찾는다
export function findAnywhere(ctx, table, id) {
  for (const place of [table, ...ctx.store.archives(table).sort().reverse()]) {
    const row = ctx.store.all(place).find((r) => r.id === id);
    if (row) return { row, place };
  }
  return { row: null, place: '' };
}

// 지난 기록을 고치려면 원래 표로 되돌린다. 다음 정리 때 다시 옮겨진다.
export function bringBack(ctx, table, id) {
  const { row, place } = findAnywhere(ctx, table, id);
  if (place === table) return;
  ctx.store.insert(table, row);
  ctx.store.remove(place, id);
}

// 승인을 기다리는 근무는 옮기지 않는다
export function archiveOldRows(ctx) {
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
