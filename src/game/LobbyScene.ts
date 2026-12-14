import { GameObjects, Scene } from 'phaser';
import {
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
  CUSTOM_HANDS,
  ITEMS,
  ITEM_IDS,
  MANNER_BANNED,
  roomRule,
  toggleCustomItem,
  Rng,
  SLOT_ORDER,
  SUMMON_CAPS,
  TURN_TIMES,
  BOT_LEVELS,
  BOT_LEVEL_NAMES,
  autoFormation,
  SERIES_LENGTHS,
  newSeries,
  ownedIds,
  unownedInFormation,
  chessman,
  defaultSeats,
  formationCost,
  formationProblems,
  gridFromUnits,
  mapById,
  roomConfig,
  roomProblems,
  seatsForMode,
  summonCost,
  unitsFromGrid,
  withinCap,
  type ChessmanDef,
  type FormationGrid,
  type RoomSettings,
  type Seat,
  type SeatKind,
  type Slot,
  type UnitConfig,
} from '../rules';
import { bannerChip, leather } from './chrome';
import { assetId } from './assets';
import { loadFormations, loadLobby, loadSave, storeFormations, storeLobby } from './save';
import type { FieldData } from './FieldScene';
import { ONLINE_UNITS_KEY } from './net';
import { chessmanFace, chessmanPortrait } from './portrait';
import { ATTR_COLORS, COLOR, PLAYER_COLORS, button, fitText, personalName, text } from './theme';

/** 대기방 설정을 판이 끝나고 돌아와도 그대로 두려고 registry에 보관 */
export const LOBBY_KEY = 'lobby-state';

interface LobbyState {
  room: RoomSettings;
  seats: Seat[];
}

const SLOT_NAMES: Record<Slot, string> = { attack: '공격', defense: '방어', intellect: '지력' };
const KIND_NAMES: Record<SeatKind, string> = { human: '사람', bot: '봇', empty: '빈 자리' };
const KIND_COLORS: Record<SeatKind, number> = { human: COLOR.button, bot: 0x2f6fd6, empty: COLOR.subtle };
const NEXT_KIND: Record<SeatKind, SeatKind> = { human: 'bot', bot: 'empty', empty: 'human' };
const BAD = '#ff8a7a';

/** 고르기 목록 카드 */
const PICK_COLS = 3;
const PICK_W = 222;
const PICK_H = 236;
const PICK_GAP = 12;
const PICK_TOP = 146;

/**
 * 대기방 (원작 화면 흐름의 대기방, docs/game-design.md 3·5·14절):
 * 방 정보(맵·소환수치 상한·룰) + 플레이어 칸 8개(사람·봇·빈 자리, 각자 체스맨 편성) → 전투 시작.
 * 한 기기에서 여러 명이 할 때는 사람 칸을 여러 개 두면 됨. 온라인 대기실·채팅은 서버 단계에서.
 */
/** 온라인 대기방에서 편성만 빌려 쓸 때 */
interface EditFor {
  units: UnitConfig[];
  cap: number | null;
  name: string;
  /** 완료를 누르면 돌아갈 장면 */
  back: string;
}

export class LobbyScene extends Scene {
  private st!: LobbyState;
  private main!: GameObjects.Container;
  private editor: GameObjects.Container | null = null;
  private picker: GameObjects.Container | null = null;
  private pickList: GameObjects.Container | null = null;
  /** 편성 중인 자리와 칸 (팀 4줄 × 공격·방어·지력) */
  private editing = 0;
  private owned: ReadonlySet<string> = new Set();
  private editOnly: EditFor | null = null;
  private grid: FormationGrid = [];
  private scrollY = 0;
  private maxScroll = 0;
  private drag: { y: number; start: number; moved: boolean } | null = null;

  constructor() {
    super('lobby');
  }

