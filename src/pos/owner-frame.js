// 점주 화면을 포스 화면 위에 연다. 페이지를 옮기지 않으므로 전체 화면이 풀리지 않고, 나올 때 기다리지 않는다.
const OWNER_LEFT = 'alba-note-owner-left', OWNER_DONE = 'alba-note-owner-done';

// onLeave(): 점주 화면이 가려졌다, onDone(이유): 뒤에서 하던 저장까지 끝났다. 이유가 있으면 저장하지 못한 것이다.
export function openOwnerFrame(token, data, { onLeave, onDone }) {
  sessionStorage.setItem('alba-note-owner', token);
  try { if (data) sessionStorage.setItem('alba-note-owner-data', JSON.stringify(data)); } catch { /* 넘기지 못하면 점주 화면이 다시 받는다 */ }
  const frame = document.createElement('iframe');
  frame.src = 'owner.html';
  frame.className = 'owner-frame';
  frame.title = '점주 전용';
  frame.allow = 'clipboard-write';
  document.body.append(frame);
  frame.focus();
  const listen = (e) => {
    if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
    if (e.data?.type === OWNER_LEFT) { frame.hidden = true; onLeave(); }
    if (e.data?.type === OWNER_DONE) { removeEventListener('message', listen); frame.remove(); onDone(e.data.problem); }
  };
  addEventListener('message', listen);
}

// 점주 화면 쪽에서 닫는다. finish: 하던 저장이 끝나면 못한 이유(없으면 빈 글)를 준다. 따로 열린 화면이면 출퇴근 화면으로 간다.
export async function leaveOwnerFrame(finish) {
  const inside = parent !== window;
  if (inside) parent.postMessage({ type: OWNER_LEFT }, location.origin);
  const problem = await finish();
  if (inside) parent.postMessage({ type: OWNER_DONE, problem }, location.origin); else location.replace('pos.html');
}
