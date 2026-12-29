// 그동안 있었던 일 [제안 2026-12-29]: 내 지난 차례가 끝난 뒤부터 지금까지를 몇 줄로.
// 나와 얽힌 일이 먼저, 그다음 다른 사람마다 한 줄. 상대 손패처럼 볼 수 없는 것은 적지 않음 (쓴 카드만).
import { ATTRIBUTE_NAMES, applyAction, currentPlayer, itemName, josa, unitById, unitDistance, unitsOf, type Action, type GameEvent, type GameState, type Target, type UnitState } from '../rules';

export interface RecapStep {
  before: GameState;
  action: Action;
  after: GameState;
  events: readonly GameEvent[];
}

export interface RecapLine {
  /** 누구 일인가 (맵 속성처럼 누구의 것도 아니면 null) */
  player: number | null;
  /** 나와 얽힌 일 */
  mine: boolean;
  tone: 'bad' | 'good' | 'plain';
  /** 판 아래 한 줄에 무엇을 먼저 보일지 (클수록 먼저) */
  weight: number;
  text: string;
  /** 이 줄에 적힌 싸움들 (다시 보기용) [제안 2026-12-29] */
  clips: RecapStep[][];
}

/** 이만큼만 기억 (여섯이 한 바퀴 도는 데 40수 안팎) */
export const RECAP_KEEP = 160;

/** 행동들을 소리 없이 돌리며 걸음을 모음 (이어 하기·온라인 다시 들어가기·무르기) */
export function runSteps(state: GameState, actions: readonly Action[]): { state: GameState; steps: RecapStep[] } {
  const steps: RecapStep[] = [];
  for (const action of actions) {
    const r = applyAction(state, action);
    steps.push({ before: state, action, after: r.state, events: r.events });
    if (steps.length > RECAP_KEEP) steps.shift();
    state = r.state;
  }
  return { state, steps };
}

const endsTurn = (x: RecapStep) => x.before.turn.number !== x.after.turn.number;

/** 방금 차례가 넘어온 참인가 (이 차례에 아직 아무것도 하지 않음) */
export function justArrived(steps: readonly RecapStep[]): boolean {
  const last = steps.at(-1);
  return !!last && endsTurn(last);
}

interface Fight {
  attacker: string;
  target: Target;
  /** 이긴 유닛. 수문장이 이겼으면 'keeper', 승부가 없으면 'void', 둘 다 출발점이면 'ruin' */
  result: string;
  step: RecapStep;
  /** 싸움만 추린 걸음들 (공격한 말이 다가온 것부터 밀려나는 것까지) */
  clip: RecapStep[];
}

/** 싸움 하나를 다시 보여 줄 만큼만: 첫 걸음은 공격한 말이 다가온 것과 싸움부터, 마지막 걸음은 결과와 밀려남까지 */
function clipOf(steps: readonly RecapStep[], attacker: string, start: GameEvent, end: GameEvent): RecapStep[] {
  return steps.map((s) => {
    let events = s.events;
    const last = events.indexOf(end);
    if (last >= 0) {
      const rest = events.slice(last + 1);
      const stop = rest.findIndex((e) => e.type !== 'retreat' && e.type !== 'gauge' && e.type !== 'merge');
      events = events.slice(0, last + 1 + (stop < 0 ? rest.length : stop));
    }
    const first = events.indexOf(start);
    if (first >= 0) events = [...events.slice(0, first).filter((e) => (e.type === 'move' || e.type === 'warp') && e.unit === attacker), ...events.slice(first)];
    return { ...s, events };
  });
}

export function fightsIn(steps: readonly RecapStep[]): Fight[] {
  const out: Fight[] = [];
  let open: { attacker: string; target: Target; from: number; start: GameEvent } | null = null;
  for (const [i, step] of steps.entries())
    for (const e of step.events) {
      if (e.type === 'battle-start' && e.unit && e.target) open = { attacker: e.unit, target: e.target, from: i, start: e };
      else if (e.type === 'battle-result' && open) {
        const { attacker, target, from, start } = open;
        open = null;
        const home = (id: string) => step.after.units.find((u) => u.id === id)?.trail.length === 1;
        // 이긴 유닛이 없음: 수문장이 이겼거나(공격한 쪽이 물러남), 무효거나, 결사 돌격
        const draw = home(attacker) && (target.kind === 'keeper' ? !step.after.keepers.some((k) => k.id === target.id) : home(target.id)) ? 'ruin' : 'void';
        const keeper = target.kind === 'keeper' && step.events.some((x) => x.type === 'retreat' && x.unit === attacker);
        out.push({ attacker, target, step, clip: clipOf(steps.slice(from, i + 1), attacker, start, e), result: e.unit ?? (keeper ? 'keeper' : draw) });
      }
    }
  return out;
}

/**
 * steps: 지나온 걸음들 (오래된 것부터). me: 지금 차례인 사람.
 * short: 유닛을 짧게 부르는 이름, nick: 체스맨의 짧은 이름
 */
