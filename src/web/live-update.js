// 앱이 화면에 떠 있는 동안 상대가 바꾼 내용을 받아 온다.
// 모든 매장이 구글 서버 하나를 함께 쓰고, 동시에 30건까지와 하루 총 처리 시간의 한도가 있다.
// 그래서 만지지 않는 화면은 뜸하게 묻고, 오래 두면 멈췄다가 다시 만질 때 바로 묻는다.
import { app } from './state.js';
import { checkForNews } from './client.js';
import { openNewVersion } from './new-version.js';

const SECOND = 1000;

// 마지막으로 만진 뒤 지난 시간과 바로 앞 요청의 실패 여부로 다음에 물을 때까지의 시간을 정한다. 0이면 멈춘다.
export function waitBeforeNext(idle, failed) {
  if (idle > 600 * SECOND) return 0;
  if (failed || idle > 300 * SECOND) return 60 * SECOND;
  return idle > 60 * SECOND ? 20 * SECOND : 5 * SECOND;
}

export function startLiveUpdate() {
  let touched = Date.now(), failed = false, timer, asking = false;
  const plan = () => {
    clearTimeout(timer);
    const wait = waitBeforeNext(Date.now() - touched, failed);
    if (wait && !document.hidden) timer = setTimeout(ask, wait);
  };
  async function ask() {
    if (asking) return;
    asking = true;
    try { if (app.session?.token) await checkForNews(); failed = false; } catch { failed = true; }
    asking = false;
    openNewVersion();
    plan();
  }
  document.addEventListener('pointerdown', () => {
    const wasAway = Date.now() - touched > 60 * SECOND;
    touched = Date.now();
    if (wasAway) ask(); // 오랜만에 만지면 기다리지 않고 바로 묻는다
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(timer); else { touched = Date.now(); ask(); } });
  plan();
}
