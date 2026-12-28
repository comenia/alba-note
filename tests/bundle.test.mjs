// 합치기: 같은 이름이 겹치면 올리기 전에 멈춘다
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bundle } from '../scripts/bundle.mjs';

test('한 줄에 여러 이름을 만들어도 겹치면 멈춘다', () => {
  const folder = mkdtempSync(join(tmpdir(), 'bundle-'));
  writeFileSync(join(folder, 'a.js'), "const ONE = 1, SAME = 2;\n");
  writeFileSync(join(folder, 'b.js'), "import { ONE } from './a.js';\nconst SAME = ONE;\n");
  assert.throws(() => bundle(join(folder, 'b.js')));
});
