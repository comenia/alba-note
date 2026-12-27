import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanCode, inviteCodeIn, browserKind, deviceLabel } from '../src/web/links.js';

test('초대 링크와 브라우저 구분', () => {
  assert.equal(inviteCodeIn('https://a.b/#c=ABC23'), 'ABC23');
  assert.equal(cleanCode(' abc 23 '), 'ABC23');
  assert.equal(cleanCode('https://a.b/#c=ABC23'), 'ABC23');
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)';
  assert.equal(browserKind({ userAgent: iphone }), 'iphone-browser');
  assert.equal(browserKind({ userAgent: iphone, standalone: true }), 'ready');
  assert.equal(browserKind({ userAgent: iphone + ' KAKAOTALK 11' }), 'kakao');
  assert.equal(deviceLabel(iphone), '아이폰');
});
