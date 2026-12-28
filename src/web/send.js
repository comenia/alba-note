// 구글 서버로 요청 보내기
import { SERVER_ID } from '../config.js';

export async function sendToServer(request) {
  if (!SERVER_ID) throw new Error('아직 서버가 연결되지 않은 앱입니다.');
  let text;
  try {
    text = await (await fetch(`https://script.google.com/macros/s/${SERVER_ID}/exec`, { method: 'POST', body: JSON.stringify(request) })).text();
  } catch { throw new Error('인터넷 연결을 확인해 주세요.'); }
  try { return JSON.parse(text); } catch { throw new Error('서버가 응답하지 않습니다. 잠시 뒤 다시 시도해 주세요.'); }
}
