// 판세 셈 돌리기
import { Outlook, outlookPoints, outlookStates, outlookWins, type Action, type GameConfig, type GameState, type OutlookJob } from '../rules';
import { runCrew } from './crew';

export interface OutlookView {
  points: { turn: number; at: number }[];
  outlook: Outlook;
}

/** 다 잰 마지막 결과 (같은 장면에서 다시 열면 바로 보여 줌) */
let last: { key: string; view: OutlookView } | null = null;

/** 셈을 시작함. onStep은 결과가 조금씩 모일 때마다. stop을 부르면 그만둠 */
export function runOutlook(config: GameConfig, actions: readonly Action[], keep: number | null, onStep: () => void): OutlookView & { stop: () => void } {
  const key = JSON.stringify([config.seed, config.map.id, config.players, keep, actions]);
  if (last?.key === key) return { ...last.view, stop: () => undefined };
  const points = outlookPoints(config, actions);
  const outlook = new Outlook(points.length, config.players.length);
  const view = { points, outlook };
  const at = points.map((p) => p.at);
  let states: GameState[] | null = null;
  const stop = runCrew<OutlookJob>({
    worker: () => new Worker(new URL('./outlookWorker.ts', import.meta.url), { type: 'module' }),
    hello: { config, actions: [...actions], at, keep },
    take: () => outlook.take(),
    put: (j, wins) => {
      outlook.put(j, wins as number[]);
      if (!outlook.done) onStep();
    },
    done: () => outlook.done,
    local: (j) => {
      states ??= outlookStates(config, actions, at);
      return outlookWins(states[j.point], keep, j.games, j.from);
    },
    finish: () => {
      last = { key, view };
      onStep();
    },
  });
  return { ...view, stop };
}
