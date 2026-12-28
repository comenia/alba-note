// 실제 앱 시작: 구글 서버에 연결하고 이 폰의 열쇠를 기억한다
import { app, todayText } from './state.js';
import { sendToServer } from './send.js';
import { deviceLabel, inviteCodeIn, isIos, moveCodeIn } from './links.js';
import { listen } from './events.js';
import { listenBackKey } from './back-key.js';
import { render } from './render.js';
import { refresh, run, save } from './client.js';
import { setSaved } from './pending.js';
import { startLiveUpdate } from './live-update.js';
import { watchInstall } from './install.js';
import { clearCopy, readCopy, saveCopy } from './phone-copy.js';
import { FORMS } from './forms.js';

const SAVED = 'alba-note';

function startLive() {
  const code = inviteCodeIn(location.hash), moveCode = moveCodeIn(location.hash);
  const saved = JSON.parse(localStorage.getItem(SAVED) || '{}');
  app.saveSession = (session) => { app.session = session; clearCopy(); localStorage.setItem(SAVED, JSON.stringify(session)); };
  app.session = { token: saved.token || '' };
  app.saveData = saveCopy;
  if (app.session.token) setSaved(readCopy());
  app.send = sendToServer;
  app.month = todayText().slice(0, 7);
  // 아이폰은 지금 주소로 홈 화면에 추가되어야 코드가 따라가므로 시작 주소가 적힌 파일을 쓰지 않는다
  if (!isIos()) document.head.insertAdjacentHTML('beforeend', '<link rel="manifest" href="manifest.webmanifest">');
  watchInstall();
  listen();
  listenBackKey();
  render();
  if (app.session.token) run(refresh, '', '');
  else if (moveCode) run(async () => { app.saveSession(await save('redeemMoveCode', { code: moveCode, label: deviceLabel(navigator.userAgent) })); await refresh(); });
  else if (code) FORMS.findInvite({ code });
  startLiveUpdate();
}
startLive();
