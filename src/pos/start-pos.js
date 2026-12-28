// 매장 포스에서 여는 출퇴근 화면 시작
import { sendToServer } from '../web/send.js';
import { createPos } from './pos-app.js';

const KEY = 'alba-note-pos';
const MINUTE = 60000;

// 연결 문제도 화면에 보여 줄 답으로 바꾼다
const sendFromPos = (request) => sendToServer(request).catch((error) => ({ ok: false, error: `${error.message} 기록되지 않았을 수 있으니 다시 눌러 주세요.` }));

const screen = createPos({
  root: document.querySelector('#pos'), send: sendFromPos, token: localStorage.getItem(KEY) || '',
  saveToken: (token) => { if (token) localStorage.setItem(KEY, token); else localStorage.removeItem(KEY); },
  openOwner: (token) => { sessionStorage.setItem('alba-note-owner', token); location.href = 'owner.html'; },
});

setInterval(screen.tick, 1000);
// 하루 종일 켜 두는 화면이라 10분마다, 또는 오랜만에 만질 때만 새로 받는다
setInterval(() => { if (screen.isIdle() && Date.now() - screen.loadedAt() > 10 * MINUTE) screen.load(); }, MINUTE);
document.addEventListener('pointerdown', () => { if (screen.isIdle() && Date.now() - screen.loadedAt() > MINUTE) screen.load(); });

// 새 버전이 올라왔으면 쓰지 않을 때 화면을 새로 연다
async function openNewPos() {
  try {
    const mine = document.querySelector('meta[name="app-version"]').content;
    const latest = (await (await fetch(location.pathname, { cache: 'reload' })).text()).match(/name="app-version" content="([0-9a-f]{12})"/)?.[1];
    if (latest && latest !== mine && screen.isIdle()) location.reload();
  } catch { /* 다음에 다시 묻는다 */ }
}
setInterval(openNewPos, 60 * MINUTE);
