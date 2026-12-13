import { describe, expect, it } from 'vitest';
import {
  CHESSMEN,
  MAPS,
  MANNER_BANNED,
  Rng,
  SUMMON_CAPS,
  autoFormation,
  createGame,
  defaultSeats,
  eligibleChessmen,
  formationCost,
  formationProblems,
  gridFromUnits,
  roomConfig,
  roomProblems,
  simulate,
  summonCost,
  unitsFromGrid,
  type RoomSettings,
  type Seat,
} from '../src/rules';

describe('대기방', () => {
  it('상한 안의 체스맨만 고를 수 있고 소환수치 낮은 순', () => {
    const list = eligibleChessmen(100);
    expect(list.length).toBeGreaterThanOrEqual(4);
    expect(list.every((c) => summonCost(c) <= 100)).toBe(true);
    for (let i = 1; i < list.length; i++) expect(summonCost(list[i])).toBeGreaterThanOrEqual(summonCost(list[i - 1]));
    expect(eligibleChessmen(null)).toHaveLength(CHESSMEN.length);
  });

  it('자동 편성은 어떤 상한에서도 규칙에 맞음', () => {
    for (const cap of SUMMON_CAPS) {
      for (let seed = 1; seed <= 40; seed++) {
        const units = autoFormation(new Rng(seed), cap);
        expect(formationProblems(units, cap)).toEqual([]);
      }
    }
  });

  it('편성 검사: 빈 편성, 5장, 2인 팀 자리, 상한 초과', () => {
    expect(formationProblems([], null)).toContain('체스맨을 1장 이상 넣어야 합니다');
    const five = ['trainee-spear', 'trainee-shield', 'trainee-mage', 'trainee-scout', 'kay'].map((id) => ({ members: [{ chessman: id, slot: 'attack' as const }] }));
    expect(formationProblems(five, null).join()).toContain('최대 4장');
    const badPair = [{ members: [{ chessman: 'ragen', slot: 'attack' as const }, { chessman: 'toan', slot: 'intellect' as const }] }];
    expect(formationProblems(badPair, null).join()).toContain('팀 1: 2인 팀은 공격·방어');
    const heavy = [{ members: [{ chessman: 'ragen', slot: 'attack' as const }] }];
    expect(formationProblems(heavy, 100).join()).toContain('상한 100');
  });

  it('편성 칸 ↔ 유닛 목록 (빈 팀은 빠짐, 소환수치 합계)', () => {
    const units = [
      { members: [{ chessman: 'ragen', slot: 'attack' as const }, { chessman: 'belk', slot: 'defense' as const }, { chessman: 'toan', slot: 'intellect' as const }] },
      { members: [{ chessman: 'kay', slot: 'attack' as const }] },
    ];
    const grid = gridFromUnits(units);
    expect(grid).toHaveLength(4);
    expect(grid[0]).toEqual(['ragen', 'belk', 'toan']);
    expect(grid[2]).toEqual([null, null, null]);
    expect(unitsFromGrid(grid)).toEqual(units);
    expect(formationCost(units)).toBe(['ragen', 'belk', 'toan', 'kay'].reduce((s, id) => s + summonCost(CHESSMEN.find((c) => c.id === id)!), 0));
  });

  it('방 설정 → 게임 설정: 빈 자리 빼고, 사람 번호, 룰 프리셋', () => {
    const seats: Seat[] = defaultSeats(7);
    seats[2].kind = 'empty';
    seats[5].kind = 'human';
    const room: RoomSettings = { mapId: MAPS[1].id, summonCap: null, rule: 'manner' };
    expect(roomProblems(room, seats)).toEqual([]);
    const { config, humans } = roomConfig(room, seats, 11);
    expect(config.players.map((p) => p.name)).toEqual(['아린', '보람', '도윤', '미루']);
    expect(humans).toEqual([0, 3]);
    expect(config.map.id).toBe(MAPS[1].id);
    expect(config.itemPool!.some((i) => MANNER_BANNED.includes(i))).toBe(false);
    const { state } = createGame(config);
    expect(state.players).toHaveLength(4);
  });

  it('플레이어가 1명뿐이거나 편성이 상한을 넘으면 시작 못 함', () => {
    const seats = defaultSeats(3).map((s, i) => ({ ...s, kind: i === 0 ? ('human' as const) : ('empty' as const) }));
    expect(roomProblems({ mapId: MAPS[0].id, summonCap: null, rule: 'standard' }, seats).join()).toContain('2명 이상');
    const two = defaultSeats(3, null);
    two[0].units = [{ members: [{ chessman: 'ragen', slot: 'attack' }] }];
    expect(roomProblems({ mapId: MAPS[0].id, summonCap: 100, rule: 'standard' }, two).join()).toContain('아린');
  });

  it('8명 막템전도 끝까지 진행됨', () => {
    const seats = defaultSeats(21).map((s) => ({ ...s, kind: 'bot' as const }));
    for (const mapId of MAPS.map((m) => m.id)) {
      const { config } = roomConfig({ mapId, summonCap: 150, rule: 'chaos' }, seats.map((s) => ({ ...s, units: autoFormation(new Rng(s.name.length + 5), 150) })), 5);
      expect(simulate(config).finished).toBe(true);
    }
  });
});
