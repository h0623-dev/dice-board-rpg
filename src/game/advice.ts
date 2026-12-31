// 봇에게 물어보기 [제안] (2026-12-17): 보통 실력 봇이라면 지금 무엇을 할지 한 줄로.
// 판 메뉴에서 내 차례일 때만. 행동은 대신 내지 않음.
import { TILE_NAMES, allied, botAction, branchPreview, chessman, itemName, josa, keeperAt, keeperLabel, kindAt, reachPercent, tileLabel, tilePlace, unitById, unitLabel, unitsAt, type Action, type Danger, type GameState, type PostForecast, type Reach, type Side, type TileId, type TileKind } from '../rules';

/** 행동 하나를 한국어 한 줄로 */
export function actionText(s: GameState, a: Action): string {
  const unit = (id: string) => {
    const u = s.units.find((x) => x.id === id);
    return u ? unitLabel(s, u) : '내 유닛';
  };
  switch (a.type) {
    case 'ability':
      return `${chessman(a.chessman).name}의 어빌리티를 쓰기`;
    case 'item':
      return `아이템 「${itemName(a.item)}」 쓰기`;
    case 'roll':
      return `${josa(unit(a.unit), '으로', '로')} 주사위 굴리기`;
    case 'merge':
      return `${josa(unit(a.unit), '을', '를')} ${unit(a.into)}에 합류시키기`;
    case 'branch':
      return `갈림길에서 ${tileLabel(s, a.tile)} 쪽으로 가기`;
    case 'attack': {
      if (!a.target) return '싸우지 않고 지나가기';
      if (a.target.kind === 'unit') return `${josa(unit(a.target.id), '을', '를')} 공격하기`;
      const id = a.target.id;
      const k = s.keepers.find((x) => x.id === id);
      return k ? `${josa(keeperLabel(k), '을', '를')} 공격하기` : '수문장을 공격하기';
    }
    case 'card':
      return a.item ? `전투 카드 「${itemName(a.item)}」 내기` : '전투 카드 내지 않기';
  }
}

/** 닿는 칸을 켰을 때 아래 글 [제안 2026-12-28] */
export function reachText(s: GameState, r: Reach): string {
  const goal = r.tiles.filter((t) => kindAt(s, t.tile) === 'goal').reduce((a, t) => Math.max(a, t.chance), 0);
  const parts = [`굴리면 ${r.min === r.max ? r.min : `${r.min}~${r.max}`}칸.`];
  if (r.stuck > 0) parts.push(`감옥에서 나올 확률은 ${reachPercent(1 - r.stuck)}.`);
  if (goal > 0) parts.push(`이번에 도착할 확률은 ${reachPercent(goal)}!`);
  parts.push('파란 칸의 숫자는 거기 멈출 확률이에요.');
  if (r.tiles.some((t) => t.choice)) parts.push('갈림길 뒤는 그 길을 고를 때예요.');
  return parts.join(' ');
}

/** 다른 말이 닿는 칸을 볼 때 위쪽 글 [제안 2026-12-29] */
export function peekText(s: GameState, unitId: string, r: Reach): string {
  const steps = r.min === r.max ? `${r.min}칸` : `${r.min}~${r.max}칸`;
  return `${josa(unitLabel(s, unitById(s, unitId)), '이', '가')} 다음에 굴리면 ${steps}${r.stuck > 0 ? ` (감옥에서 나올 확률 ${reachPercent(1 - r.stuck)})` : ''}`;
}

/** 노려질 위험을 말로: 색만으로 구별하지 않게 [제안 2026-12-29] */
export function dangerLevel(total: number): '없음' | '낮음' | '보통' | '높음' {
  return total <= 0 ? '없음' : total < 0.12 ? '낮음' : total < 0.3 ? '보통' : '높음';
}

/** 말 창의 위험 줄. 자리가 모자라 다 못 적은 상대는 몇인지만 */
export function dangerLines(s: GameState, d: Danger, max: number): { player: number | null; name: string; odds: string }[] {
  const line = (t: Danger['threats'][number]) => ({ player: t.player, name: unitLabel(s, unitById(s, t.unit)), odds: `닿을 확률 ${reachPercent(t.hit)} · 그쪽 승률 ${reachPercent(t.lose)}` });
  if (d.threats.length <= max) return d.threats.map(line);
  return [...d.threats.slice(0, max - 1).map(line), { player: null, name: `그 밖에 ${d.threats.length - max + 1}팀이 더 닿을 수 있어요`, odds: '' }];
}

