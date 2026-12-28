// 매장 설정, 요율, 연결된 기기
import { app, isOnPos } from '../state.js';
import { esc } from '../../core/html.js';
import { minWageOf, ratesFor } from '../../core/pay-rates.js';
import { installButton } from '../install.js';
import { posBlock, posCheckbox, posOwnerInfo } from './pos-settings.js';
import { field, select, val, versionNote } from '../ui.js';

export function settingsView() {
  const { settings, me, devices } = app.data, year = app.month.slice(0, 4), r = ratesFor(year, settings.rates);
  const num = (id, label, step) => field(id, label, `type="number" inputmode="decimal" min="0" step="${step}" required ${val(r[id])}`);
  return `<section class="page"><h2>매장 설정</h2><form data-form="settings" data-year="${year}">
    ${field('storeName', '매장 이름', `required maxlength="30" ${val(settings.storeName)}`)}
    ${select('payday', '급여일', Array.from({ length: 31 }, (_, i) => [i + 1, i === 30 ? '말일' : `${i + 1}일`]), settings.payday, '전달 1일부터 말일까지의 근무분을 이날 지급합니다.')}
    <label class="check"><input type="checkbox" id="fiveOrMore" name="fiveOrMore" ${settings.fiveOrMore ? 'checked' : ''}>5인 이상 매장 (연장·야간근로 수당을 계산하고 명세서에 표시)</label>
    ${posCheckbox()}
    <h3>${year}년 최저임금과 공제 요율</h3>
    <div class="pair">${num('minWage', '최저임금 (원)', 1)}${num('pension', '국민연금 (%)', 0.001)}</div><div class="pair">${num('health', '건강보험 (%)', 0.001)}${num('care', '장기요양 (건보료의 %)', 0.001)}</div>${num('employment', '고용보험 (%)', 0.001)}
    <p class="note">달력에서 고른 연도의 값입니다. ${minWageOf(year, settings.rates) ? '최저임금보다 낮은 시급은 1월 1일 근무분부터 자동으로 올라갑니다.' : `${year}년 금액이 아직 확인되지 않아 가장 가까운 해의 값을 보여 줍니다. 시급은 자동으로 올리지 않았습니다.`}</p><button class="primary big">저장</button></form>
    ${posBlock()}${isOnPos() ? posOwnerInfo() : phoneOwnerInfo(me, devices)}</section>`;
}

function phoneOwnerInfo(me, devices) {
  return `<h2>내 정보</h2><form data-form="ownerProfile">${field('name', '이름', `required ${val(me.name)}`)}${field('email', '이메일', `type="email" required ${val(me.email)}`, '명세서를 받은 알바생이 답장하면 이 주소로 옵니다.')}<button class="big">내 정보 저장</button></form>
    <h2>내 기기</h2><ul class="weeks">${devices.filter((d) => d.memberId === me.id).map((d) => `<li><span>${esc(d.label || '기기')}<small>${d.createdAt.slice(0, 10)} 등록</small></span>${d.id === me.deviceId ? '<em>지금 이 기기</em>' : `<button data-do="disconnect" data-id="${d.id}">연결 끊기</button>`}</li>`).join('')}</ul>
    <button class="big" data-do="copyAppLink">앱 주소 복사</button>${installButton()}${versionNote()}`;
}
