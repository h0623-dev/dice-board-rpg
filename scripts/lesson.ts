// 「배우기」 판 도구
// 후보 찾기: npm run lesson -- [--from 1] [--to 400]
//   두 명 판에서 배울 여섯 가지가 앞쪽 몇 수 안에 모두 나오고, 전투에서 이기는 판을 찾음. 내 수는 모두 봇이 스스로 고른 수.
//   수마다 가장 좋은 수보다 얼마나 나쁜지와, 다 배운 뒤 이길 확률도 잼.
// 담기: npm run lesson -- --pack 153
//   그 판의 앞부분을 src/game/lesson.json에 담음. 단계가 바뀌면 src/game/lessonSteps.ts의 글도 손으로 고침.
/// <reference types="node" />
import { writeFileSync } from 'node:fs';
import { SAMPLE_PLAYERS, applyAction, botAction, createGame, legalActions, mapById, packReplay, winRate, type Action, type GameConfig, type GameState } from '../src/rules';
import { actionText } from '../src/game/advice';

const arg = (name: string, fallback: string): string => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};

const configOf = (seed: number): GameConfig => ({
  seed,
  map: mapById('three-beacons'),
  players: [
    { name: '나', units: [structuredClone(SAMPLE_PLAYERS[3].units[0])] },
    { name: '보람', units: [structuredClone(SAMPLE_PLAYERS[0].units[0])] },
  ],
});

/** 배울 것: 굴리기 · 갈림길 · 카드 · 싸움 걸기 · 전투 카드 · 어빌리티 */
const kindOf = (a: Action): string => (a.type === 'merge' || (a.type === 'attack' && !a.target) || (a.type === 'card' && !a.item) ? '' : a.type);

/** 여섯 가지가 다 나오고 바로 뒤 내 차례까지. 열 수 안에 안 나오면 null */
function opening(seed: number): { actions: Action[]; mine: [GameState, Action][]; state: GameState } | null {
  let state = createGame(configOf(seed)).state;
  const actions: Action[] = [];
  const mine: [GameState, Action][] = [];
  const seen = new Set<string>();
  while (state.pending.kind !== 'over') {
    if (seen.size === 6) return { actions, mine, state };
    const a = botAction(state);
    if (state.pending.player === 0) {
      mine.push([state, a]);
      if (kindOf(a)) seen.add(kindOf(a));
      if (mine.length > 10) return null;
    }
    actions.push(a);
    state = applyAction(state, a).state;
  }
  return null;
}

const pack = arg('pack', '');
if (pack) {
  const o = opening(Number(pack));
  if (!o) throw new Error('이 판에는 배울 것이 다 나오지 않습니다');
  writeFileSync('src/game/lesson.json', `${JSON.stringify(packReplay(configOf(Number(pack)), o.actions, '2026-12-28T00:00:00.000Z'))}\n`);
  for (const [s, a] of o.mine) console.log(actionText(s, a));
} else {
  for (let seed = Number(arg('from', '1')); seed <= Number(arg('to', '400')); seed++) {
    const o = opening(seed);
    if (!o || o.state.players[0].battleWins === 0 || o.state.pending.kind !== 'turn' || o.state.pending.player !== 0) continue;
    const loss = Math.max(...o.mine.map(([s, a]) => Math.max(...legalActions(s).map((x) => winRate(s, x, 0, 60, 5))) - winRate(s, a, 0, 60, 5)));
    const win = winRate(o.state, botAction(o.state), 0, 100, 9);
    console.log(`${seed}번 · 내 수 ${o.mine.length} · 가장 큰 손해 ${Math.round(loss * 100)}% · 넘겨받은 뒤 이길 확률 ${Math.round(win * 100)}%`);
  }
}
