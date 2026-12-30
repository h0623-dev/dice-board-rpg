// 중계 [제안 2026-12-30]: 구경하는 판과 다시보기에서 눈에 띄는 순간을 한두 줄 자막으로. 화면과 무관한 순수 코드 (시험 tests/caster.test.ts).
// 지어내지 않고 방금 있었던 일과 그 자리에서 셀 수 있는 수만 말함.
import {
  ROUND_LIMIT,
  SIDE_NAMES,
  forecastBattle,
  itemName,
  josa,
  keeperLabel,
  playerDistance,
  reachPercent,
  unitById,
  unitDistance,
  type GameEvent,
  type GameState,
  type Target,
  type UnitState,
} from '../rules';
import { fightsIn, type RecapStep } from './recap';

const KEY = 'dbr-caster';

export function loadCaster(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

export function storeCaster(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // 막힌 브라우저: 이번 판만
  }
}

export interface Call {
  say: string;
  /** 4 = 판을 뒤집는 일, 3 = 큰일, 2 = 눈에 띄는 일, 1 = 잔잔한 일 */
  weight: 1 | 2 | 3 | 4;
  /** 누구 일인가 (자막 왼쪽 색) */
  player: number | null;
  /** 싸움의 끝을 말함: 전투 무대가 걷힌 뒤 바로 보임 */
  fight?: true;
}

/** 탑까지 이만큼 남으면 「끝이 보인다」 */
export const CLOSE = 8;
/** 2등과 이만큼 벌어지면 「홀로 달아난다」 */
export const FAR = 12;
/** 이길 확률이 이보다 낮았는데 이기면 뒤집은 것 */
export const UPSET = 0.3;
/** 잔잔한 일은 이만큼 조용했을 때만 */
const QUIET = 2;
/** 이만큼 조용하면 지금 형세를 한 줄 */
const SUMMARY = 5;
/** 선두가 엎치락뒤치락할 때는 이만큼 지나야 다시 말함 */
const LEAD_GAP = 4;

/** 말로 하는 확률 */
export function percent(p: number): string {
  return p < 0.01 ? '1% 미만' : reachPercent(p);
}

/** 편마다 가장 앞선 사람 (탑에 가까운 편부터) */
export function standing(s: GameState): { side: number; player: number; left: number }[] {
  const best = new Map<number, { side: number; player: number; left: number }>();
  for (const p of s.players) {
    const left = playerDistance(s, p.id);
    const had = best.get(p.alliance);
    if (!had || left < had.left) best.set(p.alliance, { side: p.alliance, player: p.id, left });
  }
  return [...best.values()].sort((a, b) => a.left - b.left);
}

/** 싸움이 시작되는 걸음에서 공격 쪽이 이길 확률 (앞으로 낼 카드는 빼고). 셀 수 없으면 null */
export function clashOdds(step: Pick<RecapStep, 'before' | 'after'>, attacker: string, target: Target): number | null {
  try {
    return forecastBattle(step.after.battle ? step.after : step.before, attacker, target).win;
  } catch {
    return null;
  }
}

/** 한 판의 중계석. 걸음을 차례로 들려주면 할 말이 있을 때만 한 줄을 줌 */
export class Caster {
  private last: GameState | null = null;
  private lead: number | null = null;
  /** 이미 말한 것 (「끝이 보인다」, 「홀로 달아난다」는 한 사람에 한 번) */
  private once = new Set<string>();
  private turns = new Map<string, number>();
  private quietFrom = 0;
  private leadAt = -9;

  constructor(
    /** 체스맨의 짧은 이름 */
    private nick: (chessman: string) => string,
  ) {}

  /** 같은 일에 같은 말투가 이어지지 않게 돌려 씀 */
  private pick(kind: string, forms: string[]): string {
    const n = this.turns.get(kind) ?? 0;
    this.turns.set(kind, n + 1);
    return forms[n % forms.length];
  }

  private unit(s: GameState, u: UnitState): string {
    return `${s.players[u.owner].name}의 ${this.nick((u.members.find((m) => m.slot === 'attack') ?? u.members[0]).chessman)}`;
  }

  private keeper(s: GameState, id: string): string {
    const k = s.keepers.find((x) => x.id === id);
    return k ? keeperLabel(k).replace(/\s*\(.*\)$/, '').replace(/^그림자 군단 /, '') : '수문장';
  }

