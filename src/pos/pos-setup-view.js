// 아직 연결하지 않은 포스의 화면: 새 매장 가입, 이메일로 연결, 폰에서 받은 번호로 연결
import { esc } from '../core/html.js';

const box = (id, label, attrs, hint = '') => `<label for="pos-${id}">${label}<input id="pos-${id}" name="${id}" autocomplete="off" required ${attrs}>${hint ? `<small>${hint}</small>` : ''}</label>`;
const sixDigits = 'type="password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" title="숫자 6자리"';
const goBack = '<button type="button" class="link" data-pos="setup" data-page="home">처음으로</button>';
const setupForm = (name, title, lead, fields, button) => `<h1>${title}</h1><p>${lead}</p><form data-pos-form="${name}">${fields}<button class="in">${button}</button></form>`;

const SETUP_PAGES = {
  home: () => `<h1>매장 포스 시작하기</h1><p>한 번 연결하면 다음부터 출퇴근 화면이 바로 열립니다.</p>
    <button class="in" data-pos="setup" data-page="signup">처음 가입하는 매장</button><button data-pos="setup" data-page="email">이미 가입한 매장 연결</button><button data-pos="setup" data-page="code">사장님 폰에서 받은 번호 넣기</button>`,
  signup: ({ signupCode }) => setupForm('signup', '매장 가입', '사장님 이메일로 확인 번호를 보내 드립니다.',
    `${box('code', '가입 코드', `autocapitalize="characters" value="${esc(signupCode)}"`, '앱을 소개해 준 분에게 받은 코드입니다.')}${box('storeName', '매장 이름', 'maxlength="30"')}${box('name', '사장님 이름', 'maxlength="30"')}${box('email', '사장님 이메일', 'type="email"')}`, '확인 번호 받기')
    + '<p>매장과 알바생 정보는 앱 운영자의 서버에 저장됩니다.</p>',
  email: () => setupForm('email', '이미 가입한 매장 연결', '가입할 때 쓴 사장님 이메일로 확인 번호를 보내 드립니다.', box('email', '사장님 이메일', 'type="email"'), '확인 번호 받기'),
  number: ({ email }) => setupForm('number', '점주 비밀번호 정하기', `${esc(email)} 주소가 맞으면 번호 6자리가 갑니다. 10분 안에 넣어 주세요. 메일이 없으면 스팸함도 확인해 주세요.`,
    `${box('code', '메일로 받은 번호', 'inputmode="numeric" maxlength="6"')}${box('pin', '점주 비밀번호 (숫자 6자리)', sixDigits, '"점주 전용" 버튼을 열 때 씁니다. 알바생에게 알려 주지 마세요.')}${box('again', '점주 비밀번호 한 번 더', sixDigits)}`, '포스 시작하기'),
  code: () => setupForm('code', '포스 연결', '사장님 폰에서 설정, 포스 연결하기를 누르면 나오는 번호 8자리를 넣어 주세요.', '<input id="pos-number" name="code" class="number" inputmode="numeric" autocomplete="off" maxlength="9" aria-label="연결 번호" required>', '연결하기'),
};

export const setupScreen = (setup, problem) => `<div class="connect">${SETUP_PAGES[setup.page](setup)}<p class="wrong" role="alert">${esc(problem)}</p>${setup.page === 'home' ? '' : goBack}</div>`;
