// 포스에 남겨 두는 출퇴근 현황 사본: 다시 열 때 기다리지 않게 먼저 보여 준다. 화면에 보이는 이름과 출퇴근 시각만 들어 있다.
export const keepPosCopy = (box, data) => { try { box?.setItem('alba-note-pos-data', JSON.stringify(data)); } catch { /* 저장하지 못해도 쓰는 데는 문제없다 */ } };
export const dropPosCopy = (box) => box?.removeItem('alba-note-pos-data');

// 날이 바뀌었으면 어제 찍은 근무는 빼고 보여 준다
export function readPosCopy(box, today) {
  try {
    const data = JSON.parse(box?.getItem('alba-note-pos-data') || 'null');
    if (!data || data.today === today) return data;
    return { ...data, today, workers: data.workers.map((w) => ({ ...w, done: [] })) };
  } catch { return null; }
}
