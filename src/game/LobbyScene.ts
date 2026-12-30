import { GameObjects, Scene } from 'phaser';
import {
  ATTRIBUTE_NAMES,
  CHESSMEN,
  DEFAULT_ROOM,
  MAPS,
  MAX_DEPLOY,
  MAX_PLAYERS,
  MODE_NAMES,
  MODE_ORDER,
  MODE_SIZE,
  SIDE_NAMES,
  RULE_ORDER,
  ITEM_IDS,
  roomRule,
  Rng,
  SLOT_ORDER,
  SUMMON_CAPS,
  TURN_TIMES,
  BOT_LEVELS,
  BOT_LEVEL_NAMES,
  HABIT_NAMES,
  habitOfUnits,
  autoFormation,
  SERIES_LENGTHS,
  newSeries,
  ownedIds,
  unownedInFormation,
  chessman,
  defaultSeats,
  formationCost,
  formationKey,
  formationProblems,
  gridFromUnits,
  mapById,
  roomConfig,
  roomProblems,
  seatsForMode,
  summonCost,
  unitsFromGrid,
  withinCap,
  type Attribute,
  type ChessmanDef,
  type FormationGrid,
  type RoomSettings,
  type Seat,
  type SeatKind,
  type Slot,
  type UnitConfig,
} from '../rules';
import { bannerChip, leather } from './chrome';
import { cardRulesPanel } from './cardRules';
import { mapPreview } from './mapPreview';
import { searchPanel } from './searchPanel';
import { trialPanel, trialSummary } from './trialPanel';
import { SORTS, attrLabel, filterCards, nextAttr } from './cardFilter';
import { findBar, findChessmen, foundNote } from './findBar';
import { count as countOf, slotName } from './formationFrame';
import { slotPanel } from './formationSlots';
import { loadFormations, loadLobby, loadSave, storeFormations, storeLobby } from './save';
import type { FieldData } from './FieldScene';
import { exchangePanel, missingProblem } from './formationShare';
import { teamLogPanel, teamRecordLine } from './teamLogPanel';
import { ONLINE_UNITS_KEY } from './net';
import { freshWeekMap, mapChoices, mapLabel, weekMapSeen } from './myMaps';
import { LOBBY_KEY } from './myTeam';
import { chessmanFace, chessmanPortrait } from './portrait';
import { drawSeatShape, seatStrip } from './seatMark';
import { ATTR_COLORS, COLOR, PLAYER_COLORS, button, fitText, personalName, text, onPress } from './theme';
import { onBack } from './backKey';

export { LOBBY_KEY };

export interface LobbyState {
  room: RoomSettings;
  seats: Seat[];
}

/** 자리 이름 (사용자 결정 2026-12-17: 공격 · 방어 · 지원. 지원 자리는 지력을 더함) */
const SLOT_NAMES: Record<Slot, string> = { attack: '공격', defense: '방어', intellect: '지원' };
/** 자리 색 [제안 2026-12-17]: 편성 화면에서 자리를 한눈에 (공격 빨강 · 방어 파랑 · 지원 보라) */
const SLOT_COLORS: Record<Slot, number> = { attack: 0xc8443a, defense: 0x3a72c8, intellect: 0x8a52c0 };
const SLOT_INK: Record<Slot, string> = { attack: '#ff9a8a', defense: '#9cc4ff', intellect: '#d2a8ff' };
/** 자리마다 전투에서 하는 일 [원작] */
const SLOT_ROLES: Record<Slot, string> = { attack: '공격할 때 굴림', defense: '방어할 때 굴림', intellect: '지력을 최종값에 더함' };
const KIND_NAMES: Record<SeatKind, string> = { human: '사람', bot: '봇', empty: '빈 자리' };
const KIND_COLORS: Record<SeatKind, number> = { human: COLOR.button, bot: 0x2f6fd6, empty: COLOR.subtle };
const NEXT_KIND: Record<SeatKind, SeatKind> = { human: 'bot', bot: 'empty', empty: 'human' };
const BAD = '#ff8a7a';

/** 고르기 목록 카드 */
const PICK_COLS = 3;
const PICK_W = 222;
const PICK_H = 236;
const PICK_GAP = 12;
const PICK_TOP = 206;

/**
 * 대기방 (원작 화면 흐름의 대기방, docs/game-design.md 3·5·14절):
 * 방 정보(맵·소환수치 상한·룰) + 플레이어 칸 8개(사람·봇·빈 자리, 각자 체스맨 편성) → 전투 시작.
 * 한 기기에서 여러 명이 할 때는 사람 칸을 여러 개 두면 됨. 온라인 대기실·채팅은 서버 단계에서.
 */
/** 온라인 대기방에서 편성만 빌려 쓸 때 */
interface EditFor {
  units: UnitConfig[];
  cap: number | null;
  /** 방의 맵·룰 (편성 시험용) */
  settings: RoomSettings;
  name: string;
  /** 완료를 누르면 돌아갈 장면 */
  back: string;
}

export class LobbyScene extends Scene {
  private st!: LobbyState;
  private main!: GameObjects.Container;
  private editor: GameObjects.Container | null = null;
  private picker: GameObjects.Container | null = null;
  /** 고르기 창 거르기 [제안] (창을 다시 열어도 기억) */
  private pickAttr: Attribute | null = null;
  private pickSort = 0;
  /** 고르기 창에서 찾는 말 [제안 2026-12-27] (창을 닫으면 지움) */
  private pickFind = '';
  private pickUsable = false;
  private pickList: GameObjects.Container | null = null;
  /** 편성 중인 자리와 칸 (팀 4줄 × 공격·방어·지력) */
  private editing = 0;
  private owned: ReadonlySet<string> = new Set();
  private editOnly: EditFor | null = null;
  private grid: FormationGrid = [];
  /** 되돌리기 [제안 2026-12-29]: 마지막으로 저장한 칸들과 그 전 모습들 (편성 화면을 닫으면 지움) */
  private kept = '';
  private past: string[] = [];
  private scrollY = 0;
  private maxScroll = 0;
  private drag: { y: number; start: number; moved: boolean } | null = null;

