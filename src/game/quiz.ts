// 규칙 퀴즈 [제안 2026-12-29]: 문제 열 개를 뽑음. 답은 되도록 게임이 쓰는 수치·설명에서 가져옴 (tests/quiz.test.ts가 규칙 엔진과 맞춰 봄). 화면은 QuizScene
import {
  ATTRIBUTE_NAMES,
  GAUGE_FULL,
  ITEMS,
  JAIL_TURNS,
  MAX_HAND,
  MAX_TEAM_SIZE,
  OPPOSITE,
  ROUND_LIMIT,
  Rng,
  START_RETURN_DIFF,
  TILE_HELP,
  TILE_NAMES,
  attackAttributeBonus,
  defenseAttributeBonus,
  intellectAttributeBonus,
  moveAttributeBonus,
  plainWinChance,
  type Attribute,
  type ItemId,
  type TileKind,
} from '../rules';
import { assetId } from './assets';

export interface QuizItem {
  id: string;
  ask: string;
  /** 칸·카드 그림 */
  image?: string;
  options: string[];
  /** 맞는 답이 options의 몇 번째인지 */
  right: number;
  why: string;
  /** 규칙 안내에서 찾을 말 */
  find?: string;
}

interface Draft {
  id: string;
  ask: string;
  image?: string;
  right: string;
  wrong: readonly string[];
  why: string;
  find?: string;
}

export const QUIZ_SIZE = 10;

