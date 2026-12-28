// 포스를 프로그램처럼 쓰기: 설치 안내 줄, 전체 화면 켜고 끄기
const FULL = 'alba-note-pos-full', HIDE_BAR = 'alba-note-pos-no-install';

const isProgram = () => ['standalone', 'fullscreen', 'minimal-ui'].some((mode) => matchMedia(`(display-mode: ${mode})`).matches);
export const isFull = () => Boolean(document.fullscreenElement);
export const canFull = () => Boolean(document.fullscreenEnabled);
const goFull = () => document.documentElement.requestFullscreen().catch(() => {});

export function toggleFull() {
  if (isFull()) { localStorage.removeItem(FULL); document.exitFullscreen(); } else { localStorage.setItem(FULL, '1'); goFull(); }
}

// 브라우저는 저절로 전체 화면이 되는 것을 막는다. 전에 전체 화면으로 썼으면 처음 만질 때 다시 켠다.
export function watchFull(redraw) {
  document.addEventListener('fullscreenchange', redraw);
  if (localStorage.getItem(FULL) && isProgram()) document.addEventListener('click', (e) => { if (!isFull() && !e.target.closest('[data-pos=full]')) goFull(); }, { once: true });
}

const HOW_INSTALL = '브라우저 오른쪽 위 메뉴를 눌러 주세요. 크롬은 ⋮ → 전송, 저장, 공유 → 페이지를 앱으로 설치, 엣지는 ⋯ → 앱 → 이 사이트를 앱으로 설치입니다.';
const INSTALLED = '설치했습니다. 이 창은 닫고, 바탕 화면이나 시작 메뉴의 "알바노트 포스"로 열어 주세요.';

// 브라우저로 열었을 때만 맨 위에 설치 줄을 보여 준다
export function watchPosInstall(bar) {
  if (isProgram() || localStorage.getItem(HIDE_BAR)) return;
  let prompt = null;
  const show = (text, buttons) => { bar.innerHTML = `<p>${text}</p>${buttons}`; };
  const close = '<button data-bar="close">닫기</button>';
  show('프로그램으로 설치하면 주소창 없이 바로 열립니다.', `<button data-bar="install" class="in">프로그램으로 설치</button>${close}`);
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
  addEventListener('appinstalled', () => show(INSTALLED, close));
  bar.addEventListener('click', async (e) => {
    const what = e.target.dataset.bar;
    if (what === 'close') { localStorage.setItem(HIDE_BAR, '1'); bar.innerHTML = ''; }
    if (what !== 'install') return;
    if (!prompt) return show(HOW_INSTALL, close);
    prompt.prompt();
    if ((await prompt.userChoice).outcome === 'accepted') show(INSTALLED, close);
    prompt = null;
  });
}
