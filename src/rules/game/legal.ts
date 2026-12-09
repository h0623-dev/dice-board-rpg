import { GAUGE_FULL } from '../ability';
import { chessman } from '../data/chessmen';
import { item } from '../data/items';
import type { ItemId, Slot } from '../types';
import { backSteps, currentPlayer, kindAt, placementTiles, unitsOf } from './query';
import type { Action, GameState, UnitState } from './state';

const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** 자기 턴 아이템을 쓰는 모든 방법 (유닛·칸 수·칸 선택 포함) */
export function turnItemVariants(s: GameState, units: UnitState[], id: ItemId): { unit?: string; steps?: number; tile?: string }[] {
  switch (id) {
    case 'feather-leap':
      return units.flatMap((u) => range(1, 12).map((steps) => ({ unit: u.id, steps })));
    case 'step-tune':
      return units.flatMap((u) => [...range(1, 4), ...range(1, Math.min(4, backSteps(u))).map((n) => -n)].map((steps) => ({ unit: u.id, steps })));
    case 'curse-seal':
      return units.filter((u) => !['start', 'goal'].includes(kindAt(s, u.tile))).map((u) => ({ unit: u.id }));
    case 'trap-bomb':
    case 'summon-a':
    case 'summon-b':
    case 'summon-c':
      return units.flatMap((u) => placementTiles(s, u).map((tile) => ({ unit: u.id, tile })));
    default:
      return [{}];
  }
}

function permutations<T>(items: T[]): T[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((x, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [x, ...rest]));
}

/** 같은 칸 내 유닛 합류: 자리 배치까지 모든 경우 */
function mergeActions(units: UnitState[]): Action[] {
  const actions: Action[] = [];
  for (const into of units) {
    for (const from of units) {
      if (from.id === into.id || from.tile !== into.tile || from.jail > 0 || into.jail > 0) continue;
      const ids = [...into.members, ...from.members].map((m) => m.chessman);
      if (ids.length > 3) continue;
      const slots: Slot[] = ids.length === 2 ? ['attack', 'defense'] : ['attack', 'defense', 'intellect'];
      for (const order of permutations(slots)) {
        actions.push({ type: 'merge', unit: from.id, into: into.id, slots: Object.fromEntries(ids.map((id, i) => [id, order[i]])) });
      }
    }
  }
  return actions;
}

/** 지금 할 수 있는 모든 행동. 봇·테스트·UI 버튼 활성화에 쓴다 */
export function legalActions(s: GameState): Action[] {
  const p = s.pending;
  switch (p.kind) {
    case 'over':
      return [];
    case 'branch':
      return p.options.map((tile) => ({ type: 'branch', tile }));
    case 'attack':
      return [...p.targets.map((target): Action => ({ type: 'attack', target })), { type: 'attack', target: null }];
    case 'battle-card':
      return [...p.options.map((id): Action => ({ type: 'card', item: id })), { type: 'card', item: null }];
    case 'turn': {
      const pid = currentPlayer(s);
      const units = unitsOf(s, pid);
      const actions: Action[] = [];
      if (!s.turn.abilityUsed) {
        for (const u of units) {
          for (const m of u.members) {
            if (m.gauge < GAUGE_FULL) continue;
            const ab = chessman(m.chessman).ability;
            const base = { type: 'ability' as const, unit: u.id, chessman: m.chessman };
            if (ab.kind === 'unique' && (ab.id === 'dimension-walk' || ab.id === 'shortcut')) {
              for (const steps of range(1, ab.id === 'shortcut' ? 4 : 6)) actions.push({ ...base, steps });
            } else if (ab.kind === 'card' && item(ab.item).timing === 'turn') {
              // 카드형 어빌리티는 그 체스맨이 속한 유닛에 효과를 낸다
              for (const v of turnItemVariants(s, [u], ab.item)) actions.push({ ...base, steps: v.steps, tile: v.tile });
            } else {
              actions.push(base);
            }
          }
        }
      }
      if (!s.turn.itemUsed) {
        const hand = [...new Set(s.players[pid].hand)].filter((id) => item(id).timing === 'turn');
        for (const id of hand) {
          for (const v of turnItemVariants(s, units, id)) actions.push({ type: 'item', item: id, ...v });
        }
      }
      actions.push(...mergeActions(units));
      for (const u of units) actions.push({ type: 'roll', unit: u.id });
      return actions;
    }
  }
}
