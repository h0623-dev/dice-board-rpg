// 판세 셈을 화면과 따로 돌림 [제안 2026-12-29]
import { outlookStates, outlookWins, type Action, type GameConfig, type GameState, type OutlookJob } from '../rules';

let states: GameState[] = [];
let keep: number | null = null;

self.onmessage = (e: MessageEvent<{ config: GameConfig; actions: Action[]; at: number[]; keep: number | null } | { job: OutlookJob }>) => {
  if ('job' in e.data) {
    const j = e.data.job;
    self.postMessage(outlookWins(states[j.point], keep, j.games, j.from));
  } else {
    keep = e.data.keep;
    states = outlookStates(e.data.config, e.data.actions, e.data.at);
  }
};
