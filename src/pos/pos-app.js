// 포스 화면의 동작: 이름을 고르고 PIN을 누르면 서버에 기록한다
import { formatDay, koreaDate, koreaTime } from '../core/time.js';
import { lengthOf, padLayer, posScreen } from './pos-view.js';
import { createSetup, newSetup } from './pos-setup.js';
import { createStamps } from './pos-stamps.js';
import { dropPosCopy, keepPosCopy, readPosCopy } from './pos-copy.js';

const RESULT = { in: (d) => `${d.name} 님, ${d.time} 출근했습니다`, out: (d) => `${d.name} 님, ${d.time} 퇴근했습니다`, cancel: (d) => `${d.name} 님, 방금 찍은 출근을 취소했습니다` };
const ACTION = { in: 'clockIn', out: 'clockOut', change: 'changePin', owner: 'openOwner', reset: 'resetOwnerPin' };
// 점주 쪽 창이 틀렸을 때 돌아갈 곳
const FIRST_STEP = { owner: 'owner', reset: 'mail' };
const SHOW_RESULT = 1000, LEAVE_PAD = 30000, WAIT_MAIL = 180000;

// send(요청) → 서버 답, saveToken(열쇠): 연결을 기억하거나 지운다, openOwner(열쇠, 이 달 자료): 점주 화면으로 넘어간다, box: 현황 사본을 둘 곳
export function createPos({ root, send, token = '', saveToken = () => {}, openOwner, signupCode = '', box = null, full = null }) {
  const state = { data: token ? readPosCopy(box, koreaDate(Date.now())) : null, pad: null, notice: '', problem: '', connecting: !token, setup: newSetup(signupCode) };
  let padTimer, noticeTimer, drawn = '', loadedAt = 0, sentTo = ''; // sentTo: 점주 확인 번호를 보낸 주소

  // 숫자를 누를 때마다 카드까지 다시 그리지 않게, 바뀐 층만 그린다
  root.innerHTML = '<div></div><div></div>';
  const [base, layer] = root.children;
  function draw() {
    const html = posScreen({ ...state, full: full?.can() ? (full.is() ? 'on' : 'off') : '', busy: stamps.busy, failed: stamps.failed });
    if (html !== drawn) { base.innerHTML = html; drawn = html; tick(); }
    layer.innerHTML = padLayer(state);
  }
  function setData(data) { state.data = data; loadedAt = Date.now(); keepPosCopy(box, data); }
  const stamps = createStamps({
    show: draw, send: (action, payload) => askServer(action, payload), reload: () => load(),
    setWorker: (id, fresh) => { const next = fresh?.workers.find((w) => w.id === id); if (next && state.data) setData({ ...state.data, today: fresh.today, workers: state.data.workers.map((w) => (w.id === id ? next : w)) }); },
  });
  // 확인 문구는 1초만 보여 주고, 다른 사람이 누르는 것을 막지 않는다
  function notify(text) {
    state.notice = text;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { state.notice = ''; draw(); }, SHOW_RESULT);
    draw();
  }
  function tick() {
    const day = root.querySelector('[data-pos-day]');
    if (!day) return;
    day.textContent = formatDay(koreaDate(Date.now()));
    root.querySelector('[data-pos-clock]').textContent = koreaTime(Date.now());
  }
  async function askServer(action, payload) {
    const reply = await send({ action, payload, token });
    if (reply.signedOut && token) { token = ''; saveToken(''); dropPosCopy(box); Object.assign(state, { data: null, pad: null, connecting: true, problem: reply.error, setup: newSetup(signupCode) }); }
    if (!reply.ok) throw new Error(reply.error);
    return reply;
  }
  // 그 사이 다른 사람이 찍은 것이 있으면 옛 현황일 수 있으므로 쓰지 않는다
  async function ask(action, payload) {
    const { data, fresh } = await askServer(action, payload);
    if (fresh && !stamps.count()) setData(fresh);
    return data;
  }
  async function load() {
    if (!token) return draw();
    try { await ask('loadPos', {}); state.problem = ''; } catch (error) { state.problem = error.message; }
    draw();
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
    if (pad && !pad.sending) padTimer = setTimeout(() => setPad(null), pad.step === 'mail' ? WAIT_MAIL : LEAVE_PAD);
    draw();
  }
  function open(mode, id) {
    const { hasPin } = state.data.workers.find((w) => w.id === id);
    setPad({ mode, id, step: hasPin ? 'pin' : 'new', first: !hasPin, typed: '', pin: '', next: '', wrong: '' });
  }
  async function openOwnerPad() {
    // 사장님 폰에서 방금 정했을 수 있으므로, 받은 지 오래된 현황이면 먼저 다시 받는다
    if (!state.data.ownerReady && Date.now() - loadedAt > 10000) {
      state.problem = '확인하는 중입니다.'; draw(); await load();
      if (!state.data || state.pad || state.problem) return;
    }
    const { ownerReady, canReset } = state.data;
    if (ownerReady) return setPad({ mode: 'owner', step: 'owner', typed: '', wrong: '', canReset });
    if (canReset) return openReset();
    state.problem = '사장님 폰의 설정에서 점주 비밀번호를 먼저 정해 주세요.'; draw();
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
    if (!pad || pad.sending || pad.step === 'ask') return;
    const typed = pad.typed + key;
    if (typed.length < lengthOf(pad)) return setPad({ ...pad, typed, wrong: '' });
    if (pad.step === 'new') return setPad({ ...pad, typed: '', next: typed, step: 'again', wrong: '' });
    if (pad.step === 'again' && typed !== pad.next) return setPad({ ...pad, typed: '', next: '', step: 'new', wrong: '두 번 누른 번호가 다릅니다. 다시 정해 주세요.' });
    if (pad.step === 'mail') return setPad({ ...pad, typed: '', pin: typed, step: 'new', wrong: '' });
    if (pad.step === 'pin' && pad.mode === 'change') return setPad({ ...pad, typed: '', pin: typed, step: 'new' });
    const full = { ...pad, typed, pin: pad.pin || typed };
    if (FIRST_STEP[pad.mode]) openOwnerScreen(full); else stamp(full);
  }
  // 창을 바로 닫고 뒤에서 기록한다. 실패하면 카드에 이유를 남기고, 비어 있으면 창을 다시 연다.
  async function stamp(pad) {
    const { mode, id, first } = pad;
    setPad(null);
    try {
      const did = await stamps.add(id, mode, koreaTime(Date.now()), ACTION[mode], { id, pin: pad.pin, next: pad.next, first });
      notify(did ? RESULT[did.did](did) : first ? 'PIN을 정했습니다' : 'PIN을 바꿨습니다');
    } catch (error) {
      if (state.data && !state.pad) setPad({ ...pad, step: first ? 'new' : 'pin', typed: '', pin: '', next: '', wrong: error.message });
    }
  }
  async function openOwnerScreen(pad) {
    setPad({ ...pad, sending: true, wrong: '' });
    try {
      const month = koreaDate(Date.now()).slice(0, 7);
      await stamps.settled(); // 화면을 넘기면 기록 결과를 볼 수 없다
      const reply = await ask(ACTION[pad.mode], pad.mode === 'reset' ? { code: pad.pin, pin: pad.next, month } : { pin: pad.pin, month });
      sentTo = '';
      setPad(null);
      openOwner(reply.token, reply.data);
    } catch (error) {
      if (!state.data) return draw();
      setPad({ ...pad, step: FIRST_STEP[pad.mode], typed: '', pin: '', next: '', wrong: error.message });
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
    else if (pos === 'full') full.toggle();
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
  // 점주 화면에서 바꾼 것을 다시 받고, 저장하지 못한 것이 있으면 알린다
  async function afterOwner(problem) {
    await load();
    if (problem) { state.problem = `점주 전용에서 마지막에 한 일이 저장되지 않았습니다. ${problem}`; draw(); }
  }
  return { tick, load, draw, afterOwner, isIdle: () => !state.pad && !state.connecting && !stamps.count(), loadedAt: () => loadedAt };
}
