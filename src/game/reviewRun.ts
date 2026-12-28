// 되짚기 셈 돌리기: 웹 작업자 몇이 일감을 나눠 하고, 작업자를 못 쓰면 여기서 조금씩
import { GameReview, reviewSpots, runReviewJob, type ReplayRecord, type ReviewFinding, type ReviewJob } from '../rules';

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
  /** 작업자가 죽어 다시 할 일감 */
  const again: ReviewJob[] = [];
  const take = () => again.shift() ?? review.take();
  let stopped = false;
  let timer = 0;
  const crew = new Map<Worker, ReviewJob | null>();
  const stop = () => {
    stopped = true;
    window.clearTimeout(timer);
    for (const w of crew.keys()) w.terminate();
    crew.clear();
  };
  const finish = () => {
    const r = { findings: review.findings, spots: spots.length };
    results.set(keyOf(record, seat), r);
    stop();
    onDone(r);
  };
  const put = (j: ReviewJob, wins: number) => {
    review.put(j, wins);
    onProgress(review.progress);
  };
  const local = () => {
    if (stopped) return;
    if (review.done) return finish();
    const j = take();
    if (j) put(j, runReviewJob(states, seat, j));
    timer = window.setTimeout(local, 12);
  };
  const pump = () => {
    if (stopped) return;
    if (review.done) return finish();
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
    for (let i = 0; i < n && !review.done; i++) {
      const w = new Worker(new URL('./reviewWorker.ts', import.meta.url), { type: 'module' });
      crew.set(w, null);
      w.onmessage = (e: MessageEvent<number>) => {
        const j = crew.get(w);
        crew.set(w, null);
        if (j) put(j, e.data);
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
      w.postMessage({ record, seat });
    }
  } catch {
    /* 작업자를 못 만드는 브라우저 */
  }
  // 부른 쪽이 그만두기 함수를 받은 뒤에 시작
  timer = window.setTimeout(() => (crew.size || review.done ? pump() : local()), 0);
  return stop;
}
