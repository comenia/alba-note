// 아직 연결되지 않은 폰의 첫 화면: 초대 등록, 폰 변경, 사장님 설정
import { app } from '../state.js';
import { esc } from '../../core/html.js';
import { browserKind, inviteCodeIn, isIos } from '../links.js';
import { field, val } from '../ui.js';

// 카카오톡과 아이폰 사파리에서는 등록 칸 대신 알맞은 곳에서 여는 방법을 먼저 보여 준다
function openGuide() {
  const kind = app.demo || app.registerHere ? 'ready' : browserKind(), code = app.invite?.code;
  const codeLine = code ? `<p>초대 코드 <b class="code">${esc(code)}</b></p><button type="button" class="big" data-do="copy" data-text="${esc(code)}">코드 복사</button>` : '';
  const here = '<button type="button" class="plain" data-do="registerHere">그냥 여기서 계속하기</button>';
  if (kind === 'kakao') return `<section class="guide"><h2>카카오톡 밖에서 열어 주세요</h2><p>카카오톡 안에서 등록하면 나중에 앱으로 다시 등록해야 합니다.</p><a class="button" href="kakaotalk://web/openExternal?url=${encodeURIComponent(location.href)}">${isIos() ? '사파리로' : '기본 브라우저로'} 열기</a>${codeLine}</section>${here}`;
  if (kind === 'iphone-browser') return `<section class="guide"><h2>홈 화면에 추가해 주세요</h2><ol><li>아래쪽이나 위쪽의 공유 버튼을 누릅니다.</li><li>"홈 화면에 추가"를 누릅니다.</li><li>새로 생긴 알바노트 아이콘으로 열어 등록합니다.</li></ol>${codeLine}</section>${here}`;
  return '';
}
const back = '<button type="button" class="plain" data-do="welcome" data-to="home">처음으로</button>';

const PAGES = {
  home: () => openGuide() || `<p class="lead">한 번 등록한 폰은 다음부터 바로 열립니다.</p>
    <button class="primary big" data-do="welcome" data-to="code">초대 코드로 시작하기</button>
    <button class="big" data-do="welcome" data-to="phone">폰을 바꿨어요</button>
    <button class="plain" data-do="welcome" data-to="signup">사장님 가입</button>`,
  code: () => `<form data-form="findInvite">${field('code', '초대 코드', `required autocomplete="off" autocapitalize="characters" ${val(app.invite?.code || inviteCodeIn(location.hash))}`, '초대 메일에 있는 영문과 숫자 10자리입니다. 링크를 통째로 붙여 넣어도 됩니다.')}
    <button class="primary big">다음</button>${back}</form>`,
  join: () => openGuide() || `<p class="lead">${esc(app.invite.storeName)}에서 초대했습니다. 내 정보를 확인하고 이 폰을 등록하세요.</p>${app.invite.hasProfile ? '<p class="note">전에 적은 전화번호, 생년월일, 계좌는 안전을 위해 보여 드리지 않습니다. 비워 두면 그대로 유지됩니다.</p>' : ''}<form data-form="join">
    ${field('name', '이름', `required maxlength="30" ${val(app.invite.name)}`)}
    ${field('email', '이메일', `disabled ${val(app.invite.email)}`, '급여명세서를 받을 주소입니다. 등록한 뒤 바꿀 수 있습니다.')}
    ${field('phone', '전화번호', `type="tel" maxlength="20"`)}
    ${field('birth', '생년월일', `type="date"`, '명세서에 본인 확인용으로 들어갑니다.')}
    ${field('bank', '급여 계좌 (선택)', `maxlength="60" placeholder="은행 계좌번호"`)}
    <button class="primary big">이 폰 등록하기</button></form>
    <p class="note">입력한 정보는 급여 정산과 명세서에만 씁니다. 사장님과 앱 운영자가 볼 수 있습니다.</p>`,
  phone: () => `<p class="lead">등록된 이메일로 번호를 보내 드립니다. 알바생은 새 폰을 연결하면 이전 폰이 끊깁니다.</p><form data-form="askNumber">
    ${field('email', '이메일', 'type="email" required autocomplete="email"')}<button class="primary big">번호 받기</button>${back}</form>`,
  number: () => `<p class="lead">메일로 받은 6자리 번호를 10분 안에 입력하세요. 메일이 없으면 스팸함도 확인해 주세요.</p><form data-form="connect">
    ${field('code', '번호', 'required inputmode="numeric" autocomplete="one-time-code"')}<button class="primary big">이 폰 연결하기</button>
    <button type="button" class="plain" data-do="welcome" data-to="phone">메일이 오지 않았어요</button></form>`,
  signup: () => `<form data-form="signUp">${field('code', '가입 코드', `required autocomplete="off" autocapitalize="characters" ${val(app.demo ? app.demoSignupCode : '')}`, '앱을 소개해 준 분에게 받은 코드입니다.')}
    ${field('storeName', '매장 이름', 'required maxlength="30"')}${field('name', '사장님 이름', 'required maxlength="30"')}
    ${field('email', '사장님 이메일', 'type="email" required autocomplete="email"', '확인 번호를 보냅니다. 급여명세서 답장도 이 주소로 옵니다.')}<button class="primary big">확인 번호 받기</button>${back}</form>
    <p class="note">매장과 알바생 정보는 앱 운영자의 서버에 저장됩니다.</p>`,
};

export function welcomeView() {
  return `<div class="welcome"><div class="mark" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div><h1>알바노트</h1><p id="problem" role="alert"></p>${PAGES[app.welcome]()}</div>`;
}
