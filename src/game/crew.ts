// 오래 걸리는 셈을 웹 작업자 몇이 나눠 하게 함 (화면이 멈칫하지 않게). 작업자를 못 쓰면 여기서 조금씩. 되짚기와 판세 보기가 씀
export interface CrewWork<J> {
  /** 작업자 만들기 (주소를 부르는 쪽에 적어야 묶음에 들어감) */
  worker: () => Worker;
  /** 작업자에게 처음 한 번 보내는 것. 그 뒤로는 { job }을 보내고 결과를 받음 */
  hello: unknown;
  take: () => J | null;
  put: (j: J, result: unknown) => void;
  done: () => boolean;
  /** 작업자 없이 일감 하나 */
  local: (j: J) => unknown;
  finish: () => void;
}

/** 셈을 시작함. 돌려주는 함수를 부르면 그만둠 */
export function runCrew<J>(work: CrewWork<J>): () => void {
  /** 작업자가 죽어 다시 할 일감 */
  const again: J[] = [];
  const take = () => again.shift() ?? work.take();
  let stopped = false;
  let timer = 0;
  const crew = new Map<Worker, J | null>();
  const stop = () => {
    stopped = true;
    window.clearTimeout(timer);
    for (const w of crew.keys()) w.terminate();
    crew.clear();
  };
  const finish = () => {
    stop();
    work.finish();
  };
  const local = () => {
    if (stopped) return;
    if (work.done()) return finish();
    const j = take();
    if (j) work.put(j, work.local(j));
    timer = window.setTimeout(local, 12);
  };
  const pump = () => {
    if (stopped) return;
    if (work.done()) return finish();
    for (const [w, busy] of crew) {
      if (busy) continue;
      const j = take();
      if (!j) break;
      crew.set(w, j);
      w.postMessage({ job: j });
    }
  };
  try {
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
    for (let i = 0; i < n && !work.done(); i++) {
      const w = work.worker();
      crew.set(w, null);
      w.onmessage = (e: MessageEvent<unknown>) => {
        const j = crew.get(w);
        crew.set(w, null);
        if (j) work.put(j, e.data);
        pump();
      };
      w.onerror = () => {
        const j = crew.get(w);
        crew.delete(w);
        w.terminate();
        if (j) again.push(j);
        if (stopped) return;
        if (crew.size) pump();
        else local();
      };
      w.postMessage(work.hello);
    }
  } catch {
    /* 작업자를 못 만드는 브라우저 */
  }
  // 부른 쪽이 그만두기 함수를 받은 뒤에 시작
  timer = window.setTimeout(() => (crew.size || work.done() ? pump() : local()), 0);
  return stop;
}