/** 글로 적어 둔 규칙 문제. 수치는 규칙 상수에서 */
export const RULE_QUIZ: readonly Draft[] = [
  { id: 'goal', ask: '누군가 「첫 등불 탑」에 도착하면 판은 어떻게 돼요?', right: '바로 끝나고, 나머지는 남은 거리로 순위를 정해요', wrong: ['모두 도착할 때까지 계속해요', '그 바퀴가 다 돌면 끝나요', '두 번째 사람이 도착하면 끝나요'], why: '가장 먼저 도착한 사람이 이기고 판이 바로 끝나요. 남은 사람은 도착까지 남은 칸이 적은 순서로 순위가 정해져요.', find: '남은 거리' },
  { id: 'team-goal', ask: '팀전에서는 어떻게 하면 이겨요?', right: '같은 편 누구든 먼저 도착하면 돼요', wrong: ['같은 편이 모두 도착해야 해요', '전투를 더 많이 이겨야 해요', '맨 앞 사람만 도착할 수 있어요'], why: '같은 편 가운데 한 사람만 도착해도 그 편이 이겨요. 같은 편끼리는 싸우지도 않아요.', find: '같은 편' },
  { id: 'item-turn', ask: '굴리기 전에 쓸 수 있는 아이템 카드는 한 차례에 몇 장이에요?', right: '1장', wrong: ['2장', '3장', '손에 있는 만큼'], why: '내 차례마다 한 장이에요. 전투 중에 내는 카드는 따로 셈해요.', find: '1장 낼' },
  { id: 'hand', ask: '손에 들고 있을 수 있는 아이템 카드는 모두 몇 장까지예요?', right: `${MAX_HAND}장`, wrong: [`${MAX_HAND - 2}장`, `${MAX_HAND - 1}장`, `${MAX_HAND + 2}장`], why: `${MAX_HAND}장까지예요. 다 차 있으면 보물상자를 밟아도 카드를 받지 못하니 아끼지 말고 쓰세요.`, find: '보물상자' },
  { id: 'move-two', ask: '이동이 2인 체스맨이 혼자 움직일 때 굴리는 주사위는?', right: '4면체 2개', wrong: ['6면체 2개', '6면체 1개', '4면체 1개'], why: '이동 1은 6면체 1개(1~6칸), 이동 2는 4면체 2개(2~8칸)를 굴려요.', find: '4면체' },
  { id: 'move-mix', ask: '이동 1과 이동 2인 체스맨이 한 팀이면 이동 주사위는?', right: '팀 전체가 이동 1로 굴려요', wrong: ['팀 전체가 이동 2로 굴려요', '둘의 주사위를 모두 굴려요', '공격 자리의 이동을 따라요'], why: '한 명이라도 이동 1이면 팀 전체가 6면체 1개를 굴려요. 빨리 가려면 이동 2끼리 묶으세요.', find: '이동 1' },
  { id: 'fly-back', ask: '전투에서 몇 이상 차이로 지면 출발점으로 돌아가요?', right: `${START_RETURN_DIFF} 이상`, wrong: [`${START_RETURN_DIFF - 3} 이상`, `${START_RETURN_DIFF + 3} 이상`, `${START_RETURN_DIFF + 5} 이상`], why: `진 쪽은 차이만큼 뒤로 물러나고, ${START_RETURN_DIFF} 이상 차이로 지면 출발점까지 돌아가요.`, find: '이상 차이로' },
  { id: 'retreat', ask: '전투에서 4 차이로 졌어요. 내 말은 어떻게 돼요?', right: '4칸 뒤로 물러나요', wrong: ['출발점으로 돌아가요', '그 자리에 그대로 있어요', '다음 차례를 쉬어요'], why: `진 쪽은 차이만큼 뒤로 물러나요. ${START_RETURN_DIFF} 이상이면 출발점까지 돌아가요.`, find: '물러나고' },
  { id: 'tie', ask: '전투에서 두 쪽의 최종값이 똑같으면?', right: '다시 굴려요', wrong: ['방어한 쪽이 이겨요', '공격한 쪽이 이겨요', '싸움 없이 지나가요'], why: '같으면 승부가 날 때까지 다시 굴려요.', find: '다시 굴림' },
  { id: 'attack-dice', ask: '내가 옮겨 간 칸에서 싸울 때, 내 주사위 수는 무엇으로 정해져요?', right: '공격 자리 체스맨의 공격 수', wrong: ['방어 자리 체스맨의 방어 수', '지원 자리 체스맨의 지력', '팀에 있는 사람 수'], why: '이동해 온 팀이 공격, 원래 있던 팀이 방어예요. 공격할 때는 공격 자리의 공격 수만큼 6면체를 굴려요.', find: '공격 자리' },
  { id: 'defense-dice', ask: '셋이 모인 내 팀이 공격받았어요. 내 주사위 수는?', right: '방어 자리 체스맨의 방어 수', wrong: ['공격 자리 체스맨의 공격 수', '지원 자리 체스맨의 지력', '언제나 3개'], why: '원래 그 칸에 있던 팀은 방어예요. 방어 자리의 방어 수만큼 6면체를 굴려요.', find: '방어 자리' },
  { id: 'support', ask: '세 명이 모인 팀에서 지원 자리 체스맨은 전투에 무엇을 보태요?', right: '지력만큼 최종값', wrong: ['공격 주사위 1개', '방어 주사위 1개', '한 번 더 굴릴 기회'], why: '지원 자리는 전투 최종값에 지력을 더해요. 세 명이 모여야 생기는 자리예요.', find: '지원 자리' },
  { id: 'team-size', ask: '한 팀에 모일 수 있는 체스맨은 몇 명까지예요?', right: `${MAX_TEAM_SIZE}명`, wrong: [`${MAX_TEAM_SIZE - 1}명`, `${MAX_TEAM_SIZE + 1}명`, `${MAX_TEAM_SIZE + 2}명`], why: `같은 칸에 있는 내 팀끼리 합칠 수 있고, 많아야 ${MAX_TEAM_SIZE}명이에요.`, find: '합칠 수' },
  { id: 'post-card', ask: '주사위 결과를 본 뒤 내는 카드는 누가 먼저 내요?', right: '지고 있는 쪽', wrong: ['이기고 있는 쪽', '언제나 공격한 쪽', '언제나 방어한 쪽'], why: '지고 있는 쪽이 먼저 한 장 내고, 그다음 상대가 내요.', find: '지고 있는 쪽부터' },
  { id: 'arena', ask: '결투장 칸에서 다른 팀과 만나면?', right: '무조건 싸워요', wrong: ['싸울지 고를 수 있어요', '싸우지 않고 지나가요', '주사위가 높은 쪽이 골라요'], why: '보통 칸에서는 싸울지 고르지만, 결투장과 수문장이 있는 칸에서는 꼭 싸워요.', find: '결투장' },
  { id: 'jail-turns', ask: '감옥에 갇혀 주사위 운도 따르지 않으면, 몇 턴 동안 움직이지 못해요?', right: `${JAIL_TURNS}턴`, wrong: [`${JAIL_TURNS - 2}턴`, `${JAIL_TURNS + 1}턴`, `${JAIL_TURNS + 2}턴`], why: `${JAIL_TURNS}턴 동안 갇혀요. 차례마다 굴리는 판정 주사위 2개가 같은 눈이면 바로 나와서 움직여요.`, find: '감옥' },
  { id: 'jail-out', ask: '감옥에서 바로 나오려면 판정 주사위 2개가 어떻게 나와야 해요?', right: '두 눈이 같아야 해요', wrong: ['합이 7이어야 해요', '둘 다 짝수여야 해요', '하나라도 6이어야 해요'], why: '두 눈이 같으면 나와서 그 차례에 바로 움직여요.', find: '감옥' },
  { id: 'gauge', ask: '어빌리티 게이지는 무엇을 하면 차요?', right: '앞으로 나아가기', wrong: ['전투에서 이기기', '한 자리에서 쉬기', '뒤로 물러나기'], why: `앞으로 간 칸 수만큼 차고, ${GAUGE_FULL}%가 되면 어빌리티를 쓸 수 있어요. 마력샘 같은 칸과 카드로도 채울 수 있어요.`, find: '전진한 칸' },
  { id: 'gauge-grade', ask: '어빌리티 게이지가 더 빨리 차는 쪽은?', right: '등급이 낮은 어빌리티', wrong: ['등급이 높은 어빌리티', '영웅의 전용 어빌리티', '모두 똑같아요'], why: '등급이 낮을수록 한 칸마다 많이 차요. 센 어빌리티일수록 오래 걸려요.', find: '등급이 낮을수록' },
  { id: 'round-limit', ask: '아무도 도착하지 못하면 몇 바퀴에서 판이 끝나요?', right: `${ROUND_LIMIT}바퀴`, wrong: [`${ROUND_LIMIT - 30}바퀴`, `${ROUND_LIMIT - 20}바퀴`, `${ROUND_LIMIT * 2}바퀴`], why: `${ROUND_LIMIT}바퀴를 넘기면 아무도 이기지 못하고 끝나요. 등유도 받지 못해요.` },
];

