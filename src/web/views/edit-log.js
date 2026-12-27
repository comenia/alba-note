// 수정·삭제 표시와 내역 창
import { app, isOwner, memberOf } from '../state.js';
import { esc } from '../../core/html.js';
import { formatDay, formatMoment, formatMonth } from '../../core/time.js';
import { openSheet } from '../ui.js';

const SEEN = 'alba-note-seen'; // 내역을 마지막으로 본 시각
const newestFirst = (a, b) => (a.at < b.at ? 1 : -1);
const seenAt = () => { try { return localStorage.getItem(SEEN) || ''; } catch { return app.seenAt || ''; } };
function markSeen() {
  const last = [...app.data.edits].sort(newestFirst)[0]?.at || '';
  if (last <= seenAt()) return;
  app.seenAt = last;
  try { localStorage.setItem(SEEN, last); } catch { /* 저장이 막힌 곳에서는 열려 있는 동안만 기억한다 */ }
}

const editsOf = (shiftId) => (app.data.edits || []).filter((e) => e.shiftId === shiftId).sort(newestFirst);
export const deletedIn = (dateStart) => (app.data.edits || []).filter((e) => !e.after && e.date.startsWith(dateStart));

// 근무 한 줄 아래에 붙는 표시. 고친 적이 없으면 비어 있다.
export function editMark(shiftId) {
  const last = editsOf(shiftId)[0];
  return last ? `<div class="mark-edit"><em>${last.after ? '수정됨' : '삭제됨'}</em><button data-do="openShiftLog" data-id="${shiftId}">내역 보기</button></div>` : '';
}

// 달력 위의 버튼. 상대가 새로 고친 것이 있으면 눈에 띄게 한다.
export function monthLogButton() {
  const list = (app.data.edits || []).filter((e) => e.date.startsWith(app.month));
  if (!list.length) return '';
  const fresh = list.filter((e) => e.by !== app.data.me.role && e.at > seenAt()).length;
  return `<div class="edits-bar${fresh ? ' fresh' : ''}"><span>${fresh ? `새로 수정·삭제된 근무 ${fresh}건` : `수정·삭제 ${list.length}건`}</span><button data-do="openMonthLog">내역 보기</button></div>`;
}

const timeOf = (s) => `${formatDay(s.date)} ${s.start}~${s.end}${s.memo ? ` · ${esc(s.memo)}` : ''}`;
function logItem(e) {
  const worker = memberOf(e.memberId)?.name || '알바생', by = e.by === 'owner' ? '사장님' : worker;
  return `<li><strong>${isOwner() ? `${esc(worker)} 근무 ` : '근무 '}${e.after ? '수정' : '삭제'}</strong><small>${formatMoment(e.at)}, ${esc(by)}</small>
    <span><s>${timeOf(e.before)}</s></span>${e.after ? `<span>${timeOf(e.after)}</span>` : ''}</li>`;
}
const openLog = (title, list) => openSheet(title, `<ul class="edit-log">${list.map(logItem).join('')}</ul>`);

export const openShiftLog = (shiftId) => openLog('수정·삭제 내역', editsOf(shiftId));
export function openMonthLog() {
  openLog(`${formatMonth(app.month)} 수정·삭제 내역`, app.data.edits.filter((e) => e.date.startsWith(app.month)).sort(newestFirst));
  markSeen();
}
