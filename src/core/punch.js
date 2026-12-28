// 포스에서 출근만 찍고 아직 퇴근하지 않은 기록
const LONGEST = 12 * 3600000;

// 12시간이 지나도 퇴근이 없으면 깜빡한 것으로 본다. 다음 날 눌러 긴 근무로 잘못 기록되는 것을 막는다.
export const isMissingOut = (punch, now) => now - Date.parse(punch.at) > LONGEST;
