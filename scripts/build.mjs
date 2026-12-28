// 배포 파일 만들기: 구글 서버(Code.gs), 실제 앱(web/), 체험판(demo.html)
import { mkdirSync, readFileSync, writeFileSync, cpSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { bundle } from './bundle.mjs';
import { PENSION_LIMITS, RATES_BY_YEAR } from '../src/core/pay-rates.js';

const read = (p) => readFileSync(p, 'utf8');
const page = (title, head, demoBar, js) =>
  Object.entries({ TITLE: title, HEAD: head, CSS: read('src/web/style.css').trim(), DEMO_BAR: demoBar, JS: js })
    .reduce((html, [key, value]) => html.replace(`{{${key}}}`, () => value), read('src/web/page.html'));

mkdirSync('dist/server', { recursive: true });
mkdirSync('docs', { recursive: true });
writeFileSync('dist/server/Code.gs', bundle('src/server/apps-script.js'));

const appHead = `<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><meta name="theme-color" content="#24407a">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="알바노트">
<link rel="apple-touch-icon" href="icon-192.png"><link rel="icon" href="icon-192.png">`;
// 내용이 바뀌면 버전도 바뀐다. 앱은 version.txt를 보고 새 버전인지 안다.
const appPage = (version) => page('알바노트', `${appHead}\n<meta name="app-version" content="${version}">`, '', bundle('src/web/start-live.js'));
const version = createHash('sha256').update(appPage('')).digest('hex').slice(0, 12);
writeFileSync('docs/index.html', appPage(version));
writeFileSync('docs/version.txt', version);
writeFileSync('docs/rates.json', JSON.stringify({ years: RATES_BY_YEAR, pensionLimits: PENSION_LIMITS }, null, 1));
// 매장 포스에서 여는 출퇴근 화면
const posCss = read('src/pos/pos.css').trim(), posJs = bundle('src/pos/start-pos.js');
const posVersion = createHash('sha256').update(posCss + posJs).digest('hex').slice(0, 12);
writeFileSync('docs/pos.html', Object.entries({ VERSION: posVersion, CSS: posCss, JS: posJs }).reduce((html, [key, value]) => html.replace(`{{${key}}}`, () => value), read('src/pos/pos-page.html')));
writeFileSync('docs/owner.html', page('알바노트 점주 전용', '<meta name="robots" content="noindex"><link rel="icon" href="icon-192.png">', '', bundle('src/web/start-owner.js')));
cpSync('src/web/assets', 'docs', { recursive: true });
writeFileSync('dist/demo.html', page('알바노트 체험판', `<style>\n${posCss}\n</style>`, '<div id="demo"></div><div id="pos" hidden></div>', bundle('src/web/start-demo.js')));
console.log('dist 만들기 완료');
