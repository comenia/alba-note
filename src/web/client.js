// 서버 호출. 화면은 먼저 바꾸고 자료는 뒤에서 맞춘다.
import { app } from './state.js';
import { addMonths } from '../core/time.js';
import { $, toast, setBusy } from './ui.js';
import { render } from './render.js';

let writes = 0; // 지금까지 시작한 저장 수
let lastWrite = Promise.resolve();

async function request(action, payload) {
  setBusy(1);
  try {
    const reply = await app.send({ action, payload, token: app.session?.token, month: app.month });
    if (reply.signedOut) { app.saveSession({ token: '' }); app.data = null; app.unsaved = []; app.welcome = 'home'; render(); }
    if (!reply.ok) throw new Error(reply.error);
    return reply;
  } finally { setBusy(-1); }
}

// 저장은 누른 순서대로 하나씩 보낸다. 답에 새 자료가 함께 오면 그것을 쓴다.
export function call(action, payload) {
  writes += 1;
  const session = app.session;
  const job = lastWrite.then(async () => {
    const reply = await request(action, payload);
    if (reply.fresh && session === app.session) app.data = reply.fresh;
    return { data: reply.data, fresh: Boolean(reply.fresh) && isAround() };
  });
  lastWrite = job.catch(() => {});
  return job;
}

// 지금 달의 앞뒤 달까지 받아 두었는지
function isAround() {
  const months = app.data?.months || [];
  return [-1, 0, 1].every((n) => months.includes(addMonths(app.month, n)));
}

export async function refresh() {
  const at = writes, month = app.month, session = app.session;
  const { data } = await request('loadMonth', { month });
  // 그 사이 저장했거나 다른 달로 갔거나 다른 폰으로 바꿨으면 버린다
  if (at !== writes || month !== app.month || session !== app.session) return;
  app.data = data;
  // 설정 같은 화면에서 글자를 적는 중이면 지우지 않는다
  if (!document.activeElement?.matches('#app input')) render();
}

// 받아 둔 달이면 바로 보여 주고, 앞뒤 달이 없을 때만 뒤에서 받아 온다
export function showMonth() {
  render();
  if (!isAround()) refresh().catch((error) => toast(error.message, true));
}

// 저장 → 화면 맞추기 → 안내. 오류는 화면 아래에 보여 준다.
export async function run(work, done) {
  if ($('#problem')) $('#problem').textContent = '';
  try {
    const result = await work();
    if (done) toast(done);
    return result ?? true;
  } catch (error) {
    const message = error.message || '연결을 확인해 주세요.';
    // 등록 화면에서는 에러가 사라지지 않게 화면에 남긴다
    const problem = $('#problem');
    if (problem) { problem.textContent = message; problem.scrollIntoView({ block: 'center' }); }
    else toast(message, true);
    return false;
  }
}

// 저장 한 번. 로그인한 상태면 새 자료로 화면을 다시 그린다.
export async function save(action, payload, beforeRender = () => {}) {
  try {
    const { data, fresh } = await call(action, payload);
    beforeRender();
    if (app.session?.token) { if (fresh) render(); else await refresh(); }
    return data;
  } catch (error) {
    if (app.session?.token) refresh().catch(() => {}); // 미리 바꾼 화면을 되돌린다
    throw error;
  }
}
