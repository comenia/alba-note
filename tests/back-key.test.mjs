import test from 'node:test';
import assert from 'node:assert/strict';
import { app, todayText } from '../src/web/state.js';

globalThis.document = { querySelector: () => null };
const { backSteps, openTab } = await import('../src/web/back-key.js');

test('탭을 오간 순서대로 돌아가고, 같은 탭은 한 번만 쌓인다', () => {
  Object.assign(app, { session: { token: 't' }, month: todayText().slice(0, 7), day: '', tab: 'calendar', tabsBefore: [] });
  openTab('settlement'); openTab('people'); openTab('people');
  assert.deepEqual(app.tabsBefore, ['calendar', 'settlement']);
  assert.equal(backSteps().length, 2);
  openTab('settlement');
  assert.deepEqual(app.tabsBefore, ['calendar']);
  openTab('calendar');
  assert.equal(backSteps().length, 0);
});
test('고른 날짜와 지난 달도 한 단계씩이고, 이번 달 첫 화면에서는 앱을 나간다', () => {
  Object.assign(app, { month: '2020-01', day: '2020-01-03', tabsBefore: [] });
  assert.equal(backSteps().length, 2);
  Object.assign(app, { session: { token: '' }, welcome: 'number' });
  assert.equal(backSteps().length, 2);
  app.welcome = 'home';
  assert.equal(backSteps().length, 0);
});
