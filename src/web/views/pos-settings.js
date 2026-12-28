// 사장님 설정의 포스 부분: 켜기, 연결된 포스, 연결 번호
import { app, isOnPos } from '../state.js';
import { esc } from '../../core/html.js';
import { field, openSheet } from '../ui.js';
import { plainUrl } from '../links.js';

// 예전 서버에는 이 기능이 없으므로 보여 주지 않는다
const isReady = () => Boolean(app.data.punches);
export const posAddress = () => (app.demo ? 'comenia.github.io/alba-note/pos' : new URL('pos', plainUrl(location.href)).href.replace('https://', ''));

export const posCheckbox = () => (isReady() && !isOnPos() ? `<label class="check"><input type="checkbox" id="posOn" name="posOn" ${app.data.settings.posOn ? 'checked' : ''}>포스 출퇴근 사용 (폰 입력도 그대로 됩니다)</label>` : '');

export function posBlock() {
  if (!isReady() || !app.data.settings.posOn) return '';
  const list = app.data.devices.filter((d) => d.kind === 'pos');
  return `<h2>포스</h2><ul class="weeks">${list.map((d) => `<li><span>${esc(d.label)}<small>${d.createdAt.slice(0, 10)} 연결</small></span><button data-do="disconnectPos" data-id="${d.id}">연결 끊기</button></li>`).join('') || '<li class="empty">연결된 포스가 없습니다.</li>'}</ul>
    <button class="big" data-do="makePosCode">포스 연결하기</button>
    <button class="big" data-do="openOwnerPin">${app.data.me.hasPin ? '점주 비밀번호 바꾸기' : '점주 비밀번호 정하기'}</button><p class="note">포스의 "점주 전용" 버튼을 열 때 씁니다.${app.data.me.hasPin ? '' : ' 아직 정하지 않아 열 수 없습니다.'}</p>`;
}

// 포스에서는 이메일을 바꾸지 못하고 확인 번호가 가는 주소만 보여 준다
export const posOwnerInfo = () => `<h2 class="after">사장님 이메일</h2><p>${esc(app.data.me.email)}</p><p class="note">비밀번호를 잊었을 때 확인 번호가 가고, 명세서 답장도 이 주소로 옵니다. 주소를 바꾸려면 폰에서 알바노트 앱을 열고 "폰을 바꿨어요"로 연결한 뒤 설정에서 바꿔 주세요.</p>`;

export function openOwnerPinForm() {
  const digits = 'type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" title="숫자 6자리" required';
  openSheet('점주 비밀번호', `<form data-form="ownerPin">${isOnPos() ? field('old', '지금 비밀번호', digits) : ''}${field('pin', isOnPos() ? '새 비밀번호 (숫자 6자리)' : '숫자 6자리', digits, '알바생에게 알려 주지 마세요. 5번 틀리면 10분 동안 막힙니다.')}${field('again', '한 번 더', digits)}<button class="primary big">저장</button></form>`);
}

export function openPosCode({ code }) {
  openSheet('포스 연결', `<ol class="steps"><li>포스에서 크롬이나 엣지를 열고 아래 주소로 들어갑니다.</li><li>연결 번호를 넣습니다.</li></ol>
    <p class="pos-address">${esc(posAddress())}</p><p class="pos-code">${code.slice(0, 4)} ${code.slice(4)}</p>
    <p class="note">번호는 10분 동안 한 번만 쓸 수 있습니다. 알바생은 처음 출근을 누를 때 각자 PIN 4자리를 정합니다.</p>`);
}
