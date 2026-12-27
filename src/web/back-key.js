// 폰의 뒤로 가기: 앱을 나가기 전에 열린 창 → 이전 탭 → 고른 날짜 → 이번 달 순서로 한 단계씩 돌아간다.
// 돌아갈 단계 수만큼 브라우저 방문 기록을 쌓아 두고, 화면에서 직접 닫으면 기록도 그만큼 줄인다.
import { app, todayText } from './state.js';
import { showMonth } from './client.js';
import { render } from './render.js';
import { $, closeSheet } from './ui.js';

const WELCOME_BACK = { number: 'phone' }; // 나머지 등록 화면은 처음 화면으로 돌아간다
const currentMonth = () => todayText().slice(0, 7);

// 지금 돌아갈 수 있는 단계들. 맨 앞이 가장 먼저 닫힌다.
export function backSteps() {
  const steps = [];
  if ($('#confirm')?.open) steps.push(() => $('#confirm').close('no'));
  if ($('#sheet')?.open) steps.push(closeSheet);
  if (!app.session?.token) {
    for (let at = app.welcome; at !== 'home'; at = WELCOME_BACK[at] || 'home') { const to = WELCOME_BACK[at] || 'home'; steps.push(() => { app.welcome = to; render(); }); }
    return steps;
  }
  for (const tab of [...app.tabsBefore].reverse()) steps.push(() => { app.tabsBefore.pop(); app.tab = tab; render(); scrollTo(0, 0); });
  if (app.day) steps.push(() => { app.day = ''; render(); });
  if (app.month !== currentMonth()) steps.push(() => { app.month = currentMonth(); app.day = ''; showMonth(); });
  return steps;
}

// 같은 탭을 여러 번 오가도 기록은 한 번씩만 남긴다
export function openTab(to) {
  if (to === app.tab) return;
  const before = [...app.tabsBefore, app.tab], at = before.indexOf(to);
  app.tabsBefore = at < 0 ? before : before.slice(0, at);
  app.tab = to;
}

export function listenBackKey() {
  let stacked = history.state?.depth || 0, moving = false;
  history.scrollRestoration = 'manual';
  const match = () => {
    if (moving) return;
    const depth = backSteps().length;
    if (depth < stacked) { moving = true; history.go(depth - stacked); }
    while (stacked < depth) { stacked += 1; history.pushState({ depth: stacked }, ''); }
  };
  addEventListener('popstate', (e) => {
    stacked = e.state?.depth || 0;
    // 화면에서 먼저 닫아 기록만 줄인 것이면 화면은 그대로 둔다
    if (!moving) for (let n = backSteps().length - stacked; n > 0; n--) backSteps()[0]();
    moving = false;
    match();
  });
  // 화면을 다시 그리거나 창이 열리고 닫힐 때마다 맞춘다
  const watch = new MutationObserver(match);
  watch.observe($('#app'), { childList: true });
  for (const id of ['#sheet', '#confirm']) watch.observe($(id), { attributes: true, attributeFilter: ['open'] });
}
