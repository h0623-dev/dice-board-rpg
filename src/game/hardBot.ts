// 어려운 봇에게 한 수를 물음: 웹 작업자가 되면 그쪽에서, 안 되면 여기서 바로 셈
import { hardBotAction, type Action, type GameState } from '../rules';

let worker: Worker | null | undefined;
let seq = 0;
const waiting = new Map<number, { state: GameState; done: (a: Action) => void }>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL('./botWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; action: Action }>) => {
      const w = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      w?.done(e.data.action);
    };
    // 작업자가 죽으면 기다리던 것은 여기서 바로 셈
    worker.onerror = () => {
      worker = null;
      for (const [id, w] of waiting) (waiting.delete(id), w.done(hardBotAction(w.state)));
    };
  } catch {
    worker = null;
  }
  return worker;
}

export function hardMove(state: GameState): Promise<Action> {
  const w = getWorker();
  if (!w) return Promise.resolve(hardBotAction(state));
  return new Promise((done) => {
    const id = ++seq;
    waiting.set(id, { state, done });
    w.postMessage({ id, state });
  });
}
