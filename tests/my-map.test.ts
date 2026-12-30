import { describe, expect, it } from 'vitest';
import { cleanMapId, findMapId, mapUrl } from '../src/net/map-link';
import { TRANSFER_KEYS } from '../src/net/transfer';
import { assetId } from '../src/game/assets';
import { MAX_MY_MAPS, addMyMap, freshName, parseMyMapList, renamed } from '../src/game/myMaps';
import {
  DEFAULT_ROOM,
  MAPS,
  MAX_ENTRIES,
  MAX_OWN_ENTRIES,
  MapTrial,
  PAINTS,
  Rng,
  SEAT_NAMES,
  TILE_KINDS,
  achievements,
  addGame,
  baseMapId,
  botAction,
  applyAction,
  canPaint,
  chronicleEntry,
  createGame,
  defaultSeats,
  emptySave,
  isGate,
  mapById,
  mapRecordLine,
  mapRecordSummary,
  mapVerdict,
  myMap,
  myMapId,
  myMapName,
  packReplay,
  parseLobbyState,
  parseReplays,
  parseSave,
  readMyMap,
  replayToEnd,
  roomConfig,
  shuffleEdits,
  validateMap,
  weekStats,
  type MapDef,
  type TileKind,
} from '../src/rules';

const [WOODS] = MAPS;
const all = (m: MapDef, k: TileKind) => Object.fromEntries(m.tiles.map((t) => [t.id, k]));
const kinds = (m: MapDef) => m.tiles.map((t) => t.kind).sort();

