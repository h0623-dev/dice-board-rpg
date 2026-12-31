import { GameObjects, Scene } from 'phaser';
import { scanSquare } from './scanPanel';
import {
  BOT_LEVELS,
  DEFAULT_ROOM,
  rivalRecord,
  BOT_LEVEL_NAMES,
  HABIT_NAMES,
  habitOfUnits,
  MODE_NAMES,
  MODE_ORDER,
  Rng,
  RULE_ORDER,
  ITEM_IDS,
  SIDE_NAMES,
  SUMMON_CAPS,
  SERIES_LENGTHS,
  TURN_TIMES,
  autoFormation,
  resumeState,
  formationCost,
  formationProblems,
  mapById,
  readNameCard,
  type NameCard,
  ownedIds,
  roomRule,
  unownedInFormation,
  type OngoingGame,
  type RoomSettings,
  type UnitConfig,
} from '../rules';
import { mapPreview } from './mapPreview';

/** 온라인 방 봇은 서버가 두므로 어려움(계산이 많음)은 아직 빼 둠 [제안] */
const ONLINE_BOT_LEVELS = BOT_LEVELS.filter((l) => l !== 'hard');

import type { RoomView, SeatView } from '../net/protocol';
import { leather, sceneArt } from './chrome';
import { cardRulesPanel } from './cardRules';
import type { FieldData } from './FieldScene';
import { shareText } from './device';
import { mapChoices } from './myMaps';
import { ONLINE_UNITS_KEY, RoomSession, online, roomInviteUrl } from './net';
import { chatColor, chatText } from './OnlineLobbyScene';
import { loadOngoing, loadSave } from './save';
import { waitingAlone, warmGame } from './waitGame';
import { loadFriends, toggleFriend } from './friends';
import { heard, loadMutes, talkers } from './mutes';
import { askPromise } from './promise';
import { mutePanel } from './talkPanel';
import { myCardPanel, theirCardPanel } from './nameCard';
import { textInput, type TextField } from './textInput';
import { LOBBY_GAP, roomSpots } from './layout';
import { mapBanner, ruleChips, seatPanel, teamCards, teamFaces, type Chip } from './roomParts';
import { COLOR, PLAYER_COLORS, button, fitText, onPress, text } from './theme';
import { onBack } from './backKey';

const BUSY_NAMES = { game: '봇과 두는 중', replay: '기록 보는 중' } as const;
const BAD = '#ff8a8a';
const PAIR = 0x35528f;
const OK = '#9be37a';

/** 이 방의 자리 수 */
const roomLimit = (v: RoomView) => (v.settings.mode === '2v2' ? 4 : 6);

/** 온라인 대기방 [원작: 플레이어 목록 · 체스맨 정보 · 방 정보 · 준비/시작 · 채팅] */
export class OnlineRoomScene extends Scene {
  private session!: RoomSession;
  private off: (() => void) | null = null;
  private body!: GameObjects.Container;
  private owned: ReadonlySet<string> = new Set();
  private sentAuto = false;
  /** 이 기기에 남은 하던 판 (없으면 null) */
  private ongoing: OngoingGame | null = null;
  /** 하던 판을 두고 「새 판」을 처음 누른 시각 (두 번 눌러야 함) */
  private newArmed = 0;
  /** 내보내기·방장 주기는 두 번 눌러야 함: 처음 누른 자리·종류·시각 */
  private arm: { seat: number; kind: 'kick' | 'host'; at: number } | null = null;
  /** 사용자 지정 룰 카드 창 (열려 있으면 방 소식마다 새로 그림) */
  private cards: GameObjects.Container | null = null;
  private chatInput: TextField | null = null;
  private nameCard: GameObjects.Container | null = null;
  /** 방 설정·자리 창 (열려 있으면 방 소식마다 다시 그림) */
  private sheet: GameObjects.Container | null = null;
  private redraw: (() => void) | null = null;

  constructor() {
    super('online-room');
  }

  create(): void {
    const s = online.room;
    if (!s) return void this.scene.start('online');
    this.session = s;
    if (askPromise(this, () => this.leave())) return;
    this.sentAuto = false;
    this.newArmed = 0;
    const old = loadOngoing();
    this.ongoing = old && resumeState(old) ? old : null;
    s.setBusy(null);
    this.cards = null;
    this.nameCard = null;
    this.sheet = null;
    this.redraw = null;
    this.owned = ownedIds(loadSave());
    const { width: W, height: H } = this.scale;
    leather(this, 0, 0, W, H);
    sceneArt(this, 'screen-bg-lobby', 0x6a6068);
    this.body = this.add.container(0, 0);
    // 편성 창에서 돌아왔으면 그 편성을 보냄
    const units = this.registry.get(ONLINE_UNITS_KEY) as UnitConfig[] | undefined;
    if (units) {
      this.registry.remove(ONLINE_UNITS_KEY);
      s.send({ t: 'formation', units });
      this.sentAuto = true;
    }
    // 채팅 입력
    const input = textInput(this, 12, H - 164, W - 150, 56, { max: 200, placeholder: '방 안 채팅' });
    const sendChat = () => {
      const v = input.field.value.trim();
      if (v) s.send({ t: 'chat', text: v });
      input.field.value = '';
    };
    input.field.addEventListener('keydown', (e) => e.key === 'Enter' && sendChat());
    this.chatInput = input;
    button(this, W - 128, H - 164, '보내기', sendChat, { w: 116, h: 56, size: 19, align: 'center', color: COLOR.subtle });
    this.off = s.on(() => this.draw());
    // 부르기에 대한 대기실의 답(예: 그 사람이 나감)도 여기서 보임
    const lobby = online.lobby;
    const offLobby = lobby?.on(() => {
      if (!lobby.error) return;
      this.toast(lobby.error);
      lobby.error = '';
    });
    this.events.once('shutdown', () => {
      this.off?.();
      offLobby?.();
    });
    this.draw();
  }

