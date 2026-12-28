// 뒤에서 기록 중인 출근·퇴근. 답을 기다리는 동안에도 다른 사람이 바로 찍을 수 있다.
// show: 화면 다시 그리기, send(하는 일, 내용) → 서버 답, reload: 현황 다시 받기
export function createStamps({ show, send, reload, setWorker }) {
  const busy = {}, failed = {};
  let open = 0, mixed = false, waiting = [];
  return {
    busy, failed,
    count: () => open,
    // 기록 중인 것이 모두 끝날 때까지 기다린다
    settled: () => (open ? new Promise((resolve) => waiting.push(resolve)) : Promise.resolve()),
    async add(id, mode, time, action, payload) {
      busy[id] = { mode, time };
      delete failed[id];
      if (open) mixed = true;
      open += 1;
      show();
      try {
        const reply = await send(action, payload);
        setWorker(id, reply.fresh);
        return reply.data;
      } catch (error) {
        failed[id] = error.message;
        mixed = true; // 답만 못 받고 기록은 됐을 수 있으므로 현황을 다시 받는다
        throw error;
      } finally {
        delete busy[id];
        open -= 1;
        show();
        if (!open) { waiting.forEach((go) => go()); waiting = []; if (mixed) { mixed = false; reload(); } }
      }
    },
  };
}
