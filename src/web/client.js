// 서버 호출과 화면 새로 고침
import { app } from './state.js';
import { toast, setBusy } from './ui.js';
import { render } from './render.js';

export async function call(action, payload) {
  setBusy(true);
  try {
    const reply = await app.send({ action, payload, token: app.session?.token });
    if (reply.signedOut) { app.saveSession({ token: '' }); app.data = null; app.welcome = 'home'; render(); }
    if (!reply.ok) throw new Error(reply.error);
    return reply.data;
  } finally { setBusy(false); }
}

export async function refresh() {
  const month = app.month;
  const data = await call('loadMonth', { month });
  if (month !== app.month) return; // 그 사이 다른 달로 넘어갔으면 버린다
  app.data = data;
  render();
}

// 저장 → 새로 고침 → 안내. 오류는 화면 아래에 보여 준다.
export async function run(work, done) {
  try {
    const result = await work();
    if (app.session?.token) await refresh();
    if (done) toast(done);
    return result ?? true;
  } catch (error) {
    toast(error.message || '연결을 확인해 주세요.', true);
    return false;
  }
}
