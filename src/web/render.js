// 상태에 맞는 화면을 그린다
import { app, isOwner } from './state.js';
import { esc } from '../core/html.js';
import { formatMonth } from '../core/time.js';
import { $ } from './ui.js';
import { welcomeView } from './views/welcome.js';
import { calendarView } from './views/calendar.js';
import { settlementView, myPayView } from './views/settlement.js';
import { peopleView, myInfoView } from './views/people.js';
import { settingsView } from './views/settings.js';

const OWNER_TABS = { calendar: ['달력', calendarView], settlement: ['정산', settlementView], people: ['알바생', peopleView], settings: ['설정', settingsView] };
const WORKER_TABS = { calendar: ['달력', calendarView], pay: ['급여', myPayView], info: ['내 정보', myInfoView] };

export function render() {
  const root = $('#app');
  if (!app.session?.token) { root.innerHTML = welcomeView(); return; }
  if (!app.data) { root.innerHTML = '<div class="welcome"><h1>알바노트</h1><p class="lead">불러오는 중입니다.</p><button class="big" data-do="reload">다시 불러오기</button></div>'; return; }
  const tabs = isOwner() ? OWNER_TABS : WORKER_TABS;
  if (!tabs[app.tab]) app.tab = 'calendar';
  root.innerHTML = `<header class="top"><div class="bar"><span>${esc(app.data.settings.storeName)}</span><span>${esc(app.data.me.name)}</span></div>
    <div class="month"><button data-do="moveMonth" data-by="-1" aria-label="이전 달"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h1>${formatMonth(app.month)}</h1><button data-do="moveMonth" data-by="1" aria-label="다음 달"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></div></header>
    <main>${tabs[app.tab][1]()}</main>
    <nav>${Object.entries(tabs).map(([key, [label]]) => `<button data-do="tab" data-to="${key}" ${key === app.tab ? 'aria-current="page"' : ''}>${label}</button>`).join('')}</nav>`;
}
