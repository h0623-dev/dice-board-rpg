import { chessman, gameResult, playerDistance, unitById, type GameState } from '../rules';
import { BOT_WORDS, voiceOf, type Mood, type Voice } from './botWords';
import { fightsIn, type RecapStep } from './recap';

/** 봇의 한마디 켜기·끄기 [제안 2026-12-29]: 이 기기에 저장, 처음에는 켜져 있음 */
const KEY = 'dbr-bot-talk';

export function loadBotTalk(): boolean {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
}

export function storeBotTalk(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // 막힌 브라우저: 이번 판만
  }
}

/** 도착까지 이만큼 남으면 「코앞」 */
export const NEAR = 8;

export interface Cue {
  player: number;
  mood: Mood;
  /** 3 = 사람과 얽힌 싸움, 2 = 눈에 띄는 일, 1 = 봇끼리의 일 */
  weight: 1 | 2 | 3;
}

/** 말할 확률 */
const CHANCE: Record<Cue['weight'], number> = { 1: 0.3, 2: 0.7, 3: 0.9 };

/** 방금 한 걸음에서 봇이 한마디 할 만한 일 (큰 일부터). steps의 마지막이 방금 걸음 */
export function cues(steps: readonly RecapStep[], humans: ReadonlySet<number>): Cue[] {
  const step = steps.at(-1);
  if (!step) return [];
  const { before, after, events } = step;
  const out: Cue[] = [];
  const add = (player: number, mood: Mood, weight: Cue['weight']) => {
    if (!humans.has(player) && !out.some((c) => c.player === player)) out.push({ player, mood, weight });
  };
  const owner = (id: string) => after.units.find((u) => u.id === id)?.owner ?? unitById(before, id).owner;
  // 싸움이 끝남
  for (const f of fightsIn(steps)) {
    if (f.step !== step || f.result === 'void' || f.result === 'ruin') continue;
    const atk = owner(f.attacker);
    const def = f.target.kind === 'unit' ? owner(f.target.id) : null;
    const [win, lose] = f.result === 'keeper' ? [null, atk] : f.result === f.attacker ? [atk, def] : [def, atk];
    if (win !== null) add(win, lose !== null && humans.has(lose) ? 'beatYou' : 'beat', lose !== null && humans.has(lose) ? 3 : 1);
    if (lose !== null) add(lose, win !== null && humans.has(win) ? 'lostYou' : 'lost', win !== null && humans.has(win) ? 3 : 1);
  }
  for (const u of after.units) {
    const was = before.units.find((x) => x.id === u.id);
    if (!was) continue;
    if (u.jail > 0 && !was.jail) add(u.owner, 'jail', 2);
    if (was.trail.length > 1 && u.trail.length === 1) add(u.owner, 'home', 2);
  }
  // 도착이 가까워짐
  const closeIn = (p: number) => playerDistance(before, p) > NEAR && playerDistance(after, p) <= NEAR;
  after.players.forEach((_, p) => {
    if (!after.units.some((u) => u.owner === p) || !before.units.some((u) => u.owner === p) || !closeIn(p)) return;
    if (!humans.has(p)) return add(p, 'near', 2);
    // 사람이 다가감: 다른 편 봇 중 가장 앞선 봇
    const rivals = after.players.flatMap((x, i) => (humans.has(i) || x.alliance === after.players[p].alliance || !after.units.some((u) => u.owner === i) ? [] : [i]));
    const first = rivals.sort((a, b) => playerDistance(after, a) - playerDistance(after, b))[0];
    if (first !== undefined) add(first, 'youNear', 2);
  });
  for (const e of events) if (e.type === 'move-roll' && e.unit && e.sides && e.dice?.length && e.dice.every((d) => d === e.sides)) add(owner(e.unit), 'lucky', 1);
  return out.sort((a, b) => b.weight - a.weight);
}

/** 판이 끝났을 때 말할 봇: 이긴 봇, 사람이 이겼으면 가장 앞선 봇. 승부가 없었으면 null */
export function lastCue(s: GameState, humans: ReadonlySet<number>): Cue | null {
  const rows = gameResult(s);
  if (s.forfeit || !rows.length) return null;
  const bot = rows.find((r) => !humans.has(r.player));
  if (!bot) return null;
  return { player: bot.player, mood: bot.alliance === rows[0].alliance ? 'win' : 'youWin', weight: 3 };
}

/** 한 판 동안 누가 무엇을 말했는지 기억하고, 너무 자주 말하지 않게 함 */
export class BotTalk {
  private voices: Voice[];
  private said = new Set<string>();
  private once = new Set<string>();
  private lastTurn = -9;

  constructor(
    start: GameState,
    private humans: ReadonlySet<number>,
    private rng: () => number = Math.random,
    /** 「내 그림자」 판: 봇의 목소리를 하나로 */
    voice?: Voice,
  ) {
    // 목소리는 판 처음의 첫 유닛 공격 자리 체스맨으로 정하고 끝까지 그대로
    this.voices = start.players.map((_, p) => {
      if (voice) return voice;
      const unit = start.units.find((u) => u.owner === p);
      const lead = unit?.members.find((m) => m.slot === 'attack') ?? unit?.members[0];
      return lead ? voiceOf(chessman(lead.chessman)) : 'green';
    });
  }

  /** 같은 말은 다 쓰기 전까지 되풀이하지 않음 */
  private line(c: Cue): { player: number; say: string } {
    const all = BOT_WORDS[this.voices[c.player]][c.mood];
    const left = all.filter((w) => !this.said.has(w));
    const list = left.length ? left : all;
    const say = list[Math.floor(this.rng() * list.length)];
    this.said.add(say);
    return { player: c.player, say };
  }

  /** 판 시작: 봇 하나가 인사 */
  hello(s: GameState): { player: number; say: string } | null {
    const bots = s.players.flatMap((_, i) => (this.humans.has(i) ? [] : [i]));
    if (!bots.length) return null;
    this.lastTurn = s.turn.number;
    return this.line({ player: bots[Math.floor(this.rng() * bots.length)], mood: 'hello', weight: 2 });
  }

  /** 방금 걸음에 할 말 (없으면 null) */
  hear(steps: readonly RecapStep[]): { player: number; say: string } | null {
    const s = steps.at(-1)?.after;
    if (!s || s.pending.kind === 'over') return null;
    const gap = s.turn.number - this.lastTurn;
    for (const c of cues(steps, this.humans)) {
      const key = `${c.mood}-${c.player}`;
      // 「코앞」은 한 판에 한 번만
      if ((c.mood === 'near' || c.mood === 'youNear') && this.once.has(key)) continue;
      if (gap < (c.weight === 3 ? 1 : 2) || this.rng() >= CHANCE[c.weight]) continue;
      this.once.add(key);
      this.lastTurn = s.turn.number;
      return this.line(c);
    }
    return null;
  }

  /** 판이 끝났을 때 결과 창 아래에 적을 말 */
  farewell(s: GameState): { player: number; say: string } | null {
    const c = lastCue(s, this.humans);
    return c && this.line(c);
  }
}
