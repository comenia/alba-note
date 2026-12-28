// 포스 화면 그리기: 알바생 카드, PIN 누르는 창
import { esc } from '../core/html.js';
import { formatDay } from '../core/time.js';
import { setupScreen } from './pos-setup-view.js';

const TITLES = { in: '출근', out: '퇴근', change: 'PIN 바꾸기', owner: '점주 전용', reset: '점주 비밀번호 정하기' };
const ASK = { pin: 'PIN 4자리를 누르세요', new: '사용할 PIN 4자리를 정하세요', again: '한 번 더 누르세요', owner: '점주 비밀번호 6자리를 누르세요', newOwner: '사용할 비밀번호 6자리를 정하세요' };
export const lengthOf = (pad) => (['owner', 'reset'].includes(pad.mode) ? 6 : 4);

const timeLine = (day, start, end) => `<p>${day}출근 <b>${start}</b> 퇴근 <b>${end}</b></p>`;
function timeLines(w, today) {
  const done = w.done.map((s) => timeLine('', s.start, s.end)), open = w.open ? [timeLine(w.open.date < today ? `${formatDay(w.open.date)} ` : '', w.open.start, '-')] : [];
  return [...done, ...open].join('') || '<p>아직 안 찍음</p>';
}
const DOING = { in: (b) => `출근 <b>${b.time}</b> 기록 중`, out: (b) => `퇴근 <b>${b.time}</b> 기록 중`, change: () => 'PIN 바꾸는 중' };
function workerCard(w, today, busy, wrong) {
  const did = w.open ? 'out' : 'in';
  return `<li><h2>${esc(w.name)}</h2>${w.missing.map((m) => `<p class="late">${formatDay(m.date)} ${m.start} 출근, 퇴근 안 찍음</p>`).join('')}${timeLines(w, today)}${busy ? `<p class="doing">${DOING[busy.mode](busy)}</p>` : wrong ? `<p class="wrong" role="alert">${esc(wrong)}</p>` : ''}
    <button class="${did}" ${busy ? 'disabled' : ''} data-pos="open" data-mode="${did}" data-id="${w.id}">${TITLES[did]}</button><button class="link" ${busy ? 'disabled' : ''} data-pos="open" data-mode="change" data-id="${w.id}">PIN 바꾸기</button></li>`;
}

function padText(pad) {
  if (pad.sending) return pad.mode === 'owner' ? '여는 중입니다.' : '확인하는 중입니다.';
  if (pad.step === 'mail') return `${esc(pad.sentTo)} 주소로 보낸 번호 6자리를 누르세요. 없으면 스팸함도 확인해 주세요.`;
  if (pad.mode === 'reset' && pad.step === 'new') return ASK.newOwner;
  return pad.mode === 'change' && pad.step === 'pin' ? '지금 쓰는 PIN을 누르세요' : ASK[pad.step];
}
// 비밀번호를 처음 정하거나 잊었을 때, 메일을 보내기 전에 묻는다
const mailPad = (pad) => `<div class="pad" role="dialog" aria-label="${TITLES.reset}"><h2>${TITLES.reset}</h2><p>가입한 사장님 이메일로 확인 번호를 보냅니다. 그 번호를 넣으면 비밀번호를 정할 수 있습니다.</p><p class="wrong" role="alert">${esc(pad.wrong)}</p>
    <div class="stack"><button class="in" data-pos="mail" ${pad.sending ? 'disabled' : ''}>${pad.sending ? '보내는 중입니다' : '확인 번호 받기'}</button>${pad.sentTo ? '<button data-pos="have-number">이미 받은 번호 넣기</button>' : ''}<button data-pos="close">취소</button></div></div>`;

function padHtml(pad, worker) {
  if (pad.step === 'ask') return mailPad(pad);
  const keys = [...'123456789'].map((n) => `<button data-pos="key" data-key="${n}">${n}</button>`).join('');
  return `<div class="pad" role="dialog" aria-label="${esc(worker.name)} ${TITLES[pad.mode]}"><h2>${esc(`${worker.name} ${TITLES[pad.mode]}`.trim())}</h2><p>${padText(pad)}</p>
    <div class="dots" aria-label="${pad.typed.length}자리 누름">${Array.from({ length: lengthOf(pad) }, (_, i) => `<i class="${i < pad.typed.length ? 'on' : ''}"></i>`).join('')}</div><p class="wrong" role="alert">${esc(pad.wrong)}</p>
    <div class="keys">${keys}<button data-pos="close">취소</button><button data-pos="key" data-key="0">0</button><button data-pos="erase">지우기</button></div>${pad.mode === 'owner' && pad.canReset ? '<button class="link" data-pos="forgot">비밀번호를 잊었어요</button>' : ''}</div>`;
}

// 카드 위에 뜨는 것: PIN 창과 잠깐 나오는 확인 문구
export const padLayer = ({ data, pad, notice }) => `${pad && data ? `<div class="cover">${padHtml(pad, data.workers.find((w) => w.id === pad.id) || { name: '' })}</div>` : ''}${notice ? `<p class="notice" role="status">${esc(notice)}</p>` : ''}`;

export function posScreen({ data, problem, connecting, setup, busy, failed, full }) {
  const fullButton = full ? `<button data-pos="full">${full === 'on' ? '전체 화면 끝내기' : '전체 화면'}</button>` : '';
  if (connecting) return setupScreen(setup, problem);
  if (!data) return `<div class="connect"><h1>알바노트</h1><p>${esc(problem) || '불러오는 중입니다.'}</p>${problem ? '<button class="in" data-pos="reload">다시 불러오기</button>' : ''}</div>`;
  const workers = [...data.workers].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return `<header><div><h1>${esc(data.storeName)} 출퇴근</h1><p>자기 이름에서 출근이나 퇴근을 누르고 PIN을 넣으세요. 누른 시각이 그대로 기록됩니다.</p></div>
    <p class="clock"><span data-pos-day></span><b data-pos-clock></b></p>${fullButton}${data.ownerReady === undefined ? '' : '<button data-pos="owner">점주 전용</button>'}</header>${problem ? `<p class="wrong top-line" role="alert">${esc(problem)}</p>` : ''}
    <ul class="cards">${workers.map((w) => workerCard(w, data.today, busy[w.id], failed[w.id])).join('') || '<li><p>등록된 알바생이 없습니다. 점주 전용의 알바생에서 먼저 등록해 주세요.</p></li>'}</ul>`;
}
