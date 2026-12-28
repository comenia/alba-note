// 포스의 "점주 전용" 화면 시작: 근무와 정산을 보여 주고, 2분 동안 만지지 않으면 잠근다. 자료는 포스에 남기지 않는다.
import { app, todayText } from './state.js';
import { sendToServer } from './send.js';
import { listen } from './events.js';
import { listenBackKey } from './back-key.js';
import { startLiveUpdate } from './live-update.js';
import { render } from './render.js';
import { $ } from './ui.js';
import { refresh, run } from './client.js';

const PASS = 'alba-note-owner', IDLE = 2 * 60000;

function startOwner() {
  // 열쇠는 읽자마자 지운다. 새로 고치거나 뒤로 갔다 와도 비밀번호를 다시 넣어야 한다.
  const token = sessionStorage.getItem(PASS);
  sessionStorage.removeItem(PASS);
  const leave = () => location.replace('pos.html');
  addEventListener('pageshow', (e) => { if (e.persisted) leave(); });
  if (!token) return leave();
  let touched = Date.now();
  app.lock = () => { $('#app').innerHTML = ''; sendToServer({ action: 'lockOwner', payload: {}, token }).catch(() => {}); setTimeout(leave, 300); };
  app.session = { token };
  app.saveSession = (session) => { if (!session.token) leave(); };
  app.send = sendToServer;
  app.month = todayText().slice(0, 7);
  for (const name of ['pointerdown', 'keydown']) document.addEventListener(name, () => { touched = Date.now(); });
  setInterval(() => { if (Date.now() - touched > IDLE) app.lock(); }, 5000);
  listen();
  listenBackKey();
  render();
  run(refresh, '', '');
  startLiveUpdate();
}
startOwner();