  private draw(): void {
    const s = this.session;
    if (s.denied) {
      const why = s.denied;
      online.room?.close();
      online.room = null;
      this.registry.set('online-notice', why);
      return void this.scene.start('online');
    }
    // 판이 시작됨 (또는 진행 중인 판에 들어옴) → 판 화면으로
    if (s.game && !s.ended && (s.started || s.view?.phase === 'playing')) {
      s.started = false;
      return void this.scene.start('field', { humans: [], online: true } satisfies FieldData);
    }
    if (s.error) {
      this.toast(s.error);
      s.error = '';
    }
    this.body.removeAll(true);
    const v = s.view;
    const { width: W } = this.scale;
    const c = this.body;
    c.add(this.add.rectangle(0, 0, W, 64, 0x000000, 0.25).setOrigin(0));
    onBack(this, () => this.leave());
    c.add(button(this, 10, 8, '◀ 나가기', () => this.leave(), { w: 130, h: 48, color: COLOR.subtle, align: 'center', size: 18 }));
    if (!v) {
      const closed = s.status === 'closed';
      c.add(text(this, W / 2, 200, closed ? '방에 들어가지 못했어요' : '방에 들어가는 중…', 22, COLOR.ink).setOrigin(0.5));
      // 붙지 못하고 그만뒀으면 다시 해 볼 수 있게 [제안 2026-12-30]
      if (closed) {
        c.add(text(this, W / 2, 240, '인터넷을 확인하고 다시 해 주세요', 18, COLOR.muted).setOrigin(0.5));
        c.add(button(this, W / 2 - 130, 280, '다시 들어가기', () => {
          online.room?.close();
          online.room = new RoomSession(s.roomId, s.name, s.password);
          this.scene.restart();
        }, { w: 260, h: 64, size: 22, align: 'center' }));
      }
      return;
    }
    c.add(fitText(text(this, 156, 32, `${v.number}번 · ${v.title}${v.locked ? ' (비밀방)' : ''}`, 24, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), W - 420));
    c.add(text(this, W - 128, 32, s.status === 'open' ? (s.amHost() ? '방장' : '') : '다시 연결 중…', 18, s.status === 'open' ? COLOR.ink : BAD, { fontStyle: 'bold' }).setOrigin(1, 0.5));
    c.add(button(this, W - 116, 8, '초대', () => this.invite(), { w: 106, h: 48, size: 18, align: 'center', color: 0x1f5a6a }));
    // 처음 들어와 편성이 비었으면 가진 카드로 자동 편성
    const me = v.seats.find((x) => x.you);
    if (me && me.units.length === 0 && !this.sentAuto) {
      this.sentAuto = true;
      s.send({ t: 'formation', units: autoFormation(new Rng(Date.now() % 1_000_000_000), v.settings.summonCap, this.owned) });
    }
    this.drawMap(v);
    this.drawSeats(v);
    this.drawChatAndStart(v);
    this.redraw?.();
    if (this.cards) this.openCards(v);
  }

  /** 사용자 지정 룰 카드 창: 방장은 바꾸고, 다른 사람은 보기만 */
  private openCards(v: RoomView): void {
    this.cards?.destroy();
    if (v.settings.rule !== 'custom') return this.closeCards();
    const change = this.session.amHost() ? (next: RoomSettings) => this.session.send({ t: 'settings', settings: next }) : null;
    this.cards = cardRulesPanel(this, v.settings, () => this.closeCards(), change).setDepth(60);
    this.chatInput?.setVisible(false);
  }

  private closeCards(): void {
    this.cards?.destroy();
    this.cards = null;
    this.chatInput?.setVisible(true);
  }

  private readonly put = (o: GameObjects.GameObject | GameObjects.GameObject[]) => this.body.add(o);

  private set(next: Partial<RoomSettings>): void {
    const v = this.session.view;
    if (v) this.session.send({ t: 'settings', settings: { ...v.settings, ...next } });
  }

  private spots(v: RoomView): ReturnType<typeof roomSpots> {
    const seats = v.seats.slice(0, roomLimit(v));
    const others = seats.length - (seats.some((x) => x.you) ? 1 : 0);
    return roomSpots(this.scale.height, Math.ceil(others / 2));
  }

