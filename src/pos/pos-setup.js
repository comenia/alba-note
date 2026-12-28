// 포스를 연결하는 순서. 끝나면 포스 열쇠를 넘긴다.
// ask(하는 일, 내용) → 서버 답, go(화면) → 다음 화면으로, done(열쇠) → 연결 완료
export const newSetup = (signupCode = '') => ({ page: 'home', email: '', signupCode });

export function createSetup({ ask, go, done }) {
  let email = '';
  const askNumber = async (action, values) => {
    await ask(action, values);
    email = values.email;
    go({ page: 'number', email });
  };
  return {
    signup: (v) => askNumber('signUpStore', v),
    email: (v) => askNumber('requestDeviceCode', v),
    number: async (v) => {
      if (v.pin !== v.again) throw new Error('두 번 적은 비밀번호가 다릅니다.');
      done((await ask('connectPosByEmail', { email, code: v.code, pin: v.pin })).token);
    },
    code: async (v) => done((await ask('connectPos', { code: v.code })).token),
  };
}
