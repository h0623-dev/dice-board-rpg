import { forecastBattle } from './forecast';
import { allied, halts, keeperAt, kindAt, strikes, unitById, unitsOf, type GameState, type UnitState } from './game';
import { tile, type TileId } from './map';
import { stepOdds } from './reach';
import { CROSSROADS_SAFE, dashSteps, MYSTERY_POOL, type TileKind } from './tiles';

/** 상대 말 하나가 이 말을 노릴 수 있는 정도 */
export interface Threat {
  unit: string;
  player: number;
  /** 다음에 한 번 굴릴 때 이 말과 싸울 수 있게 멈출 확률 (갈림길은 가장 잘 닿는 길을 고를 때) */
  hit: number;
  /** 싸우면 이 말이 질 확률 (전투 카드 빼고) */
  lose: number;
}

export interface Danger {
  /** 닿을 수 있는 상대 말 (잘 닿는 것부터) */
  threats: Threat[];
  /** 상대가 모두 한 번씩 굴릴 때 누군가에게 걸릴 확률. 말이 여럿인 상대는 가장 잘 닿는 말로 굴린다고 봄 */
  total: number;
}

/** o가 이번 이동으로 goal 칸에서 전투를 벌일 자리에 설 확률. 질주·관문·생사의 갈림길까지 엔진의 차례대로 따라감 */
function arrive(s: GameState, o: UnitState, goal: TileId): number {
  const seen = new Map<string, number>();
  /** at 칸에서 left칸 더. 갈림길마다 가장 잘 닿는 길로 */
  const run = (at: TileId, left: number, deep: number): number => {
    const ways = left > 0 ? tile(s.map, at).next : [];
    if (ways.length === 0) return settle(at, true, deep);
    const key = `${at}|${left}|${deep}`;
    const had = seen.get(key);
    if (had !== undefined) return had;
    const p = Math.max(...ways.map((id) => (halts(s, o, id) ? settle(id, true, deep) : run(id, left - 1, deep))));
    seen.set(key, p);
    return p;
  };
  const settle = (at: TileId, effect: boolean, deep: number): number => {
    const kind = kindAt(s, at);
    if (kind === 'goal' || keeperAt(s, at) || s.bombs.includes(at)) return 0;
    return effect ? after(at, kind, deep) : Number(at === goal);
  };
  /** 칸 효과를 겪은 뒤 */
  const after = (at: TileId, kind: TileKind, deep: number): number => {
    if (dashSteps(kind) > 0) return deep > 0 ? run(at, dashSteps(kind), deep - 1) : 0;
    if (kind === 'gate-green' || kind === 'gate-yellow' || kind === 'gate-blue') return settle(tile(s.map, at).warpTo!, false, deep);
    if (kind === 'crossroads') return at === goal ? CROSSROADS_SAFE : 0;
    const known = kind === 'mystery' ? s.mysteries[at] : undefined;
    if (known) return after(at, known, deep);
    if (kind === 'mystery' || kind === 'whim') return MYSTERY_POOL.reduce((a, k) => a + after(at, k, deep), 0) / MYSTERY_POOL.length;
    return Number(at === goal);
  };
  let p = 0;
  // 질주가 이어지는 것은 세 번까지만 따라감
  for (const [steps, chance] of stepOdds(s, o)) p += chance * run(o.tile, steps, 3);
  // 감옥 [원작]: 여섯에 한 번 나옴
  return p * (o.jail > 0 ? 1 / 6 : 1);
}

/**
 * 노려질 위험 [제안 2026-12-29]: 상대가 저마다 다음에 한 번 굴릴 때 이 말이 전투에 걸릴 확률.
 * 지금 보이는 효과(약탈자·휴전·문지기·군화·행운)만 넣고, 앞으로 쓸 카드와 어빌리티는 모르므로 넣지 않음
 */
export function unitDanger(s: GameState, unitId: string): Danger {
  const u = unitById(s, unitId);
  const threats: Threat[] = [];
  let safe = 1;
  for (const p of s.players) {
    if (allied(s, p.id, u.owner)) continue;
    const mine = unitsOf(s, p.id)
      .map((o): Threat => {
        const t = strikes(s, o, u.tile);
        const can = t.forced ? t.forced.id === u.id : t.optional.some((x) => x.id === u.id);
        const hit = can ? arrive(s, o, u.tile) : 0;
        return { unit: o.id, player: p.id, hit, lose: hit > 0 ? forecastBattle(s, o.id, { kind: 'unit', id: u.id }).win : 0 };
      })
      .filter((t) => t.hit > 0);
    threats.push(...mine);
    safe *= 1 - Math.max(0, ...mine.map((t) => t.hit));
  }
  return { threats: threats.sort((a, b) => b.hit - a.hit || b.lose - a.lose), total: 1 - safe };
}
