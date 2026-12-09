import { chessman } from '../data/chessmen';
import { GATE_CORRIDOR } from '../data/maps';
import { botAction } from './bot';
import { applyAction } from './engine';
import { playerDistance, unitLabel, unitDistance } from './query';
import { createGame, type GameConfig, type PlayerConfig } from './setup';
import type { Action, GameEvent, GameState } from './state';

export type Policy = (s: GameState) => Action;

export interface SimResult {
  state: GameState;
  events: GameEvent[];
  actions: number;
  finished: boolean;
}

/** 모든 결정을 policy(기본: 봇)에게 맡겨 한 판을 끝까지 돌린다 */
export function simulate(config: GameConfig, policy: Policy = botAction, maxTurns = 400): SimResult {
  const created = createGame(config);
  let state = created.state;
  const events = [...created.events];
  let actions = 0;
  while (state.pending.kind !== 'over' && state.turn.number <= maxTurns) {
    const r = applyAction(state, policy(state));
    state = r.state;
    events.push(...r.events);
    actions += 1;
  }
  return { state, events, actions, finished: state.pending.kind === 'over' };
}

/** 텍스트 시뮬레이션용 기본 편성 (기획서 4-5 샘플 체스맨, 소환수치 상한 없음) */
export const SAMPLE_PLAYERS: readonly PlayerConfig[] = [
  {
    name: '아린',
    units: [
      {
        members: [
          { chessman: 'ragen', slot: 'attack' },
          { chessman: 'belk', slot: 'defense' },
          { chessman: 'toan', slot: 'intellect' },
        ],
      },
      { members: [{ chessman: 'kay', slot: 'attack' }] },
    ],
  },
  {
    name: '보람',
    units: [
      {
        members: [
          { chessman: 'rokan', slot: 'attack' },
          { chessman: 'graum', slot: 'defense' },
        ],
      },
      { members: [{ chessman: 'nia', slot: 'attack' }] },
    ],
  },
  {
    name: '세온',
    units: [
      {
        members: [
          { chessman: 'escar', slot: 'attack' },
          { chessman: 'orsi', slot: 'defense' },
          { chessman: 'serin', slot: 'intellect' },
        ],
      },
      { members: [{ chessman: 'astel', slot: 'attack' }] },
    ],
  },
  {
    name: '도윤',
    units: [
      {
        members: [
          { chessman: 'bardos', slot: 'attack' },
          { chessman: 'haran', slot: 'defense' },
          { chessman: 'mirel', slot: 'intellect' },
        ],
      },
      { members: [{ chessman: 'trainee-scout', slot: 'attack' }] },
    ],
  },
];

export function sampleConfig(seed: number, players = 4): GameConfig {
  return { seed, map: GATE_CORRIDOR, players: SAMPLE_PLAYERS.slice(0, Math.max(2, Math.min(players, SAMPLE_PLAYERS.length))).map((p) => structuredClone(p)) };
}

/** 사람이 읽는 한 판 기록 */
export function formatGame(result: SimResult): string {
  const s = result.state;
  const lines = result.events.map((e) => (e.type === 'turn' ? `\n${e.text}` : `  ${e.text}`));
  lines.push('');
  lines.push(result.finished ? `== 결과 (${s.turn.number}턴, 행동 ${result.actions}회) ==` : `== ${s.turn.number}턴 제한으로 중단 ==`);
  const ranking = s.ranking ?? [...s.players.map((p) => p.id)].sort((a, b) => playerDistance(s, a) - playerDistance(s, b));
  ranking.forEach((pid, i) => {
    const p = s.players[pid];
    const units = s.units
      .filter((u) => u.owner === pid)
      .map((u) => `${unitLabel(s, u)} 남은 ${unitDistance(s, u)}칸`)
      .join(' / ');
    lines.push(`${i + 1}위 ${p.name} (전투 ${p.battleWins}승) — ${units}`);
  });
  return lines.join('\n');
}

/** 체스맨 이름 확인용 (편성 출력) */
export function rosterText(config: GameConfig): string {
  return config.players
    .map((p) => `${p.name}: ${p.units.map((u) => u.members.map((m) => chessman(m.chessman).name).join('+')).join(' / ')}`)
    .join('\n');
}