export function recap(steps: readonly RecapStep[], me: number, short: (u: UnitState) => string, nick: (chessman: string) => string): RecapLine[] {
  let from = 0;
  for (let i = steps.length - 1; i >= 0; i--)
    if (endsTurn(steps[i]) && currentPlayer(steps[i].before) === me) {
      from = i + 1;
      break;
    }
  const span = steps.slice(from);
  if (!span.length) return [];
  const [was, now] = [span[0].before, span[span.length - 1].after];
  const name = (pid: number) => now.players[pid].name;
  const owner = (id: string, s: GameState) => unitById(s, id).owner;
  const fights = fightsIn(span);
  const lines: RecapLine[] = [];

  // ── 나와 얽힌 일 ──
  const many = unitsOf(now, me).length > 1;
  for (const f of fights) {
    if (f.target.kind !== 'unit' || owner(f.target.id, f.step.before) !== me) continue;
    const foe = name(owner(f.attacker, f.step.before));
    const [a, b] = [unitById(f.step.before, f.target.id), unitById(f.step.after, f.target.id)];
    const [d0, d1] = [unitDistance(f.step.before, a), unitDistance(f.step.after, b)];
    const head = many ? `${short(b)}: ` : '';
    const left = d0 === d1 ? '' : ` · 남은 ${d0} → ${d1}칸`;
    const add = (tone: RecapLine['tone'], weight: number, text: string) => lines.push({ player: me, mine: true, tone, weight, text: head + text, clips: [f.clip] });
    if (f.result === f.target.id) add('good', 60, `${foe}의 공격을 막아 냈어요`);
    else if (f.result === f.attacker) b.trail.length === 1 ? add('bad', 100, `${foe}에게 져서 출발점으로 갔어요${left}`) : add('bad', 90, `${foe}에게 져서 밀려났어요${left}`);
    else if (f.result === 'ruin') add('bad', 100, `${josa(foe, '과', '와')} 함께 출발점으로 갔어요${left}`);
    else add('plain', 50, `${josa(foe, '과', '와')} 싸웠지만 무효가 됐어요`);
  }
  for (const x of span) {
    if (x.action.type !== 'item' || currentPlayer(x.before) === me) continue;
    const card = `${name(currentPlayer(x.before))}의 「${itemName(x.action.item)}」`;
    const gauge = (s: GameState) => unitsOf(s, me).reduce((n, u) => n + u.members.reduce((m, c) => m + c.gauge, 0), 0);
    if (x.action.item.startsWith('disrupt') && gauge(x.after) < gauge(x.before)) lines.push({ player: me, mine: true, tone: 'bad', weight: 70, text: `${card} · 내 어빌리티 게이지가 깎였어요`, clips: [] });
    if (x.action.item === 'collapse') lines.push({ player: me, mine: true, tone: 'bad', weight: 80, text: `${card} · 내 지력 말고 모두 반으로 줄었어요`, clips: [] });
  }

  // ── 다른 사람마다 한 줄 (둔 차례대로) ──
  const at = now.order.indexOf(me);
  const others = [...now.order.slice(at + 1), ...now.order.slice(0, at)];
  for (const pid of others) {
    const parts: string[] = [];
    const clips: RecapStep[][] = [];
    let weight = 10;
    const used = span.flatMap((x) => {
      if (currentPlayer(x.before) !== pid) return [];
      if (x.action.type === 'item') return [`「${itemName(x.action.item)}」`];
      return x.action.type === 'ability' ? [`${nick(x.action.chessman)} 어빌리티`] : [];
    });
    if (used.length) {
      parts.push(used.join(' '));
      weight = 20;
    }
    for (const f of fights) {
      const [a, t] = [owner(f.attacker, f.step.before), f.target.kind === 'unit' ? owner(f.target.id, f.step.before) : null];
      // 나와 싸운 것은 위에 적음
      if ((a !== pid && t !== pid) || t === me || f.result === 'void') continue;
      const foe = a === pid ? (t === null ? '수문장' : name(t)) : name(a);
      const won = f.result === (a === pid ? f.attacker : f.target.kind === 'unit' ? f.target.id : '');
      parts.push(f.result === 'ruin' ? `${josa(foe, '과', '와')} 결사 돌격` : won ? (t === null ? '수문장을 쓰러뜨림' : `${foe}에게 이김`) : `${foe}에게 짐`);
      weight = Math.max(weight, 40);
      clips.push(f.clip);
    }
    const units = unitsOf(now, pid);
    for (const u of units) {
      const old = was.units.find((x) => x.id === u.id);
      if (!old) continue;
      const [d0, d1] = [unitDistance(was, old), unitDistance(now, u)];
      if (u.jail > 0) parts.push(old.jail > 0 ? '감옥에 있음' : '감옥에 갇힘');
      if (d0 === d1) continue;
      const label = units.length > 1 ? `${short(u)} 남은 ` : '남은 ';
      const home = u.trail.length === 1;
      if (home) weight = Math.max(weight, 45);
      parts.push(`${label}${d0} → ${d1}칸${home ? ' (출발점)' : ''}`);
    }
    if (parts.length) lines.push({ player: pid, mine: false, tone: 'plain', weight, text: parts.join(' · '), clips });
  }
  if (was.attribute !== now.attribute) lines.push({ player: null, mine: false, tone: 'plain', weight: 30, text: `맵 속성 ${ATTRIBUTE_NAMES[was.attribute]} → ${ATTRIBUTE_NAMES[now.attribute]}`, clips: [] });
  return lines;
}

/** 판 아래 한 줄에 보일 가장 큰 일 */
export function headline(lines: readonly RecapLine[]): RecapLine | null {
  return lines.reduce<RecapLine | null>((best, l) => (!best || l.weight > best.weight ? l : best), null);
}
