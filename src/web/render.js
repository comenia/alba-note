// 상태에 맞는 화면을 그린다
import { app, isOnPos, isOwner, isPosLimited } from './state.js';
import { esc } from '../core/html.js';
import { formatMonth } from '../core/time.js';
import { $ } from './ui.js';
import { welcomeView } from './views/welcome.js';
import { calendarView } from './views/calendar.js';
import { settlementView, myPayView } from './views/settlement.js';
import { peopleView, myInfoView } from './views/people.js';
import { settingsView } from './views/settings.js';

const OWNER_TABS = { calendar: ['달력', calendarView], settlement: ['정산', settlementView], people: ['알바생', peopleView], settings: ['설정', settingsView] };
const POS_TABS = { calendar: OWNER_TABS.calendar, settlement: OWNER_TABS.settlement };
const WORKER_TABS = { calendar: ['달력', calendarView], pay: ['급여', myPayView], info: ['내 정보', myInfoView] };

const FORM_TABS = ['info', 'settings']; // 화면 안에 바로 적는 칸이 있는 곳

const waitingView = (text) => `<div class="welcome">${text}<p class="lead">불러오는 중입니다.</p><button class="big" data-do="reload">다시 불러오기</button></div>`;

function screenHtml() {
  if (!app.session?.token) return welcomeView();
  if (!app.data) return waitingView('<h1>알바노트</h1>');
  const tabs = !isOwner() ? WORKER_TABS : isPosLimited() ? POS_TABS : OWNER_TABS;
  if (!tabs[app.tab]) app.tab = 'calendar';
  // 폰에 남겨 둔 옛 내용을 고쳐 저장하지 않게, 새 자료가 올 때까지 적는 칸을 잠근다
  const locked = app.data.fromPhone && FORM_TABS.includes(app.tab), page = tabs[app.tab][1]();
  const view = locked ? `<fieldset class="locked" disabled>${page}</fieldset>` : page;
  return `<header class="top"><div class="bar"><span>${esc(app.data.settings.storeName)}</span>${isOnPos() ? '<button class="lock" data-do="lockOwner">잠그고 나가기</button>' : `<span>${esc(app.data.me.name)}</span>`}</div>
    <div class="month"><button data-do="moveMonth" data-by="-1" aria-label="이전 달"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h1>${formatMonth(app.month)}</h1><button data-do="moveMonth" data-by="1" aria-label="다음 달"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div></header>
    <main>${view}</main>
    <nav>${Object.entries(tabs).map(([key, [label]]) => `<button data-do="tab" data-to="${key}" ${key === app.tab ? 'aria-current="page"' : ''}>${label}</button>`).join('')}</nav>`;
}

let drawn = '';
export function render() {
  drawn = screenHtml();
  $('#app').innerHTML = drawn;
}
// 뒤에서 자료를 받았을 때: 보이는 것이 같으면 그대로 둬서 넘기던 손가락을 방해하지 않는다
export function renderIfChanged() {
  // 적고 있는 칸이 있는 화면은 지우지 않는다. 잠긴 옛 내용이면 새로 그려서 연다.
  if (FORM_TABS.includes(app.tab) && drawn.includes('<nav>') && !drawn.includes('class="locked"')) return;
  if (screenHtml() !== drawn) render();
}