  /** 맵 그림과 룰 한 줄. 자세한 룰은 「방 설정」 창에서 */
  private drawMap(v: RoomView): void {
    const W = this.scale.width;
    const at = this.spots(v).map;
    const r = v.settings;
    const host = this.session.amHost();
    const choices: (string | null)[] = [...mapChoices(), null];
    const step = (d: 1 | -1) => {
      const next = choices[(choices.indexOf(r.randomMap ? null : r.mapId) + d + choices.length) % choices.length];
      this.set(next === null ? { randomMap: true } : { randomMap: false, mapId: next });
    };
    const note = [MODE_NAMES[r.mode], roomRule(r).name, r.summonCap === null ? '상한 없음' : `상한 ${r.summonCap}`, r.turnTime ? `${r.turnTime}초` : '시간 제한 없음', (r.series ?? 1) > 1 ? `연전 ${r.series}판` : '', r.noBattle ? '전투 없음' : ''].filter(Boolean).join(' · ');
    mapBanner(this, this.put, at.y, at.h, { mapId: r.mapId, random: !!r.randomMap, note, right: 178, ...(host ? { step } : {}) });
    this.put(button(this, W - 180, at.y + at.h - 62, host ? '방 설정' : '방 규칙', () => this.openSettings(v), { w: 156, h: 50, size: 21, align: 'center', color: PAIR }));
    // 화살표가 없는 사람은 그림 어디를 눌러도 미리보기
    if (!r.randomMap) this.put(onPress(this.add.rectangle(host ? 96 : 12, at.y, host ? W - 192 : W - 24, at.h - 72, 0, 0).setOrigin(0).setInteractive({ useHandCursor: true }), () => mapPreview(this, mapById(r.mapId))));
  }

