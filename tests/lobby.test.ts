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
  seatsForMode,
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
    const room: RoomSettings = { mapId: MAPS[1].id, summonCap: null, rule: 'manner', mode: 'solo' };
    expect(roomProblems(room, seats)).toEqual([]);
    const { config, humans } = roomConfig(room, seats, 11);
    expect(config.players.map((p) => p.name)).toEqual(['아린', '보람', '도윤', '미루']);
    expect(humans).toEqual([0, 3]);
    // 개인전: 같은 편 번호 = 자리 번호 (모두 달라서 말 색도 모두 다름)
    expect(config.players.map((p) => p.alliance)).toEqual([0, 1, 3, 5]);
    expect(config.map.id).toBe(MAPS[1].id);
    expect(config.itemPool!.some((i) => MANNER_BANNED.includes(i))).toBe(false);
    const { state } = createGame(config);
    expect(state.players).toHaveLength(4);
  });

  it('자리는 6칸, 7명 이상은 못 만듦', () => {
    expect(defaultSeats(1)).toHaveLength(6);
    const seven = [...defaultSeats(1), { ...defaultSeats(2)[0], name: '일곱' }].map((s) => ({ ...s, kind: 'bot' as const }));
    expect(roomProblems({ mapId: MAPS[0].id, summonCap: null, rule: 'standard', mode: 'solo' }, seven).join()).toContain('최대 6명');
    expect(() => createGame(roomConfig({ mapId: MAPS[0].id, summonCap: null, rule: 'standard', mode: 'solo' }, seven, 1).config)).toThrow('2~6명');
  });

  it('팀전 2:2 / 3:3: 인원과 편 나누기, 같은 편 번호', () => {
    for (const [mode, need] of [['2v2', 4], ['3v3', 6]] as const) {
      const room: RoomSettings = { mapId: MAPS[0].id, summonCap: null, rule: 'standard', mode };
      const seats = seatsForMode(defaultSeats(9), mode);
      expect(seats.filter((s) => s.kind !== 'empty')).toHaveLength(need);
      expect(roomProblems(room, seats)).toEqual([]);
      const { config } = roomConfig(room, seats, 3);
      expect(config.players.map((p) => p.alliance)).toEqual(Array.from({ length: need }, (_, i) => i % 2));
      const { state } = createGame(config);
      expect(new Set(state.players.map((p) => p.alliance)).size).toBe(2);
      expect(simulate(config).finished).toBe(true);
      // 한쪽으로 몰리면 시작 못 함
      const lopsided = seats.map((s) => ({ ...s, side: 0 }));
      expect(roomProblems(room, lopsided).join()).toContain(`편마다 ${need / 2}명씩`);
      // 인원이 모자라면 시작 못 함
      const short = seats.map((s, i) => (i === 0 ? { ...s, kind: 'empty' as const } : s));
      expect(roomProblems(room, short).join()).toContain(`${need}명이어야`);
    }
  });

  it('플레이어가 1명뿐이거나 편성이 상한을 넘으면 시작 못 함', () => {
    const seats = defaultSeats(3).map((s, i) => ({ ...s, kind: i === 0 ? ('human' as const) : ('empty' as const) }));
    expect(roomProblems({ mapId: MAPS[0].id, summonCap: null, rule: 'standard', mode: 'solo' }, seats).join()).toContain('2명 이상');
    const two = defaultSeats(3, null);
    two[0].units = [{ members: [{ chessman: 'ragen', slot: 'attack' }] }];
    expect(roomProblems({ mapId: MAPS[0].id, summonCap: 100, rule: 'standard', mode: 'solo' }, two).join()).toContain('아린');
  });

  it('6명 막템전도 끝까지 진행됨', () => {
    const seats = defaultSeats(21).map((s) => ({ ...s, kind: 'bot' as const }));
    for (const mapId of MAPS.map((m) => m.id)) {
      const { config } = roomConfig({ mapId, summonCap: 150, rule: 'chaos', mode: 'solo' }, seats.map((s) => ({ ...s, units: autoFormation(new Rng(s.name.length + 5), 150) })), 5);
      expect(simulate(config).finished).toBe(true);
    }
  });
});

