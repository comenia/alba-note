import test from 'node:test';
import assert from 'node:assert/strict';
import { waitBeforeNext } from '../src/web/live-update.js';

test('쓰는 중에는 자주, 만지지 않거나 실패하면 뜸하게 묻다가 멈춘다', () => {
  assert.deepEqual([0, 90000, 400000, 700000].map((idle) => waitBeforeNext(idle, false)), [5000, 20000, 60000, 0]);
  assert.equal(waitBeforeNext(0, true), 60000);
});