type Element = Exclude<Attribute, 'none'>;
const ELEMENTS: readonly Element[] = ['sword', 'cup', 'wand', 'disk'];
const BOOSTS = { 공격: attackAttributeBonus, 지력: intellectAttributeBonus, 방어: defenseAttributeBonus, 이동: moveAttributeBonus };

/** 맵 속성과 같은 체스맨이 좋아지는 능력치 */
function boost(a: Element): string {
  const [name, fn] = Object.entries(BOOSTS).find(([, f]) => f(a, a) > 0)!;
  return `${name} +${fn(a, a)}`;
}

function attributeDraft(rng: Rng): Draft {
  const a = rng.pick(ELEMENTS);
  const n = ATTRIBUTE_NAMES[a];
  const foe = ATTRIBUTE_NAMES[OPPOSITE[a]];
  const why = `「${n}」 맵에서는 ${n} 체스맨이 ${boost(a)}, 맞서는 ${foe} 체스맨은 그만큼 약해져요. 속성 칸을 밟으면 맵 전체가 바뀌어요.`;
  return rng.next() < 0.5
    ? { id: 'attribute', ask: `맵 속성이 「${n}」이면 ${n} 체스맨은 무엇이 좋아져요?`, right: boost(a), wrong: ELEMENTS.filter((x) => x !== a).map(boost), why, find: '속성' }
    : { id: 'attribute', ask: `맵 속성이 「${n}」일 때 약해지는 체스맨은?`, right: `${foe} 체스맨`, wrong: ELEMENTS.filter((x) => x !== OPPOSITE[a]).map((x) => `${ATTRIBUTE_NAMES[x]} 체스맨`), why, find: '속성' };
}

/** 이름만 보고 답이 드러나지 않는 칸과 카드 */
export const QUIZ_TILES: readonly TileKind[] = ['jail', 'mystery', 'whim', 'chest', 'arena', 'mana-spring', 'curse', 'blessing', 'luck', 'misfortune', 'crossroads'];
export const QUIZ_CARDS: readonly ItemId[] = ['feather-leap', 'step-tune', 'gale-boots', 'deny', 'swap', 'mutual-ruin', 'mirror-spear', 'sage-ring', 'collapse', 'truce-flag', 'curse-seal', 'trap-bomb'];

/** 섞어서 앞에서 n개 */
function draw<T>(rng: Rng, list: readonly T[], n = list.length): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

function tileDraft(rng: Rng, k: TileKind): Draft {
  const wrong = draw(rng, QUIZ_TILES.filter((x) => x !== k), 3).map((x) => TILE_HELP[x]);
  return { id: `tile-${k}`, ask: `「${TILE_NAMES[k]}」 칸에 멈추면 어떻게 돼요?`, image: assetId.tile(k), right: TILE_HELP[k], wrong, why: `「${TILE_NAMES[k]}」: ${TILE_HELP[k]}`, find: TILE_NAMES[k] };
}

