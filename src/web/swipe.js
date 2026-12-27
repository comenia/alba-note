// 달마다 내용이 바뀌는 화면을 좌우로 밀면 달이 넘어간다
import { app } from './state.js';
import { $ } from './ui.js';

const EDGE = 24; // 화면 끝에서 시작한 밀기는 아이폰의 뒤로 가기에 맡긴다
const FAR = 50;
const MONTH_TABS = ['calendar', 'settlement', 'people', 'pay'];

// 화면을 만지는 중에 다시 그리면 밀기와 누르기가 끊기므로, 손을 뗀 뒤에 한다
let touching = false, later = null;
export function whenHandsOff(work) {
  if (touching) later = work; else work();
}
function listenHands() {
  const change = (e) => {
    touching = e.touches.length > 0;
    // 누르기는 손을 뗀 바로 뒤에 처리되므로 조금 기다린다
    if (!touching && later) setTimeout(() => { if (!touching && later) { const work = later; later = null; work(); } }, 100);
  };
  for (const name of ['touchstart', 'touchend', 'touchcancel']) document.addEventListener(name, change, { passive: true });
}

export function listenSwipe(moveMonth) {
  listenHands();
  let from = null;
  const follow = (x) => { const page = $('.cal') || $('main > .page') || $('main > *'); if (page) page.style.transform = x ? `translateX(${x}px)` : ''; };
  document.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    from = e.touches.length === 1 && MONTH_TABS.includes(app.tab) && e.target.closest('main') && t.clientX > EDGE && t.clientX < innerWidth - EDGE ? { x: t.clientX, y: t.clientY } : null;
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!from) return;
    const dx = e.touches[0].clientX - from.x, dy = e.touches[0].clientY - from.y;
    if (!from.side && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { from = null; return; }
    if (Math.abs(dx) > 10) from.side = true;
    if (from.side) follow(dx * 0.5);
  }, { passive: true });
  const end = (e) => {
    if (!from) return;
    const dx = e.changedTouches[0].clientX - from.x, far = from.side && e.type === 'touchend' && Math.abs(dx) > FAR;
    from = null;
    follow(0);
    if (far) moveMonth(dx < 0 ? 1 : -1);
  };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
}
