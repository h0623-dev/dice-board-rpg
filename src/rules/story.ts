// 원정길 이야기 [제안 2026-12-31]: 무대에 누가 서는지, 이긴 구간의 동료가 합류하는 셈. 글은 data/story.ts
import type { ChronicleSave } from './chronicle';
import { chessman } from './data/chessmen';
import { JOURNEY } from './data/journey';
import { STORY, type StoryLine } from './data/story';
import { MAX_COPIES, basePrice } from './shop';

/** 새 별 하나마다 받는 등유 */
export const STAR_OIL = 30;

/** 한 줄마다 무대 모습: 왼쪽·오른쪽에 선 사람과 말하는 쪽 (이야기꾼이면 null) */
export interface Staging {
  left: string | null;
  right: string | null;
  active: 0 | 1 | null;
}

/** 새 사람은 빈 자리에, 자리가 없으면 더 오래 조용했던 사람과 바뀜. 화면 전체 그림이 나오면 무대를 비움 */
export function staging(lines: readonly StoryLine[]): Staging[] {
  const on: [string | null, string | null] = [null, null];
  let last: 0 | 1 = 1;
  return lines.map(([who, , art]) => {
    if (art) on[0] = on[1] = null;
    if (!who) return { left: on[0], right: on[1], active: null };
    let side = on.indexOf(who);
    if (side < 0) {
      side = on[0] === null ? 0 : on[1] === null ? 1 : 1 - last;
      on[side] = who;
    }
    last = side as 0 | 1;
    return { left: on[0], right: on[1], active: last };
  });
}

/** 이겼지만 아직 뒷이야기를 보지 않은 구간들 (앞 구간부터) */
export function untold(save: ChronicleSave): string[] {
  return JOURNEY.filter((x) => (save.journey?.[x.id]?.stars ?? 0) & 1 && !save.journey?.[x.id]?.told).map((x) => x.id);
}

export interface Joined {
  stage: string;
  chessman: string;
  /** 이미 3장이라 카드 대신 받은 등유 (카드를 받았으면 0) */
  oil: number;
}

/** 뒷이야기를 본 것으로 적고 동료 카드를 받음. 한 구간에 한 번만 */
export function tellStages(save: ChronicleSave, ids: readonly string[]): { save: ChronicleSave; joined: Joined[] } {
  let out = save;
  const joined: Joined[] = [];
  for (const stage of ids) {
    const rec = out.journey?.[stage];
    const id = STORY[stage]?.join;
    if (!rec || !(rec.stars & 1) || rec.told || !id) continue;
    const have = out.cards[id] ?? 0;
    const oil = have >= MAX_COPIES ? basePrice(chessman(id)) : 0;
    out = {
      ...out,
      oil: out.oil + oil,
      cards: oil ? out.cards : { ...out.cards, [id]: have + 1 },
      journey: { ...out.journey, [stage]: { ...rec, told: true } },
    };
    joined.push({ stage, chessman: id, oil });
  }
  return { save: out, joined };
}