function cardDraft(rng: Rng, id: ItemId): Draft {
  const def = (x: ItemId) => ITEMS.find((i) => i.id === x)!;
  const card = def(id);
  const others = draw(rng, QUIZ_CARDS.filter((x) => x !== id), 3).map(def);
  const base = { id: `card-${id}`, why: `「${card.name}」: ${card.summary}`, find: card.name };
  return rng.next() < 0.5
    ? { ...base, ask: `「${card.name}」 카드의 효과는?`, image: assetId.item(id), right: card.summary, wrong: others.map((x) => x.summary) }
    : { ...base, ask: `이 효과를 가진 카드는?\n「${card.summary}」`, right: card.name, wrong: others.map((x) => x.name) };
}

/** 주사위 수끼리 이길 확률 */
function chanceDraft(rng: Rng): Draft {
  const a = rng.int(1, 4);
  const d = rng.int(Math.max(1, a - 2), Math.min(4, a + 2));
  const p = Math.round(plainWinChance(a, 0, d, 0) * 100);
  const near = [p - 18, p + 18, p - 34, p + 34, p - 50, p + 50].filter((v) => v >= 2 && v <= 98);
  return { id: 'chance', ask: `6면체 ${a}개로 공격하고 ${d}개로 방어해요. 공격한 쪽이 이길 확률에 가장 가까운 것은?`, right: `${p}%`, wrong: near.slice(0, 3).map((v) => `${v}%`), why: `지력과 속성이 없을 때 ${p}%예요. 규칙 안내의 「전투 계산」에서 주사위 수를 바꿔 가며 볼 수 있어요.`, find: '주사위 합' };
}

/** 최종값 셈: 지력을 더하고, 차이만큼 물러나거나 출발점으로 */
function resultDraft(rng: Rng): Draft {
  const intellect = rng.int(1, 3);
  const diff = rng.int(intellect + 1, START_RETURN_DIFF + 3);
  const foe = rng.int(6, 11);
  const sum = foe + diff - intellect;
  const back = (n: number) => `방어한 쪽이 ${n}칸 물러나요`;
  const home = '방어한 쪽이 출발점으로 돌아가요';
  const far = diff >= START_RETURN_DIFF;
  return {
    id: 'result',
    ask: `싸움이 끝나면 어떻게 돼요?\n공격: 주사위 합 ${sum} + 지력 ${intellect}\n방어: 주사위 합 ${foe}`,
    right: far ? home : back(diff),
    wrong: [far ? back(diff) : home, back(diff - intellect), `공격한 쪽이 ${diff}칸 물러나요`],
    why: `공격 ${sum + intellect}, 방어 ${foe} · ${diff} 차이예요. 진 쪽은 차이만큼 물러나고, ${START_RETURN_DIFF} 이상이면 출발점으로 돌아가요.`,
    find: '물러나고',
  };
}

/** 한 번에 풀 문제들: 규칙 다섯(속성 하나는 늘) · 칸 둘 · 카드 둘 · 계산 하나. 같은 seed면 같은 문제 */
export function makeQuiz(seed: number): QuizItem[] {
  const rng = new Rng(seed);
  const drafts = [
    ...draw(rng, RULE_QUIZ, 4),
    attributeDraft(rng),
    ...draw(rng, QUIZ_TILES, 2).map((k) => tileDraft(rng, k)),
    ...draw(rng, QUIZ_CARDS, 2).map((id) => cardDraft(rng, id)),
  ];
  // 셈하는 문제는 맨 뒤에
  return [...draw(rng, drafts), rng.next() < 0.5 ? chanceDraft(rng) : resultDraft(rng)].map(({ right, wrong, ...d }) => {
    const options = draw(rng, [right, ...wrong]);
    return { ...d, options, right: options.indexOf(right) };
  });
}

/** 맞힌 수에 따른 한마디 */
export function quizGrade(right: number): string {
  if (right >= QUIZ_SIZE) return '기사단장도 놀랄 실력이에요';
  if (right >= 8) return '든든한 참모감이에요';
  if (right >= 5) return '제법 아는 기사예요';
  return '이제 막 길을 떠난 수습 기사예요';
}

const KEY = 'dbr-quiz';

/** 이 기기에서 가장 많이 맞힌 수. 푼 적이 없으면 null */
export function loadQuizBest(): number | null {
  try {
    const v = localStorage.getItem(KEY);
    const n = Number(v);
    return v !== null && Number.isInteger(n) && n >= 0 && n <= QUIZ_SIZE ? n : null;
  } catch {
    return null;
  }
}

export function storeQuizBest(right: number): void {
  try {
    localStorage.setItem(KEY, String(Math.max(right, loadQuizBest() ?? 0)));
  } catch {
    // 막힌 브라우저: 저장하지 못함
  }
}
