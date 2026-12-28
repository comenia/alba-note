// 체험판 시작: 서버 없이 브라우저 안에서 같은 기능을 돌린다. 새로 열면 처음 상태로 돌아간다.
import { app, todayText } from './state.js';
import { esc } from '../core/html.js';
import { createMemoryStore } from '../server/memory-store.js';
import { registerDevice, issueCode } from '../server/devices.js';
import { savePin } from '../server/pin.js';
import { connectPos } from '../server/pos-devices.js';
import { createPos } from '../pos/pos-app.js';
import { handleRequest } from '../server/api.js';
import { demoRows } from './demo-data.js';
import { setSaved } from './pending.js';
import { listen } from './events.js';
import { render } from './render.js';
import { refresh, run, startWith } from './client.js';
import { $, openSheet, closeSheet } from './ui.js';

const mails = [];
const OWNER_PIN = '123456';
const demoHash = (text) => { let a = 5381, b = 52711; for (const c of text) { a = (a * 33) ^ c.charCodeAt(0); b = (b * 31) ^ c.charCodeAt(0); } return `${a >>> 0}-${b >>> 0}`; };
const demoId = () => Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 8)).join('');

function startDemo() {
  const store = createMemoryStore();
  const ctx = { store, appUrl: 'https://alba-note.example/', now: () => Date.now(), newId: demoId, randomInt: (n) => Math.floor(Math.random() * n), hash: demoHash, secret: () => 'demo', log: (e) => console.error(e), mail: (m) => { mails.unshift(m); drawBar(); } };
  for (const [table, rows] of Object.entries(demoRows(todayText()))) for (const r of rows) store.insert(table, table === 'stores' ? r : { ...r, storeId: 'cafe' });
  const tokenFor = (id) => registerDevice(ctx, store.all('members').find((m) => m.id === id), '체험용 폰').token;
  const phones = { boss: { label: '사장님 폰', token: tokenFor('boss') }, w1: { label: '민지 폰', token: tokenFor('w1') }, fresh: { label: '새 폰', token: '' }, pos: { label: '포스', token: '' } };
  const posToken = connectPos(ctx, { code: issueCode(ctx, { id: 'boss', storeId: 'cafe' }, 'pos') }).token;
  savePin(ctx, 'boss', OWNER_PIN);
  let current = 'boss';

  function drawBar() {
    $('#demo').innerHTML = `<p>예시 자료로 만든 체험판입니다. 메일은 실제로 가지 않고, 새로 열면 처음으로 돌아갑니다.${current === 'pos' ? ` 점주 비밀번호는 ${OWNER_PIN}이고, 잊었을 때의 확인 번호는 보낸 메일에 있습니다.` : ''}</p><div class="phones">${Object.entries(phones).map(([key, p]) => `<button data-phone="${key}" aria-pressed="${key === current}">${p.label}</button>`).join('')}</div><button data-mails>보낸 메일 ${mails.length}</button>`;
  }
  // 포스는 폰 화면 대신 매장 화면을 보여 준다
  let pos = null;
  function showPos() {
    pos ||= createPos({ root: $('#pos'), send: app.send, token: posToken, openOwner: showOwner, signupCode: app.demoSignupCode });
    pos.load();
    drawBar();
  }
  // 점주 비밀번호를 넣으면 같은 포스에 사장님 화면을 연다
  function showOwner(token, data) {
    phones.pos.token = token;
    $('#pos').hidden = true; $('#app').hidden = false;
    openAs('pos', data);
  }
  function openAs(key, data) {
    setSaved(null);
    Object.assign(app, { session: { token: phones[key].token }, day: '', unsaved: [], tab: 'calendar', tabsBefore: [], welcome: 'home' });
    drawBar();
    if (data) return startWith(data);
    render();
    if (app.session.token) run(refresh, '', '');
  }
  function showPhone(key) {
    current = key;
    closeSheet();
    $('#pos').hidden = key !== 'pos'; $('#app').hidden = key === 'pos';
    if (key === 'pos') return showPos();
    openAs(key);
  }
  $('#demo').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.phone) showPhone(b.dataset.phone);
    else if (b) openSheet('보낸 메일', mails.map((m) => `<article class="mail"><strong>${esc(m.subject)}</strong><small>받는 사람 ${esc(m.to)}</small><div class="slip">${m.html}</div></article>`).join('') || '<p>아직 보낸 메일이 없습니다. 체험판에서는 실제로 발송되지 않습니다.</p>');
  });
  Object.assign(app, { demo: true, lock: () => showPhone('pos'), demoSignupCode: issueCode(ctx, { id: 'operator', storeId: '' }, 'signup'), month: todayText().slice(0, 7) });
  app.saveSession = (session) => { app.session = session; phones[current].token = session.token; };
  app.send = async (request) => JSON.parse(JSON.stringify(handleRequest(ctx, JSON.parse(JSON.stringify(request)))));
  listen();
  showPhone('boss');
}
startDemo();
