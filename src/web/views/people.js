// 알바생 목록, 초대, 정보 수정, 내 정보
import { app, activeWorkers, hiredOnOf, isHired, isOnPos, memberColor, memberOf } from '../state.js';
import { esc } from '../../core/html.js';
import { formatMonth, formatWon } from '../../core/time.js';
import { wagePeriod } from '../../core/payroll.js';
import { ratesFor } from '../../core/pay-rates.js';
import { DEDUCTION_TYPES } from '../../core/deductions.js';
import { todayText } from '../state.js';
import { usesPos } from './punches.js';
import { installButton } from '../install.js';
import { openSheet, field, select, val, versionNote } from '../ui.js';

const personRow = (m) => `<li><button class="shift" data-do="openMember" data-id="${m.id}"><i class="dot c${memberColor(m.id)}"></i>
    <span><strong>${esc(m.name)}</strong><small>${hiredOnOf(m)} 입사</small><small>${esc(m.email)}</small></span><span class="end"><b>${formatWon(wagePeriod(m.wages, todayText(), app.data.settings.rates).wage)}</b><em>${m.status === 'invited' ? '초대 보냄' : m.status === 'pos' ? '포스만 사용' : DEDUCTION_TYPES[m.deduction]}</em></span></button></li>`;

const posButtons = '<button class="primary big" data-do="openPosWorker">알바생 등록</button><button class="big" data-do="openInvite">폰도 쓰는 알바생 초대</button>';
// 고른 달까지 입사한 사람만 보여 주고, 그 뒤 입사자는 따로 모은다
export function peopleView() {
  const all = activeWorkers(), now = all.filter(isHired), later = all.filter((m) => !isHired(m));
  return `<section class="page"><h2>알바생</h2><ul class="list">${now.map(personRow).join('') || '<li class="empty">이 달에 일하는 알바생이 없습니다.</li>'}</ul>
    ${later.length ? `<h2 class="after">${formatMonth(app.month)} 이후 입사</h2><ul class="list">${later.map(personRow).join('')}</ul>` : ''}
    ${isOnPos() ? posButtons : `<button class="primary big" data-do="openInvite">알바생 초대</button>${usesPos() ? '<button class="big" data-do="openPosWorker">폰 없이 포스만 쓰는 알바생 등록</button>' : ''}`}</section>`;
}

function termsFields(m) {
  const now = m && wagePeriod(m.wages, todayText(), app.data.settings.rates);
  const from = now ? now.from : `${todayText().slice(0, 7)}-01`;
  const min = ratesFor(todayText().slice(0, 4), app.data.settings.rates).minWage;
  const history = m && m.wages.length > 1 ? ` 이력: ${m.wages.map((w) => `${w.from} ${formatWon(w.wage)}`).join(', ')}` : '';
  return `${field('hiredOn', '입사일', `type="date" required ${val(m ? hiredOnOf(m) : todayText())}`, '처음 초대한 날이 자동으로 들어갑니다. 실제 입사일과 다르면 고쳐 주세요. 이 날보다 앞선 근무는 새로 입력할 수 없습니다.')}
    <div class="pair">${field('wage', '시급 (원)', `type="number" inputmode="numeric" min="1" required ${val(now?.wage || min)}`)}${field('wageFrom', '적용 시작일', `type="date" required ${val(from)}`)}</div>
    <p class="note">최저시급보다 낮아지면 1월 1일 근무분부터 새 최저시급으로 자동으로 올라갑니다. 직접 바꿀 때는 적용 시작일도 바꾸세요. 그 전 근무는 이전 시급으로 계산합니다.${history}</p>
    ${field('weeklyHours', '계약한 주 근무시간 (선택)', `type="number" inputmode="decimal" min="0" max="52" step="0.5" ${val(m?.weeklyMin ? m.weeklyMin / 60 : '')}`, '주휴수당을 줄 때 계산 기준이 됩니다. 비워 두면 실제 근무시간으로 계산합니다.')}
    ${select('deduction', '공제', Object.entries(DEDUCTION_TYPES), m?.deduction || 'none')}`;
}
const personFields = (m) => `${field('name', '이름', `required maxlength="30" ${val(m.name)}`)}${field('email', m.status === 'pos' ? '이메일 (선택)' : '이메일', `type="email" ${m.status === 'pos' ? '' : 'required'} ${val(m.email)}`)}
  ${field('phone', '전화번호', `type="tel" maxlength="20" ${val(m.phone)}`)}${field('birth', '생년월일', `type="date" ${val(m.birth)}`)}${field('bank', '급여 계좌', `maxlength="60" ${val(m.bank)}`)}`;

export function openInviteForm() {
  openSheet('알바생 초대', `<form data-form="invite" autocomplete="off">${field('name', '이름', 'required maxlength="30"')}${field('email', '이메일', 'type="email" required', '초대 링크와 급여명세서를 받을 주소입니다. 전화번호, 생년월일, 계좌는 알바생이 직접 적습니다.')}
    ${termsFields(null)}<button class="primary big">초대 보내기</button></form>`);
}
export function openPosWorkerForm() {
  openSheet('포스만 쓰는 알바생', `<form data-form="addPosWorker" autocomplete="off">${field('name', '이름', 'required maxlength="30"')}${field('email', '이메일 (선택)', 'type="email"', '적어 두면 급여명세서를 메일로 보낼 수 있습니다.')}
    ${termsFields(null)}<button class="primary big">등록하기</button></form>`);
}
export function openInviteResult(invite) {
  openSheet('초대 완료', `<p class="lead">${invite.mailed ? '초대 메일을 보냈습니다. 링크를 카톡으로 보내도 됩니다. 한 번만 쓸 수 있으니 본인에게만 보내 주세요.' : '메일을 보내지 못했습니다. 아래 링크를 본인에게만 직접 전해 주세요.'}</p>
    ${field('invite-link', '초대 링크', `readonly ${val(invite.link)}`)}<p>초대 코드 <b class="code">${esc(invite.code)}</b></p><button class="primary big" data-do="copy" data-text="${esc(invite.link)}">링크 복사</button>`);
}
export function openMemberForm(id) {
  const m = memberOf(id), device = app.data.devices.find((d) => d.memberId === id);
  openSheet(m.name, `<form data-form="member" autocomplete="off" data-id="${id}">${personFields(m)}${termsFields(m)}<button class="primary big">저장</button></form>
    <h3>연결된 폰</h3><p>${device ? `${esc(device.label || '이름 없는 폰')}, ${device.createdAt.slice(0, 10)} 등록` : '아직 연결된 폰이 없습니다.'}</p>
    <button class="big" data-do="reinvite" data-id="${id}">${device ? '새 폰 연결 링크 보내기' : m.status === 'pos' ? '폰도 쓰게 초대하기' : '초대 다시 보내기'}</button>
    ${usesPos() && m.hasPin ? `<button class="big" data-do="clearPin" data-id="${id}">포스 PIN 지우기</button>` : ''}
    <button class="plain danger" data-do="leave" data-id="${id}">퇴사 처리</button>`);
}

export function myInfoView() {
  return `<section class="page"><h2>내 정보</h2><form data-form="profile">${personFields(app.data.me)}<button class="primary big">저장</button></form>
    <p class="note">폰을 바꾸면 새 폰에서 앱을 열고 "폰을 바꿨어요"를 누르세요. 위 이메일로 번호가 갑니다.</p>
    <button class="big" data-do="copyAppLink">앱 주소 복사</button>${installButton()}${versionNote()}</section>`;
}
