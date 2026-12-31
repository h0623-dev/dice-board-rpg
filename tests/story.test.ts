import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { CHESSMEN, JOURNEY, MAX_COPIES, STAR_OIL, STINGER, STORY, STORY_MAX, addJourney, basePrice, chessman, emptySave, parseSave, staging, starterCards, tellStages, untold } from '../src/rules';
import { EYE_IDS, eyeSpot } from '../src/game/faces';
import { TRAIL_SPOTS, trailLayout, trailSpot } from '../src/game/layout';

const ids = new Set(CHESSMEN.map((c) => c.id));

describe('원정길 이야기', () => {
  it('구간마다 앞뒤 이야기가 있고, 말하는 사람은 모두 있는 체스맨', () => {
    expect(Object.keys(STORY)).toEqual(JOURNEY.map((x) => x.id));
    for (const s of Object.values(STORY)) {
      expect(s.before.length).toBeGreaterThanOrEqual(4);
      expect(s.after.length).toBeGreaterThanOrEqual(4);
      expect(ids.has(s.boss)).toBe(true);
      for (const [who] of [...s.before, ...s.after]) if (who) expect(ids.has(who), who).toBe(true);
    }
  });

  it('말은 한 번에 읽을 길이이고 영어가 없음', () => {
    for (const [, say] of [...Object.values(STORY).flatMap((s) => [...s.before, ...s.after]), ...STINGER]) {
      expect(say.length, say).toBeLessThanOrEqual(STORY_MAX);
      expect(say.replace('{name}', '')).not.toMatch(/[A-Za-z]/);
    }
  });

  it('구간의 상대 얼굴은 그 구간에 나오는 상대, 동료는 서로 다르고 처음 가진 카드가 아님', () => {
    for (const x of JOURNEY) if (x.id !== 'three-fires') expect(x.foes.flatMap((f) => f.teams.join(' ').split(' ')), x.id).toContain(STORY[x.id].boss);
    const joins = Object.values(STORY).map((s) => s.join);
    expect(new Set(joins).size).toBe(joins.length);
    for (const id of joins) {
      expect(starterCards()[id], id).toBeUndefined();
      expect(chessman(id).tier).not.toBe('monster');
    }
  });

  it('동료가 되는 사람은 그 구간의 이긴 뒤 이야기에 나옴', () => {
    for (const [stage, s] of Object.entries(STORY)) expect([...s.before, ...s.after].some(([who]) => who === s.join), stage).toBe(true);
  });

  it('무대: 새 사람은 빈 자리에, 자리가 없으면 오래 조용한 사람과 바뀜', () => {
    const st = staging([[null, '밤'], ['nia', 'ㄱ'], ['kay', 'ㄴ'], ['kay', 'ㄷ'], ['bram', 'ㄹ'], [null, '낮'], ['kay', 'ㅁ'], [null, '불', 'ending-1'], ['pia', 'ㅂ']]);
    expect(st[0]).toEqual({ left: null, right: null, active: null });
    expect(st[1]).toEqual({ left: 'nia', right: null, active: 0 });
    expect(st[2]).toEqual({ left: 'nia', right: 'kay', active: 1 });
    expect(st[4]).toEqual({ left: 'bram', right: 'kay', active: 0 });
    expect(st[5]).toEqual({ left: 'bram', right: 'kay', active: null });
    expect(st[6].active).toBe(1);
    expect(st[7]).toEqual({ left: null, right: null, active: null });
    expect(st[8].left).toBe('pia');
  });
});

describe('동료 합류', () => {
  const won = (stars: number, id = 'border-post') => ({ ...emptySave(), journey: addJourney(undefined, id, stars, 9) });

  it('이긴 구간의 동료 카드를 한 번만 받음', () => {
    const save = won(1);
    expect(untold(save)).toEqual(['border-post']);
    const a = tellStages(save, untold(save));
    expect(a.joined).toEqual([{ stage: 'border-post', chessman: 'gren', oil: 0 }]);
    expect(a.save.cards.gren).toBe((save.cards.gren ?? 0) + 1);
    expect(untold(a.save)).toEqual([]);
    expect(tellStages(a.save, ['border-post']).joined).toEqual([]);
    // 다시 해도, 저장했다 읽어도 그대로
    const again = { ...a.save, journey: addJourney(a.save.journey, 'border-post', 7, 5) };
    expect(untold(parseSave(JSON.stringify(again)))).toEqual([]);
  });

  it('진 구간은 합류하지 않음', () => {
    expect(untold(won(0))).toEqual([]);
    expect(tellStages(won(0), ['border-post']).joined).toEqual([]);
  });

  it('이미 3장이면 카드 대신 등유', () => {
    const save = { ...won(1), cards: { gren: MAX_COPIES } };
    const { save: out, joined } = tellStages(save, ['border-post']);
    expect(out.cards.gren).toBe(MAX_COPIES);
    expect(joined[0].oil).toBe(basePrice(chessman('gren')));
    expect(out.oil).toBe(save.oil + joined[0].oil);
  });

  it('별 등유는 모두 모아도 영웅 카드 세 장 값을 넘지 않음', () => {
    const hero = Math.min(...CHESSMEN.filter((c) => c.tier === 'hero').map(basePrice));
    expect(STAR_OIL * JOURNEY.length * 3).toBeLessThan(hero * 3);
  });
});

describe('얼굴 자리와 지도 자리', () => {
  it('모든 체스맨 카드의 눈 자리를 앎', () => {
    expect([...EYE_IDS].sort()).toEqual([...ids].sort());
    for (const id of ids) for (const v of eyeSpot(id)) expect(v).toBeGreaterThan(0.1);
    for (const id of ids) if (!existsSync(resolve(__dirname, `../assets/images/chessmen/cards/${id}.webp`))) throw new Error(id);
  });

  it('구간 표지는 화면 안에 있고 서로 겹치지 않음', () => {
    expect(TRAIL_SPOTS.length).toBe(JOURNEY.length);
    for (const H of [1280, 1400, 1600]) {
      const t = trailLayout(H);
      expect(t.mapH).toBeGreaterThan(t.view);
      expect(t.mapW).toBeGreaterThanOrEqual(720);
      const at = JOURNEY.map((_, i) => trailSpot(i, t));
      at.forEach((p, i) => {
        expect(p.x).toBeGreaterThan(90);
        expect(p.x).toBeLessThan(630);
        expect(p.y).toBeGreaterThan(100);
        expect(p.y).toBeLessThan(t.mapH - 80);
        at.slice(i + 1).forEach((q) => expect(Math.abs(p.x - q.x) > 130 || Math.abs(p.y - q.y) > 138, `${H} ${i}`).toBe(true));
      });
    }
  });
});
