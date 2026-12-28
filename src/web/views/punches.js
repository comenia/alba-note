// 포스에서 출근만 찍은 기록: 근무 중이거나 퇴근을 안 찍은 사람
import { app, isOwner, memberOf } from '../state.js';
import { esc } from '../../core/html.js';
import { formatDay } from '../../core/time.js';
import { isMissingOut } from '../../core/punch.js';

export const usesPos = () => Boolean(app.data.settings.posOn);
export const punchById = (id) => (app.data.punches || []).find((p) => p.id === id);

const SOURCE = { pos: '포스', 'pos-in': '포스 출근, 직접 퇴근', 'pos-owner': '포스에서 사장님 입력' };
// 근무마다 어디서 적었는지. 포스를 쓰지 않는 매장에는 나오지 않는다.
export const sourceText = (s) => SOURCE[s.source] || (usesPos() ? '폰' : '');

function punchRow(p) {
  const missing = isMissingOut(p, Date.now()), who = isOwner() ? `${memberOf(p.memberId)?.name || ''} · ` : '';
  return `<li class="${missing ? 'missing' : ''}"><span><strong>${esc(who)}${missing ? '퇴근 안 찍음' : '근무 중'}</strong><small>${formatDay(p.date)} ${p.start} 출근</small></span>
    <button data-do="openPunch" data-id="${p.id}">${missing ? '퇴근 시각 넣기' : '고치기'}</button></li>`;
}
export function punchesBlock() {
  const list = [...(app.data.punches || [])].sort((a, b) => (a.at < b.at ? -1 : 1));
  return list.length ? `<ul class="punches">${list.map(punchRow).join('')}</ul>` : '';
}