  constructor() {
    super('lobby');
  }

  create(data?: { editFor?: EditFor; useMap?: string }): void {
    // 온라인 대기방에서 편성만 하러 왔으면: 내 자리 하나만 두고 편성 창을 바로 엶
    this.editOnly = data?.editFor ?? null;
    const saved = this.editOnly ? undefined : ((this.registry.get(LOBBY_KEY) as LobbyState | undefined) ?? loadLobby(Date.now() % 1_000_000_000) ?? undefined);
    this.st = this.editOnly
      ? { room: { ...DEFAULT_ROOM, ...this.editOnly.settings, summonCap: this.editOnly.cap }, seats: [{ kind: 'human', name: this.editOnly.name, units: structuredClone(this.editOnly.units), side: 0 }] }
      : (saved ?? { room: { ...DEFAULT_ROOM }, seats: defaultSeats(Date.now() % 1_000_000_000) });
    // 지난 주에 고른 이번 주의 맵이 남아 있으면 새 맵으로
    this.st.room.mapId = freshWeekMap(this.st.room.mapId);
    // 내 맵 화면에서 「이 맵으로」
    if (data?.useMap) {
      this.st.room.mapId = data.useMap;
      delete this.st.room.randomMap;
      // 장면에 넘긴 값은 다음에 들어올 때도 남아 있으므로 한 번 쓰고 지움
      delete data.useMap;
      this.save();
    }
    // 첫 자리 = 소환사 (프롤로그에서 적은 이름)
    const me = loadSave().name;
    if (me && !saved) this.st.seats[0].name = me;
    // 사람 자리는 가진 카드만 [원작: 보유 카드로 편성]. 처음 판이면 가진 카드로 다시 편성
    this.owned = ownedIds(loadSave());
    if (!saved && !this.editOnly) for (const s of this.st.seats) if (s.kind === 'human') s.units = autoFormation(new Rng(Date.now() % 1_000_000_000), this.st.room.summonCap, this.owned);
    this.editor = null;
    this.picker = null;
    this.pickList = null;
    leather(this, 0, 0, this.scale.width, this.scale.height);
    this.main = this.add.container(0, 0);
    // 「뒤로」: 체스맨 고르기 → 편성 화면 → 대기방 → 처음 화면 순서로 하나씩
    onBack(this, () => (this.picker ? this.closePicker() : this.editor ? this.closeEditor() : this.scene.start('title')));
    if (this.editOnly) this.openEditor(0);
    else this.drawMain();

    // 고르기 목록 위아래 밀기
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.picker && p.y > PICK_TOP) this.drag = { y: p.y, start: this.scrollY, moved: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown) return;
      if (!this.drag.moved && Math.abs(p.y - this.drag.y) < 10) return;
      this.drag.moved = true;
      this.setScroll(this.drag.start - (p.y - this.drag.y));
    });
    this.input.on('pointerup', () => this.time.delayedCall(0, () => (this.drag = null)));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => this.picker && this.setScroll(this.scrollY + dy));
  }

  private save(): void {
    if (this.editOnly) return;
    this.registry.set(LOBBY_KEY, this.st);
    storeLobby(this.st);
  }

  // ─── 대기방 ───────────────────────────────────────

  private drawMain(): void {
    this.main.removeAll(true);
    const { width: W, height: H } = this.scale;
    const { room, seats } = this.st;
    const c = this.main;
    const active = seats.filter((s) => s.kind !== 'empty');
    const team = room.mode !== 'solo';
    const limit = room.mode === 'solo' ? MAX_PLAYERS : MODE_SIZE[room.mode];

    c.add(this.add.rectangle(0, 0, W, 64, 0x000000, 0.25).setOrigin(0));
    c.add(button(this, 10, 8, '◀ 처음', () => this.scene.start('title'), { w: 110, h: 48, color: COLOR.subtle, align: 'center', size: 18 }));
    c.add(text(this, 136, 32, '대기방', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    c.add(text(this, W - 16, 32, `인원 ${active.length}/${limit}`, 20, COLOR.ink, { fontStyle: 'bold' }).setOrigin(1, 0.5));

    // 방 정보: 누를 때마다 다음 값으로
    c.add(text(this, 18, 76, '방 정보', 18, COLOR.muted, { fontStyle: 'bold' }));
    const map = mapById(room.mapId);
    const capText = room.summonCap === null ? '무제한' : `1장당 ${room.summonCap} 이하`;
    const turnText = room.turnTime ? `${room.turnTime}초 (넘기면 자동 굴림)` : '없음';
    const settings: [string, () => void][] = [
      [`경기 방식 · ${MODE_NAMES[room.mode]}${team ? ` (${SIDE_NAMES[0]} 대 ${SIDE_NAMES[1]})` : ' (2~6명)'}`, () => this.cycleMode()],
      [`맵 · ${room.randomMap ? '무작위 (시작할 때 정함)' : mapLabel(room.mapId)}`, () => this.cycleMap()],
      [`소환수치 상한 · ${capText}`, () => this.cycleCap()],
      [`룰 · ${roomRule(room).name}`, () => this.cycleRule()],
      [`턴 제한 시간 · ${turnText}`, () => this.cycleTurnTime()],
      [`봇 실력 · ${BOT_LEVEL_NAMES[room.botLevel ?? 'normal']}`, () => this.cycleBotLevel()],
      [`상대와 전투 · ${room.noBattle ? '없음 (달리기만, 수문장은 싸움)' : '있음'}`, () => this.toggleNoBattle()],
    ];
    settings.forEach(([label, go], i) => {
      // 사용자 지정 룰이면 룰 줄 오른쪽에 카드 고르기 단추
      const split = i === 3 && room.rule === 'custom';
      // 맵 줄 오른쪽에 미리보기 [제안] (무작위면 없음)
      const mapRow = i === 1 && !room.randomMap;
      // 봇 실력 줄 오른쪽에 연전 판 수 [제안]
      const seriesRow = i === 5;
      c.add(button(this, 12, 102 + i * 60, `${label}   ▶`, go, { w: split || seriesRow ? W - 254 : i === 1 ? W - 24 - 108 - (mapRow ? 118 : 0) : W - 24, h: 52, color: COLOR.subtle, size: 19 }));
      if (seriesRow) {
        const n = room.series ?? 1;
        c.add(button(this, W - 232, 102 + i * 60, n === 1 ? '연전 · 한 판만' : `연전 · ${n}판`, () => this.cycleSeries(), { w: 220, h: 52, size: 19, align: 'center', color: n === 1 ? COLOR.subtle : 0x6a4a18 }));
      }
      if (mapRow) c.add(button(this, W - 230, 102 + i * 60, '미리보기', () => mapPreview(this, map), { w: 110, h: 52, size: 18, align: 'center' }));
      // 내 맵 만들기 [제안 2026-12-30]
      if (i === 1) c.add(button(this, W - 112, 102 + i * 60, '내 맵', () => this.scene.start('maps'), { w: 100, h: 52, size: 18, align: 'center', color: 0x1f5a6a }));
      // 이번 주의 맵을 아직 안 봤으면 단추 귀퉁이에 표시
      if (i === 1 && !weekMapSeen()) c.add([this.add.rectangle(W - 34, 102 + i * 60, 60, 24, 0xb03a2a).setStrokeStyle(2, COLOR.goldN), text(this, W - 34, 102 + i * 60, '새 맵', 17, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5)]);
      if (split) c.add(button(this, W - 232, 102 + i * 60, `카드 고르기 ${roomRule(room).itemPool.length}/${ITEM_IDS.length}`, () => this.drawCards(), { w: 220, h: 52, size: 19, align: 'center' }));
    });
    c.add(fitText(text(this, 18, 522, `${roomRule(room).name}: ${roomRule(room).summary}`, 17, COLOR.muted), W - 36));

    // 플레이어 칸 (개인전 6칸, 팀전은 그 인원만)
    const humans = active.filter((s) => s.kind === 'human').length;
    const how = team ? '편 단추로 편 바꾸기' : '칸을 눌러 사람·봇·빈 자리';
    c.add(fitText(text(this, 18, 554, `플레이어 (사람 ${humans} · 봇 ${active.length - humans})   ${how}`, 17, COLOR.muted, { fontStyle: 'bold' }), W - 36));
    const shown = team ? seats.slice(0, limit) : seats;
    // 긴 화면은 칸 사이를 넓힘
    const step = Math.max(90, Math.min(112, Math.floor((H - 150 - 582) / seats.length)));
    shown.forEach((s, i) => this.seatRow(s, i, 582 + i * step, team));

    // 시작
    const problems = roomProblems(room, seats, this.owned);
    if (problems.length) c.add(fitText(text(this, 20, H - 132, `⚠ ${problems[0]}`, 17, BAD, { fontStyle: 'bold' }), W - 40));
    else c.add(text(this, 20, H - 132, `${room.randomMap ? '무작위 맵' : map.name} · ${capText} · ${roomRule(room).name}${room.noBattle ? ' · 전투 없음' : ''}${room.series ? ` · 연전 ${room.series}판` : ''}`, 17, COLOR.muted));
    c.add(button(this, 20, H - 100, '전투 시작!', () => this.start(), { w: W - 40, h: 84, size: 32, align: 'center', disabled: problems.length > 0 }));
  }

  /** 팀전이면 편, 개인전이면 자리 번호 (판 위 말의 색·무늬와 같음) */
  private seatNo(s: Seat, i: number): number {
    return this.st.room.mode === 'solo' ? i : s.side;
  }

  private seatRow(s: Seat, i: number, y: number, team: boolean): void {
    const c = this.main;
    const W = this.scale.width;
    const empty = s.kind === 'empty';
    const row: GameObjects.GameObject[] = [];
    row.push(this.add.rectangle(12, y, W - 24, 84, COLOR.panelDark, empty ? 0.5 : 0.92).setOrigin(0).setStrokeStyle(1, COLOR.line));
    const seat = this.seatNo(s, i);
    const flag = bannerChip(this, 20, y + 8, 40, 68, PLAYER_COLORS[seat], false).setAlpha(empty ? 0.4 : 1);
    drawSeatShape(flag, seat, 40, y + 40, 11, 0xffffff);
    row.push(flag);
    row.push(text(this, 72, y + 6, s.name, 20, empty ? COLOR.muted : COLOR.ink, { fontStyle: 'bold' }));
    row.push(button(this, 72, y + 34, KIND_NAMES[s.kind], () => this.cycleKind(i), { w: 112, h: 44, size: 18, align: 'center', color: KIND_COLORS[s.kind] }));
    if (!empty) {
      // 팀마다 얼굴, 팀 사이는 띄움
      // 팀전은 편 단추 자리를 내려고 얼굴을 조금 작게
      const face = team ? 40 : 46;
      let x = 198;
      s.units.forEach((u) => {
        for (const slot of SLOT_ORDER) {
          const m = u.members.find((mm) => mm.slot === slot);
          if (!m) continue;
          row.push(...chessmanFace(this, m.chessman, x, y + 8, face, ATTR_COLORS[chessman(m.chessman).attribute]));
          x += face + 4;
        }
        x += team ? 8 : 12;
      });
      if (team) row.push(button(this, 420, y + 14, SIDE_NAMES[s.side], () => this.toggleSide(i), { w: 136, h: 56, size: 20, align: 'center', color: PLAYER_COLORS[s.side] }));
      const problems = formationProblems(s.units, this.st.room.summonCap);
      const count = s.units.reduce((n, u) => n + u.members.length, 0);
      const sum = text(this, 198, y + 60, problems.length ? '⚠ 편성을 고쳐 주세요' : `${count}장 · 팀 ${s.units.length} · 합 ${formationCost(s.units)}`, 17, problems.length ? BAD : COLOR.muted, { fontStyle: 'bold' });
      row.push(sum);
      // 봇의 버릇 [제안 2026-12-30]: 봇 실력이 「저마다 다르게」면 대표 체스맨으로 정해짐
      if (s.kind === 'bot' && this.st.room.botLevel === 'habit' && !problems.length) row.push(text(this, sum.x + sum.width + 12, y + 60, HABIT_NAMES[habitOfUnits(s.units)], 17, COLOR.gold, { fontStyle: 'bold' }));
      row.push(button(this, W - 150, y + 14, '편성', () => this.openEditor(i), { w: 132, h: 56, size: 21, align: 'center' }));
    }
    c.add(row);
  }

  private cycleMap(): void {
    // 맵 1 → … → 맵 7 → 이번 주의 맵 → 내 맵들 → 무작위 → 맵 1
    const room = this.st.room;
    const maps = mapChoices();
    const i = maps.indexOf(room.mapId);
    if (room.randomMap) {
      room.randomMap = false;
      room.mapId = MAPS[0].id;
    } else if (i === maps.length - 1) room.randomMap = true;
    else room.mapId = maps[i + 1];
    this.changed();
  }

  private cycleCap(): void {
    const i = SUMMON_CAPS.indexOf(this.st.room.summonCap);
    const cap = SUMMON_CAPS[(i + 1) % SUMMON_CAPS.length];
    this.st.room.summonCap = cap;
    // 봇은 상한에 맞게 다시 편성 (사람은 그대로 두고 경고만)
    const rng = new Rng(Date.now() % 1_000_000_000);
    for (const s of this.st.seats) if (s.kind !== 'human' && formationProblems(s.units, cap).length) s.units = autoFormation(rng, cap);
    this.changed();
  }

  private cycleTurnTime(): void {
    const i = TURN_TIMES.indexOf(this.st.room.turnTime ?? null);
    this.st.room.turnTime = TURN_TIMES[(i + 1) % TURN_TIMES.length];
    this.changed();
  }

  private toggleNoBattle(): void {
    this.st.room.noBattle = !this.st.room.noBattle;
    this.changed();
  }

  private cycleBotLevel(): void {
    const i = BOT_LEVELS.indexOf(this.st.room.botLevel ?? 'normal');
    this.st.room.botLevel = BOT_LEVELS[(i + 1) % BOT_LEVELS.length];
    this.changed();
  }

  private cycleRule(): void {
    const i = RULE_ORDER.indexOf(this.st.room.rule);
    this.st.room.rule = RULE_ORDER[(i + 1) % RULE_ORDER.length];
    this.changed();
  }

  /** 사용자 지정 룰 창 (온라인 대기방과 같은 창, `cardRules.ts`) */
  private drawCards(): void {
    this.editor?.destroy();
    this.editor = cardRulesPanel(this, this.st.room, () => this.closeCards(), (next) => {
      this.st.room = next;
      this.save();
      this.drawCards();
    }).setDepth(50);
  }

  private closeCards(): void {
    this.editor?.destroy();
    this.editor = null;
    this.drawMain();
  }

  private cycleMode(): void {
    const i = MODE_ORDER.indexOf(this.st.room.mode);
    const mode = MODE_ORDER[(i + 1) % MODE_ORDER.length];
    this.st.room.mode = mode;
    this.st.seats = seatsForMode(this.st.seats, mode);
    const rng = new Rng(Date.now() % 1_000_000_000);
    for (const s of this.st.seats) if (s.kind !== 'empty' && formationProblems(s.units, this.st.room.summonCap).length) s.units = autoFormation(rng, this.st.room.summonCap, this.allowedFor(s));
    this.changed();
  }

  private cycleSeries(): void {
    const i = SERIES_LENGTHS.indexOf((this.st.room.series ?? 1) as 1 | 3 | 5);
    const n = SERIES_LENGTHS[(i + 1) % SERIES_LENGTHS.length];
    if (n === 1) delete this.st.room.series;
    else this.st.room.series = n;
    this.changed();
  }

  private toggleSide(i: number): void {
    const s = this.st.seats[i];
    s.side = 1 - s.side;
    this.changed();
  }

  private cycleKind(i: number): void {
    const s = this.st.seats[i];
    // 팀전은 인원이 정해져 있어 사람·봇만 바꿈
    s.kind = this.st.room.mode === 'solo' ? NEXT_KIND[s.kind] : s.kind === 'human' ? 'bot' : 'human';
    if (s.kind !== 'empty' && (formationProblems(s.units, this.st.room.summonCap).length || (s.kind === 'human' && unownedInFormation(s.units, this.owned).length))) {
      s.units = autoFormation(new Rng(Date.now() % 1_000_000_000), this.st.room.summonCap, this.allowedFor(s));
    }
    this.changed();
  }

  /** 사람 자리는 가진 카드만, 봇은 모든 카드 */
  private allowedFor(s: Seat): ReadonlySet<string> | undefined {
    return s.kind === 'human' ? this.owned : undefined;
  }

  private changed(): void {
    this.save();
    this.drawMain();
  }

  private start(): void {
    if (roomProblems(this.st.room, this.st.seats, this.owned).length) return;
    this.save();
    const seed = Date.now() % 1_000_000_000;
    const { config, humans } = roomConfig(this.st.room, this.st.seats, seed);
    const n = this.st.room.series ?? 1;
    const series = n > 1 ? newSeries(n, structuredClone({ room: this.st.room, seats: this.st.seats })) : undefined;
    this.scene.start('field', { humans, seed, config, turnTime: this.st.room.turnTime ?? null, botLevel: this.st.room.botLevel ?? 'normal', series } satisfies FieldData);
  }

  // ─── 편성 ─────────────────────────────────────────

  private openEditor(i: number): void {
    this.editing = i;
    this.grid = gridFromUnits(this.st.seats[i].units);
    this.kept = JSON.stringify(this.grid);
    this.past = [];
    this.drawEditor();
  }

  /** 지금 칸들을 자리에 적고, 바뀌었으면 전 모습을 되돌리기에 남김 (30번까지) */
  private commit(): void {
    const now = JSON.stringify(this.grid);
    if (now !== this.kept) this.past = [...this.past.slice(-29), this.kept];
    this.kept = now;
    this.st.seats[this.editing].units = unitsFromGrid(this.grid);
    this.save();
  }

  private stepBack(): void {
    const last = this.past.pop();
    if (last === undefined) return;
    this.kept = last;
    this.grid = JSON.parse(last) as FormationGrid;
    this.commit();
    this.drawEditor();
  }

  private closeEditor(): void {
    this.commit();
    if (this.editOnly) {
      this.registry.set(ONLINE_UNITS_KEY, this.st.seats[0].units);
      this.scene.start(this.editOnly.back);
      return;
    }
    this.editor?.destroy();
    this.editor = null;
    this.drawMain();
  }

  private drawEditor(): void {
    this.editor?.destroy();
    const { width: W, height: H } = this.scale;
    const seat = this.st.seats[this.editing];
    const cap = this.st.room.summonCap;
    const parts: GameObjects.GameObject[] = [];
    parts.push(this.add.rectangle(0, 0, W, H, COLOR.bg, 1).setOrigin(0).setInteractive());
    parts.push(leather(this, 0, 0, W, H));
    parts.push(this.add.rectangle(0, 0, W, 64, 0x000000, 0.25).setOrigin(0));
    parts.push(seatStrip(this, 10, 10, 22, 44, this.seatNo(seat, this.editing)));
    parts.push(fitText(text(this, 38, 32, `${seat.name}의 편성`, 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), W - 220));
    parts.push(button(this, W - 150, 8, '완료', () => this.closeEditor(), { w: 138, h: 48, size: 21, align: 'center' }));
    if (seat.kind === 'human' && !this.editOnly) {
      parts.push(
        button(this, W - 300, 8, '불씨 보관소', () => {
          this.commit();
          this.scene.start('shop', { back: 'lobby' });
        }, { w: 140, h: 48, size: 19, align: 'center', color: 0x6a4a18 }),
      );
    }
    parts.push(
      text(this, 18, 72, `체스맨 최대 ${MAX_DEPLOY}장 · 한 팀 최대 3명. 혼자면 아무 칸이나(공격·방어 모두 자기 수치), 2명은 공격+방어, 3명은 공격+방어+지원`, 17, COLOR.muted, {
        wordWrap: { width: W - 36, useAdvancedWrap: true },
      }),
    );

    // 팀 4줄 × 자리 3칸
    const colX = (j: number) => 104 + j * 204;
    const boxW = 196;
    const rowY = (r: number) => 150 + r * 196;
    const boxH = 186;
    // 자리 머리표: 자리 색 띠 + 이름 + 전투에서 하는 일
    SLOT_ORDER.forEach((slot, j) => {
      parts.push(this.add.rectangle(colX(j), 120, boxW, 26, SLOT_COLORS[slot], 0.9).setOrigin(0));
      parts.push(text(this, colX(j) + boxW / 2, 133, SLOT_NAMES[slot], 19, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
    });
    const units = unitsFromGrid(this.grid);
    this.grid.forEach((row, r) => {
      const y = rowY(r);
      const members = row.filter((id): id is string => id !== null).map((id) => chessman(id));
      parts.push(text(this, 14, y + 6, `팀 ${r + 1}`, 21, COLOR.ink, { fontStyle: 'bold' }));
      if (members.length) {
        const two = members.every((m) => m.move === 2);
        const label = members.length === 1 ? '혼자' : `${members.length}명`;
        parts.push(text(this, 14, y + 40, `${label}\n이동\n${two ? '4면체 2개' : '6면체 1개'}`, 17, COLOR.muted, { lineSpacing: 4, wordWrap: { width: 90 } }));
      }
      SLOT_ORDER.forEach((slot, j) => parts.push(...this.slotBox(row[j], slot, colX(j), y, boxW, boxH, cap, () => this.openPicker(r, j), members.length === 1)));
    });

    // 합계와 문제
    const count = units.reduce((n, u) => n + u.members.length, 0);
    const by = rowY(4) + 4;
    parts.push(text(this, 18, by, `출전 ${count}/${MAX_DEPLOY}장 · 소환수치 합 ${formationCost(units)} · 상한 ${cap === null ? '무제한' : `1장당 ${cap}`}`, 19, COLOR.ink, { fontStyle: 'bold' }));
    const problems = [...formationProblems(units, cap), ...(units.length ? missingProblem(units, this.allowedFor(seat)) : [])];
    const last = problems.length ? null : trialSummary(units, this.st.room);
    if (problems.length) {
      const more = problems.length > 2 ? ` (그 밖에 ${problems.length - 2}가지)` : '';
      parts.push(text(this, 18, by + 32, problems.slice(0, 2).map((p) => `⚠ ${p}`).join('\n') + more, 17, BAD, { lineSpacing: 4, wordWrap: { width: W - 36, useAdvancedWrap: true } }));
    } else {
      const real = seat.kind === 'human' ? teamRecordLine(units) : null;
      parts.push(text(this, 18, by + 32, `✔ 이대로 출전할 수 있어요${real ? ` · 지금까지 ${real}` : ''}`, 17, '#9be37a', { fontStyle: 'bold' }));
      parts.push(fitText(text(this, 18, by + 60, last ?? '얼마나 센지 궁금하면 봇끼리 100판을 돌려 봐요', 17, last ? COLOR.gold : COLOR.muted), W - 36));
    }
    // 편성 시험 [제안 2026-12-27]: 봇에게 맡겨 100판. 센 편성 찾기 [제안 2026-12-28]: 쓸 수 있는 카드로 편성을 여럿 만들어 겨룸
    const part = Math.floor((W - 32 - 24) / 4);
    const redraw = () => this.editor && this.drawEditor();
    parts.push(button(this, 16, by + 92, last ? '시험 결과 보기' : '편성 시험', () => trialPanel(this, units, this.st.room, redraw), { w: part, h: 52, size: 19, align: 'center', color: 0x2f7d5a, disabled: problems.length > 0 }));
    parts.push(
      button(this, 24 + part, by + 92, '센 편성 찾기', () => {
        searchPanel(this, this.st.room, { allowed: this.allowedFor(seat), current: units }, (found) => {
          if (!this.editor) return;
          if (found) {
            this.grid = gridFromUnits(found);
            this.commit();
          }
          this.drawEditor();
        });
      }, { w: part, h: 52, size: 19, align: 'center', color: 0x1f5a6a }),
    );
    // 편성 주고받기 [제안 2026-12-28]: 주소·코드로 보내고, 받은 편성을 열어 봄
    parts.push(
      button(this, 40 + part * 3, by + 92, '주고받기', () => {
        const onUse = (got: UnitConfig[]) => {
          this.grid = gridFromUnits(structuredClone(got));
          this.commit();
          this.drawEditor();
        };
        exchangePanel(this, units, { owned: this.allowedFor(seat), room: this.st.room, onUse, onClose: redraw });
      }, { w: part, h: 52, size: 19, align: 'center', color: 0x6a4a18 }),
    );
    // 편성 성적 [제안 2026-12-30]: 써 본 편성마다 실제 판에서 몇 번 이겼나, 잘 맞은 편성을 다시 불러옴
    parts.push(
      button(this, 32 + part * 2, by + 92, '편성 성적', () => {
        teamLogPanel(this, { current: units, owned: this.allowedFor(seat) ?? null, onUse: (got) => load(got), onClose: redraw });
      }, { w: part, h: 52, size: 19, align: 'center', color: 0x46407a }),
    );

    // 내 편성 저장 칸 3개 [제안]: 칸 = 불러오기, 오른쪽 = 빈 칸이면 저장, 찬 칸이면 관리 (보기·이름·바꾸기·비우기, 2026-12-29)
    const load = (got: UnitConfig[]) => {
      this.grid = gridFromUnits(structuredClone(got));
      this.commit();
      this.drawEditor();
    };
    const sw = Math.floor((W - 32 - 2 * 8) / 3);
    const sy = H - 92 - 72;
    const key = formationKey(units);
    parts.push(text(this, 18, sy - 28, '내 편성 저장 칸 — 누르면 불러오기 · 「관리」에서 이름 붙이기', 17, COLOR.muted));
    loadFormations().forEach((f, k) => {
      const x = 16 + k * (sw + 8);
      const bw = sw - 68;
      const now = !!f && formationKey(f.units) === key;
      parts.push(button(this, x, sy, f ? slotName(f) : `칸 ${k + 1}`, () => f && load(f.units), { w: bw, h: 60, size: 19, align: 'center', labelY: 21, color: now ? 0x2f7d5a : f ? 0x6a4a18 : COLOR.subtle, disabled: !f }));
      const info = !f ? '비어 있음' : now ? '✔ 지금 편성' : `${countOf(f.units)}장 · 합 ${formationCost(f.units)}`;
      parts.push(fitText(text(this, x + bw / 2, sy + 44, info, 17, '#fff3d8', { stroke: '#2a1808', strokeThickness: 3 }).setOrigin(0.5).setAlpha(f ? 1 : 0.4), bw - 14));
      const side = { w: 64, h: 60, size: 17, align: 'center' as const, color: COLOR.subtle };
      if (f) parts.push(button(this, x + sw - 64, sy, '관리', () => slotPanel(this, k, { current: units, owned: this.allowedFor(seat), onLoad: load, onClose: redraw }), side));
      else {
        const save = () => {
          const next = loadFormations();
          next[k] = { name: '', units: structuredClone(units) };
          storeFormations(next);
          this.drawEditor();
        };
        parts.push(button(this, x + sw - 64, sy, '저장', save, { ...side, disabled: units.length === 0 }));
      }
    });
    // 아래 단추 넷
    const fw = Math.floor((W - 32 - 3 * 8) / 4);
    const foot = (n: number, label: string, go: () => void, color?: number, disabled = false) => parts.push(button(this, 16 + n * (fw + 8), H - 92, label, go, { w: fw, h: 72, size: 21, align: 'center', color, disabled }));
    foot(0, '자동 편성', () => load(autoFormation(new Rng(Date.now() % 1_000_000_000), cap, this.allowedFor(seat))), 0x2f6fd6);
    foot(1, '모두 비우기', () => load([]), COLOR.subtle, units.length === 0);
    foot(2, '↶ 되돌리기', () => this.stepBack(), COLOR.subtle, this.past.length === 0);
    foot(3, '완료', () => this.closeEditor());
    this.editor = this.add.container(0, 0, parts).setDepth(100);
  }

  /** 편성 칸 하나: 비었으면 「+ 넣기」, 차 있으면 카드 그림·이름·수치 */
  private slotBox(id: string | null, slot: Slot, x: number, y: number, w: number, h: number, cap: number | null, onTap: () => void, solo = false): GameObjects.GameObject[] {
    const out: GameObjects.GameObject[] = [];
    if (!id) {
      out.push(this.add.rectangle(x, y, w, h, 0x2a1a10, 0.9).setOrigin(0).setStrokeStyle(2, SLOT_COLORS[slot], 0.45));
      out.push(text(this, x + w / 2, y + h / 2 - 24, '+', 44, SLOT_INK[slot], { fontStyle: 'bold' }).setOrigin(0.5));
      out.push(text(this, x + w / 2, y + h / 2 + 16, `${SLOT_NAMES[slot]} 넣기`, 18, SLOT_INK[slot], { fontStyle: 'bold' }).setOrigin(0.5));
      out.push(text(this, x + w / 2, y + h / 2 + 44, SLOT_ROLES[slot], 17, COLOR.muted).setOrigin(0.5));
    } else {
      const c = chessman(id);
      out.push(this.add.rectangle(x, y, w, h, COLOR.panelDark).setOrigin(0));
      out.push(...chessmanPortrait(this, id, x, y, w, 112));
      // 그림 위 왼쪽에 자리 표 (혼자면 공격·방어 모두)
      const tag = solo ? '혼자 · 공격+방어' : `${SLOT_NAMES[slot]} 자리`;
      const tagText = text(this, x + 10, y + 6, tag, 17, '#ffffff', { fontStyle: 'bold' });
      out.push(this.add.rectangle(x + 4, y + 4, tagText.width + 12, 26, solo ? 0x6a4a18 : SLOT_COLORS[slot], 0.92).setOrigin(0), tagText);
      out.push(fitText(text(this, x + 8, y + 116, personalName(c.name), 19, COLOR.ink, { fontStyle: 'bold' }), w - 16));
      // 이 자리에서 쓰는 수치는 자리 색으로 크게, 나머지는 흐리게
      const used: Slot[] = solo ? ['attack', 'defense'] : [slot];
      const statOf: Record<Slot, [string, number]> = { attack: ['공', c.attack], defense: ['방', c.defense], intellect: ['지', c.intellect] };
      let sx = x + 8;
      for (const s of SLOT_ORDER) {
        const on = used.includes(s);
        const t = text(this, sx, y + 141, `${statOf[s][0]}${statOf[s][1]}`, on ? 19 : 17, on ? SLOT_INK[s] : COLOR.muted, { fontStyle: on ? 'bold' : 'normal' });
        out.push(t);
        sx += t.width + 10;
      }
      out.push(text(this, sx, y + 142, `이${c.move}`, 17, COLOR.muted));
      const over = !withinCap(c, cap);
      out.push(text(this, x + 8, y + 163, `소환수치 ${summonCost(c)}${over ? ' 초과' : ''}`, 17, over ? BAD : COLOR.gold, { fontStyle: 'bold' }));
      out.push(this.add.rectangle(x, y, w, h).setOrigin(0).setStrokeStyle(2, over ? 0xff6a5a : ATTR_COLORS[c.attribute]));
      // 아래 자리 색 띠
      out.push(this.add.rectangle(x, y + h - 5, w, 5, solo ? 0x6a4a18 : SLOT_COLORS[slot]).setOrigin(0));
    }
    const hit = this.add.rectangle(x, y, w, h, 0x000000, 0).setOrigin(0).setInteractive({ useHandCursor: true });
    onPress(hit, () => onTap());
    out.push(hit);
    return out;
  }

  // ─── 체스맨 고르기 ────────────────────────────────

  private openPicker(r: number, j: number): void {
    this.picker?.destroy();
    const { width: W, height: H } = this.scale;
    const cap = this.st.room.summonCap;
    const current = this.grid[r][j];
    const used = new Set(this.grid.flat().filter((id): id is string => id !== null));
    const full = used.size >= MAX_DEPLOY && !current;
    const slot = SLOT_ORDER[j];
    const human = this.st.seats[this.editing].kind === 'human';

    const parts: GameObjects.GameObject[] = [];
    parts.push(this.add.rectangle(0, 0, W, H, COLOR.bg, 1).setOrigin(0).setInteractive());
    const list = this.add.container(0, 0);
    parts.push(list);
    // 머리 줄은 목록 위에 덮음 (밀어 올린 카드가 비치지 않게)
    parts.push(this.add.rectangle(0, 0, W, PICK_TOP - 8, COLOR.bg).setOrigin(0).setInteractive());
    const head = text(this, 18, 30, `팀 ${r + 1} · ${SLOT_NAMES[slot]} 자리`, 26, SLOT_INK[slot], { fontStyle: '900' }).setOrigin(0, 0.5);
    parts.push(head, fitText(text(this, 30 + head.width, 32, `(${SLOT_ROLES[slot]})`, 18, COLOR.muted).setOrigin(0, 0.5), W - 190 - head.width));
    parts.push(button(this, W - 130, 8, '닫기', () => this.closePicker(), { w: 118, h: 48, size: 20, align: 'center', color: COLOR.subtle }));
    const note = full ? `체스맨이 이미 ${MAX_DEPLOY}장이에요. 다른 칸을 비우고 넣어 주세요` : cap === null ? '기본은 소환수치 낮은 순 · 상한 없음' : `기본은 소환수치 낮은 순 · 1장당 ${cap} 이하만 고를 수 있어요`;
    parts.push(fitText(text(this, 18, 62, note, 17, full ? BAD : COLOR.muted), W - 36));
    // 거르기 줄 [제안]: 속성 · 정렬 · 쓸 수 있는 것만 · (있으면) 이 자리 비우기
    const again = () => {
      this.pickFind = bar.text();
      this.openPicker(r, j);
    };
    const bar = findBar(this, 12, 144, W - 24, { value: this.pickFind, onChange: (q) => ((this.pickFind = q), fill()) });
    parts.push(bar.box);
    const bw = Math.floor((W - 24 - 24) / 4);
    const small = { h: 48, size: 17, align: 'center' as const };
    parts.push(button(this, 12, 88, `${attrLabel(this.pickAttr)} ▶`, () => ((this.pickAttr = nextAttr(this.pickAttr)), again()), { ...small, w: bw, color: this.pickAttr === null ? COLOR.subtle : 0x6a4a18 }));
    parts.push(button(this, 20 + bw, 88, `정렬 · ${SORTS[this.pickSort].name} ▶`, () => ((this.pickSort = (this.pickSort + 1) % SORTS.length), again()), { ...small, w: bw, color: this.pickSort === 0 ? COLOR.subtle : 0x6a4a18 }));
    parts.push(button(this, 28 + bw * 2, 88, this.pickUsable ? '✔ 쓸 수 있는 것' : '쓸 수 있는 것만', () => ((this.pickUsable = !this.pickUsable), again()), { ...small, w: bw, color: this.pickUsable ? 0x6a4a18 : COLOR.subtle }));
    if (current) parts.push(button(this, 36 + bw * 3, 88, '이 자리 비우기', () => this.choose(r, j, null), { ...small, w: bw, color: 0xb23a48 }));

    // 사람 자리는 가진 카드를 앞에
    const why = (c: ChessmanDef): string => {
      if (!withinCap(c, cap)) return '상한 초과';
      if (used.has(c.id) && c.id !== current) return '출전 중';
      if (full) return `${MAX_DEPLOY}장 꽉 참`;
      if (human && !this.owned.has(c.id)) return '없는 카드';
      return '';
    };
    const sorted = [...CHESSMEN].sort((a, b) => (human ? Number(!this.owned.has(a.id)) - Number(!this.owned.has(b.id)) : 0) || summonCost(a) - summonCost(b));
    const left = (W - (PICK_COLS * PICK_W + (PICK_COLS - 1) * PICK_GAP)) / 2;
    // 찾는 말을 칠 때마다 목록만 다시 그림 (칸은 그대로 두어 자판이 내려가지 않게)
    const fill = () => {
      list.removeAll(true);
      const shown = findChessmen(filterCards(sorted, this.pickAttr, this.pickSort).filter((c) => !this.pickUsable || !why(c) || c.id === current), this.pickFind);
      bar.setCount(shown.length);
      if (!shown.length) {
        const hidden = this.pickFind ? findChessmen(CHESSMEN, this.pickFind).length : 0;
        const none = hidden ? `「${this.pickFind}」 ${hidden}명은 거르기에 가려졌어요` : this.pickFind ? `「${this.pickFind}」에 맞는 체스맨이 없어요` : '조건에 맞는 체스맨이 없어요';
        list.add(fitText(text(this, W / 2, PICK_TOP + 60, none, 20, COLOR.muted).setOrigin(0.5), W - 40));
      }
      shown.forEach((f, i) => {
        const c = f.c;
        const x = left + (i % PICK_COLS) * (PICK_W + PICK_GAP);
        const y = PICK_TOP + Math.floor(i / PICK_COLS) * (PICK_H + PICK_GAP);
        list.add(this.pickCard(c, x, y, slot, c.id === current, why(c), foundNote(f), () => this.choose(r, j, c.id)));
      });
      const rows = Math.ceil(shown.length / PICK_COLS);
      this.maxScroll = Math.max(0, PICK_TOP + rows * (PICK_H + PICK_GAP) + 24 - H);
      this.pickList = list;
      this.setScroll(0);
    };
    fill();
    this.picker = this.add.container(0, 0, parts).setDepth(200);
  }

  private pickCard(c: ChessmanDef, x: number, y: number, slot: Slot, selected: boolean, reason: string, note: string | null, onPick: () => void): GameObjects.Container {
    const parts: GameObjects.GameObject[] = [this.add.rectangle(0, 0, PICK_W, PICK_H, COLOR.panelDark).setOrigin(0)];
    parts.push(...chessmanPortrait(this, c.id, 0, 0, PICK_W, 140));
    parts.push(this.add.rectangle(PICK_W - 8, 8, 56, 24, ATTR_COLORS[c.attribute]).setOrigin(1, 0).setStrokeStyle(1, COLOR.outline));
    parts.push(text(this, PICK_W - 36, 20, ATTRIBUTE_NAMES[c.attribute], 14, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
    parts.push(fitText(text(this, 10, 146, c.name, 18, COLOR.ink, { fontStyle: 'bold' }), PICK_W - 20));
    // 이 자리에서 쓰는 수치를 앞에 크게
    const key = { attack: `공격 ${c.attack}`, defense: `방어 ${c.defense}`, intellect: `지력 ${c.intellect}` }[slot];
    parts.push(text(this, 10, 172, key, 20, COLOR.gold, { fontStyle: '900' }));
    parts.push(text(this, PICK_W - 10, 174, `소환 ${summonCost(c)}`, 17, COLOR.ink, { fontStyle: 'bold' }).setOrigin(1, 0));
    parts.push(fitText(text(this, 10, 204, note ?? `공${c.attack} 방${c.defense} 지${c.intellect} 이${c.move}`, 17, note ? '#8fd3ff' : COLOR.muted), PICK_W - 16));
    if (reason) {
      parts.push(this.add.rectangle(0, 0, PICK_W, PICK_H, 0x000000, 0.62).setOrigin(0));
      parts.push(text(this, PICK_W / 2, 70, reason, 22, '#ffffff', { fontStyle: '900', stroke: '#000000', strokeThickness: 5 }).setOrigin(0.5));
    }
    parts.push(this.add.rectangle(0, 0, PICK_W, PICK_H).setOrigin(0).setStrokeStyle(selected ? 4 : 1, selected ? COLOR.goldN : COLOR.line));
    const hit = this.add.rectangle(0, 0, PICK_W, PICK_H, 0x000000, 0).setOrigin(0);
    if (!reason) {
      hit.setInteractive({ useHandCursor: true });
      // 밀어서 넘기는 중이면 고르지 않음
      onPress(hit, () => !this.drag?.moved && onPick());
    }
    parts.push(hit);
    return this.add.container(x, y, parts);
  }

  private choose(r: number, j: number, id: string | null): void {
    this.grid[r][j] = id;
    this.commit();
    this.closePicker();
    this.drawEditor();
  }

  private closePicker(): void {
    this.picker?.destroy();
    this.picker = null;
    this.pickList = null;
    this.pickFind = '';
  }

  private setScroll(v: number): void {
    this.scrollY = Math.max(0, Math.min(this.maxScroll, v));
    this.pickList?.setY(-this.scrollY);
  }
}
