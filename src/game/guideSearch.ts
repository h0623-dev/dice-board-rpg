// 규칙 안내 찾기 [제안 2026-12-29]: 규칙 글·칸·카드·어빌리티를 한꺼번에 찾음. 화면 없이 목록만 만듦.
import { CHESSMEN, GAUGE_FULL, GUIDE_SECTIONS, ITEMS, TILE_HELP, TILE_KINDS, TILE_NAMES, gaugePerTile, type ChessmanDef } from '../rules';
import { assetId } from './assets';
import { abilityText } from './chessmanInfo';
import { hangulMatch, isInitials } from './hangul';

export type GuideKind = 'rule' | 'tile' | 'card' | 'ability';
export const GUIDE_KIND_NAMES: Record<GuideKind, string> = { rule: '규칙', tile: '칸', card: '카드', ability: '어빌리티' };

export interface GuideEntry {
  kind: GuideKind;
  name: string;
  help: string;
  /** 그림 (칸·카드) */
  image?: string;
  /** 이 어빌리티를 쓰는 체스맨 (명부 순서) */
  who?: ChessmanDef[];
}

export const TILE_ENTRIES: readonly GuideEntry[] = TILE_KINDS.map((k) => ({ kind: 'tile', name: TILE_NAMES[k], help: TILE_HELP[k], image: assetId.tile(k) }));

const WHEN = { turn: '', 'pre-battle': ' (전투 전)', 'post-battle': ' (전투 결과 후)' } as const;
export const CARD_ENTRIES: readonly GuideEntry[] = ITEMS.map((it) => ({ kind: 'card', name: it.name, help: it.summary + WHEN[it.timing], image: assetId.item(it.id) }));

/** 어빌리티 종류마다 한 줄: 이동·공격·방어·지력(높은 등급부터) → 전용 → 카드형 */
export const ABILITY_ENTRIES: readonly GuideEntry[] = (() => {
  const groups = new Map<string, ChessmanDef[]>();
  for (const c of CHESSMEN) {
    const key = `${c.ability.kind}:${abilityText(c).name}`;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const order = (c: ChessmanDef): string => {
    const a = c.ability;
    if (a.kind === 'general') return `0${['move', 'attack', 'defense', 'intellect'].indexOf(a.stat)}${a.grade}`;
    return a.kind === 'unique' ? '1' : '2';
  };
  return [...groups.values()]
    .sort((a, b) => order(a[0]).localeCompare(order(b[0])))
    .map((who) => {
      const { name, summary } = abilityText(who[0]);
      const per = gaugePerTile(who[0]);
      const card = who[0].ability.kind === 'card' ? '같은 이름의 카드와 효과가 같음. ' : '';
      return { kind: 'ability', name, help: `${summary}\n${card}1칸 전진마다 게이지 +${per}% (${Math.ceil(GAUGE_FULL / per)}칸이면 가득)`, who } satisfies GuideEntry;
    });
})();

/** 이 어빌리티를 쓰는 체스맨 한 줄: 셋까지 이름, 나머지는 수만 */
export function whoText(who: readonly ChessmanDef[]): string {
  const names = who.slice(0, 3).map((c) => c.name).join(', ');
  return `쓰는 체스맨: ${names}${who.length > 3 ? ` 외 ${who.length - 3}명` : ''}`;
}

/**
 * 찾기: 이름이 맞는 것(칸 → 카드 → 어빌리티 → 규칙 제목) 먼저, 그다음 설명 글이 맞는 것(규칙부터).
 * 규칙은 맞는 줄만 보여 줌. 첫소리만 친 말은 이름에서만 찾음. 체스맨 이름을 치면 그 어빌리티.
 */
export function searchGuide(query: string): GuideEntry[] {
  if (!query.trim()) return [];
  const things = [...TILE_ENTRIES, ...CARD_ENTRIES, ...ABILITY_ENTRIES];
  const named = things.filter((e) => hangulMatch(e.name, query));
  const titled = GUIDE_SECTIONS.filter((s) => hangulMatch(s.title, query));
  const out: GuideEntry[] = [...named, ...titled.map((s): GuideEntry => ({ kind: 'rule', name: s.title, help: s.lines.map((l) => l.trim()).join('\n') }))];
  const owned = things.flatMap((e) => {
    const who = named.includes(e) ? [] : (e.who?.filter((c) => hangulMatch(c.name, query)) ?? []);
    return who.length ? [{ ...e, who }] : [];
  });
  if (isInitials(query)) return [...out, ...owned];
  const lines = GUIDE_SECTIONS.filter((s) => !titled.includes(s)).flatMap((s): GuideEntry[] => {
    const hit = s.lines.filter((l) => hangulMatch(l, query));
    return hit.length ? [{ kind: 'rule', name: s.title, help: hit.map((l) => l.trim()).join('\n') }] : [];
  });
  // 어빌리티는 효과 줄(첫 줄)만: 게이지 줄은 모두에게 붙어 있어 「게이지」에 다 걸림
  const effect = (e: GuideEntry) => (e.kind === 'ability' ? e.help.split('\n')[0] : e.help);
  const ownedNames = new Set(owned.map((e) => e.name));
  return [...out, ...owned, ...lines, ...things.filter((e) => !named.includes(e) && !(e.kind === 'ability' && ownedNames.has(e.name)) && hangulMatch(effect(e), query))];
}
