// import를 따라가며 여러 파일을 한 파일로 합친다. 같은 이름이 두 번 나오면 멈춘다.
import { readFileSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';

const IMPORT = /^import .*? from '(.+?)';$/gm;

export function bundle(entry) {
  const seen = new Set(), parts = [], names = new Map();
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const source = readFileSync(file, 'utf8');
    for (const m of source.matchAll(IMPORT)) visit(resolve(dirname(file), m[1]));
    const code = source.replace(IMPORT, '').replace(/^export /gm, '').trim();
    if (/^(import|export)\b/m.test(code)) throw new Error(`한 줄 import만 쓸 수 있습니다: ${file}`);
    for (const [, name] of code.matchAll(/^(?:async )?(?:function|class|const|let) ([\w$]+)/gm)) {
      if (names.has(name)) throw new Error(`이름이 겹칩니다: ${name} (${names.get(name)}, ${file})`);
      names.set(name, file);
    }
    parts.push(`// ── ${relative(process.cwd(), file)} ──\n${code}`);
  };
  visit(resolve(entry));
  const whole = parts.join('\n\n') + '\n';
  new Function(whole); // 합친 뒤에도 문법이 맞는지 본다. "const A, B"처럼 위에서 못 찾은 겹친 이름도 여기서 걸린다.
  return whole;
}
