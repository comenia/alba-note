// 새 버전이 올라오면 앱을 저절로 새로 연다. 홈 화면 앱은 완전히 닫지 않으면 며칠씩 옛 화면이 남기 때문이다.
import { app } from './state.js';
import { isSaving } from './client.js';
import { $, appVersion } from './ui.js';

const GAP = 10 * 60 * 1000; // 묻는 간격
let askedAt = 0;

// 저장 중이거나 무언가 적고 있으면 다음 기회로 미룬다
const isBusy = () => !app.session?.token || isSaving() || Boolean($('dialog[open]')) || ['info', 'settings'].includes(app.tab);

export async function openNewVersion(now = Date.now()) {
  if (now - askedAt < GAP || isBusy()) return;
  askedAt = now;
  try {
    const latest = (await (await fetch('version.txt', { cache: 'no-store' })).text()).trim();
    if (!/^[0-9a-f]{12}$/.test(latest) || latest === appVersion()) return;
    // 폰에 남은 옛 파일을 새 파일로 바꾼 뒤, 정말 새것일 때만 다시 연다
    const page = await (await fetch(location.pathname, { cache: 'reload' })).text();
    if (!page.includes(`content="${latest}"`)) return;
    if (isBusy()) askedAt = 0; else location.reload();
  } catch { /* 인터넷이 끊겼으면 다음에 다시 묻는다 */ }
}