/** 굴린 뒤 카드 단추 아래 글 [제안 2026-12-28]: 내면(안 내면) 판정이 어떻게 되나 */
export function postText(f: PostForecast, side: Side): string {
  const o = f.outcome;
  const mine = side === 'attacker' ? f.roll.attacker.total : f.roll.defender.total;
  const foe = side === 'attacker' ? f.roll.defender.total : f.roll.attacker.total;
  const no = f.applied ? '' : '효과 없음 · ';
  if (o.kind === 'void') return '전투 무효 · 아무도 안 물러나요';
  if (o.kind === 'mutual-ruin') return f.keeper ? '나는 출발점으로, 수문장은 사라져요' : '둘 다 출발점으로 돌아가요';
  if (o.kind === 'tie') return `${no}${mine} 대 ${foe} 동점 · 다시 굴려요`;
  const win = o.winner === side;
  if (win && f.keeper) return `${no}${mine} 대 ${foe} 이겨요 · 수문장을 쓰러뜨려요`;
  const who = win ? '상대' : '나';
  return `${no}${mine} 대 ${foe} ${win ? '이겨요' : '져요'} · ${who} ${f.back === 'start' ? '출발점으로' : `${f.back}칸 뒤로`}`;
}

/** 이 칸에 멈추면 무엇이 있나 (칸 고르기 단추) [제안 2026-12-28]. 차례는 엔진과 같게: 도착 → 수문장 → 화약 → 칸 효과·상대 */
export function landText(s: GameState, unitId: string, tile: TileId): string {
  const u = unitById(s, unitId);
  const kind = kindAt(s, tile);
  if (kind === 'goal') return '도착!';
  if (keeperAt(s, tile)) return '수문장과 전투';
  if (s.bombs.includes(tile)) return '화약! 출발점으로';
  // 누가 밟아 정해진 수수께끼는 무엇인지 적음
  const known = kind === 'mystery' ? s.mysteries[tile] : undefined;
  const foe = tile !== s.map.start && !s.noBattle && unitsAt(s, tile).some((o) => o.id !== u.id && !allied(s, o.owner, u.owner));
  return `${known ? `${TILE_NAMES[known]} (수수께끼)` : TILE_NAMES[kind]}${foe ? ' · 상대' : ''}`;
}

/** 갈림길 단추 글: 「보물상자 쪽 → 3칸째 행운에 멈춤 · 남은 9칸」 */
export function branchText(s: GameState, tile: TileId): string {
  const first = `${TILE_NAMES[kindAt(s, tile)]} 쪽`;
  const pv = branchPreview(s, tile);
  if (!pv) return `${tileLabel(s, tile)} 쪽으로`;
  const n = `${pv.steps}칸째`;
  switch (pv.stop) {
    case 'goal':
      return `${first} → ${n} 도착!`;
    case 'keeper':
      return `${first} → ${n} 수문장과 전투`;
    case 'fork':
      return `${first} → ${n} 또 갈림길`;
    case 'raid':
      return `${first} → ${n} 상대를 만나 멈춤`;
    default:
      return `${first} → ${n} ${TILE_NAMES[kindAt(s, pv.tile)]}에 멈춤 · ${tilePlace(s, pv.tile)}`;
  }
}

/** 갈림길 단추 [제안 2026-12-31]: 첫 칸과 멈출 칸의 종류(그림으로 보임), 굵은 글과 작은 글 */
export function branchParts(s: GameState, tile: TileId): { tiles: TileKind[]; title: string; note: string } {
  const first = kindAt(s, tile);
  const pv = branchPreview(s, tile);
  if (!pv) return { tiles: [first], title: `${TILE_NAMES[first]} 쪽으로`, note: tileLabel(s, tile) };
  const stop = kindAt(s, pv.tile);
  const title = { goal: '도착!', keeper: '수문장과 전투', fork: '또 갈림길', raid: '상대를 만나 멈춤' }[pv.stop as string] ?? `${TILE_NAMES[stop]}에 멈춤`;
  return { tiles: pv.steps > 1 ? [first, stop] : [stop], title, note: `${TILE_NAMES[first]} 쪽으로 ${pv.steps}칸${pv.stop === 'goal' ? '' : ` · ${tilePlace(s, pv.tile)}`}` };
}

/** 여러 수를 나란히 견줄 때의 글. 갈림길은 칸 이름이 같을 수 있어 어디서 멈추는지까지, 칸에 놓는 카드는 놓을 자리까지 */
export function choiceText(s: GameState, a: Action): string {
  if (a.type === 'branch') return branchText(s, a.tile);
  const steps = 'steps' in a && a.steps !== undefined ? ` · ${a.steps < 0 ? `뒤로 ${-a.steps}` : a.steps}칸` : '';
  return `${actionText(s, a)}${steps}${'tile' in a && a.tile ? ` · ${tileLabel(s, a.tile)}` : ''}`;
}

/** 지금 차례에 보통 실력 봇이 할 일 (판이 끝났으면 null) */
export function advice(s: GameState): string | null {
  if (s.pending.kind === 'over') return null;
  return `봇이라면: ${actionText(s, botAction(s))}`;
}
