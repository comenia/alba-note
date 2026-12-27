// 배포 파일 만들기: 구글 서버(Code.gs), 실제 앱(web/), 체험판(demo.html)
import { mkdirSync, readFileSync, writeFileSync, cpSync } from 'node:fs';
import { bundle } from './bundle.mjs';

const read = (p) => readFileSync(p, 'utf8');
const page = (title, head, demoBar, js) =>
  Object.entries({ TITLE: title, HEAD: head, CSS: read('src/web/style.css').trim(), DEMO_BAR: demoBar, JS: js })
    .reduce((html, [key, value]) => html.replace(`{{${key}}}`, () => value), read('src/web/page.html'));

mkdirSync('dist/server', { recursive: true });
mkdirSync('docs', { recursive: true });
writeFileSync('dist/server/Code.gs', bundle('src/server/apps-script.js'));

const appHead = `<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><meta name="theme-color" content="#24407a">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="알바노트">
<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-192.png"><link rel="icon" href="icon-192.png">`;
writeFileSync('docs/index.html', page('알바노트', appHead, '', bundle('src/web/start-live.js')));
cpSync('src/web/assets', 'docs', { recursive: true });
writeFileSync('dist/demo.html', page('알바노트 체험판', '', '<div id="demo"></div>', bundle('src/web/start-demo.js')));
console.log('dist 만들기 완료');