  /** 방 설정 창: 여덟 칸. 방장은 누를 때마다 바꾸고, 다른 사람은 보기만 */
  private openSettings(v: RoomView): void {
    this.sheet?.destroy();
    this.chatInput?.setVisible(false);
    const { width: W, height: H } = this.scale;
    const host = this.session.amHost();
    const r = v.settings;
    const cycle = <T,>(list: readonly T[], now: T) => list[(list.indexOf(now) + 1) % list.length];
    const can = (go: () => void) => (host ? go : null);
    const n = r.series ?? 1;
    const chips: Chip[] = [
      ['경기 방식', MODE_NAMES[r.mode], can(() => this.set({ mode: cycle(MODE_ORDER, r.mode) })), r.mode !== 'solo'],
      ['룰', roomRule(r).name, can(() => this.set({ rule: cycle(RULE_ORDER, r.rule) })), r.rule !== DEFAULT_ROOM.rule],
      ['소환수치 상한', r.summonCap === null ? '무제한' : `1장당 ${r.summonCap} 이하`, can(() => this.set({ summonCap: cycle(SUMMON_CAPS, r.summonCap) })), r.summonCap !== null],
      ['턴 제한 시간', r.turnTime ? `${r.turnTime}초` : '없음', can(() => this.set({ turnTime: cycle(TURN_TIMES, r.turnTime ?? null) })), false],
      ['연전', n === 1 ? '한 판만' : `${n}판`, can(() => {
        const m = cycle<number>(SERIES_LENGTHS, n);
        this.set({ series: m === 1 ? undefined : m });
      }), n > 1],
      ['봇 실력', BOT_LEVEL_NAMES[r.botLevel ?? 'normal'], can(() => this.set({ botLevel: cycle(ONLINE_BOT_LEVELS, r.botLevel ?? 'normal') })), (r.botLevel ?? 'normal') !== 'normal'],
      ['상대와 전투', r.noBattle ? '없음' : '있음', can(() => this.set({ noBattle: !r.noBattle })), !!r.noBattle],
      ['관전', r.noWatch ? '막음' : '허용', can(() => this.set({ noWatch: !r.noWatch })), !!r.noWatch],
    ];
    const custom = r.rule === 'custom';
    const rule = text(this, 0, 0, roomRule(r).summary, 19, COLOR.muted, { align: 'center', wordWrap: { width: W - 120, useAdvancedWrap: true }, lineSpacing: 5 });
    const h = 88 + 4 * 72 + 20 + rule.height + 20 + (custom ? 78 : 0) + 96;
    const y0 = (H - h) / 2;
    const c = this.add.container(0, 0).setDepth(60);
    this.sheet = c;
    c.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.66).setOrigin(0).setInteractive().on('pointerdown', () => this.closeSheet()));
    c.add(this.add.rectangle(20, y0, W - 40, h, 0x24170e).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive());
    c.add(text(this, W / 2, y0 + 44, host ? '방 설정' : '방 규칙', 32, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
    ruleChips(this, (o) => c.add(o), chips, 40, y0 + 88, W - 80, 2);
    let y = y0 + 88 + 4 * 72 + 20;
    c.add(rule.setOrigin(0.5, 0).setPosition(W / 2, y));
    y += rule.height + 20;
    if (custom) c.add(button(this, 40, y, `카드 ${roomRule(r).itemPool.length}/${ITEM_IDS.length} ${host ? '고르기' : '보기'}`, () => (this.closeSheet(), this.openCards(v)), { w: W - 80, h: 64, size: 22, align: 'center', color: PAIR }));
    c.add(button(this, 40, y0 + h - 84, '닫기', () => this.closeSheet(), { w: W - 80, h: 66, size: 24, align: 'center', color: COLOR.subtle }));
    this.redraw = () => this.session.view && this.openSettings(this.session.view);
  }

  private closeSheet(): void {
    this.sheet?.destroy();
    this.sheet = null;
    this.redraw = null;
    this.chatInput?.setVisible(true);
  }

  private drawSeats(v: RoomView): void {
    const at = this.spots(v);
    const seats = v.seats.slice(0, roomLimit(v)).map((seat, i) => ({ seat, i }));
    const mine = seats.find(({ seat }) => seat.you);
    if (mine) this.myCard(mine.seat, mine.i, v, at.mine);
    else this.watching(at.mine);
    const cw = (this.scale.width - 24 - LOBBY_GAP) / 2;
    const empties = seats.filter(({ seat }) => seat.kind === 'empty').map(({ i }) => i);
    seats.filter((x) => x !== mine).forEach(({ seat, i }, k) => this.seatCell(seat, i, v, 12 + (k % 2) * (cw + LOBBY_GAP), at.seats.y + Math.floor(k / 2) * (at.seats.h + LOBBY_GAP), cw, at.seats.h, empties));
  }

  /** 내 기사단: 출전할 체스맨을 카드 그림으로 크게 */
  private myCard(seat: SeatView, i: number, v: RoomView, { y, h }: { y: number; h: number }): void {
    const [x, w] = [12, this.scale.width - 24];
    const team = v.settings.mode !== 'solo';
    seatPanel(this, this.put, x, y, w, h, team ? seat.side : i);
    const ok = this.formationOk(seat, v);
    this.put(fitText(text(this, x + 54, y + 28, seat.name, 26, '#ffffff', { fontStyle: '900' }).setOrigin(0, 0.5), 170));
    this.put(fitText(text(this, x + 236, y + 28, this.formationLine(seat, v), 19, ok ? '#f3e2c0' : BAD, { fontStyle: '700' }).setOrigin(0, 0.5), w - 236 - (team ? 250 : 130)));
    const card = readNameCard(seat.card);
    if (card) this.put(button(this, x + w - 112, y + 6, '명함', () => this.openCard(seat, card), { w: 102, h: 46, size: 19, align: 'center', color: COLOR.subtle }));
    if (team) this.put(button(this, x + w - 232, y + 6, SIDE_NAMES[seat.side], () => this.session.send({ t: 'side', seat: i }), { w: 112, h: 46, size: 19, align: 'center', color: PLAYER_COLORS[seat.side] }));
    const bx = x + w - 152;
    const [cy, ch] = [y + 60, h - 72];
    teamCards(this, this.put, seat.units, x + 24, bx - 12, cy, ch);
    this.put(button(this, bx, cy, '편성', () => this.editFormation(seat, v), { w: 142, h: ch, size: 28, align: 'center', color: PAIR }));
    this.put(onPress(this.add.rectangle(x + 14, cy, bx - x - 26, ch, 0, 0).setOrigin(0).setInteractive({ useHandCursor: true }), () => this.editFormation(seat, v)));
  }

  private watching({ y, h }: { y: number; h: number }): void {
    const W = this.scale.width;
    this.put(this.add.rectangle(12, y, W - 24, h, 0x160c06, 0.8).setOrigin(0).setStrokeStyle(2, COLOR.line));
    this.put(text(this, W / 2, y + h / 2 - 18, '구경하는 중이에요', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
    this.put(text(this, W / 2, y + h / 2 + 26, '판이 시작되면 함께 볼 수 있어요', 20, '#f3e2c0').setOrigin(0.5));
  }

  /** 다른 자리 한 칸: 이름과 준비 상태, 얼굴들. 누르면 그 자리에서 할 수 있는 일 */
  private seatCell(seat: SeatView, i: number, v: RoomView, x: number, y: number, w: number, h: number, empties: number[]): void {
    const host = this.session.amHost();
    const team = v.settings.mode !== 'solo';
    seatPanel(this, this.put, x, y, w, h, team ? seat.side : i, seat.kind === 'empty');
    if (seat.kind === 'empty') {
      const by = y + (h - 64) / 2;
      const bot = (k: number) => this.session.send({ t: 'seat-kind', seat: k, kind: 'bot' });
      if (!host || team) return void this.put(text(this, x + w / 2 + 6, y + h / 2, '기다리는 중…', 22, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
      const all = empties.length >= 2 && empties[0] === i;
      const bw = (w - 44) / 2;
      this.put(button(this, x + 24, by, '+ 봇', () => bot(i), { w: all ? bw : w - 36, h: 64, size: 23, align: 'center', color: COLOR.subtle }));
      if (all) this.put(button(this, x + 32 + bw, by, '모두 봇', () => empties.forEach(bot), { w: bw, h: 64, size: 22, align: 'center', color: COLOR.subtle }));
      return;
    }
    const human = seat.kind === 'human';
    const [state, tone] = !human
      ? [v.settings.botLevel === 'habit' && seat.units.length ? HABIT_NAMES[habitOfUnits(seat.units)] : '봇', COLOR.muted]
      : !seat.connected
        ? ['끊김', BAD]
        : seat.busy
          ? [BUSY_NAMES[seat.busy], '#ffe08a']
          : seat.host
            ? ['방장', COLOR.gold]
            : seat.ready
              ? ['준비 완료', OK]
              : ['준비 중', COLOR.muted];
    const tag = text(this, x + w - 14, y + 28, state, 19, tone, { fontStyle: '800' }).setOrigin(1, 0.5);
    this.put(tag);
    this.put(fitText(text(this, x + 54, y + 28, `${loadFriends().includes(seat.name) ? '★ ' : ''}${seat.name}`, 23, '#ffffff', { fontStyle: '800' }).setOrigin(0, 0.5), w - 82 - tag.width));
    const face = Math.min(48, h - 58);
    const fy = y + h - face - 7;
    teamFaces(this, this.put, seat.units, x + 24, fy, face);
    const record = human ? rivalRecord(loadSave(), seat.name) : null;
    const note = !this.formationOk(seat, v) ? this.formationLine(seat, v) : record;
    if (note) this.put(fitText(text(this, x + w - 14, fy + face / 2, note, 17, this.formationOk(seat, v) ? COLOR.muted : BAD, { fontStyle: 'bold' }).setOrigin(1, 0.5), w - 60 - seat.units.reduce((t, u) => t + u.members.length, 0) * (face + 3)));
    if (this.seatActs(seat, i, v).length) this.put(onPress(this.add.rectangle(x, y, w, h, 0, 0).setOrigin(0).setInteractive({ useHandCursor: true }), () => this.openSeat(i)));
  }

  /** 그 자리에 할 수 있는 일: 명함, 편 바꾸기, 방장 주기, 내보내기, 봇 빼기 */
  private seatActs(seat: SeatView, i: number, v: RoomView): [string, number, () => void][] {
    const host = this.session.amHost();
    const team = v.settings.mode !== 'solo';
    const acts: [string, number, () => void][] = [];
    const card = seat.kind === 'human' ? readNameCard(seat.card) : null;
    if (card) acts.push(['명함 보기', PAIR, () => (this.closeSheet(), this.openCard(seat, card))]);
    if (seat.kind === 'human') {
      const friend = loadFriends().includes(seat.name);
      acts.push([friend ? '친구 빼기' : '친구 넣기', COLOR.subtle, () => {
        this.toast(toggleFriend(seat.name) ? `★ ${seat.name} 님을 친구로 넣었어요` : `${seat.name} 님을 친구에서 뺐어요`);
        this.draw();
      }]);
    }
    if (seat.kind === 'human') acts.push(['말 가리기 · 신고', COLOR.subtle, () => (this.closeSheet(), this.openMutes(this.session.view?.seats.find((x) => x.you)?.name ?? ''))]);
    if (host && team && seat.kind === 'bot') acts.push([`${SIDE_NAMES[1 - seat.side]} 편으로`, PLAYER_COLORS[1 - seat.side], () => (this.closeSheet(), this.session.send({ t: 'side', seat: i }))]);
    if (host && seat.kind === 'human' && !seat.host && v.phase === 'waiting') {
      if (seat.connected) acts.push([this.armed(i, 'host') ? '정말 방장을 넘길까요?' : '방장 주기', this.armed(i, 'host') ? 0xb23a48 : COLOR.subtle, () => this.confirmTwice(i, 'host', seat.name)]);
      acts.push([this.armed(i, 'kick') ? '정말 내보낼까요?' : '내보내기', this.armed(i, 'kick') ? 0xb23a48 : COLOR.subtle, () => this.confirmTwice(i, 'kick', seat.name)]);
    }
    if (host && !team && seat.kind === 'bot') acts.push(['봇 빼기', COLOR.subtle, () => (this.closeSheet(), this.session.send({ t: 'seat-kind', seat: i, kind: 'empty' }))]);
    return acts;
  }

  /** 자리 창: 편성 그림과 할 수 있는 일들 */
  private openSeat(i: number): void {
    const v = this.session.view;
    const seat = v?.seats[i];
    this.sheet?.destroy();
    if (!v || !seat || seat.kind === 'empty' || seat.you) return this.closeSheet();
    this.chatInput?.setVisible(false);
    const { width: W, height: H } = this.scale;
    const acts = this.seatActs(seat, i, v);
    const h = 330 + acts.length * 76 + 78;
    const y0 = (H - h) / 2;
    const c = this.add.container(0, 0).setDepth(60);
    this.sheet = c;
    c.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.66).setOrigin(0).setInteractive().on('pointerdown', () => this.closeSheet()));
    c.add(this.add.rectangle(40, y0, W - 80, h, 0x24170e).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive());
    c.add(fitText(text(this, W / 2, y0 + 44, seat.name, 32, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5), W - 140));
    c.add(fitText(text(this, W / 2, y0 + 84, [seat.badge ? `「${seat.badge}」` : '', this.formationLine(seat, v)].filter(Boolean).join(' · '), 19, this.formationOk(seat, v) ? COLOR.ink : BAD, { fontStyle: 'bold' }).setOrigin(0.5), W - 140));
    teamCards(this, (o) => c.add(o), seat.units, 70, W - 60, y0 + 116, 190);
    acts.forEach(([label, color, go], k) => c.add(button(this, 70, y0 + 326 + k * 76, label, go, { w: W - 140, h: 66, size: 23, align: 'center', color })));
    c.add(button(this, 70, y0 + h - 80, '닫기', () => this.closeSheet(), { w: W - 140, h: 62, size: 22, align: 'center', color: COLOR.subtle }));
    this.redraw = () => this.openSeat(i);
  }

  /** 명함 창. 내 자리면 바꿀 수 있는 내 명함 */
  private openCard(seat: SeatView, card: NameCard): void {
    if (this.nameCard?.active) return;
    const toast = (msg: string) => this.toast(msg);
    this.nameCard = seat.you ? myCardPanel(this, { toast }) : theirCardPanel(this, { name: seat.name, badge: seat.badge ?? '', card }, { toast, onChange: () => this.draw() });
  }

  private armed(seat: number, kind: 'kick' | 'host'): boolean {
    return !!this.arm && this.arm.seat === seat && this.arm.kind === kind && Date.now() - this.arm.at < 4000;
  }

  /** 방장이 사람을 내보냄 [원작: 방장 강퇴] · 방장 넘기기 [제안]. 실수로 누르지 않게 4초 안에 한 번 더 눌러야 함 */
  private confirmTwice(seat: number, kind: 'kick' | 'host', name: string): void {
    if (!this.armed(seat, kind)) {
      this.arm = { seat, kind, at: Date.now() };
      this.toast(kind === 'kick' ? `${name} 님을 내보내려면 한 번 더 누르세요` : `${name} 님에게 방장을 넘기려면 한 번 더 누르세요`);
    } else {
      this.arm = null;
      this.session.send(kind === 'kick' ? { t: 'kick', seat } : { t: 'host', seat });
    }
    this.draw();
  }

  private formationLine(seat: SeatView, v: RoomView): string {
    const n = seat.units.reduce((t, u) => t + u.members.length, 0);
    if (n === 0) return '편성 없음';
    const problems = formationProblems(seat.units, v.settings.summonCap);
    return problems.length ? `⚠ ${problems[0]}` : `${n}장 · 팀 ${seat.units.length} · 합 ${formationCost(seat.units)}`;
  }

  private formationOk(seat: SeatView, v: RoomView): boolean {
    return seat.units.length > 0 && formationProblems(seat.units, v.settings.summonCap).length === 0;
  }

  private drawChatAndStart(v: RoomView): void {
    const W = this.scale.width;
    const s = this.session;
    const at = this.spots(v);
    const top = at.chat.y;
    const lineH = 28;
    // 구경꾼: 자리 없이 보는 사람 [원작: 관전]
    const watchers = v.spectators ?? [];
    // 연전 순위표 [제안]
    const sr = v.series;
    const seriesH = sr && sr.played > 0 ? 30 : 0;
    if (sr && sr.played > 0) {
      const done = sr.played >= sr.total;
      const head = done ? `연전 끝 (${sr.total}판)` : `연전 ${sr.played}/${sr.total}판`;
      this.body.add(fitText(text(this, 18, top, `${head} · ${sr.table.map((x) => `${x.place}. ${x.name} ${x.points}점`).join('  ')}`, 17, done ? COLOR.gold : '#ffe08a', { fontStyle: 'bold' }), W - 36));
    }
    // 혼자 기다리는 중이면 채팅 위에 「기다리며 봇과 두기」 한 줄
    const alone = s.status === 'open' && waitingAlone(v);
    const chatTop = (watchers.length ? top + 30 : top) + seriesH + (alone ? 66 : 0);
    if (alone) this.drawWarm(v, chatTop - 66);
    if (watchers.length) this.body.add(fitText(text(this, 18, top + seriesH, `구경 ${watchers.length}명 · ${watchers.join(', ')}`, 17, '#b8d4ff', { fontStyle: 'bold' }), W - 36));
    const fit = Math.max(1, Math.floor((at.chat.y + at.chat.h - chatTop) / lineH));
    const me = s.view?.seats.find((x) => x.you);
    const name = me?.name ?? s.name;
    // 다른 사람이 말했으면 채팅 오른쪽 위에 「말 가리기」 (겹치는 줄은 그만큼 좁게)
    const talked = s.chat.some((l) => !l.system && l.from !== name);
    const muted = loadMutes();
    s.chat.filter((l) => heard(l, name, muted)).slice(-fit).forEach((l, i) => this.body.add(fitText(text(this, 18, chatTop + i * lineH, chatText(l), 19, chatColor(l, name)), W - 36 - (talked && i * lineH < 50 ? 136 : 0))));
    if (talked) this.body.add(button(this, W - 138, chatTop, '말 가리기', () => this.openMutes(name), { w: 126, h: 48, size: 17, align: 'center', color: COLOR.subtle }));
    // 맨 아래: 방장은 시작, 나머지는 준비
    const mine = me && !me.host ? me : null;
    const myProblems = me ? [...formationProblems(me.units, v.settings.summonCap), ...unownedInFormation(me.units, this.owned).map((n) => `가지지 않은 카드 ${n}`)] : [];
    if (s.amHost()) {
      const waiting = v.seats.filter((x) => x.kind === 'human' && !x.host && !x.ready).map((x) => x.name);
      const humans = v.seats.filter((x) => x.kind !== 'empty').length;
      const why = myProblems[0] ?? (humans < 2 ? '2명 이상이어야 합니다 (봇을 넣어도 됨)' : waiting.length ? `준비를 기다리는 중: ${waiting.join(', ')}` : '');
      this.body.add(button(this, 20, at.start, why ? `시작 못 함 — ${why}` : '전투 시작!', () => s.send({ t: 'start' }), { w: W - 40, h: 84, size: why ? 20 : 34, align: 'center', disabled: !!why }));
    } else if (mine) {
      const why = myProblems[0] ?? '';
      this.body.add(
        button(this, 20, at.start, why ? `준비 못 함 — ${why}` : mine.ready ? '준비 취소' : '준비', () => s.send({ t: 'ready', ready: !mine.ready }), {
          w: W - 40,
          h: 84,
          size: why ? 20 : 34,
          align: 'center',
          color: mine.ready ? COLOR.subtle : 0x2f8a4a,
          disabled: !!why && !mine.ready,
        }),
      );
    }
  }

  /** 기다리며 하기 [제안 2026-12-30]: 방을 열어 둔 채 봇과 둠. 하던 판이 있으면 그 판부터 */
  private drawWarm(v: RoomView, y: number): void {
    const { width: W } = this.scale;
    const old = this.ongoing;
    const fresh = () => {
      const seed = Date.now() % 1_000_000_000;
      this.scene.start('field', { ...warmGame(v, seed, this.owned), seed, botLevel: v.settings.botLevel ?? 'normal' } satisfies FieldData);
    };
    const label = old ? '하던 판 이어 하며 기다리기' : '기다리며 봇과 두기';
    const go = old ? () => this.scene.start('field', { humans: old.humans, resume: old } satisfies FieldData) : fresh;
    const newW = old ? 120 : 0;
    const w = 300;
    this.body.add(fitText(text(this, 18, y + 27, '누가 들어오면 알려 드려요', 18, COLOR.gold).setOrigin(0, 0.5), W - 36 - w - newW - 16));
    this.body.add(button(this, W - 12 - newW - (old ? 8 : 0) - w, y, label, go, { w, h: 54, size: 19, align: 'center', color: 0x2f6fd6 }));
    if (!old) return;
    const armed = Date.now() - this.newArmed < 4000;
    this.body.add(
      button(this, W - 12 - newW, y, armed ? '정말 새 판' : '새 판', () => {
        if (Date.now() - this.newArmed < 4000) return fresh();
        this.newArmed = Date.now();
        this.toast('하던 판은 지워져요. 새 판을 하려면 한 번 더 누르세요');
        this.draw();
      }, { w: newW, h: 54, size: 18, align: 'center', color: armed ? 0xb23a48 : COLOR.subtle }),
    );
  }

  private openMutes(me: string): void {
    const v = this.session.view;
    this.closeCards();
    this.chatInput?.setVisible(false);
    const here = [...(v?.seats ?? []).filter((x) => x.kind === 'human').map((x) => x.name), ...(v?.spectators ?? [])];
    mutePanel(this, talkers(this.session.chat, here, me, loadMutes()), { change: () => this.draw(), complain: (name, reason) => this.session.send({ t: 'complain', name, reason }), close: () => this.chatInput?.setVisible(true) }).setDepth(70);
  }

  /** 편성은 혼자 하기 대기방의 편성 창을 빌려 씀 (가진 카드만, 저장 칸도 함께) */
  private editFormation(seat: SeatView, v: RoomView): void {
    this.scene.start('lobby', { editFor: { units: seat.units, cap: v.settings.summonCap, settings: v.settings, name: seat.name, back: 'online-room' } });
  }

  /**
   * 친구 부르기 [제안]: 옆 사람은 카메라로 무늬를 비추고 (2026-12-30), 대기실에 있는 사람(친구 먼저)은 이름을 눌러 부르고,
   * 멀리 있는 사람에게는 주소를 보냄 (휴대폰은 공유 창, 아니면 복사). 주소를 열면 이 방으로 바로 들어옴
   */
  private invite(): void {
    const v = this.session.view;
    if (!v) return;
    const lobby = online.lobby;
    const inRoom = () => {
      const now = this.session.view;
      return new Set(now ? [...now.seats.filter((x) => x.kind === 'human').map((x) => x.name), ...(now.spectators ?? [])] : []);
    };
    let here = inRoom();
    const friends = loadFriends();
    const people = lobby && lobby.status === 'open' ? lobby.users.filter((u) => u !== lobby.name && !here.has(u)) : [];
    people.sort((a, b) => Number(friends.includes(b)) - Number(friends.includes(a)) || a.localeCompare(b));
    const { width: W, height: H } = this.scale;
    const size = people.length ? 420 : 540;
    const head = 76 + size + 56;
    const rows = people.slice(0, Math.min(8, Math.floor((H - 32 - head - 44 - 96) / 62)));
    const called = new Set<string>();
    this.closeCards();
    this.chatInput?.setVisible(false);
    const c = this.add.container(0, 0).setDepth(70);
    // 새로 들어온 사람을 바로 알려 줌
    const off = this.session.on(() => {
      const now = inRoom();
      const fresh = [...now].filter((n) => !here.has(n));
      here = now;
      if (fresh.length && say.active) fitText(say.setScale(1).setText(`${fresh.join(', ')} 님이 들어왔어요 · 지금 ${now.size}명`).setColor('#9be37a'), W - 80);
    });
    c.once('destroy', off);
    const close = () => {
      c.destroy();
      this.chatInput?.setVisible(true);
    };
    c.add(this.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive().on('pointerdown', close));
    const boxH = head + (rows.length ? 44 + rows.length * 62 : 0) + 96;
    const y0 = (H - boxH) / 2;
    c.add(this.add.rectangle(20, y0, W - 40, boxH, COLOR.panelDark).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive());
    c.add(text(this, 40, y0 + 36, '친구 부르기', 24, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    c.add(button(this, W - 132, y0 + 12, '닫기', close, { w: 96, h: 48, size: 18, align: 'center', color: COLOR.subtle }));
    const square = scanSquare(this, W / 2, y0 + 76, size, roomInviteUrl(this.session));
    if (square) c.add(square);
    const say = text(this, W / 2, y0 + 76 + size + 30, `옆 사람 휴대폰의 카메라로 비추면 이 방에 들어와요${v.locked ? ' (비밀번호도 들어 있음)' : ''}`, 19, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5);
    c.add(fitText(say, W - 80));
    if (rows.length) c.add(text(this, 40, y0 + head + 18, '대기실에서 부르기', 19, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    rows.forEach((name, i) => {
      const y = y0 + head + 40 + i * 62;
      const isFriend = friends.includes(name);
      c.add(fitText(text(this, 40, y + 26, `${isFriend ? '★ ' : ''}${name}`, 20, COLOR.ink, { fontStyle: isFriend ? 'bold' : 'normal' }).setOrigin(0, 0.5), W - 260));
      const b = button(this, W - 196, y, '부르기', () => {
        if (called.has(name)) return;
        called.add(name);
        lobby!.send({ t: 'invite', to: name, roomId: v.id, ...(this.session.password ? { password: this.session.password } : {}) });
        b.setAlpha(0.5);
        this.toast(`${name} 님을 불렀어요`);
      }, { w: 160, h: 52, size: 18, align: 'center', color: 0x2f6fd6 });
      c.add(b);
    });
    c.add(button(this, 40, y0 + boxH - 82, '멀리 있는 사람에게 주소 보내기 ↗', () => void this.shareInvite(), { w: W - 80, h: 64, size: 20, align: 'center', color: 0x1f5a6a, onRelease: true }));
  }

  private async shareInvite(): Promise<void> {
    const v = this.session.view;
    if (!v) return;
    const lock = v.locked ? ' (비밀번호도 주소에 들어 있어요)' : '';
    const how = await shareText('굴려라 기사단 초대', `「굴려라 기사단」 ${v.number}번 방 「${v.title}」에서 함께해요!`, roomInviteUrl(this.session));
    if (how === 'copied') this.toast(`초대 주소를 복사했습니다${lock}`);
    else if (how === 'failed') this.toast('주소를 복사하지 못했습니다');
  }

  private leave(): void {
    online.room?.close();
    online.room = null;
    this.scene.start('online');
  }

  private toast(msg: string): void {
    const W = this.scale.width;
    const t = fitText(text(this, W / 2, this.scale.height - 200, msg, 20, '#ffffff', { fontStyle: 'bold', backgroundColor: '#1c120aee', padding: { x: 14, y: 10 } }).setOrigin(0.5).setDepth(1100), W - 40);
    this.tweens.add({ targets: t, alpha: 0, delay: 2200, duration: 400, onComplete: () => t.destroy() });
  }
}
