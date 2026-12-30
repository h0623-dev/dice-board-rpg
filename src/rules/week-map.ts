import { GRAND_MARCH, MAPS } from './data/maps';
import { canPaint, cleanEdits, isMyMap, myMapId, myMapName, readMyMap } from './mymap';
import { Rng } from './rng';
import { weekKey } from './shop';
import type { TileId } from './map';
import type { TileKind } from './tiles';

/**
 * 이번 주의 맵 [제안 2026-12-30]: 매주 월요일에 주제가 있는 맵이 하나씩. 날짜로만 정해져 모두에게 같은 맵이고,
 * 번호는 내 맵과 같은 모양(my.…)이라 온라인 방·다시보기·이어 하기가 그대로 됨.
 */
export interface WeekTheme {
  /** 맵 이름이 됨 (12자까지) */
  name: string;
  line: string;
  /** 바꿀 수 있는 칸 가운데 이 종류로 채우는 몫. 나머지는 바탕 맵의 칸을 섞음 */
  mix: readonly (readonly [TileKind, number])[];
}

/** 주제. 순서나 몫을 바꾸면 지난 주의 맵이 달라져 그 판들이 내 맵 판으로 셈되므로 바꾸지 말 것 */
export const WEEK_THEMES: readonly WeekTheme[] = [
  { name: '보물 사냥길', line: '보물상자가 길마다 널려 있어요', mix: [['chest', 0.35], ['misfortune', 0.05]] },
  { name: '바람의 길', line: '질주 칸을 이어 밟으면 단숨에 가요', mix: [['dash3', 0.18], ['dash4', 0.12]] },
  { name: '결투장 거리', line: '만나면 싸움을 피할 수 없어요', mix: [['arena', 0.32], ['blessing', 0.06]] },
  { name: '감옥 고개', line: '조금만 삐끗해도 갇혀요. 질주로 빠져나가요', mix: [['jail', 0.18], ['dash4', 0.1]] },
  { name: '수수께끼 숲', line: '밟아 봐야 무슨 칸인지 알아요', mix: [['mystery', 0.36], ['luck', 0.06]] },
  { name: '축복의 들', line: '축복과 마력샘이 많아 힘껏 싸워요', mix: [['blessing', 0.18], ['mana-spring', 0.16], ['arena', 0.06]] },
  { name: '저주받은 밤길', line: '저주와 불운이 길을 덮었어요', mix: [['curse', 0.2], ['misfortune', 0.1], ['blessing', 0.06]] },
  { name: '네 문양의 시험', line: '속성에 맞는 체스맨을 데려가요', mix: [['attr-sword', 0.1], ['attr-cup', 0.1], ['attr-wand', 0.1], ['attr-disk', 0.1]] },
  { name: '마력의 샘터', line: '마력을 시험받고 샘에서 채워요', mix: [['mana-trial', 0.2], ['mana-spring', 0.16]] },
  { name: '변덕스러운 하늘', line: '행운과 불운이 번갈아 찾아와요', mix: [['whim', 0.2], ['luck', 0.1], ['misfortune', 0.1]] },
  { name: '운명의 갈림길', line: '생사의 갈림길에 모든 것을 걸어요', mix: [['crossroads', 0.1], ['chest', 0.14]] },
];

/** 바탕 맵. 행군로는 길어서 끝나지 않는 판이 나와 뺌 (봇끼리 10판 중 1~3판) */
const BASES = MAPS.filter((m) => m !== GRAND_MARCH);

const DAY = 86_400_000;
/** 처음 나온 주 (월요일) */
const FIRST = Date.UTC(2026, 11, 28);

/** 처음 나온 주부터 몇 번째 주인가 (그 전이면 음수) */
export function weekNo(week: string): number {
  const [y, m, d] = week.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - FIRST) / (7 * DAY));
}

export interface WeekMap {
  id: string;
  theme: WeekTheme;
}

const made = new Map<string, WeekMap>();
const mod = (n: number, m: number) => ((n % m) + m) % m;

/** 그 주(월요일 'YYYY-MM-DD')의 맵. 주제 11가지와 바탕 맵 6개가 함께 돌아 66주 동안 같은 짝이 없음 */
export function weekMap(week: string): WeekMap {
  const old = made.get(week);
  if (old) return old;
  const n = weekNo(week);
  const theme = WEEK_THEMES[mod(n, WEEK_THEMES.length)];
  const base = BASES[mod(n, BASES.length)];
  const rng = new Rng(7_919 * mod(n, 1_000_000) + 20_261_228);
  const shuffle = <T>(list: T[]): T[] => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = rng.int(0, i);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  const spots = base.tiles.filter(canPaint);
  const kinds = shuffle(spots.map((t) => t.kind));
  const edits: Record<TileId, TileKind> = Object.fromEntries(spots.map((t, i) => [t.id, kinds[i]]));
  const order = shuffle(spots.map((t) => t.id));
  for (const [kind, share] of theme.mix) for (const id of order.splice(0, Math.round(spots.length * share))) edits[id] = kind;
  const out = { id: myMapId(base, cleanEdits(base, edits), theme.name), theme };
  if (made.size > 40) made.clear();
  made.set(week, out);
  return out;
}

/** 그때(판이 끝난 시각)의 이번 주의 맵인가. 월요일을 넘겨 끝난 판과 시간대가 다른 친구를 생각해 하루씩 넉넉히 봄 */
export function isWeekMap(id: string, at: Date | string): boolean {
  if (!isMyMap(id)) return false;
  const t = new Date(at).getTime();
  return Number.isFinite(t) && [-DAY, 0, DAY].some((d) => weekMap(weekKey(new Date(t + d))).id === id);
}

/** 지난 몇 주 안의 이번 주의 맵이었나 (대기방에 남아 있던 지난 맵을 새 맵으로 바꿀 때) */
export function wasWeekMap(id: string, now: Date, weeks = 12): boolean {
  if (!isMyMap(id)) return false;
  for (let i = 1; i <= weeks; i++) if (weekMap(weekKey(new Date(now.getTime() - i * 7 * DAY))).id === id) return true;
  return false;
}

/** 새 맵이 나오기까지 남은 날 (일요일이면 1) */
export function weekDaysLeft(now: Date): number {
  return 7 - ((now.getDay() + 6) % 7);
}

/** 이번 주의 맵을 내 맵으로 베낄 때의 번호 (이름을 바꿔 다른 맵이 됨) */
export function weekMapCopy(id: string): string {
  const m = readMyMap(id);
  return m ? myMapId(m.base, m.edits, myMapName(`내 ${m.name}`)) : id;
}
