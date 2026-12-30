// 판 이야기 [제안 2026-12-29]: 끝난 판을 연대기 한 쪽 분량의 글로. 화면과 무관한 순수 코드 (시험 tests/tale.test.ts).
// 지어내지 않고 기록에 있는 일만 적음. 같은 판이면 언제 읽어도 같은 글.
import { CHAPTERS, WEEK_THEMES, ROUND_LIMIT, SIDE_NAMES, applyAction, createGame, isMyMap, itemName, josa, keeperLabel, playerDistance, unitById, unitDistance, unitsOf, type Action, type GameConfig, type GameState, type ItemId, type UnitState } from '../rules';
import { fightsIn, type RecapStep } from './recap';

export interface TaleBeat {
  text: string;
  /** 다시보기를 시작할 자리 (그 차례가 시작된 행동 번호). 장면이 없으면 null */
  at: number | null;
  /** 이 대목의 체스맨 (먼저 것이 주인공, 둘까지) */
  cast: string[];
  /** 자리가 모자라면 작은 것부터 뺌. 첫머리와 끝은 늘 남김 */
  weight: number;
}

export interface Tale {
  title: string;
  /** 「4장 · 진홍 결투장」 */
  place: string;
  /** 나온 사람과 앞세운 체스맨 (자리 차례대로) */
  cast: { player: number; name: string; alliance: number; chessman: string }[];
  beats: TaleBeat[];
  /** 마지막 한 줄 */
  end: string;
}

const COUNT = ['', '한', '두', '세', '네', '다섯', '여섯'];
const ALWAYS = 1000;

/** 숫자 뒤 「(으)로」: 13으로 · 16으로 · 10으로, 나머지는 로 */
const ro = (n: number) => `${n}${n % 10 === 0 || n % 10 === 3 || n % 10 === 6 ? '으로' : '로'}`;

/** 어느 편이 얼마나 앞섰나 (첫 등불 탑에 가까운 편부터) */
function standing(s: GameState): { side: number; player: number; left: number }[] {
  const best = new Map<number, { side: number; player: number; left: number }>();
  for (const p of s.players) {
    const left = playerDistance(s, p.id);
    const had = best.get(p.alliance);
    if (!had || left < had.left) best.set(p.alliance, { side: p.alliance, player: p.id, left });
  }
  return [...best.values()].sort((a, b) => a.left - b.left);
}

