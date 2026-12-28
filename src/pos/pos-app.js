// 포스 화면의 동작: 이름을 고르고 PIN을 누르면 서버에 기록한다
import { formatDay, koreaDate, koreaTime } from '../core/time.js';
import { lengthOf, posScreen } from './pos-view.js';
import { createSetup, newSetup } from './pos-setup.js';

const RESULT = { in: (d) => `${d.name} 님, ${d.time} 출근했습니다`, out: (d) => `${d.name} 님, ${d.time} 퇴근했습니다`, cancel: (d) => `${d.name} 님, 방금 찍은 출근을 취소했습니다` };
const ACTION = { in: 'clockIn', out: 'clockOut', change: 'changePin', owner: 'openOwner', reset: 'resetOwnerPin' };
// 점주 쪽 창이 틀렸을 때 돌아갈 곳
const FIRST_STEP = { owner: 'owner', reset: 'mail' };
const SHOW_RESULT = 3000, LEAVE_PAD = 30000, WAIT_MAIL = 180000;

// send(요청) → 서버 답, saveToken(열쇠): 연결을 기억하거나 지운다, openOwner(열쇠): 점주 화면으로 넘어간다
export function createPos({ root, send, token = '', saveToken = () => {}, openOwner, signupCode = '' }) {
  const state = { data: null, pad: null, problem: '', connecting: !token, setup: newSetup(signupCode) };
  let padTimer, loadedAt = 0, sentTo = ''; // sentTo: 점주 확인 번호를 보낸 주소

  const draw = () => { root.innerHTML = posScreen(state); tick(); };
  function tick() {
    const day = root.querySelector('[data-pos-day]');
    if (!day) return;
    day.textContent = formatDay(koreaDate(Date.now()));
    root.querySelector('[data-pos-clock]').textContent = koreaTime(Date.now());
  }
  async function ask(action, payload) {
    const reply = await send({ action, payload, token });
    if (reply.signedOut && token) { token = ''; saveToken(''); Object.assign(state, { data: null, pad: null, connecting: true, problem: reply.error, setup: newSetup(signupCode) }); }
    if (reply.fresh) { state.data = reply.fresh; loadedAt = Date.now(); }
    if (!reply.ok) throw new Error(reply.error);
    return reply.data;
  }
  async function load() {
    if (!token) return draw();
    try { await ask('loadPos', {}); state.problem = ''; } catch (error) { state.problem = error.message; }
    if (!state.pad) draw(); // 누르는 중에는 화면을 바꾸지 않는다
  }
  function connected(newToken) {
    token = newToken; saveToken(token);
    Object.assign(state, { connecting: false, problem: '', setup: newSetup(signupCode) });
    draw();
    return load();
  }
  const goSetup = (page) => { Object.assign(state, { problem: '', setup: { ...state.setup, ...page } }); draw(); };
  const setupSteps = createSetup({ ask, go: goSetup, done: connected });
  // 적은 내용이 지워지지 않게, 틀렸을 때는 안내 문구만 바꾼다
  async function sendSetup(form) {
    const button = form.querySelector('button'), problem = root.querySelector('.connect .wrong');
    if (button.disabled) return;
    button.disabled = true; problem.textContent = '';
    try { await setupSteps[form.dataset.posForm](Object.fromEntries(new FormData(form))); } catch (error) { problem.textContent = error.message; } finally { button.disabled = false; }
  }

  function setPad(pad) {
    state.pad = pad;
    clearTimeout(padTimer);
    if (pad && !pad.sending) padTimer = setTimeout(() => setPad(null), pad.done ? SHOW_RESULT : pad.step === 'mail' ? WAIT_MAIL : LEAVE_PAD);
    draw();
  }
  function open(mode, id) {
    const { hasPin } = state.data.workers.find((w) => w.id === id);
    setPad({ mode, id, step: hasPin ? 'pin' : 'new', first: !hasPin, typed: '', pin: '', next: '', wrong: '' });
  }
  function openOwnerPad() {
    const { ownerReady, canReset } = state.data;
    if (ownerReady) return setPad({ mode: 'owner', step: 'owner', typed: '', wrong: '', canReset });
    if (canReset) return openReset();
    setPad({ done: '사장님 폰의 설정에서 점주 비밀번호를 먼저 정해 주세요' });
  }
  // 비밀번호를 처음 정하거나 잊었을 때: 메일로 받은 번호를 넣고 새로 정한다
  const openReset = () => setPad({ mode: 'reset', step: 'ask', typed: '', pin: '', next: '', wrong: '', sentTo });
  async function sendMail() {
    const { pad } = state;
    setPad({ ...pad, sending: true, wrong: '' });
    try { ({ sentTo } = await ask('askOwnerCode', {})); setPad({ ...pad, step: 'mail', sentTo, wrong: '' }); } catch (error) { if (state.data) setPad({ ...pad, wrong: error.message }); else draw(); }
  }
  function press(key) {
    const { pad } = state;
    if (!pad || pad.sending || pad.done || pad.step === 'ask') return;
    const typed = pad.typed + key;
    if (typed.length < lengthOf(pad)) return setPad({ ...pad, typed, wrong: '' });
    if (pad.step === 'new') return setPad({ ...pad, typed: '', next: typed, step: 'again', wrong: '' });
    if (pad.step === 'again' && typed !== pad.next) return setPad({ ...pad, typed: '', next: '', step: 'new', wrong: '두 번 누른 번호가 다릅니다. 다시 정해 주세요.' });
    if (pad.step === 'mail') return setPad({ ...pad, typed: '', pin: typed, step: 'new', wrong: '' });
    if (pad.step === 'pin' && pad.mode === 'change') return setPad({ ...pad, typed: '', pin: typed, step: 'new' });
    submit({ ...pad, typed, pin: pad.pin || typed });
  }
  async function submit(pad) {
    setPad({ ...pad, sending: true, wrong: '' });
    try {
      const reply = await ask(ACTION[pad.mode], pad.mode === 'reset' ? { code: pad.pin, pin: pad.next } : { id: pad.id, pin: pad.pin, next: pad.next, first: pad.first });
      if (pad.mode === 'reset') sentTo = '';
      if (FIRST_STEP[pad.mode]) { setPad(null); return openOwner(reply.token); }
      setPad({ ...pad, done: reply ? RESULT[reply.did](reply) : pad.first ? 'PIN을 정했습니다' : 'PIN을 바꿨습니다' });
    } catch (error) {
      if (!state.data) return draw();
      setPad({ ...pad, step: FIRST_STEP[pad.mode] || (pad.first ? 'new' : 'pin'), typed: '', pin: '', next: '', wrong: error.message });
      load(); // 답만 못 받고 기록은 됐을 수 있으므로 현황을 다시 받는다
    }
  }

  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-pos]');
    if (!el) return;
    const { pos, mode, id, key } = el.dataset;
    if (pos === 'open') open(mode, id);
    else if (pos === 'owner') openOwnerPad();
    else if (pos === 'key') press(key);
    else if (pos === 'erase') { if (!state.pad.sending) setPad({ ...state.pad, typed: state.pad.typed.slice(0, -1) }); }
    else if (pos === 'close') { if (!state.pad.sending) setPad(null); }
    else if (pos === 'forgot') openReset();
    else if (pos === 'mail') { if (!state.pad.sending) sendMail(); }
    else if (pos === 'have-number') setPad({ ...state.pad, step: 'mail', wrong: '' });
    else if (pos === 'setup') goSetup({ page: el.dataset.page });
    else if (pos === 'reload') load();
  });
  root.addEventListener('submit', (e) => { e.preventDefault(); sendSetup(e.target); });
  // 포스에 자판이 있으면 숫자를 쳐도 된다
  document.addEventListener('keydown', (e) => {
    if (!state.pad || root.hidden) return;
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace' && !state.pad.sending) setPad({ ...state.pad, typed: state.pad.typed.slice(0, -1) });
    else if (e.key === 'Escape' && !state.pad.sending) setPad(null);
  });
  draw();
  load();
  return { tick, load, isIdle: () => !state.pad && !state.connecting, loadedAt: () => loadedAt };
}
