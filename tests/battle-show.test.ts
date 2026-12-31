import { describe, expect, it } from 'vitest';
import { clutchOf, clutchText } from '../src/game/clutch';
import { cubeFaces, spin, unitVec } from '../src/game/cube';
import { LOBBY_GAP, PER_ROW, RESULT_MAIN_H, RESULT_MINOR_H, RULE_H, STAGE_MAX, STAGE_MIN, TOP_H, dieSize, lobbySpots, resultSpots, stageSpots, titleSpots } from '../src/game/layout';
import type { BattleRoll } from '../src/rules';

const side = (dice: number[], total: number, extra: object = {}) => ({ dice, total, fixed: null, removed: [], ...extra });
const roll = (a: ReturnType<typeof side>, d: ReturnType<typeof side>) => ({ attacker: a, defender: d }) as unknown as BattleRoll;

describe('구르는 주사위', () => {
  it('어느 눈이든 정면이 그 눈이고 마주 보는 면의 합은 7, 여섯 눈이 하나씩', () => {
    for (let v = 1; v <= 6; v++) {
      const f = cubeFaces(v);
      expect(f[0]).toMatchObject({ v, n: [0, 0, 1] });
      expect(f.map((x) => x.v).sort()).toEqual([1, 2, 3, 4, 5, 6]);
      for (const x of f) expect(f.find((y) => y.n.every((c, i) => c === 0 - x.n[i]))!.v).toBe(7 - x.v);
    }
  });

  it('돌려도 길이가 그대로이고, 한 바퀴면 제자리', () => {
    const axis = unitVec([1, 2, 0.5]);
    const v = spin([0, 0, 1], axis, 1.3);
    expect(Math.hypot(...v)).toBeCloseTo(1);
    spin([0.2, 0.4, 1], axis, Math.PI * 2).forEach((c, i) => expect(c).toBeCloseTo([0.2, 0.4, 1][i]));
  });
});

describe('승부를 가르는 마지막 주사위', () => {
  it('보여 준 조건이 실제 승패와 언제나 맞음', () => {
    for (let a = 3; a <= 30; a++)
      for (let before = 2; before <= 25; before++) {
        const seen = [1, 2, 3, 4, 5, 6].map((last) => clutchOf(roll(side([1], a), side([before, last], before + last))));
        // 마지막 눈이 무엇이든 같은 조건을 보여 줌 (미리 결과가 새지 않음)
        for (const c of seen) expect(c).toEqual(seen[0]);
        const wins = [1, 2, 3, 4, 5, 6].filter((last) => before + last > a);
        const ties = [1, 2, 3, 4, 5, 6].filter((last) => before + last === a);
        const c = seen[0];
        if (!c) expect(ties.length === 0 && (wins.length === 0 || wins.length === 6)).toBe(true);
        else {
          expect([1, 2, 3, 4, 5, 6].filter((last) => last >= c.need)).toEqual(wins);
          expect(c.tie === null ? [] : [c.tie]).toEqual(ties);
        }
      }
  });

  it('고정된 값이나 빠진 주사위가 있으면 평소처럼 굴림', () => {
    expect(clutchOf(roll(side([3, 3], 9, { fixed: 9 }), side([4, 4], 8)))).toBeNull();
    expect(clutchOf(roll(side([3, 3], 6), side([4, 4], 8, { removed: [0] })))).toBeNull();
  });

  it('한 줄 글', () => {
    expect(clutchText({ need: 4, tie: 3 }, '그라움')).toBe('그라움, 4 이상이면 이긴다!');
    expect(clutchText({ need: 6, tie: 5 }, '그라움')).toBe('그라움, 6이 나오면 이긴다!');
    expect(clutchText({ need: 7, tie: 6 }, '그라움')).toBe('그라움, 6이 나와야 다시 굴린다!');
  });
});

