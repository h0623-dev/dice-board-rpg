import { reachPercent, stepStops, tilesAhead, trapOdds, unitById, type Action, type GameState, type TileId } from '../rules';
import { landText } from './advice';

/** 칸 수나 자리를 고르는 단추 하나 */
export interface TilePick {
  action: Action;
  label: string;
  /** 고르면 어떻게 되나 */
  sub: string;
  /** 판에서 이 단추와 같은 칸들 (눌러도 됨) */
  tiles: { tile: TileId; label: string }[];
}

type Where = (id: TileId) => { x: number; y: number };

/** 같은 거리의 칸이 여럿일 때 화면에서 어느 쪽인지. 둘이면 왼쪽·오른쪽(거의 같은 줄이면 위쪽·아래쪽), 셋부터는 왼쪽부터 번호 */
function sides(tiles: readonly TileId[], where: Where): Map<TileId, string> {
  const by = (key: 'x' | 'y') => [...tiles].sort((a, b) => where(a)[key] - where(b)[key]);
  if (tiles.length < 2) return new Map();
  if (tiles.length > 2) return new Map(by('x').map((t, i) => [t, `${i + 1}번`]));
  const [a, b] = tiles.map(where);
  const flat = Math.abs(a.x - b.x) >= Math.abs(a.y - b.y) * 0.3;
  const names = flat ? ['왼쪽', '오른쪽'] : ['위쪽', '아래쪽'];
  return new Map(by(flat ? 'x' : 'y').map((t, i) => [t, names[i]]));
}

/** 한 걸음 단추의 작은 글: 멈추는 칸. 갈림길을 지나면 길마다 */
function stopText(s: GameState, unitId: string, tiles: readonly TileId[]): string {
  const names = [...new Set(tiles.map((t) => landText(s, unitId, t)))];
  if (names.length === 1) return names[0];
  const both = names.join(' 또는 ');
  return names.length === 2 && both.length <= 13 ? both : '갈림길에서 고름';
}

/** 칸 수나 자리를 고르는 카드·어빌리티인가 (자리가 하나뿐이어도 어디인지 보이게) */
export function needsPick(list: readonly Action[]): boolean {
  return list.some((a) => stepsOf(a) !== null || placeOf(a) !== null);
}

const stepsOf = (a: Action): number | null => ('steps' in a && a.steps !== undefined ? a.steps : null);
const placeOf = (a: Action): TileId | null => ((a.type === 'item' || a.type === 'ability') && a.tile ? a.tile : null);

/**
 * 칸 고르기 미리보기 [제안 2026-12-28]: 한 유닛의 걸음·자리 고르기를 단추로.
 * 놓는 카드는 「매설 화약」(멈춰야 걸림)과 소집령(길을 막음)
 */
export function picksFor(s: GameState, unitId: string, list: readonly Action[], where: Where): TilePick[] {
  const u = unitById(s, unitId);
  const ahead = stepStops(s, unitId, Math.max(1, ...list.map((a) => stepsOf(a) ?? 0)));
  const blocks = list.some((a) => a.type === 'item' && a.item !== 'trap-bomb');
  const picks: TilePick[] = [];
  const taken = new Set<TileId>();
  for (const action of list) {
    const n = stepsOf(action);
    if (n === null) continue;
    if (n < 0) {
      const tile = u.trail[u.trail.length - 1 + n];
      picks.push({ action, label: `뒤로 ${-n}칸`, sub: landText(s, unitId, tile), tiles: [{ tile, label: `뒤로 ${-n}` }] });
      continue;
    }
    const stops = ahead[n - 1];
    // 수문장이나 도착 칸에 막혀 더 가지 못하면 앞 단추와 똑같으므로 뺌
    if (stops.every((t) => t.walked < n)) continue;
    // 같은 칸에 여러 걸음으로 닿으면 적은 걸음 쪽만 판에 표시
    const fresh = stops.filter((t) => !taken.has(t.tile));
    for (const t of fresh) taken.add(t.tile);
    picks.push({ action, label: `${n}칸`, sub: stopText(s, unitId, stops.map((t) => t.tile)), tiles: fresh.map((t) => ({ tile: t.tile, label: `${n}칸` })) });
  }
  // 놓을 자리: 가까운 칸부터. 갈림길 뒤에 같은 거리의 칸이 여럿이면 어느 쪽인지
  const at = new Map(list.flatMap((a) => (placeOf(a) ? [[placeOf(a)!, a] as const] : [])));
  const seen = new Set<TileId>();
  for (let d = 1; seen.size < at.size && d <= s.map.tiles.length; d++) {
    const here = tilesAhead(s.map, u.tile, d).filter((t) => at.has(t) && !seen.has(t));
    const side = sides(here, where);
    for (const tile of side.size ? side.keys() : here) {
      seen.add(tile);
      const odds = trapOdds(s, u.owner, tile, blocks);
      const us = s.players.some((p) => p.id !== u.owner && p.alliance === s.players[u.owner].alliance) ? '우리' : '나';
      picks.push({ action: at.get(tile)!, label: `${d}칸 앞${side.has(tile) ? ` ${side.get(tile)}` : ''}`, sub: `상대 ${reachPercent(odds.foe)} · ${us} ${reachPercent(odds.us)}`, tiles: [{ tile, label: here.length > 2 ? `${d}칸 ${side.get(tile)}` : `${d}칸` }] });
    }
  }
  return picks;
}