  private side(s: GameState, side: number, player: number): string {
    return new Set(s.players.map((p) => p.alliance)).size < s.players.length ? SIDE_NAMES[side] : s.players[player].name;
  }

  private tower(s: GameState): string {
    return s.map.tiles.filter((t) => t.kind === 'goal').length > 1 ? '봉화대' : '첫 등불 탑';
  }

  /** 건너뛰어 왔으면(다시보기에서 자리를 옮김) 지금 형세부터 다시 봄 */
  private catchUp(s: GameState): void {
    if (this.last === s) return;
    const [a, b] = standing(s);
    this.lead = b && a.left < b.left ? a.side : null;
    this.once.clear();
    for (const p of s.players) if (playerDistance(s, p.id) <= CLOSE) this.once.add(`near-${p.id}`);
    this.quietFrom = s.turn.number;
    this.leadAt = -9;
  }

  /** 판이 시작될 때 */
  opening(s: GameState): Call {
    this.catchUp(s);
    this.last = s;
    const names = s.players.map((p) => p.name).join(' · ');
    return { say: `${s.map.name}, 등불을 향한 행군이 시작됩니다!\n${names}`, weight: 2, player: null };
  }

  /** 싸움이 막 시작될 때 (주사위를 굴리기 전) */
  clash(step: Pick<RecapStep, 'before' | 'after'>, e: GameEvent): Call | null {
    if (e.type !== 'battle-start' || !e.unit || !e.target) return null;
    const s = step.before;
    const me = s.units.find((u) => u.id === e.unit);
    const win = clashOdds(step, e.unit, e.target);
    if (!me || win === null) return null;
    const A = this.unit(s, me);
    // 누구와 누구인지는 무대 이름표에 있으니 짧게 (전투 무대 맨 아래 한 줄)
    const K = e.target.kind === 'keeper' ? this.keeper(s, e.target.id) : '';
    const [kind, forms] = K
      ? ['keeper', [`${josa(K, '이', '가')} 길을 막아섭니다!`, `${josa(K, '과', '와')} 마주쳤습니다!`]]
      : e.text.includes('무조건')
        ? ['forced', ['피할 수 없는 싸움입니다!', '맞붙을 수밖에 없습니다!']]
        : win >= 0.65
          ? ['strong', ['기회를 놓치지 않습니다!', '자신 있게 달려듭니다!']]
          : win >= 0.42
            ? ['even', ['팽팽한 싸움입니다!', '누가 이겨도 이상하지 않습니다!']]
            : win > UPSET
              ? ['weak', ['불리한 싸움에 나섭니다.', '쉽지 않은 상대입니다.']]
              : ['bold', ['무모한 도전일까요?', '그래도 물러서지 않습니다!']];
    const say = `${this.pick(kind as string, forms as string[])} ${josa(A, '이', '가')} 이길 확률 ${percent(win)}`;
    return { say, weight: 3, player: me.owner };
  }