  create(data?: { editFor?: EditFor }): void {
    // 온라인 대기방에서 편성만 하러 왔으면: 내 자리 하나만 두고 편성 창을 바로 엶
    this.editOnly = data?.editFor ?? null;
    const saved = this.editOnly ? undefined : ((this.registry.get(LOBBY_KEY) as LobbyState | undefined) ?? loadLobby(Date.now() % 1_000_000_000) ?? undefined);
    this.st = this.editOnly
      ? { room: { ...DEFAULT_ROOM, summonCap: this.editOnly.cap }, seats: [{ kind: 'human', name: this.editOnly.name, units: structuredClone(this.editOnly.units), side: 0 }] }
      : (saved ?? { room: { ...DEFAULT_ROOM }, seats: defaultSeats(Date.now() % 1_000_000_000) });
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
      [`맵 · ${room.randomMap ? '무작위 (시작할 때 정함)' : map.name}`, () => this.cycleMap()],
      [`소환수치 상한 · ${capText}`, () => this.cycleCap()],
      [`룰 · ${roomRule(room).name}`, () => this.cycleRule()],
      [`턴 제한 시간 · ${turnText}`, () => this.cycleTurnTime()],
      [`봇 실력 · ${BOT_LEVEL_NAMES[room.botLevel ?? 'normal']}`, () => this.cycleBotLevel()],
      [`상대와 전투 · ${room.noBattle ? '없음 (달리기만, 수문장은 싸움)' : '있음'}`, () => this.toggleNoBattle()],
    ];
    settings.forEach(([label, go], i) => {
      // 사용자 지정 룰이면 룰 줄 오른쪽에 카드 고르기 단추
      const split = i === 3 && room.rule === 'custom';
      // 봇 실력 줄 오른쪽에 연전 판 수 [제안]
      const seriesRow = i === 5;
      c.add(button(this, 12, 102 + i * 60, `${label}   ▶`, go, { w: split || seriesRow ? W - 254 : W - 24, h: 52, color: COLOR.subtle, size: 19 }));
      if (seriesRow) {
        const n = room.series ?? 1;
        c.add(button(this, W - 232, 102 + i * 60, n === 1 ? '연전 · 한 판만' : `연전 · ${n}판`, () => this.cycleSeries(), { w: 220, h: 52, size: 19, align: 'center', color: n === 1 ? COLOR.subtle : 0x6a4a18 }));
      }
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

  /** 팀전이면 편 색, 개인전이면 자리 색 (판 위 말 색과 같음) */
  private seatColor(s: Seat, i: number): number {
    return this.st.room.mode === 'solo' ? PLAYER_COLORS[i] : PLAYER_COLORS[s.side];
  }

  private seatRow(s: Seat, i: number, y: number, team: boolean): void {
    const c = this.main;
    const W = this.scale.width;
    const empty = s.kind === 'empty';
    const row: GameObjects.GameObject[] = [];
    row.push(this.add.rectangle(12, y, W - 24, 84, COLOR.panelDark, empty ? 0.5 : 0.92).setOrigin(0).setStrokeStyle(1, COLOR.line));
    row.push(bannerChip(this, 20, y + 8, 40, 68, this.seatColor(s, i), false).setAlpha(empty ? 0.4 : 1));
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
      row.push(text(this, 198, y + 60, problems.length ? '⚠ 편성을 고쳐 주세요' : `${count}장 · 팀 ${s.units.length} · 합 ${formationCost(s.units)}`, 17, problems.length ? BAD : COLOR.muted, { fontStyle: 'bold' }));
      row.push(button(this, W - 150, y + 14, '편성', () => this.openEditor(i), { w: 132, h: 56, size: 21, align: 'center' }));
    }
    c.add(row);
  }

  private cycleMap(): void {
    // 맵 1 → … → 맵 6 → 무작위 → 맵 1
    const room = this.st.room;
    const i = MAPS.findIndex((m) => m.id === room.mapId);
    if (room.randomMap) {
      room.randomMap = false;
      room.mapId = MAPS[0].id;
    } else if (i === MAPS.length - 1) room.randomMap = true;
    else room.mapId = MAPS[i + 1].id;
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

  /** 사용자 지정 룰: 카드 21종 켜기·끄기, 시작 손패 장수 (기획서 14절 「사용자 지정(카드별 켜기·끄기)」) */
  private drawCards(): void {
    this.editor?.destroy();
    const { width: W, height: H } = this.scale;
    const room = this.st.room;
    const on = new Set(roomRule(room).itemPool);
    const parts: GameObjects.GameObject[] = [];
    parts.push(this.add.rectangle(0, 0, W, H, COLOR.bg, 1).setOrigin(0).setInteractive());
    parts.push(leather(this, 0, 0, W, H));
    parts.push(this.add.rectangle(0, 0, W, 64, 0x000000, 0.25).setOrigin(0));
    parts.push(text(this, 18, 32, '사용자 지정 룰', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    parts.push(button(this, W - 150, 8, '완료', () => this.closeCards(), { w: 138, h: 48, size: 21, align: 'center' }));
    parts.push(fitText(text(this, 18, 76, `카드를 눌러 켜고 끔 · 켠 카드 ${on.size}종만 판에 나옴`, 17, COLOR.muted, { fontStyle: 'bold' }), W - 36));

    // 카드 21장: 3줄씩 7단
    const cols = 3;
    const gap = 8;
    const top = 106;
    const bottom = H - 196;
    const cw = Math.floor((W - 24 - gap * (cols - 1)) / cols);
    const ch = Math.min(150, Math.floor((bottom - top - gap * 6) / 7));
    ITEMS.forEach((it, k) => {
      const x = 12 + (k % cols) * (cw + gap);
      const y = top + Math.floor(k / cols) * (ch + gap);
      const lit = on.has(it.id);
      const bg = this.add.rectangle(x, y, cw, ch, lit ? 0x3a2a14 : 0x1a1410, lit ? 0.95 : 0.7).setOrigin(0).setStrokeStyle(lit ? 3 : 1, lit ? 0xf2c14e : COLOR.line);
      bg.setInteractive({ useHandCursor: true }).on('pointerup', () => {
        this.st.room = toggleCustomItem(this.st.room, it.id);
        this.save();
        this.drawCards();
      });
      parts.push(bg);
      const key = assetId.item(it.id);
      const pic = ch - 44;
      if (this.textures.exists(key)) {
        const img = this.add.image(x + cw / 2, y + 6 + pic / 2, key);
        img.setScale(Math.min(pic / img.height, (cw - 12) / img.width)).setAlpha(lit ? 1 : 0.3);
        parts.push(img);
      } else parts.push(this.add.rectangle(x + cw / 2, y + 6 + pic / 2, pic * 0.7, pic, 0x5a4a30, lit ? 1 : 0.3));
      parts.push(fitText(text(this, x + cw / 2, y + ch - 34, it.name, 17, lit ? COLOR.ink : COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5, 0), cw - 10));
      parts.push(text(this, x + cw - 8, y + 6, lit ? '켬' : '끔', 17, lit ? '#ffe08a' : BAD, { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 }).setOrigin(1, 0));
    });

    // 아래: 한꺼번에 바꾸기 + 시작 손패
    const set = (ids: readonly string[]) => {
      this.st.room = { ...this.st.room, customItems: ITEM_IDS.filter((i) => ids.includes(i)) };
      this.save();
      this.drawCards();
    };
    const bw = Math.floor((W - 24 - gap * 2) / 3);
    parts.push(button(this, 12, H - 180, '모두 켜기', () => set(ITEM_IDS), { w: bw, h: 52, size: 19, align: 'center', color: COLOR.subtle }));
    parts.push(button(this, 12 + bw + gap, H - 180, '매너전처럼', () => set(ITEM_IDS.filter((i) => !MANNER_BANNED.includes(i))), { w: bw, h: 52, size: 19, align: 'center', color: COLOR.subtle }));
    parts.push(button(this, 12 + (bw + gap) * 2, H - 180, '모두 끄기', () => set([]), { w: bw, h: 52, size: 19, align: 'center', color: COLOR.subtle }));
    const hand = room.customHand ?? 3;
    parts.push(
      button(this, 12, H - 110, `시작 손패 · ${hand}장   ▶`, () => {
        const i = CUSTOM_HANDS.indexOf(hand);
        this.st.room = { ...this.st.room, customHand: CUSTOM_HANDS[(i + 1) % CUSTOM_HANDS.length] };
        this.save();
        this.drawCards();
      }, { w: W - 24, h: 60, size: 21, color: COLOR.subtle }),
    );
    if (on.size === 0) parts.push(text(this, W / 2, H - 196, '⚠ 카드를 1종 이상 켜야 시작할 수 있습니다', 17, BAD, { fontStyle: 'bold' }).setOrigin(0.5, 1));
    this.editor = this.add.container(0, 0, parts).setDepth(50);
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
    this.drawEditor();
  }

  private commit(): void {
    this.st.seats[this.editing].units = unitsFromGrid(this.grid);
    this.save();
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
    parts.push(this.add.rectangle(14, 10, 14, 44, this.seatColor(seat, this.editing)).setOrigin(0));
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
      text(this, 18, 72, `체스맨 최대 ${MAX_DEPLOY}장 · 한 팀 최대 3명. 혼자면 아무 칸이나, 2명은 공격+방어, 3명은 공격+방어+지력`, 17, COLOR.muted, {
        wordWrap: { width: W - 36, useAdvancedWrap: true },
      }),
    );

    // 팀 4줄 × 자리 3칸
    const colX = (j: number) => 104 + j * 204;
    const boxW = 196;
    const rowY = (r: number) => 150 + r * 196;
    const boxH = 186;
    SLOT_ORDER.forEach((slot, j) => parts.push(text(this, colX(j) + boxW / 2, 136, SLOT_NAMES[slot], 18, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0.5)));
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
      SLOT_ORDER.forEach((slot, j) => parts.push(...this.slotBox(row[j], slot, colX(j), y, boxW, boxH, cap, () => this.openPicker(r, j))));
    });

    // 합계와 문제
    const count = units.reduce((n, u) => n + u.members.length, 0);
    const by = rowY(4) + 4;
    parts.push(text(this, 18, by, `출전 ${count}/${MAX_DEPLOY}장 · 소환수치 합 ${formationCost(units)} · 상한 ${cap === null ? '무제한' : `1장당 ${cap}`}`, 19, COLOR.ink, { fontStyle: 'bold' }));
    const problems = formationProblems(units, cap);
    if (problems.length) {
      parts.push(text(this, 18, by + 32, problems.slice(0, 3).map((p) => `⚠ ${p}`).join('\n'), 17, BAD, { lineSpacing: 4, wordWrap: { width: W - 36, useAdvancedWrap: true } }));
    } else parts.push(text(this, 18, by + 32, '✔ 이대로 출전할 수 있어요', 17, '#9be37a', { fontStyle: 'bold' }));

    // 내 편성 저장 칸 3개 [제안]: 왼쪽 = 불러오기, 오른쪽 = 지금 편성 저장
    const slots = loadFormations();
    const sw = Math.floor((W - 32 - 2 * 8) / 3);
    const sy = H - 92 - 72;
    parts.push(text(this, 18, sy - 28, '내 편성 저장 칸 — 칸을 누르면 불러오기, 「저장」은 지금 편성을 그 칸에', 17, COLOR.muted));
    slots.forEach((f, k) => {
      const x = 16 + k * (sw + 8);
      const info = f ? `${f.reduce((n, u) => n + u.members.length, 0)}장 · 합 ${formationCost(f)}` : '비어 있음';
      parts.push(
        button(this, x, sy, `칸 ${k + 1} · ${info}`, () => {
          if (!f) return;
          this.grid = gridFromUnits(structuredClone(f));
          this.commit();
          this.drawEditor();
        }, { w: sw - 68, h: 60, size: 17, align: 'center', color: f ? 0x6a4a18 : COLOR.subtle, disabled: !f }),
      );
      parts.push(
        button(this, x + sw - 64, sy, '저장', () => {
          const units = unitsFromGrid(this.grid);
          if (units.length === 0) return;
          const next = loadFormations();
          next[k] = structuredClone(units);
          storeFormations(next);
          this.drawEditor();
        }, { w: 64, h: 60, size: 17, align: 'center', color: COLOR.subtle }),
      );
    });
    parts.push(
      button(
        this,
        16,
        H - 92,
        '자동 편성',
        () => {
          this.grid = gridFromUnits(autoFormation(new Rng(Date.now() % 1_000_000_000), cap, this.allowedFor(seat)));
          this.commit();
          this.drawEditor();
        },
        { w: 220, h: 72, size: 22, align: 'center', color: 0x2f6fd6 },
      ),
    );
    parts.push(
      button(
        this,
        250,
        H - 92,
        '모두 비우기',
        () => {
          this.grid = gridFromUnits([]);
          this.commit();
          this.drawEditor();
        },
        { w: 200, h: 72, size: 22, align: 'center', color: COLOR.subtle },
      ),
    );
    parts.push(button(this, 464, H - 92, '완료', () => this.closeEditor(), { w: W - 480, h: 72, size: 24, align: 'center' }));
    this.editor = this.add.container(0, 0, parts).setDepth(100);
  }

  /** 편성 칸 하나: 비었으면 「+ 넣기」, 차 있으면 카드 그림·이름·수치 */
  private slotBox(id: string | null, slot: Slot, x: number, y: number, w: number, h: number, cap: number | null, onTap: () => void): GameObjects.GameObject[] {
    const out: GameObjects.GameObject[] = [];
    if (!id) {
      out.push(this.add.rectangle(x, y, w, h, 0x2a1a10, 0.9).setOrigin(0).setStrokeStyle(2, COLOR.line, 0.7));
      out.push(text(this, x + w / 2, y + h / 2 - 16, '+', 44, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
      out.push(text(this, x + w / 2, y + h / 2 + 26, `${SLOT_NAMES[slot]} 넣기`, 17, COLOR.muted).setOrigin(0.5));
    } else {
      const c = chessman(id);
      out.push(this.add.rectangle(x, y, w, h, COLOR.panelDark).setOrigin(0));
      out.push(...chessmanPortrait(this, id, x, y, w, 112));
      out.push(fitText(text(this, x + 8, y + 116, personalName(c.name), 19, COLOR.ink, { fontStyle: 'bold' }), w - 16));
      out.push(fitText(text(this, x + 8, y + 142, `공${c.attack} 방${c.defense} 지${c.intellect} 이${c.move}`, 17, COLOR.muted), w - 16));
      const over = !withinCap(c, cap);
      out.push(text(this, x + 8, y + 163, `소환수치 ${summonCost(c)}${over ? ' 초과' : ''}`, 17, over ? BAD : COLOR.gold, { fontStyle: 'bold' }));
      out.push(this.add.rectangle(x, y, w, h).setOrigin(0).setStrokeStyle(2, over ? 0xff6a5a : ATTR_COLORS[c.attribute]));
    }
    const hit = this.add.rectangle(x, y, w, h, 0x000000, 0).setOrigin(0).setInteractive({ useHandCursor: true });
    hit.on('pointerup', onTap);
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
    parts.push(this.add.rectangle(0, 0, W, H, COLOR.bg, 0.97).setOrigin(0).setInteractive());
    const list = this.add.container(0, 0);
    parts.push(list);
    // 머리 줄은 목록 위에 덮음 (밀어 올린 카드가 비치지 않게)
    parts.push(this.add.rectangle(0, 0, W, PICK_TOP - 8, COLOR.bg).setOrigin(0).setInteractive());
    parts.push(text(this, 18, 30, `팀 ${r + 1} · ${SLOT_NAMES[slot]} 자리`, 26, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    parts.push(button(this, W - 130, 8, '닫기', () => this.closePicker(), { w: 118, h: 48, size: 20, align: 'center', color: COLOR.subtle }));
    const note = full ? `체스맨이 이미 ${MAX_DEPLOY}장이에요. 다른 칸을 비우고 넣어 주세요` : cap === null ? '소환수치 낮은 순 · 상한 없음' : `소환수치 낮은 순 · 1장당 ${cap} 이하만 고를 수 있어요`;
    parts.push(fitText(text(this, 18, 62, note, 17, full ? BAD : COLOR.muted), W - 36));
    if (current) {
      parts.push(
        button(this, 18, 88, '이 자리 비우기', () => this.choose(r, j, null), { w: 220, h: 48, size: 19, align: 'center', color: 0xb23a48 }),
      );
    }

    // 사람 자리는 가진 카드를 앞에
    const all = [...CHESSMEN].sort((a, b) => (human ? Number(!this.owned.has(a.id)) - Number(!this.owned.has(b.id)) : 0) || summonCost(a) - summonCost(b));
    const left = (W - (PICK_COLS * PICK_W + (PICK_COLS - 1) * PICK_GAP)) / 2;
    all.forEach((c, i) => {
      const x = left + (i % PICK_COLS) * (PICK_W + PICK_GAP);
      const y = PICK_TOP + Math.floor(i / PICK_COLS) * (PICK_H + PICK_GAP);
      let reason = '';
      if (!withinCap(c, cap)) reason = '상한 초과';
      else if (used.has(c.id) && c.id !== current) reason = '출전 중';
      else if (full) reason = `${MAX_DEPLOY}장 꽉 참`;
      else if (human && !this.owned.has(c.id)) reason = '없는 카드';
      list.add(this.pickCard(c, x, y, slot, c.id === current, reason, () => this.choose(r, j, c.id)));
    });
    const rows = Math.ceil(all.length / PICK_COLS);
    this.maxScroll = Math.max(0, PICK_TOP + rows * (PICK_H + PICK_GAP) + 24 - H);
    this.pickList = list;
    this.picker = this.add.container(0, 0, parts).setDepth(200);
    this.setScroll(0);
  }

  private pickCard(c: ChessmanDef, x: number, y: number, slot: Slot, selected: boolean, reason: string, onPick: () => void): GameObjects.Container {
    const parts: GameObjects.GameObject[] = [this.add.rectangle(0, 0, PICK_W, PICK_H, COLOR.panelDark).setOrigin(0)];
    parts.push(...chessmanPortrait(this, c.id, 0, 0, PICK_W, 140));
    parts.push(this.add.rectangle(PICK_W - 8, 8, 56, 24, ATTR_COLORS[c.attribute]).setOrigin(1, 0).setStrokeStyle(1, COLOR.outline));
    parts.push(fitText(text(this, 10, 146, c.name, 18, COLOR.ink, { fontStyle: 'bold' }), PICK_W - 20));
    // 이 자리에서 쓰는 수치를 앞에 크게
    const key = { attack: `공격 ${c.attack}`, defense: `방어 ${c.defense}`, intellect: `지력 ${c.intellect}` }[slot];
    parts.push(text(this, 10, 172, key, 20, COLOR.gold, { fontStyle: '900' }));
    parts.push(text(this, PICK_W - 10, 174, `소환 ${summonCost(c)}`, 17, COLOR.ink, { fontStyle: 'bold' }).setOrigin(1, 0));
    parts.push(fitText(text(this, 10, 204, `공${c.attack} 방${c.defense} 지${c.intellect} 이${c.move}`, 17, COLOR.muted), PICK_W - 16));
    if (reason) {
      parts.push(this.add.rectangle(0, 0, PICK_W, PICK_H, 0x000000, 0.62).setOrigin(0));
      parts.push(text(this, PICK_W / 2, 70, reason, 22, '#ffffff', { fontStyle: '900', stroke: '#000000', strokeThickness: 5 }).setOrigin(0.5));
    }
    parts.push(this.add.rectangle(0, 0, PICK_W, PICK_H).setOrigin(0).setStrokeStyle(selected ? 4 : 1, selected ? COLOR.goldN : COLOR.line));
    const hit = this.add.rectangle(0, 0, PICK_W, PICK_H, 0x000000, 0).setOrigin(0);
    if (!reason) {
      hit.setInteractive({ useHandCursor: true });
      // 밀어서 넘기는 중이면 고르지 않음
      hit.on('pointerup', () => !this.drag?.moved && onPick());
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
  }

  private setScroll(v: number): void {
    this.scrollY = Math.max(0, Math.min(this.maxScroll, v));
    this.pickList?.setY(-this.scrollY);
  }
}
