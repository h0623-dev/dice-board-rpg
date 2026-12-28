// 되짚기 셈을 화면과 따로 돌림 (휴대폰에서 화면이 멈칫하지 않게) [제안 2026-12-28]
import { reviewSpots, runReviewJob, type GameState, type ReplayRecord, type ReviewJob } from '../rules';

let states: GameState[] = [];
let seat = 0;

self.onmessage = (e: MessageEvent<{ record: ReplayRecord; seat: number } | { job: ReviewJob }>) => {
  if ('record' in e.data) {
    seat = e.data.seat;
    states = reviewSpots(e.data.record, seat).states;
  } else self.postMessage(runReviewJob(states, seat, e.data.job));
};
