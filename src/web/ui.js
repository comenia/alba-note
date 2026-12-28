// 아래에서 올라오는 창, 확인 창, 안내 문구
import { esc } from '../core/html.js';

export const $ = (selector, root = document) => root.querySelector(selector);

// 창을 닫거나 다시 그려도 안내 문구가 사라지지 않게 바깥으로 옮긴다
function keepToast() { document.body.append($('#toast')); }

export function openSheet(title, body) {
  const sheet = $('#sheet');
  keepToast();
  sheet.innerHTML = `<header><h2>${esc(title)}</h2><button type="button" class="plain" data-do="closeSheet">닫기</button></header><div class="sheet-body">${body}</div>`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
// 창을 먼저 닫고 뒤에서 저장한다. 실패하면 적은 내용 그대로 다시 연다.
export async function saveBehind(save) {
  const sheet = $('#sheet'), form = $('form', sheet);
  closeSheet();
  if (!(await save()) && form?.isConnected && !sheet.open) { sheet.showModal(); sheet.append($('#toast')); }
}
export function closeSheet() { keepToast(); if ($('#sheet').open) $('#sheet').close(); }

export function askConfirm(message, yes = '확인') {
  const box = $('#confirm');
  keepToast();
  box.innerHTML = `<p>${message}</p><div class="row"><button type="button" value="no">취소</button><button type="button" class="primary" value="yes">${esc(yes)}</button></div>`;
  box.showModal();
  return new Promise((resolve) => {
    box.onclick = (e) => { const b = e.target.closest('button'); if (b) { box.close(b.value); } };
    box.onclose = () => { resolve(box.returnValue === 'yes'); box.returnValue = ''; };
  });
}

let toastTimer;
export function toast(message, bad = false, stay = false) {
  const el = $('#toast');
  // 열린 창 위에도 보이도록 맨 위 창 안으로 옮긴다
  ($('#confirm[open]') || $('#sheet[open]') || document.body).append(el);
  el.textContent = message;
  el.className = bad ? 'show bad' : 'show';
  clearTimeout(toastTimer);
  if (!stay) toastTimer = setTimeout(() => { el.className = ''; }, bad ? 5000 : 2500);
}

// 그 문구가 아직 떠 있을 때만 지운다
export function clearToast(message) {
  const el = $('#toast');
  if (el.textContent === message) el.className = '';
}

export function field(id, label, attrs, hint = '') {
  return `<label for="${id}">${label}<input id="${id}" name="${id}" ${attrs}>${hint ? `<small>${hint}</small>` : ''}</label>`;
}
export function select(id, label, options, value, hint = '') {
  return `<label for="${id}">${label}<select id="${id}" name="${id}">${options.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>${hint ? `<small>${hint}</small>` : ''}</label>`;
}
// 이 폰에서 돌고 있는 앱 버전. 체험판에는 없다.
export const appVersion = () => $('meta[name="app-version"]')?.content || '';
export const versionNote = () => (appVersion() ? `<p class="note">앱 버전 ${appVersion().slice(0, 4)}</p>` : '');
export const val = (v) => `value="${esc(v)}"`;