describe('전투 무대 자리 (docs/direction.md 합격 기준)', () => {
  it('어느 휴대폰에서든 대표 인물은 화면 높이의 25% 이상, 주사위는 62 이상', () => {
    for (let H = 1280; H <= 1600; H += 40) {
      const room = H - TOP_H;
      const at = stageSpots(room);
      const scale = Math.min(1, room / at.h);
      expect((at.heroH * scale) / H).toBeGreaterThanOrEqual(0.25);
      for (let n = 1; n <= 9; n++) expect(dieSize(n) * scale).toBeGreaterThanOrEqual(62);
    }
  });

  it('위에서부터 겹치지 않는 차례이고 무대 안에 들어감', () => {
    for (let room = STAGE_MIN - 200; room <= STAGE_MAX + 200; room += 40) {
      const at = stageSpots(room);
      expect(at.h).toBeGreaterThanOrEqual(STAGE_MIN);
      expect(at.h).toBeLessThanOrEqual(STAGE_MAX);
      const rows = [at.titleY, at.scoreY, at.cueY, at.chestY, at.floorY, at.diceY, at.sayY, at.rollY];
      expect([...rows].sort((a, b) => a - b)).toEqual(rows);
      // 알림 글이 점수판(반 높이 86)에도, 북(반지름 60)에도 닿지 않음
      expect(at.cueY - at.scoreY).toBeGreaterThan(86 + 26);
      expect(at.rollY - 60 - at.cueY).toBeGreaterThan(400);
      expect(at.titleY - 40).toBeGreaterThanOrEqual(-at.h / 2);
      expect(at.rollY + 80).toBeLessThanOrEqual(at.h / 2);
      // 주사위가 많아도 양쪽이 서로 넘어가지 않음 (한 줄 3개, 한쪽 너비 360)
      expect(PER_ROW * (dieSize(3) + 12)).toBeLessThan(360);
    }
  });
});

describe('처음 화면 자리', () => {
  it('단추는 모두 화면 아래 절반에 있고 위에서부터 겹치지 않음', () => {
    for (let H = 1280; H <= 1600; H += 40) {
      const at = titleSpots(H);
      const rows = [at.strip, at.go, at.pair, at.tip, at.nav];
      expect([...rows].sort((a, b) => a - b)).toEqual(rows);
      expect(at.strip + 62).toBeLessThanOrEqual(at.go);
      expect(at.strip).toBeGreaterThan(H / 2);
    }
  });
});

describe('결과 화면 자리', () => {
  it('두 명이든 여섯 명 연전이든 위에서부터 겹치지 않고, 시상대에 인물이 설 높이가 남음', () => {
    for (let H = 1280; H <= 1600; H += 40)
      for (const n of [2, 3, 4, 5, 6])
        for (const series of [false, true]) {
          const at = resultSpots(H, n, series);
          const rows = [at.head, at.sub, at.stage, at.floor, at.bye, at.rows, at.rows + n * at.rowH, ...(series ? [at.series] : []), at.note, at.note2, at.main, at.minor];
          expect([...rows].sort((a, b) => a - b)).toEqual(rows);
          expect(at.main + RESULT_MAIN_H).toBeLessThan(at.minor);
          expect(at.minor + RESULT_MINOR_H).toBeLessThan(H);
          expect(at.floor - at.stage).toBeGreaterThan(300);
          // 네 명까지는 어느 휴대폰에서든 1위의 머리가 알림 줄에 가리지 않음
          if (n <= 4 && !series) expect(at.stage).toBeGreaterThanOrEqual(TOP_H + 226);
        }
  });
});

describe('대기방 자리', () => {
  it('룰 칸까지 모두 「전투 시작」 위에 들어감', () => {
    for (let H = 1280; H <= 1600; H += 20) {
      const at = lobbySpots(H);
      expect(at.map.y + at.map.h).toBeLessThan(at.mine.y);
      expect(at.mine.y + at.mine.h).toBeLessThan(at.seats.y - 28);
      expect(at.seats.y + at.seats.h * 3 + LOBBY_GAP * 2).toBeLessThan(at.rules);
      expect(at.rules + RULE_H * 2 + LOBBY_GAP).toBeLessThan(at.warn - 14);
      expect(at.warn + 14).toBeLessThanOrEqual(at.start);
    }
  });
});