describe('사용자 지정 룰 (카드별 켜기·끄기)', () => {
  it('켠 카드만 나오고 시작 손패 장수를 따름, 카드를 다 끄면 시작 못 함', async () => {
    const { roomRule, toggleCustomItem, ITEM_IDS } = await import('../src/rules');
    const seats: Seat[] = defaultSeats(3);
    let room: RoomSettings = { mapId: MAPS[0].id, summonCap: null, rule: 'custom', mode: 'solo' };
    expect(roomRule(room).itemPool).toHaveLength(21);
    room = toggleCustomItem(room, 'swap');
    room = toggleCustomItem(room, 'trap-bomb');
    room = { ...room, customHand: 5 };
    expect(roomRule(room).summary).toBe('카드 19종, 시작 손패 5장');
    const { config } = roomConfig(room, seats, 5);
    expect(config.itemPool).not.toContain('swap');
    expect(config.startHand).toBe(5);
    // 시뮬레이션 한 판: 손에 들어오는 카드는 모두 켠 카드
    const end = simulate(config);
    for (const p of end.state.players) for (const it of p.hand) expect(['swap', 'trap-bomb']).not.toContain(it);
    // 다시 켜기
    expect(toggleCustomItem(room, 'swap').customItems).toContain('swap');
    // 모두 끔
    let none = room;
    for (const id of ITEM_IDS) if ((none.customItems ?? ITEM_IDS).includes(id)) none = toggleCustomItem(none, id);
    expect(roomRule(none).itemPool).toHaveLength(0);
    expect(roomProblems(none, seats).join()).toContain('카드를 1종 이상');
  });
});

describe('대기방·편성 저장', () => {
  it('대기방 상태가 저장 글을 거쳐 그대로', async () => {
    const { DEFAULT_ROOM: room0, defaultSeats: seats0, parseLobbyState } = await import('../src/rules');
    const st = { room: { ...room0, rule: 'custom' as const, customItems: [], customHand: 2, botLevel: 'easy' as const, noBattle: true }, seats: seats0(7) };
    const back = parseLobbyState(JSON.stringify(st), 1);
    expect(back).toEqual(st);
  });

  it('깨진 글·모르는 맵·자리 수가 다르면 null, 모르는 체스맨이 섞인 자리는 자동 편성', async () => {
    const { DEFAULT_ROOM: room0, defaultSeats: seats0, parseLobbyState, formationProblems } = await import('../src/rules');
    expect(parseLobbyState('{', 1)).toBeNull();
    expect(parseLobbyState(JSON.stringify({ room: { ...room0, mapId: 'nope' }, seats: seats0(1) }), 1)).toBeNull();
    expect(parseLobbyState(JSON.stringify({ room: room0, seats: seats0(1).slice(0, 3) }), 1)).toBeNull();
    const seats = seats0(1);
    seats[1].units = [{ members: [{ chessman: 'nobody', slot: 'attack' }] }];
    const back = parseLobbyState(JSON.stringify({ room: room0, seats }), 1)!;
    expect(back.seats[1].units.flatMap((u) => u.members.map((m) => m.chessman))).not.toContain('nobody');
    expect(formationProblems(back.seats[1].units, back.room.summonCap)).toEqual([]);
  });

  it('편성 저장 칸: 3칸, 빈 칸·깨진 칸은 null', async () => {
    const { parseFormationSlots, defaultSeats: seats0, FORMATION_SLOTS } = await import('../src/rules');
    const u = seats0(3)[0].units;
    expect(parseFormationSlots(null)).toEqual(Array(FORMATION_SLOTS).fill(null));
    // 이름이 없던 때의 저장 글도 그대로 읽음
    expect(parseFormationSlots(JSON.stringify([u, null, [{ members: [] }]]))).toEqual([{ name: '', units: u }, null, null]);
    expect(parseFormationSlots('x')).toEqual([null, null, null]);
  });

  it('저장 칸 이름: 적고 읽어도 그대로, 예전 판이 읽는 앞 세 칸은 편성 그대로', async () => {
    const { parseFormationSlots, packFormationSlots, cleanSlotName, defaultSeats: seats0, SLOT_NAME_MAX } = await import('../src/rules');
    const [a, b] = [seats0(3)[0].units, seats0(4)[1].units];
    const slots = [{ name: '달리기용', units: a }, null, { name: '', units: b }];
    const raw = packFormationSlots(slots);
    expect(parseFormationSlots(raw)).toEqual(slots);
    expect((JSON.parse(raw) as unknown[]).slice(0, 3)).toEqual([a, null, b]);
    // 이름 자리가 깨져도 편성은 읽음
    for (const bad of [5, null, { names: 3 }, { names: [7, null] }]) expect(parseFormationSlots(JSON.stringify([a, null, b, bad]))).toEqual([{ name: '', units: a }, null, { name: '', units: b }]);
    expect(cleanSlotName('  싸움\n 센   편성 ')).toBe('싸움 센 편성');
    expect([...cleanSlotName('가나다라마바사아자차카타')]).toHaveLength(SLOT_NAME_MAX);
    expect(cleanSlotName(undefined)).toBe('');
  });
});

describe('무작위 맵', () => {
  it('시드에 따라 맵이 달라지고, 저장 글을 거쳐도 남음', async () => {
    const { DEFAULT_ROOM: room0, defaultSeats: seats0, roomConfig, parseLobbyState } = await import('../src/rules');
    const room = { ...room0, randomMap: true };
    const seats = seats0(1);
    const maps = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((seed) => roomConfig(room, seats, seed).config.map.id));
    expect(maps.size).toBeGreaterThan(1);
    expect(parseLobbyState(JSON.stringify({ room, seats }), 1)!.room.randomMap).toBe(true);
  });
});
