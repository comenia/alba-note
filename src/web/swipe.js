// 달마다 내용이 바뀌는 화면을 좌우로 밀면 달이 넘어간다
import { app } from './state.js';
import { $ } from './ui.js';

const EDGE = 24; // 화면 끝에서 시작한 밀기는 아이폰의 뒤로 가기에 맡긴다
const FAR = 50;
const MONTH_TABS = ['calendar', 'settlement', 'people', 'pay'];

export function listenSwipe(moveMonth) {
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