  /** 방금 걸음(steps의 마지막)에서 가장 큰 일 하나. 할 말이 없으면 null */
  hear(steps: readonly RecapStep[]): Call | null {
    const step = steps.at(-1);
    if (!step) return null;
    const { before, after, action, events } = step;
    this.catchUp(before);
    this.last = after;
    const now = after.turn.number;
    const calls: Call[] = [];
    let fight = false;
    const add = (weight: Call['weight'], player: number | null, say: string) => calls.push(fight ? { say, weight, player, fight } : { say, weight, player });

    if (after.pending.kind === 'over') {
      const first = after.ranking?.[0];
      if (after.forfeit || first === undefined) return { say: `${ROUND_LIMIT}바퀴가 지났습니다. 끝내 등불은 켜지지 않았습니다`, weight: 4, player: null };
      return { say: `${this.side(after, after.players[first].alliance, first)}, ${now}턴 만에 첫 등불을 밝힙니다!`, weight: 4, player: first };
    }

    // 싸움의 끝
    for (const f of fightsIn(steps)) {
      if (f.step !== step) continue;
      fight = true;
      const A = unitById(after, f.attacker);
      const D = f.target.kind === 'unit' ? unitById(after, f.target.id) : null;
      const [a, d] = [this.unit(after, A), D ? this.unit(after, D) : this.keeper(f.clip[0].before, f.target.id)];
      if (f.result === 'void') add(2, A.owner, this.pick('void', ['승부가 나지 않았습니다. 두 쪽 모두 그대로 섭니다', '이 싸움은 없던 일이 됩니다!']));
      else if (f.result === 'ruin') add(4, A.owner, `이럴 수가, ${josa(a, '과', '와')} ${josa(d, '이', '가')} 함께 쓰러집니다!`);
      else {
        const won = f.result === f.attacker;
        const odds = clashOdds(f.clip[0], f.attacker, f.target);
        const mine = odds === null ? null : won ? odds : 1 - odds;
        const [w, l] = won ? [a, d] : [d, a];
        const owner = won ? A.owner : (D?.owner ?? null);
        const loser = won ? D : A;
        const was = loser && f.clip[0].before.units.find((u) => u.id === loser.id);
        const lost = loser && was ? unitDistance(after, loser) - unitDistance(f.clip[0].before, was) : 0;
        const home = !!loser && loser.trail.length === 1;
        const wins = owner === null ? 0 : after.players[owner].battleWins;
        // 마지막으로 굴린 눈으로는 졌을 싸움을 카드가 뒤집었나
        const rolled = f.clip.flatMap((x) => x.events).filter((e) => e.type === 'battle-roll' && e.roll).at(-1)?.roll;
        const played = f.clip.map((x) => x.action).filter((x) => x.type === 'card' && x.item).at(-1);
        const card = rolled && played?.type === 'card' && played.item && rolled.attacker.total !== rolled.defender.total && rolled.attacker.total > rolled.defender.total !== won ? itemName(played.item) : null;
        if (card) add(4, owner, this.pick('card', [`「${card}」 한 장이 승부를 뒤집습니다! ${w}의 승리!`, `여기서 「${card}」! 질 뻔한 싸움을 ${josa(w, '이', '가')} 가져갑니다!`]));
        else if (mine !== null && mine <= UPSET) add(4, owner, this.pick('upset', [`뒤집었습니다! ${w}, 확률 ${josa(percent(mine), '을', '를')} 뚫고 이깁니다!`, `믿을 수 없습니다! ${percent(mine)}의 싸움을 ${josa(w, '이', '가')} 가져갑니다!`]));
        else if (home && lost > 3) add(4, owner, this.pick('home', [`${l}, 출발점까지 밀려납니다! ${lost}칸이 한순간에 사라집니다`, `치명적입니다! ${l}, ${lost}칸을 잃고 출발점으로 돌아갑니다`]));
        else if (!D) add(3, owner ?? A.owner, won ? this.pick('open', [`길이 열렸습니다! ${a}, ${josa(d, '을', '를')} 쓰러뜨립니다`, `${josa(d, '이', '가')} 쓰러집니다! ${a}, 앞으로 나아갑니다`]) : this.pick('wall', [`${d}의 벽이 높습니다. ${a}, 물러섭니다`, `${josa(d, '이', '가')} 길을 내주지 않습니다!`]));
        else if (wins >= 3) add(3, owner, this.pick('many', [`${w}, 또 이깁니다! ${after.players[owner!].name} 벌써 전투 ${wins}승`, `누가 막을까요? ${after.players[owner!].name}, 전투 ${wins}승째입니다`]));
        else if (won && lost > 0) add(3, owner, this.pick('push', [`${w} 승리! ${l}, ${lost}칸 물러납니다`, `${josa(w, '이', '가')} ${josa(l, '을', '를')} ${lost}칸 뒤로 밀어냅니다!`]));
        else add(3, owner, this.pick('hold', [`${w}의 승리입니다!`, `${josa(w, '이', '가')} 이 싸움을 가져갑니다!`]));
      }
    }

    fight = false;

    // 말에게 생긴 일
    for (const u of after.units) {
      const was = before.units.find((x) => x.id === u.id);
      if (!was) continue;
      const U = this.unit(after, u);
      if (u.jail > 0 && !was.jail) add(3, u.owner, this.pick('jail', [`${U}, 감옥에 갇힙니다!`, `문이 닫힙니다! ${U}, 감옥에 갇혔습니다`]));
      else if (!u.jail && was.jail > 0) add(2, u.owner, this.pick('free', [`감옥 문이 열립니다! ${U}, 다시 길 위에 섭니다`, `${U}, 감옥에서 빠져나옵니다!`]));
      else if (was.trail.length > 4 && u.trail.length === 1 && !calls.length) add(3, u.owner, `${U}, 출발점으로 돌아갑니다! 걸어온 길이 사라집니다`);
    }
    for (const e of events) {
      if (e.type !== 'move-roll' || !e.unit || !e.sides || !e.dice?.length) continue;
      const u = after.units.find((x) => x.id === e.unit) ?? unitById(before, e.unit);
      const U = this.unit(before, u);
      const eyes = e.dice.join('과 ');
      if (e.dice.length > 1 && e.dice.every((n) => n === e.sides)) add(2, u.owner, this.pick('best', [`최고의 눈입니다! ${U}, 주사위마다 ${e.sides}!`, `주사위가 ${josa(U, '을', '를')} 돕습니다. 모두 ${e.sides}!`]));
      else if (e.dice.length > 1 && e.dice.every((n) => n === 1)) add(2, u.owner, this.pick('worst', [`아, 1이 나란히 나옵니다. ${U}의 걸음이 무겁습니다`, `${U}, 주사위가 모두 1입니다`]));
      else if ((e.steps ?? 0) >= 9) add(1, u.owner, this.pick('far', [`${U}, ${eyes}! 성큼성큼 나아갑니다`, `시원하게 굴립니다! ${U}, ${eyes}`]));
    }

    // 차례가 끝날 때: 선두와 거리
    const [one, two] = standing(after);
    if (before.turn.number !== now && two) {
      const name = this.side(after, one.side, one.player);
      const gap = two.left - one.left;
      // 모두 두 번씩 움직이기 전에는 선두를 따지지 않음
      if (before.turn.number < after.players.length * 2) this.lead = null;
      else if (gap > 0 && this.lead !== one.side) {
        const swap = this.lead !== null;
        this.lead = one.side;
        if (before.turn.number - this.leadAt >= LEAD_GAP) {
          const tower = `${this.tower(after)}까지 ${one.left}칸`;
          if (swap) add(3, one.player, this.pick('lead', [`선두가 바뀝니다! ${name}, ${tower}`, `${josa(name, '이', '가')} 앞으로 나섭니다! ${tower}`]));
          else add(2, one.player, `${josa(name, '이', '가')} 먼저 앞서 나갑니다. ${tower}`);
          this.leadAt = before.turn.number;
        }
      } else if (gap >= FAR && !this.once.has(`far-${one.side}`)) {
        this.once.add(`far-${one.side}`);
        add(2, one.player, `${name}, 홀로 달아납니다! 2위와 ${gap}칸 차이입니다`);
      }
    }
    for (const p of after.players) {
      const left = playerDistance(after, p.id);
      if (left > CLOSE || left === 0 || playerDistance(before, p.id) <= CLOSE || this.once.has(`near-${p.id}`)) continue;
      this.once.add(`near-${p.id}`);
      add(3, p.id, this.pick('near', [`${p.name}, ${this.tower(after)}까지 ${left}칸! 끝이 보입니다`, `탑의 불빛이 가깝습니다. ${p.name}, 이제 ${left}칸`]));
    }

    const user = action.type === 'item' ? events.find((e) => e.type === 'item')?.player : undefined;
    if (action.type === 'item' && user !== undefined) {
      const it = itemName(action.item);
      add(1, user, this.pick('item', [`${after.players[user].name}, 「${it}」 카드를 꺼냅니다`, `여기서 ${after.players[user].name}의 「${it}」 카드가 나옵니다`]));
    }

    const top = calls.sort((a, b) => b.weight - a.weight)[0];
    const quiet = now - this.quietFrom;
    if (top && (top.weight > 1 || quiet >= QUIET)) {
      this.quietFrom = now;
      return top;
    }
    if (quiet >= SUMMARY && before.turn.number !== now && two) {
      this.quietFrom = now;
      const [a, b] = [one, two].map((x) => `${this.side(after, x.side, x.player)} ${x.left}칸`);
      return { say: one.left === two.left ? `${now}턴, 나란히 달립니다. ${a}, ${b}` : `${now}턴, 남은 길은 ${a}, 그 뒤로 ${b}`, weight: 1, player: one.player };
    }
    return null;
  }
}
