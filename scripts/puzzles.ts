// 「한 수 문제」 도구
// 후보 찾기: npm run puzzles -- --from 1 --to 40 --out 파일
//   봇끼리 한 판을 두고, 고르는 수에 따라 1위 확률이 크게 갈리는 장면을 찾아 한 줄에 하나씩 적음.
//   고른 문제는 src/game/puzzles.json에 넣고 풀이 글을 손으로 씀.
// 다시 재기: npm run puzzles -- --measure src/game/puzzles.json --games 1000 [--part 0/4]
//   규칙이나 봇이 바뀌면 답이 달라질 수 있으니 실린 문제의 확률을 새로 잼. 글은 그대로 둠.
//   --part는 나눠서 동시에 돌릴 때 (그 몫만 재서 파일.0 처럼 따로 적음).
/// <reference types="node" />
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { DEFAULT_ROOM, MAPS, applyAction, botAction, createGame, defaultSeats, legalActions, packReplay, rateAll, replayStateAt, roomConfig, type Action, type GameState, type Puzzle } from '../src/rules';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const measure = arg('measure', '');
if (measure) {
  const games = Number(arg('games', '1000'));
  const [part, parts] = arg('part', '0/1').split('/').map(Number);
  const list = JSON.parse(readFileSync(measure, 'utf8')) as Puzzle[];
  const mine = list.flatMap((p, i) => {
    if (i % parts !== part) return [];
    const rates = rateAll(replayStateAt(p.record, p.at), p.seat, games, 70_000_003).map((r) => Math.round(r * 1000) / 10);
    console.log(`${i + 1}번 ${p.rates.join(' / ')} → ${rates.join(' / ')}`);
    return [{ i, p: { ...p, games, rates } }];
  });
  if (parts > 1) writeFileSync(`${measure}.${part}`, JSON.stringify(mine));
  else writeFileSync(measure, `[\n${mine.map((m) => JSON.stringify(m.p)).join(',\n')}\n]\n`);
  process.exit(0);
}
const [from, to, out, seconds] = [Number(arg('from', '1')), Number(arg('to', '40')), arg('out', 'puzzles.jsonl'), Number(arg('seconds', '50'))];
/** 문제로 쓸 조건: 고를 수 2~6가지, 5턴 이후, 가장 좋은 수와 다음 수의 차이 */
const [MIN_TURN, MAX_CHOICES, GAP] = [5, 6, 0.08];
const gapOf = (rates: number[]): number => {
  const [a, b] = [...rates].sort((x, y) => y - x);
  return a - b;
};
const stop = Date.now() + seconds * 1000;
writeFileSync(out, '');
let seen = 0;
for (let seed = from; seed <= to && Date.now() < stop; seed++) {
  const { config } = roomConfig({ ...DEFAULT_ROOM, mapId: MAPS[seed % MAPS.length].id }, defaultSeats(seed), seed);
  let s: GameState = createGame(config).state;
  const actions: Action[] = [];
  const spots: { at: number; state: GameState }[] = [];
  while (s.pending.kind !== 'over' && actions.length < 600) {
    if (s.turn.number >= MIN_TURN && s.pending.player === 0) {
      const n = legalActions(s).length;
      if (n >= 2 && n <= MAX_CHOICES) spots.push({ at: actions.length, state: s });
    }
    const a = botAction(s);
    actions.push(a);
    s = applyAction(s, a).state;
  }
  if (s.pending.kind !== 'over') continue;
  // 드문 장면(갈림길·공격 고르기)부터 보고, 한 판에서 하나만 뽑음
  const order = ['branch', 'attack', 'turn', 'battle-card'];
  spots.sort((a, b) => order.indexOf(a.state.pending.kind) - order.indexOf(b.state.pending.kind));
  for (const { at, state } of spots) {
    if (Date.now() > stop) break;
    seen++;
    // 적게 돌려 거르고, 남은 것만 다른 주사위로 다시 잼
    if (gapOf(rateAll(state, 0, 40, 11)) < 0.12) continue;
    const mid = rateAll(state, 0, 250, 90_001);
    if (gapOf(mid) < GAP || Math.max(...mid) < 0.15 || Math.min(...mid) > 0.85) continue;
    const bot = legalActions(state).findIndex((a) => JSON.stringify(a) === JSON.stringify(botAction(state)));
    appendFileSync(out, `${JSON.stringify({ seed, at, kind: state.pending.kind, turn: state.turn.number, rates: mid, bot, gap: gapOf(mid), record: packReplay(config, actions, `puzzle:${seed}`) })}\n`);
    break;
  }
}
console.log(`장면 ${seen}개를 봄`);
