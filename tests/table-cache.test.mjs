import test from 'node:test';
import assert from 'node:assert/strict';
import { createTableCache } from '../src/server/table-cache.js';

function world() {
  const kept = {}; let n = 0;
  const cache = { put: (k, v) => { kept[k] = v; }, putAll: (all) => Object.assign(kept, all), remove: (k) => { delete kept[k]; }, removeAll: (ks) => ks.forEach((k) => delete kept[k]), getAll: (ks) => Object.fromEntries(ks.filter((k) => k in kept).map((k) => [k, kept[k]])) };
  return { kept, visit: () => createTableCache(cache, ['shifts'], () => `n${++n}`) };
}
test('고치는 사이에 읽은 옛 내용은 저장이 끝난 뒤 다시 쓰이지 않는다', () => {
  const { visit } = world();
  const reader = visit(), keep = reader.beforeRead('shifts'); // 옛 내용을 읽는 중
  const writer = visit(); writer.beforeWrite('shifts'); writer.afterWrite('shifts', ['새것']);
  keep(['옛것']);
  assert.deepEqual(visit().read('shifts'), ['새것']);
});
test('저장 도중에 멈추면 복사본을 쓰지 않는다', () => {
  const { visit } = world();
  visit().beforeRead('shifts')(['옛것']);
  assert.deepEqual(visit().read('shifts'), ['옛것']);
  visit().beforeWrite('shifts');
  assert.equal(visit().read('shifts'), null);
});
test('조각이 하나라도 사라지면 시트를 다시 읽는다', () => {
  const { visit, kept } = world();
  const big = ['가'.repeat(70000)];
  visit().beforeRead('shifts')(big);
  assert.deepEqual(visit().read('shifts'), big);
  delete kept[Object.keys(kept).find((k) => k.endsWith(':1'))];
  assert.equal(visit().read('shifts'), null);
});
test('임시 저장소가 고장 나면 시트로 계속 쓴다', () => {
  const broken = createTableCache({ getAll() { throw new Error('x'); }, put() { throw new Error('x'); } }, ['shifts'], () => 'n');
  assert.equal(broken.read('shifts'), null);
  broken.beforeRead('shifts')(['a']);
  broken.afterWrite('shifts', ['a']);
});
