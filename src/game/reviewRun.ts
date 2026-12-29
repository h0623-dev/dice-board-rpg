// 되짚기 셈 돌리기
import { GameReview, reviewSpots, runReviewJob, type ReplayRecord, type ReviewFinding, type ReviewJob } from '../rules';
import { runCrew } from './crew';

export interface ReviewResult {
  findings: readonly ReviewFinding[];
  /** 둘 이상 중에 고른 장면 수 */
  spots: number;
}

/** 끝까지 셈한 결과 (앱을 켜 둔 동안만). 같은 판·같은 자리면 결과도 같음 */
const results = new Map<string, ReviewResult>();
const keyOf = (r: ReplayRecord, seat: number) => `${r.at}|${r.seed}|${r.actions.length}|${seat}`;

export function reviewed(r: ReplayRecord, seat: number): ReviewResult | undefined {
  return results.get(keyOf(r, seat));
}

/** 셈을 시작함. 돌려주는 함수를 부르면 그만둠 */
export function runReview(record: ReplayRecord, seat: number, onProgress: (p: number) => void, onDone: (r: ReviewResult) => void): () => void {
  const { spots, states } = reviewSpots(record, seat);
  const review = new GameReview(spots);
  return runCrew<ReviewJob>({
    worker: () => new Worker(new URL('./reviewWorker.ts', import.meta.url), { type: 'module' }),
    hello: { record, seat },
    take: () => review.take(),
    put: (j, wins) => {
      review.put(j, wins as number);
      onProgress(review.progress);
    },
    done: () => review.done,
    local: (j) => runReviewJob(states, seat, j),
    finish: () => {
      const r = { findings: review.findings, spots: spots.length };
      results.set(keyOf(record, seat), r);
      onDone(r);
    },
  });
}
