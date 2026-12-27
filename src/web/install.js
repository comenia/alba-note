// 앱 설치: 안드로이드·PC 크롬은 설치 창을 띄우고, 아이폰은 홈 화면 추가를 안내한다
import { app } from './state.js';
import { call, run } from './client.js';
import { openSheet, toast } from './ui.js';
import { isIos, plainUrl } from './links.js';

let installPrompt = null;

export function watchInstall() {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });
}
const isInstalled = () => navigator.standalone || matchMedia('(display-mode: standalone)').matches;

export const installButton = () => (!app.demo && isInstalled() ? '' : `<button class="big" data-do="install">${isIos() ? '홈 화면에 추가' : '앱 설치'}</button>`);

async function guideIphone() {
  // 홈 화면 앱은 사파리와 저장 공간이 달라, 주소에 한 번 쓰는 코드를 넣어 연결을 옮긴다
  if (!app.demo) await run(async () => { const { data } = await call('makeMoveCode', {}); history.replaceState(history.state, '', `${plainUrl(location.href)}#m=${data.code}`); });
  openSheet('홈 화면에 추가', `<ol class="steps"><li>사파리 화면의 공유 버튼을 누릅니다.</li><li>"홈 화면에 추가"를 누릅니다.</li><li>새로 생긴 알바노트 아이콘으로 엽니다.</li></ol>
    <p class="note">연결은 자동으로 옮겨집니다. 처음 화면이 나오면 "폰을 바꿨어요"를 눌러 이메일로 연결해 주세요.</p>`);
}

export async function install() {
  if (isIos()) return guideIphone();
  if (!installPrompt) return openSheet('앱 설치', '<p>브라우저 메뉴(⋮)에서 "앱 설치" 또는 "홈 화면에 추가"를 눌러 주세요. 이미 설치했다면 홈 화면에서 알바노트를 찾아보세요.</p>');
  installPrompt.prompt();
  const { outcome } = await installPrompt.userChoice;
  installPrompt = null;
  if (outcome === 'accepted') toast('설치했습니다. 홈 화면에서 열어 주세요.');
}