/** nick: 체스맨의 짧은 이름. 끝나지 않은 판이면 null */
export function gameTale(config: GameConfig, actions: readonly Action[], nick: (chessman: string) => string): Tale | null {
  const first = createGame(config).state;
  const steps: RecapStep[] = [];
  let s = first;
  for (const action of actions) {
    if (s.pending.kind === 'over') break;
    const r = applyAction(s, action);
    steps.push({ before: s, action, after: r.state, events: r.events });
    s = r.state;
  }
  if (s.pending.kind !== 'over' || !steps.length) return null;

  const team = new Set(s.players.map((p) => p.alliance)).size < s.players.length;
  const beacons = s.map.tiles.filter((t) => t.kind === 'goal').length > 1;
  const tower = beacons ? '봉화대' : '첫 등불 탑';
  const toTower = beacons ? '봉화대로' : '첫 등불 탑으로';
  const name = (pid: number) => s.players[pid].name;
  const side = (alliance: number) => (team ? SIDE_NAMES[alliance] : name(s.players.find((p) => p.alliance === alliance)!.id));
  const lead = (u: UnitState) => (u.members.find((m) => m.slot === 'attack') ?? u.members[0]).chessman;
  const short = (u: UnitState) => nick(lead(u));
  const full = (u: UnitState) => `${name(u.owner)}의 ${short(u)}`;
  const mainOf = (pid: number) => lead(unitsOf(first, pid)[0]);
  // 같은 말투가 이어지지 않게 돌려 쓰되, 같은 판이면 늘 같게
  let turnOfPhrase = config.seed % 7;
  const say = (...forms: string[]) => forms[turnOfPhrase++ % forms.length];

  /** 그 차례가 시작된 행동 번호 */
  const opens: number[] = [];
  steps.forEach((x, i) => opens.push(i > 0 && steps[i - 1].before.turn.number === x.before.turn.number ? opens[i - 1] : i));

  const beats: (TaleBeat & { order: number })[] = [];
  const add = (i: number, weight: number, text: string, cast: string[]) => beats.push({ text, at: opens[i], cast, weight, order: i });

  // ── 선두: 차례가 끝날 때마다 ──
  const leads: { i: number; side: number; player: number; left: number; gap: number; next: number }[] = [];
  steps.forEach((x, i) => {
    if (x.before.turn.number === x.after.turn.number && x.after.pending.kind !== 'over') return;
    const [a, b] = standing(x.after);
    if (b && a.left < b.left) leads.push({ i, side: a.side, player: a.player, left: a.left, gap: b.left - a.left, next: b.side });
  });
  const changes = leads.filter((l, k) => k > 0 && leads[k - 1].side !== l.side);
  const changeIn = (turn: number) => changes.find((l) => steps[l.i].before.turn.number === turn);
  /** 이미 다른 대목에 적은 자리바꿈 */
  const told = new Set<number>();

  // ── 싸움 ──
  const wins = new Map<string, number>();
  let duels = 0;
  for (const f of fightsIn(steps)) {
    const i = steps.indexOf(f.step);
    const { before, after } = f.step;
    const turn = before.turn.number;
    const a = unitById(after, f.attacker);
    const d = f.target.kind === 'unit' ? unitById(after, f.target.id) : null;
    const keeper = f.target.kind === 'keeper' ? steps[opens[i]].before.keepers.concat(before.keepers).find((k) => k.id === f.target.id) : null;
    if (d) duels += 1;
    if (f.result === 'void' || (!d && !keeper)) continue;
    const K = keeper ? keeperLabel(keeper).replace(/\s*\(.*\)$/, '').replace(/^그림자 군단 /, '') : '';
    const cast = [lead(a), ...(d ? [lead(d)] : [])];
    if (f.result === 'ruin') {
      add(i, 90, `${turn}턴, ${josa(full(a), '과', '와')} ${josa(d ? full(d) : K, '이', '가')} 함께 쓰러졌다. ${d ? '둘 다 출발점에서 다시 일어섰다.' : `${josa(short(a), '은', '는')} 출발점에서 다시 일어섰다.`}`, cast);
      continue;
    }
    const events = f.clip.flatMap((x) => x.events);
    const rolls = events.filter((e) => e.roll);
    const roll = rolls.at(-1)?.roll;
    if (!roll) continue;
    const [x, y] = [roll.attacker.total, roll.defender.total];
    const won = f.result === f.attacker;
    if (f.result !== 'keeper') wins.set(f.result, (wins.get(f.result) ?? 0) + 1);
    const n = Math.abs(x - y);
    const loser = won ? d : a;
    const home = loser?.trail.length === 1;
    let text: string;
    let weight = home ? 80 : 40 + n * 3;
    if (won && d) {
      const lost = unitDistance(after, d) - unitDistance(before, unitById(before, d.id));
      weight += home ? lost / 2 : 0;
      text = home
        ? say(
            `${turn}턴, ${josa(full(a), '이', '가')} ${josa(full(d), '을', '를')} 덮쳤다. ${x} 대 ${y}, ${josa(short(d), '은', '는')} 출발점까지 밀려났다.`,
            `${turn}턴, ${josa(full(a), '과', '와')} ${josa(full(d), '이', '가')} 맞붙었다. ${x} 대 ${y}. ${josa(short(d), '이', '가')} 걸어온 ${lost}칸이 한순간에 사라졌다.`,
          )
        : say(
            `${turn}턴, ${josa(full(a), '이', '가')} ${josa(full(d), '을', '를')} 따라잡았다. ${x} 대 ${ro(y)} 이겨 ${n}칸 뒤로 물렸다.`,
            `${turn}턴, ${josa(full(a), '이', '가')} ${full(d)}에게 싸움을 걸었다. ${x} 대 ${y}, ${josa(short(d), '은', '는')} ${n}칸을 물러났다.`,
          );
    } else if (won) {
      weight = 36 + Math.min(20, y);
      text = say(`${turn}턴, ${josa(full(a), '이', '가')} 길을 막은 ${josa(K, '을', '를')} ${x} 대 ${ro(y)} 쓰러뜨렸다.`, `${turn}턴, ${josa(K, '이', '가')} 길을 막아섰지만 ${josa(full(a), '이', '가')} ${x} 대 ${ro(y)} 뚫고 나갔다.`);
    } else {
      const back = home ? `${josa(short(a), '은', '는')} 출발점에서 다시 시작해야 했다.` : `${josa(short(a), '은', '는')} ${n}칸을 물러났다.`;
      weight += d ? 8 : 0;
      text = d
        ? say(`${turn}턴, ${josa(full(a), '이', '가')} ${full(d)}에게 덤볐지만 ${x} 대 ${ro(y)} 졌다. ${back}`, `${turn}턴, ${full(d)}에게 ${josa(full(a), '이', '가')} 덤벼들었다. ${y} 대 ${ro(x)} 막아 내자 ${back}`)
        : `${turn}턴, ${josa(K, '이', '가')} ${full(a)}의 앞을 막아섰다. ${y} 대 ${x}, ${back}`;
    }
    // 마지막으로 굴린 눈으로는 졌을 싸움을 카드가 뒤집었나
    const rolled = events.filter((e) => e.type === 'battle-roll' && e.roll).at(-1)?.roll;
    const card = f.clip.filter((c) => c.action.type === 'card' && c.action.item).at(-1);
    if (rolled && card && card.action.type === 'card' && rolled.attacker.total !== rolled.defender.total && rolled.attacker.total > rolled.defender.total !== won) {
      const it = itemName(card.action.item as ItemId);
      text += ` 마지막에 나온 「${it}」${josa(it, '이', '가').slice(it.length)} 승부를 뒤집었다.`;
      weight += 25;
    }
    const swap = changeIn(turn);
    if (swap && d) {
      text += ` 선두는 ${side(swap.side)}에게 넘어갔다.`;
      told.add(swap.i);
      weight += 20;
    }
    add(i, weight, text, won || !d ? cast : cast.reverse());
  }

  // ── 길에서 생긴 일 ──
  let dash: { i: number; n: number; u: UnitState } | null = null;
  steps.forEach((x, i) => {
    const turn = x.before.turn.number;
    for (const e of x.events) {
      const u = e.unit ? x.after.units.find((v) => v.id === e.unit) : undefined;
      if (!u) continue;
      if (e.type === 'tile' && e.text.startsWith('💥')) add(i, 84, `${turn}턴, ${josa(full(u), '이', '가')} 땅에 묻힌 화약을 밟았다. 연기가 걷혔을 때는 출발점이었다.`, [lead(u)]);
      else if (e.type === 'tile' && /^생사의 갈림길.*→ 출발점으로$/.test(e.text)) add(i, 72, `${turn}턴, ${josa(full(u), '은', '는')} 생사의 갈림길에서 길을 잃고 출발점으로 돌아갔다.`, [lead(u)]);
      else if (e.type === 'tile' && e.text.startsWith('감옥: ')) add(i, 30, `${turn}턴, ${josa(full(u), '이', '가')} 감옥에 갇혔다.`, [lead(u)]);
      const n = e.type === 'move' ? Number(/ (\d+)칸 이동/.exec(e.text)?.[1] ?? 0) : 0;
      if (n > (dash?.n ?? 8)) dash = { i, n, u };
    }
  });
  if (dash) {
    const { i, n, u } = dash as { i: number; n: number; u: UnitState };
    add(i, 28 + n, `${steps[i].before.turn.number}턴, ${josa(full(u), '이', '가')} 단숨에 ${n}칸을 내달렸다.`, [lead(u)]);
  }

  // ── 앞선 사람 ──
  const early = leads.find((l) => l.i >= steps.length / 3);
  const lastChange = changes.at(-1);
  if (early && early.i < steps.length * 0.6) {
    const t = steps[early.i].before.turn.number;
    add(early.i, 62, `${t}턴이 지났을 때 앞장선 것은 ${side(early.side)}. 남은 길은 ${early.left}칸, 뒤따르는 ${josa(side(early.next), '과는', '와는')} ${early.gap}칸 차이였다.`, [mainOf(early.player)]);
  }
  if (lastChange && !told.has(lastChange.i) && lastChange.i !== early?.i && steps[lastChange.i].after.pending.kind !== 'over') {
    const was = leads[leads.indexOf(lastChange) - 1].side;
    add(lastChange.i, 74, `${steps[lastChange.i].before.turn.number}턴, ${josa(side(lastChange.side), '이', '가')} ${josa(side(was), '을', '를')} 제치고 앞으로 나섰다. 남은 길은 ${lastChange.left}칸.`, [mainOf(lastChange.player)]);
  }

  // ── 가장 많이 이긴 말 ──
  const best = [...wins].sort((p, q) => q[1] - p[1])[0];
  if (best && best[1] >= 2) {
    const u = unitById(s, best[0]);
    beats.push({ text: `이 밤 싸움터에서 가장 빛난 것은 ${full(u)}. ${best[1]}번 싸워 이겼다.`, at: null, cast: [lead(u)], weight: 56, order: steps.length - 1.5 });
  }

  // ── 첫머리와 끝 ──
  const names = s.players.map((p) => p.name);
  const opening = team
    ? `${[...new Set(s.players.map((p) => p.alliance))]
        .sort()
        .map((x) => `${SIDE_NAMES[x]} ${s.players.filter((p) => p.alliance === x).map((p) => p.name).join('·')}`)
        .join(', ')}. ${COUNT[names.length]} 소환사가 두 편으로 갈라져 ${toTower} 향했다.`
    : `${COUNT[names.length]} 소환사가 등불을 들고 ${toTower} 길을 나섰다. ${s.players.map((p) => `${josa(p.name, '은', '는')} ${josa(nick(mainOf(p.id)), '을', '를')}`).join(', ')} 앞세웠다.`;
  beats.push({ text: opening, at: 0, cast: [], weight: ALWAYS, order: -1 });

  const end = steps.length - 1;
  const turns = steps[end].before.turn.number;
  const rank = standing(s);
  const over = steps[end].events.find((e) => e.type === 'over');
  const hero = over?.unit ? unitById(s, over.unit) : null;
  const chapter = isMyMap(s.map.id) ? undefined : CHAPTERS[s.map.id];
  const place = `${isMyMap(s.map.id) ? (WEEK_THEMES.some((t) => t.name === s.map.name) ? '그 주의 맵' : '내 맵') : chapter && chapter.no > 0 ? `${chapter.no}장` : '외전'} · ${s.map.name}`;
  const cast = s.players.map((p) => ({ player: p.id, name: p.name, alliance: p.alliance, chessman: mainOf(p.id) }));
  const finish = (title: string, line: string): Tale => ({ title, place, cast, beats: beats.sort((p, q) => p.order - q.order).map(({ text, at, cast: c, weight }) => ({ text, at, cast: c, weight })), end: line });
  if (!hero) {
    beats.push({ text: `${ROUND_LIMIT}바퀴가 지나도록 아무도 ${tower}에 닿지 못했다. 가장 가까웠던 ${side(rank[0].side)}에게도 ${rank[0].left}칸이 남아 있었다.`, at: opens[end], cast: [], weight: ALWAYS, order: end });
    return finish('꺼진 등불', '등불은 꺼진 채 밤이 깊어 갔다.');
  }
  const winSide = s.players[hero.owner].alliance;
  const rest = rank.filter((r) => r.side !== winSide);
  const left = rest[0]?.left ?? 0;
  const second = rest[0] ? side(rest[0].side) : '';
  beats.push({
    text: `${turns}턴, ${josa(full(hero), '이', '가')} ${tower}에 닿았다. ${left <= 3 ? `${josa(second, '은', '는')} 겨우 ${left}칸 앞에서 불이 켜지는 것을 보았다.` : `그때 ${josa(second, '은', '는')} 아직 ${left}칸을 남겨 두고 있었다.`}`,
    at: opens[end],
    cast: [lead(hero)],
    weight: ALWAYS,
    order: end,
  });
  const W = side(winSide);
  const sides = rank.length;
  // 셋째 바퀴 뒤로 한 번이라도 홀로 맨 뒤였나
  const behind = sides >= 3 && steps.some((x) => {
    if (x.before.turn.round === x.after.turn.round || x.before.turn.round < 3) return false;
    const order = standing(x.after);
    return order.at(-1)!.side === winSide && order.at(-1)!.left > order.at(-2)!.left;
  });
  const lateLeads = leads.filter((l) => steps[l.i].before.turn.round >= 2);
  if (behind) return finish('맨 뒤에서 온 등불', `한때 맨 뒤에 있던 ${W}의 이름이 연대기에 적혔다.`);
  if (left <= 2) return finish('한 걸음 차이', `겨우 ${left}칸이 이 밤의 주인을 갈랐다.`);
  if (lateLeads.length >= 4 && lateLeads.every((l) => l.side === winSide)) return finish('앞장선 발걸음', `둘째 바퀴부터 ${josa(W, '은', '는')} 한 번도 앞자리를 내주지 않았다.`);
  if (duels === 0) return finish('칼을 겨누지 않은 밤', '소환사끼리는 한 번도 싸우지 않은 밤이었다.');
  if (duels >= names.length * 2) return finish('칼 소리 그치지 않은 밤', `소환사끼리 ${duels}번을 싸운 끝에 ${W}의 등불이 켜졌다.`);
  return finish(`${W}의 등불`, `연대기에는 ${W}의 이름이 적혔다.`);
}

/** 자리에 맞게 덜 중요한 대목부터 하나 뺌. 더 뺄 것이 없으면 null */
export function trimTale(beats: readonly TaleBeat[]): TaleBeat[] | null {
  const low = Math.min(...beats.map((b) => b.weight));
  if (low >= ALWAYS) return null;
  const i = beats.findIndex((b) => b.weight === low);
  return beats.filter((_, k) => k !== i);
}

/** 글로 보낼 때 */
export function taleText(t: Tale, beats: readonly TaleBeat[]): string {
  return [`「${t.title}」 — 등불 전쟁 연대기 ${t.place}`, ...beats.map((b) => b.text), t.end].join('\n\n');
}