describe('내 맵', () => {
  it('칸을 바꾼 맵이 번호 하나에 다 들어가고, 번호에서 그대로 되살아남', () => {
    const id = myMapId(WOODS, { c03: 'jail', c04: 'chest', aw01: 'curse' }, '감옥 길');
    const m = mapById(id);
    expect(m.id).toBe(id);
    expect(m.name).toBe('감옥 길');
    expect(m.tiles.find((t) => t.id === 'c03')!.kind).toBe('jail');
    expect(m.tiles.find((t) => t.id === 'c10')!.kind).toBe(WOODS.tiles.find((t) => t.id === 'c10')!.kind);
    expect(m.keepers).toEqual(WOODS.keepers);
    expect(baseMapId(id)).toBe('ring-woods');
    expect(baseMapId('ring-woods')).toBe('ring-woods');
    expect(assetId.map(id)).toBe('map-bg-ring-woods');
    // 같은 번호는 같은 물건
    expect(mapById(id)).toBe(m);
    // 원래 맵은 그대로
    expect(WOODS.tiles.find((t) => t.id === 'c03')!.kind).toBe('chest');
  });

  it('어느 맵을 어떤 칸으로 채워도 길은 그대로라 맵 검사를 통과', () => {
    for (const m of MAPS) {
      for (const k of PAINTS) {
        const mine = myMap(myMapId(m, all(m, k), k.slice(0, 10)))!;
        expect(validateMap(mine)).toEqual([]);
        for (const [i, t] of mine.tiles.entries()) expect(t.kind).toBe(canPaint(m.tiles[i]) ? k : m.tiles[i].kind);
      }
    }
    // 놓을 수 있는 칸 = 출발·도착·관문·장식을 뺀 모든 칸
    expect([...PAINTS].sort()).toEqual(TILE_KINDS.filter((k) => !['start', 'goal', 'deco'].includes(k) && !isGate(k)).sort());
  });

  it('번호의 글자 순서는 바뀌면 안 됨 (예전에 만든 맵이 달라짐)', () => {
    expect(PAINTS.slice(0, 19).join(' ')).toBe('empty dash3 dash4 chest luck blessing mana-spring mana-trial arena attr-sword attr-cup attr-wand attr-disk mystery whim jail curse misfortune crossroads');
    expect(myMapId(WOODS, { c03: 'jail' }, '가')).toBe('my.ring-woods.03p.가');
    // 예전 맵의 번호가 가리키는 칸: 맵 자료에 칸을 끼워 넣으면 여기서 걸림
    expect(Object.keys(readMyMap('my.ring-woods.03p.가')!.edits)).toEqual(['c03']);
  });

  it('틀린 번호는 받지 않음', () => {
    const good = myMapId(WOODS, { c03: 'jail' }, '가');
    for (const bad of [
      'my.ring-woods',
      'my.없는맵.03p.가',
      'my.ring-woods.03.가',
      'my.ring-woods.zzp.가', // 없는 칸
      'my.ring-woods.03z.가', // 없는 종류
      'my.ring-woods.00p.가', // 출발 칸
      'my.ring-woods.03d.가', // 원래와 같은 칸 (보물상자)
      'my.ring-woods.03p03p.가', // 겹침
      'my.ring-woods.03p03p.가', // 순서
      'my.ring-woods.03P.가',
      'my.ring-woods.03p. 가',
      'my.ring-woods.03p.',
      'my.ring-woods.03p.가.나',
      'my.ring-woods.03p.가나다라마바사아자차카타파하',
      `my.ring-woods.03p.${'가'.repeat(900)}`,
    ]) expect(readMyMap(bad), bad).toBeNull();
    expect(readMyMap(good)).not.toBeNull();
    expect(readMyMap(null as unknown as string)).toBeNull();
    expect(() => mapById('my.엉뚱')).toThrow();
  });

  it('이름은 점·줄바꿈을 빼고 12자까지, 비면 「내 맵」', () => {
    expect(myMapName(' 우리.집\n판 ')).toBe('우리 집 판');
    expect(myMapName('...')).toBe('내 맵');
    expect([...myMapName('가나다라마바사아자차카타파하')]).toHaveLength(12);
    expect([...myMapName('🎲'.repeat(20))]).toHaveLength(12);
    for (const n of ['🎲'.repeat(20), 'a b  c', '가나다라마바사아자차카 타파', '\u202e뒤집기', '100%']) expect(readMyMap(myMapId(WOODS, {}, n)), n).not.toBeNull();
  });

  it('섞기: 칸 종류와 수는 그대로, 못 바꾸는 칸은 제자리', () => {
    for (const m of MAPS) {
      const mine = myMap(myMapId(m, shuffleEdits(m, {}, new Rng(7)), '섞음'))!;
      // 장식 칸은 놓을 수 없는 칸이라 빈 칸이 될 수 있음
      const plain = (x: MapDef) => kinds(x).map((k) => (k === 'deco' ? 'empty' : k)).sort();
      expect(plain(mine)).toEqual(plain(m));
      expect(mine.tiles.filter((t, i) => t.kind !== m.tiles[i].kind).length).toBeGreaterThan(5);
      m.tiles.forEach((t, i) => !canPaint(t) && expect(mine.tiles[i]).toEqual(t));
    }
  });

  it('내 맵으로 한 판을 하고, 기록·하다 만 판이 그대로 되살아남', () => {
    const id = myMapId(WOODS, all(WOODS, 'mystery'), '물음표 숲');
    const room = parseLobbyState(JSON.stringify({ room: { ...DEFAULT_ROOM, mapId: id }, seats: defaultSeats(3) }), 1)!.room;
    expect(room.mapId).toBe(id);
    const seats = defaultSeats(3).map((s, i) => (i < 4 ? { ...s, kind: 'bot' as const } : s));
    const { config } = roomConfig(room, seats, 11);
    let s = createGame(config).state;
    const actions = [];
    while (s.pending.kind !== 'over') {
      const a = botAction(s);
      actions.push(a);
      s = applyAction(s, a).state;
    }
    const kept = parseReplays(JSON.stringify({ version: 1, items: [packReplay(config, actions, '2026-12-30T00:00:00.000Z')] })).items[0];
    const end = replayToEnd(kept);
    expect(end.ranking).toEqual(s.ranking);
    expect(end.map.name).toBe('물음표 숲');

    // 기록에는 남지만 등유·전적·칭호에는 들어가지 않음
    const e = chronicleEntry(s, [0, 1, 2, 3], '2026-12-30T00:00:00.000Z', 3_600_000);
    expect(e.oil).toBe(0);
    const before = emptySave();
    const after = addGame(before, e);
    expect(after.entries).toHaveLength(1);
    expect({ ...after, entries: [] }).toEqual({ ...before, entries: [] });
    expect(achievements(after, MAPS.map((m) => m.id))).toEqual(achievements(before, MAPS.map((m) => m.id)));
    expect(weekStats(after, new Date('2026-12-30T01:00:00Z')).games).toBe(0);
    // 그 맵의 내 기록은 보임
    expect(mapRecordLine(before, e)).toContain('물음표 숲에서 처음 이겼어요');
    expect(mapRecordSummary(after, id)).toContain('1판 1승');
    // 같은 판이 원래 맵이면 모두 들어감
    const real = addGame(before, { ...e, mapId: WOODS.id, oil: 30 });
    expect(real.games).toBe(1);
    expect(real.oil).toBe(before.oil + 30);
  });

  it('내 맵 판이 많아도 다른 판 기록을 밀어내지 않음', () => {
    const id = myMapId(WOODS, {}, '가');
    const row = { name: '나', human: true, rank: 1, side: 0, distance: 0, battleWins: 0, gp: 0 };
    let save = emptySave();
    for (let i = 0; i < 200; i++) save = addGame(save, { at: `${i}`, mapId: i % 4 ? id : WOODS.id, mapName: '', turns: 9, team: false, rows: [row], oil: 0 });
    expect(save.entries.filter((e) => e.mapId === id)).toHaveLength(MAX_OWN_ENTRIES);
    expect(save.entries.filter((e) => e.mapId === WOODS.id)).toHaveLength(MAX_ENTRIES);
    expect(parseSave(JSON.stringify(save)).entries).toEqual(save.entries);
  });

  it('주소로 주고받기: 대화 글에서도 찾고, 욕설 이름은 가림', () => {
    const id = myMapId(WOODS, { c03: 'jail', c04: 'chest' }, '우리 집+판');
    const url = mapUrl('https://h0623-dev.github.io/dice-board-rpg/?team=x#y', id);
    expect(url.startsWith('https://h0623-dev.github.io/dice-board-rpg/?map=my.ring-woods.')).toBe(true);
    expect(new URLSearchParams(new URL(url).search).get('map')).toBe(id);
    expect(findMapId(`내가 만든 맵이에요!\n${url}\n들어와`)).toBe(id);
    expect(findMapId('https://example.com/?map=%E0%A4%A')).toBeNull();
    expect(findMapId('아무 글')).toBeNull();
    expect(cleanMapId(myMapId(WOODS, {}, '시발 맵'))).not.toContain('시발');
    // 가장 큰 맵을 모두 바꿔도 주소가 너무 길지 않음
    const big = MAPS.reduce((a, b) => (b.tiles.length > a.tiles.length ? b : a));
    expect(mapUrl('https://h0623-dev.github.io/dice-board-rpg/', myMapId(big, all(big, 'crossroads'), '가나다라마바사아자차카타')).length).toBeLessThan(600);
  });

  it('목록: 틀린 것·겹친 것을 빼고 다섯 개까지, 이름은 겹치지 않게', () => {
    const ids = Array.from({ length: 7 }, (_, i) => myMapId(WOODS, {}, `맵 ${i}`));
    expect(parseMyMapList(JSON.stringify([ids[0], ids[0], '엉뚱', 3, ...ids]))).toEqual(ids.slice(0, MAX_MY_MAPS));
    expect(parseMyMapList('깨진 글')).toEqual([]);
    expect(addMyMap(ids.slice(0, 2), ids[1])).toEqual(ids.slice(0, 2));
    expect(addMyMap(ids.slice(0, 5), ids[6])).toBeNull();
    const a = myMapId(WOODS, {}, '내 맵');
    expect(freshName([], '내 맵')).toBe('내 맵');
    expect(freshName([a, renamed(a, '내 맵 2')], '내 맵')).toBe('내 맵 3');
    expect(TRANSFER_KEYS).toContain('dbr-mymaps');
  });

  it('봇으로 시험: 정해진 판 수만 돌고, 한 줄 평', () => {
    const t = new MapTrial(myMap(myMapId(WOODS, all(WOODS, 'dash4'), '질주'))!, 3);
    while (!t.done) t.step();
    expect(t.stats.games).toBe(3);
    expect(mapVerdict(t.stats).grade).toBe('short');
    expect(mapVerdict({ games: 20, rounds: 160, timeUps: 0, battles: 0 }).grade).toBe('good');
    expect(mapVerdict({ games: 20, rounds: 500, timeUps: 1, battles: 0 }).grade).toBe('long');
    expect(mapVerdict({ games: 20, rounds: 800, timeUps: 3, battles: 0 }).grade).toBe('endless');
    expect(SEAT_NAMES.length).toBeGreaterThan(3);
  });
});
