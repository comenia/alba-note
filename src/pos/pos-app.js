// 포스 화면의 동작: 이름을 고르고 PIN을 누르면 서버에 기록한다
import { formatDay, koreaDate, koreaTime } from '../core/time.js';
import { lengthOf, posScreen } from './pos-view.js';

const RESULT = { in: (d) => `${d.name} 님, ${d.time} 출근했습니다`, out: (d) => `${d.name} 님, ${d.time} 퇴근했습니다`, cancel: (d) => `${d.name} 님, 방금 찍은 출근을 취소했습니다` };
const ACTION = { in: 'clockIn', out: 'clockOut', change: 'changePin', owner: 'openOwner' };
const SHOW_RESULT = 3000, LEAVE_PAD = 30000;

// send(요청) → 서버 답, saveToken(열쇠): 연결을 기억하거나 지운다, openOwner(열쇠): 점주 화면으로 넘어간다
export function createPos({ root, send, token = '', saveToken = () => {}, openOwner }) {
  const state = { data: null, pad: null, problem: '', connecting: !token };
  let padTimer, loadedAt = 0;

  const draw = () => { root.innerHTML = posScreen(state); tick(); };
  function tick() {
    const day = root.querySelector('[data-pos-day]');
    if (!day) return;
    day.textContent = formatDay(koreaDate(Date.now()));
    root.querySelector('[data-pos-clock]').textContent = koreaTime(Date.now());
  }
  async function ask(action, payload) {
    const reply = await send({ action, payload, token });
    if (reply.signedOut) { token = ''; saveToken(''); Object.assign(state, { data: null, pad: null, connecting: true, problem: reply.error }); }
    if (reply.fresh) { state.data = reply.fresh; loadedAt = Date.now(); }
    if (!reply.ok) throw new Error(reply.error);
    return reply.data;
  }
  async function load() {
    if (!token) return draw();
    try { await ask('loadPos', {}); state.problem = ''; } catch (error) { state.problem = error.message; }
    if (!state.pad) draw(); // 누르는 중에는 화면을 바꾸지 않는다
  }
  async function connect(code) {
    try { token = (await ask('connectPos', { code })).token; saveToken(token); Object.assign(state, { connecting: false, problem: '' }); } catch (error) { state.problem = error.message; draw(); return; }
    draw();
    await load();
  }

  function setPad(pad) {
    state.pad = pad;
    clearTimeout(padTimer);
    if (pad && !pad.sending) padTimer = setTimeout(() => setPad(null), pad.done ? SHOW_RESULT : LEAVE_PAD);
    draw();
  }
  function open(mode, id) {
    const { hasPin } = state.data.workers.find((w) => w.id === id);
    setPad({ mode, id, step: hasPin ? 'pin' : 'new', first: !hasPin, typed: '', pin: '', next: '', wrong: '' });
  }
  function openOwnerPad() {
    if (!state.data.ownerReady) return setPad({ done: '사장님 폰의 설정에서 점주 비밀번호를 먼저 정해 주세요' });
    setPad({ mode: 'owner', step: 'owner', typed: '', wrong: '' });
  }
  function press(key) {
    const { pad } = state;
    if (!pad || pad.sending || pad.done) return;
    const typed = pad.typed + key;
    if (typed.length < lengthOf(pad)) return setPad({ ...pad, typed, wrong: '' });
    if (pad.step === 'new') return setPad({ ...pad, typed: '', next: typed, step: 'again', wrong: '' });
    if (pad.step === 'again' && typed !== pad.next) return setPad({ ...pad, typed: '', next: '', step: 'new', wrong: '두 번 누른 PIN이 다릅니다. 다시 정해 주세요.' });
    if (pad.step === 'pin' && pad.mode === 'change') return setPad({ ...pad, typed: '', pin: typed, step: 'new' });
    submit({ ...pad, typed, pin: pad.pin || typed });
  }
  async function submit(pad) {
    setPad({ ...pad, sending: true, wrong: '' });
    try {
      const reply = await ask(ACTION[pad.mode], { id: pad.id, pin: pad.pin, next: pad.next, first: pad.first });
      if (pad.mode === 'owner') { setPad(null); return openOwner(reply.token); }
      setPad({ ...pad, done: reply ? RESULT[reply.did](reply) : pad.first ? 'PIN을 정했습니다' : 'PIN을 바꿨습니다' });
    } catch (error) {
      if (!state.data) return draw();
      setPad({ ...pad, step: pad.mode === 'owner' ? 'owner' : pad.first ? 'new' : 'pin', typed: '', pin: '', next: '', wrong: error.message });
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
    else if (pos === 'reload') load();
  });
  root.addEventListener('submit', (e) => { e.preventDefault(); connect(root.querySelector('#pos-number').value); });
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
