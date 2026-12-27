// 앱을 열자마자 화면을 보여 주려고 이 폰에 남겨 두는 자료. 서버가 이 폰에 보낸 것만 있고, 연결이 끊기면 지운다.
const COPY = 'alba-note-data';

// fromPhone: 새 자료를 받기 전이라 옛 내용일 수 있다는 표시
export const copyOf = (data) => ({ ...data, fetched: {}, fromPhone: true });

export const clearCopy = () => localStorage.removeItem(COPY);

// 저장 공간이 없어도 앱은 그대로 쓸 수 있어야 한다
export function saveCopy(data) {
  try { localStorage.setItem(COPY, JSON.stringify(copyOf(data))); } catch { clearCopy(); }
}
export function readCopy() {
  try {
    const data = JSON.parse(localStorage.getItem(COPY));
    return data?.fromPhone ? data : null; // 연락처가 빠진 예전 자료는 쓰지 않는다
  } catch { return null; }
}
