// 실제 앱 시작: 구글 서버에 연결하고 이 폰의 열쇠를 기억한다
import { app, todayText } from './state.js';
import { SERVER_ID } from '../config.js';
import { inviteCodeIn } from './links.js';
import { listen } from './events.js';
import { render } from './render.js';
import { run } from './client.js';
import { FORMS } from './forms.js';

const SAVED = 'alba-note';

async function sendToServer(request) {
  if (!SERVER_ID) throw new Error('아직 서버가 연결되지 않은 앱입니다.');
  let text;
  try {
    text = await (await fetch(`https://script.google.com/macros/s/${SERVER_ID}/exec`, { method: 'POST', body: JSON.stringify(request) })).text();
  } catch { throw new Error('인터넷 연결을 확인해 주세요.'); }
  try { return JSON.parse(text); } catch { throw new Error('서버가 응답하지 않습니다. 잠시 뒤 다시 시도해 주세요.'); }
}

function startLive() {
  const code = inviteCodeIn(location.hash);
  const saved = JSON.parse(localStorage.getItem(SAVED) || '{}');
  app.saveSession = (session) => { app.session = session; localStorage.setItem(SAVED, JSON.stringify(session)); };
  app.session = { token: saved.token || '' };
  app.send = sendToServer;
  app.day = todayText();
  app.month = app.day.slice(0, 7);
  listen();
  render();
  if (app.session.token) run(async () => {});
  else if (code) FORMS.findInvite({ code });
  // 다시 앱으로 돌아오면 상대가 바꾼 내용을 받아 온다
  document.addEventListener('visibilitychange', () => { if (!document.hidden && app.session.token && !document.querySelector('dialog[open]') && app.tab === 'calendar') run(async () => {}); });
}
startLive();
