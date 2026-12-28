// 포스 화면 그리기: 알바생 카드, PIN 누르는 창, 연결 화면
import { esc } from '../core/html.js';
import { formatDay } from '../core/time.js';

const TITLES = { in: '출근', out: '퇴근', change: 'PIN 바꾸기', owner: '점주 전용' };
const ASK = { pin: 'PIN 4자리를 누르세요', new: '사용할 PIN 4자리를 정하세요', again: '한 번 더 누르세요', owner: '점주 비밀번호 6자리를 누르세요' };
export const lengthOf = (pad) => (pad.mode === 'owner' ? 6 : 4);

const timeLine = (day, start, end) => `<p>${day}출근 <b>${start}</b> 퇴근 <b>${end}</b></p>`;
function timeLines(w, today) {
  const done = w.done.map((s) => timeLine('', s.start, s.end)), open = w.open ? [timeLine(w.open.date < today ? `${formatDay(w.open.date)} ` : '', w.open.start, '-')] : [];
  return [...done, ...open].join('') || '<p>아직 안 찍음</p>';
}
function workerCard(w, today) {
  const did = w.open ? 'out' : 'in';
  return `<li><h2>${esc(w.name)}</h2>${w.missing.map((m) => `<p class="late">${formatDay(m.date)} ${m.start} 출근, 퇴근 안 찍음</p>`).join('')}${timeLines(w, today)}
    <button class="${did}" data-pos="open" data-mode="${did}" data-id="${w.id}">${TITLES[did]}</button><button class="link" data-pos="open" data-mode="change" data-id="${w.id}">PIN 바꾸기</button></li>`;
}

function padHtml(pad, worker) {
  if (pad.done) return `<div class="pad done" role="status"><h2>${esc(pad.done)}</h2><button data-pos="close">확인</button></div>`;
  const keys = [...'123456789'].map((n) => `<button data-pos="key" data-key="${n}">${n}</button>`).join('');
  return `<div class="pad" role="dialog" aria-label="${esc(worker.name)} ${TITLES[pad.mode]}"><h2>${esc(`${worker.name} ${TITLES[pad.mode]}`.trim())}</h2><p>${pad.sending ? pad.mode === 'owner' ? '여는 중입니다.' : '기록하는 중입니다.' : pad.mode === 'change' && pad.step === 'pin' ? '지금 쓰는 PIN을 누르세요' : ASK[pad.step]}</p>
    <div class="dots" aria-label="${pad.typed.length}자리 누름">${Array.from({ length: lengthOf(pad) }, (_, i) => `<i class="${i < pad.typed.length ? 'on' : ''}"></i>`).join('')}</div><p class="wrong" role="alert">${esc(pad.wrong)}</p>
    <div class="keys">${keys}<button data-pos="close">취소</button><button data-pos="key" data-key="0">0</button><button data-pos="erase">지우기</button></div></div>`;
}

export function posScreen({ data, pad, problem, connecting }) {
  if (connecting) return `<div class="connect"><h1>포스 연결</h1><p>사장님 폰에서 설정, 포스 연결하기를 누르면 나오는 번호 8자리를 넣어 주세요.</p>
    <form data-pos-form><input id="pos-number" inputmode="numeric" autocomplete="off" maxlength="9" aria-label="연결 번호" required><button class="in">연결하기</button></form><p class="wrong" role="alert">${esc(problem)}</p></div>`;
  if (!data) return `<div class="connect"><h1>알바노트</h1><p>${esc(problem) || '불러오는 중입니다.'}</p>${problem ? '<button class="in" data-pos="reload">다시 불러오기</button>' : ''}</div>`;
  const workers = [...data.workers].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return `<header><div><h1>${esc(data.storeName)} 출퇴근</h1><p>자기 이름에서 출근이나 퇴근을 누르고 PIN을 넣으세요. 누른 시각이 그대로 기록됩니다.</p></div>
    <p class="clock"><span data-pos-day></span><b data-pos-clock></b></p>${data.ownerReady === undefined ? '' : '<button data-pos="owner">점주 전용</button>'}</header>${problem ? `<p class="wrong top-line" role="alert">${esc(problem)}</p>` : ''}
    <ul class="cards">${workers.map((w) => workerCard(w, data.today)).join('') || '<li><p>등록된 알바생이 없습니다. 사장님 폰에서 먼저 등록해 주세요.</p></li>'}</ul>
    ${pad ? `<div class="cover">${padHtml(pad, data.workers.find((w) => w.id === pad.id) || { name: '' })}</div>` : ''}`;
}
