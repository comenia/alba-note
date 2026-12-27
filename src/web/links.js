// 초대 링크 읽기와 어떤 폰·브라우저인지 알아내기
export const inviteCodeIn = (text) => String(text || '').match(/#c=([A-Z0-9]+)/i)?.[1] || '';
// 링크를 통째로 붙여 넣거나 빈칸이 섞여도 코드만 골라낸다
export const cleanCode = (text) => (inviteCodeIn(text) || String(text || '').replace(/[^A-Za-z0-9]/g, '')).toUpperCase();
export const moveCodeIn = (text) => String(text || '').match(/#m=([A-Z0-9]+)/i)?.[1] || '';
export const isIos = (nav = navigator) => /iPhone|iPad|iPod/.test(nav.userAgent);
export const plainUrl = (url) => url.split('#')[0];

// 아이폰은 홈 화면 앱과 사파리가 저장 공간을 따로 쓰고, 사파리 쪽 자료는 오래 안 쓰면 지워진다.
// 카카오톡 안에서 연 화면도 따로 저장되므로 둘 다 밖으로 안내한다.
export function browserKind(nav = navigator) {
  if (/KAKAOTALK/i.test(nav.userAgent)) return 'kakao';
  if (isIos(nav) && !nav.standalone) return 'iphone-browser';
  return 'ready';
}

export function deviceLabel(ua) {
  const android = ua.match(/Android [\d.]+; ([^;)]+)/);
  if (android) return android[1].replace(/ Build.*/, '').trim() === 'K' ? '안드로이드 폰' : android[1].replace(/ Build.*/, '').trim();
  return /iPhone/.test(ua) ? '아이폰' : /iPad/.test(ua) ? '아이패드' : /Macintosh/.test(ua) ? '맥' : /Windows/.test(ua) ? '윈도우 PC' : '기타 기기';
}
