// 서버 호출. 화면은 먼저 바꾸고 자료는 뒤에서 맞춘다.
import { app, isLoaded } from './state.js';
import { mergeMonths, monthsAround, nextCenter } from './month-cache.js';
import { $, toast, clearToast } from './ui.js';
import { setSaved } from './pending.js';
import { whenHandsOff } from './swipe.js';
import { render, renderIfChanged } from './render.js';

let writes = 0; // 지금까지 시작한 저장 수
let pending = 0; // 아직 답을 받지 못한 저장 수
let lastWrite = Promise.resolve();
const loadingMonths = new Set(); // 지금 받는 중인 달

function keepData(fresh) {
  setSaved(mergeMonths(app.saved, fresh, Date.now()));
  app.saveData?.(app.saved);
}

// 다른 요청의 답에 함께 받은 자료로 화면을 바로 연다
export function startWith(data) {
  keepData(data);
  render();
  loadAhead();
}

async function request(action, payload) {
  const reply = await app.send({ action, payload, token: app.session?.token, month: app.month });
  if (reply.signedOut) { app.saveSession({ token: '' }); setSaved(null); app.unsaved = []; app.welcome = 'home'; render(); }
  if (!reply.ok) throw new Error(reply.error);
  return reply;
}

// 저장은 누른 순서대로 하나씩 보낸다. 답에 새 자료가 함께 오면 그것을 쓴다.
let writeProblem = '';
export function call(action, payload) {
  writes += 1; pending += 1;
  const session = app.session;
  const job = lastWrite.then(async () => {
    try {
      const reply = await request(action, payload);
      if (reply.fresh && session === app.session) keepData(reply.fresh);
      return { data: reply.data, fresh: Boolean(reply.fresh) };
    } finally { pending -= 1; }
  });
  lastWrite = job.catch((error) => { writeProblem = error.message; });
  return job;
}

export const isSaving = () => pending > 0;
// 하던 저장이 모두 끝날 때까지 기다리고, 못한 것이 있으면 이유를 준다
export async function finishSaving() {
  writeProblem = '';
  for (let last; last !== lastWrite;) { last = lastWrite; await last; }
  return writeProblem;
}

// center의 앞뒤 달을 받아 모아 둔다
async function loadAround(center) {
  const at = writes, busy = pending, session = app.session, months = monthsAround(center);
  for (const m of months) loadingMonths.add(m);
  try {
    const { data } = await request('loadMonth', { month: center });
    // 저장과 겹쳤으면 옛 자료일 수 있고, 다른 폰으로 바꿨으면 남의 자료이므로 버린다
    if (busy || at !== writes || session !== app.session) return;
    keepData(data);
    whenHandsOff(renderIfChanged);
  } finally { for (const m of months) loadingMonths.delete(m); }
  if (!isLoaded()) loadAhead(); // 받는 사이에 더 먼 달로 넘어갔으면 이어서 받는다
}

// 넘길 만한 달을 미리 받는다. 저장 중이면 저장이 끝난 뒤에 받는다.
function loadAhead(onError = () => {}) {
  if (pending || !app.session?.token) return;
  for (let c; (c = nextCenter(app.month, app.data?.fetched || {}, loadingMonths, Date.now()));) loadAround(c).catch(onError);
}

export async function refresh() {
  await loadAround(app.month);
  loadAhead();
}

// 상대가 바꾼 것이 있는지 조용히 묻는다. 이미 받는 중이거나 저장 중이면 그 답에 새 자료가 온다.
export async function checkForNews() {
  if (!pending && !loadingMonths.has(app.month)) await loadAround(app.month);
}

// 받아 둔 달이면 바로 보여 주고, 모자라거나 오래된 달은 뒤에서 받아 온다
export function showMonth() {
  render();
  loadAhead((error) => toast(error.message, true));
}

// 저장 → 화면 맞추기 → 안내. 오류는 화면 아래에 보여 준다.
// done은 문구나, 문구를 고르는 함수다. doing은 서버 답이 올 때까지 떠 있는 안내이고, ''이면 띄우지 않는다.
export async function run(work, done, doing = '잠시만 기다려 주세요.') {
  if ($('#problem')) $('#problem').textContent = '';
  try {
    const job = work();
    if (doing) toast(doing, false, true);
    const result = await job;
    const text = typeof done === 'function' ? done() : done;
    if (text) toast(text); else if (doing) clearToast(doing);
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
    if (app.session?.token) { if (fresh) { render(); loadAhead(); } else await refresh(); }
    return data;
  } catch (error) {
    if (app.session?.token) refresh().catch(() => {}); // 미리 바꾼 화면을 되돌린다
    throw error;
  }
}
