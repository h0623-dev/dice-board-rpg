import { GameObjects, Scene } from 'phaser';
import { scanSquare } from './scanPanel';
import {
  BOT_LEVELS,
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
import { leather } from './chrome';
import { cardRulesPanel } from './cardRules';
import type { FieldData } from './FieldScene';
import { shareText } from './device';
import { mapChoices, mapLabel } from './myMaps';
import { ONLINE_UNITS_KEY, RoomSession, online, roomInviteUrl } from './net';
import { chatColor, chatText } from './OnlineLobbyScene';
import { loadOngoing, loadSave } from './save';
import { waitingAlone, warmGame } from './waitGame';
import { loadFriends } from './friends';
import { heard, loadMutes, talkers } from './mutes';
import { mutePanel } from './talkPanel';
import { myCardPanel, theirCardPanel } from './nameCard';
import { textInput, type TextField } from './textInput';
import { seatStrip } from './seatMark';
import { COLOR, PLAYER_COLORS, button, fitText, onPress, text } from './theme';
import { onBack } from './backKey';

const BUSY_NAMES = { game: '봇과 두는 중', replay: '기록 보는 중' } as const;
const BAD = '#ff8a8a';
const OK = '#9be37a';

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

  constructor() {
    super('online-room');
  }

  create(): void {
    const s = online.room;
    if (!s) return void this.scene.start('online');
    this.session = s;
    this.sentAuto = false;
    this.newArmed = 0;
    const old = loadOngoing();
    this.ongoing = old && resumeState(old) ? old : null;
    s.setBusy(null);
    this.cards = null;
    this.nameCard = null;
    this.owned = ownedIds(loadSave());
    const { width: W, height: H } = this.scale;
    leather(this, 0, 0, W, H);
    this.body = this.add.container(0, 0);
    // 편성 창에서 돌아왔으면 그 편성을 보냄
    const units = this.registry.get(ONLINE_UNITS_KEY) as UnitConfig[] | undefined;
    if (units) {
      this.registry.remove(ONLINE_UNITS_KEY);
      s.send({ t: 'formation', units });
      this.sentAuto = true;
    }
    // 채팅 입력
    const input = textInput(this, 12, H - 160, W - 150, 56, { max: 200, placeholder: '방 안 채팅' });
    const sendChat = () => {
      const v = input.field.value.trim();
      if (v) s.send({ t: 'chat', text: v });
      input.field.value = '';
    };
    input.field.addEventListener('keydown', (e) => e.key === 'Enter' && sendChat());
    this.chatInput = input;
    button(this, W - 128, H - 160, '보내기', sendChat, { w: 116, h: 56, size: 19, align: 'center' });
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
    this.drawSettings(v);
    this.drawSeats(v);
    this.drawChatAndStart(v);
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

  private drawSettings(v: RoomView): void {
    const { width: W } = this.scale;
    const host = this.session.amHost();
    const r = v.settings;
    const team = r.mode !== 'solo';
    const set = (next: Partial<RoomSettings>) => this.session.send({ t: 'settings', settings: { ...r, ...next } });
    const cycle = <T,>(list: readonly T[], now: T) => list[(list.indexOf(now) + 1) % list.length];
    const next = (n: number): Partial<RoomSettings> => {
      const m = cycle<number>(SERIES_LENGTHS, n);
      return { series: m === 1 ? undefined : m };
    };
    // 사용자 지정 룰은 카드 고르기 창이 있어 온라인에서는 아직 빼 둠
    const rows: [string, () => void][] = [
      [`경기 방식 · ${MODE_NAMES[r.mode]}${team ? ` (${SIDE_NAMES[0]} 대 ${SIDE_NAMES[1]})` : ''}`, () => set({ mode: cycle(MODE_ORDER, r.mode) })],
      [
        `맵 · ${r.randomMap ? '무작위' : mapLabel(r.mapId)}`,
        () => {
          const next = cycle<string | null>([...mapChoices(), null], r.randomMap ? null : r.mapId);
          set(next === null ? { randomMap: true } : { randomMap: false, mapId: next });
        },
      ],
      [`소환수치 상한 · ${r.summonCap === null ? '무제한' : `1장당 ${r.summonCap} 이하`} · 룰 · ${roomRule(r).name}`, () => set({ summonCap: cycle(SUMMON_CAPS, r.summonCap) })],
      [`턴 제한 · ${r.turnTime ? `${r.turnTime}초` : '없음'} · 봇 · ${BOT_LEVEL_NAMES[r.botLevel ?? 'normal']} · 전투 ${r.noBattle ? '없음' : '있음'} · 관전 ${r.noWatch ? '막음' : '허용'}`, () => set({ turnTime: cycle(TURN_TIMES, r.turnTime ?? null) })],
    ];
    // 사용자 지정 룰이면 상한·룰 줄 오른쪽에 카드 단추 (방장은 고르기, 다른 사람은 보기)
    const custom = r.rule === 'custom';
    const cardW = 176;
    rows.forEach(([label, go], i) => {
      const y = 76 + i * 58;
      const split = custom && i === 2;
      const seriesRow = i === 1;
      // 맵 줄: 미리보기 단추 [제안] (무작위면 없음, 누구나 볼 수 있음)
      const preview = seriesRow && !r.randomMap;
      const prevW = 116;
      const w = (split || seriesRow ? W - 24 - cardW - 8 : W - 24) - (preview ? prevW + 8 : 0);
      if (host) this.body.add(button(this, 12, y, `${label}   ▶`, go, { w, h: 50, color: COLOR.subtle, size: 18 }));
      else this.body.add(fitText(text(this, 20, y + 14, label, 18, COLOR.ink), w - 16));
      // 맵 줄 오른쪽: 연전 판 수 [제안] (방장은 바꾸고, 다른 사람은 보기만)
      if (preview) this.body.add(button(this, W - 12 - cardW - 8 - prevW, y, '미리보기', () => mapPreview(this, mapById(r.mapId)), { w: prevW, h: 50, size: 17, align: 'center' }));
      if (seriesRow) {
        const n = r.series ?? 1;
        const label = n === 1 ? '연전 · 한 판만' : `연전 · ${n}판`;
        if (host) this.body.add(button(this, W - 12 - cardW, y, label, () => set(next(n)), { w: cardW, h: 50, size: 17, align: 'center', color: n === 1 ? COLOR.subtle : 0x6a4a18 }));
        else this.body.add(text(this, W - 12 - cardW / 2, y + 25, label, 18, n === 1 ? COLOR.muted : COLOR.gold, { fontStyle: 'bold' }).setOrigin(0.5));
      }
      if (split) this.body.add(button(this, W - 12 - cardW, y, `카드 ${roomRule(r).itemPool.length}/${ITEM_IDS.length} ${host ? '고르기' : '보기'}`, () => this.openCards(v), { w: cardW, h: 50, size: 17, align: 'center' }));
    });
    if (host) {
      // 작은 단추: 룰 · 봇 실력 · 전투 · 관전
      const y = 76 + rows.length * 58;
      const bw = (W - 24 - 24) / 4;
      this.body.add(button(this, 12, y, `룰 바꾸기`, () => set({ rule: cycle(RULE_ORDER, r.rule) }), { w: bw, h: 48, size: 17, align: 'center', color: COLOR.subtle }));
      this.body.add(button(this, 20 + bw, y, `봇 실력`, () => set({ botLevel: cycle(ONLINE_BOT_LEVELS, r.botLevel ?? 'normal') }), { w: bw, h: 48, size: 17, align: 'center', color: COLOR.subtle }));
      this.body.add(button(this, 28 + bw * 2, y, r.noBattle ? '전투 켜기' : '전투 끄기', () => set({ noBattle: !r.noBattle }), { w: bw, h: 48, size: 17, align: 'center', color: COLOR.subtle }));
      this.body.add(button(this, 36 + bw * 3, y, r.noWatch ? '관전 허용' : '관전 막기', () => set({ noWatch: !r.noWatch }), { w: bw, h: 48, size: 17, align: 'center', color: COLOR.subtle }));
    }
  }

  private seatTop(): number {
    return 76 + 5 * 58 + 6;
  }

  private drawSeats(v: RoomView): void {
    const { width: W } = this.scale;
    const host = this.session.amHost();
    const team = v.settings.mode !== 'solo';
    const limit = team ? (v.settings.mode === '2v2' ? 4 : 6) : 6;
    const top = this.seatTop();
    const rowH = 70;
    const save = loadSave();
    v.seats.slice(0, limit).forEach((seat, i) => {
      const y = top + i * (rowH + 6);
      this.body.add(this.add.rectangle(12, y, W - 24, rowH, seat.you ? 0x3a2a14 : COLOR.panelDark).setOrigin(0).setStrokeStyle(seat.you ? 2 : 1, seat.you ? COLOR.goldN : COLOR.line));
      this.body.add(seatStrip(this, 12, y, 22, rowH, team ? seat.side : i));
      if (seat.kind === 'empty') {
        this.body.add(text(this, 40, y + rowH / 2, '빈 자리', 19, COLOR.muted).setOrigin(0, 0.5));
        if (host && !team) this.body.add(button(this, W - 156, y + 11, '봇 넣기', () => this.session.send({ t: 'seat-kind', seat: i, kind: 'bot' }), { w: 136, h: 48, size: 18, align: 'center', color: COLOR.subtle }));
        // 빈자리가 둘 이상이면 첫 빈자리에 「빈자리 모두 봇」 [제안]
        const empties = v.seats.slice(0, limit).flatMap((x, k) => (x.kind === 'empty' ? [k] : []));
        if (host && !team && empties.length >= 2 && empties[0] === i)
          this.body.add(button(this, W - 316, y + 11, '빈자리 모두 봇', () => empties.forEach((k) => this.session.send({ t: 'seat-kind', seat: k, kind: 'bot' })), { w: 152, h: 48, size: 17, align: 'center', color: 0x1f5a6a }));
        return;
      }
      const tags = [seat.kind === 'bot' ? (v.settings.botLevel === 'habit' && seat.units.length ? `봇 · ${HABIT_NAMES[habitOfUnits(seat.units)]}` : '봇') : '', seat.host ? '방장' : '', seat.you ? '나' : '', seat.kind === 'human' && !seat.connected ? '끊김' : '', seat.connected && !seat.you && seat.busy ? BUSY_NAMES[seat.busy] : '', seat.kind === 'human' && !seat.you ? rivalRecord(save, seat.name) ?? '' : ''].filter(Boolean).join(' · ');
      // 소환사 명함 [제안 2026-12-30]: 이름 쪽을 누르면 그 사람 명함
      const card = seat.kind === 'human' ? readNameCard(seat.card) : null;
      const who = fitText(text(this, 40, y + 10, `${seat.name}${seat.badge ? ` 「${seat.badge}」` : ''}${tags ? `  (${tags})` : ''}`, 20, COLOR.ink, { fontStyle: 'bold' }), W - 380 - (card ? 62 : 0));
      this.body.add(who);
      if (card) {
        this.body.add(text(this, 40 + who.displayWidth + 10, y + 12, '명함 ▸', 17, COLOR.gold, { fontStyle: 'bold' }));
        const hit = this.add.rectangle(36, y, W - 376, rowH, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true });
        this.body.add(onPress(hit, () => this.openCard(seat, card)));
      }
      this.body.add(fitText(text(this, 40, y + 40, this.formationLine(seat, v), 17, this.formationOk(seat, v) ? COLOR.muted : BAD), W - 380));
      // 방장 화면에서 남의 자리는 오른쪽에 단추 둘이 있어 준비 표시를 단추 왼쪽으로 좁게
      const crowded = host && seat.kind === 'human' && !seat.you && v.phase === 'waiting' && seat.connected;
      if (seat.kind === 'human' && !seat.host && crowded) this.body.add(text(this, W - 296, y + rowH / 2, seat.ready ? '✔' : '…', 24, seat.ready ? OK : COLOR.muted, { fontStyle: 'bold' }).setOrigin(1, 0.5));
      else if (seat.kind === 'human' && !seat.host) this.body.add(text(this, W - 330, y + rowH / 2, seat.ready ? '준비 완료' : '준비 중', 18, seat.ready ? OK : COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5));
      // 오른쪽 단추: 내 자리 = 편성, 방장 = 봇 빼기, 팀전 = 편 바꾸기
      let bx = W - 156;
      if (seat.you) this.body.add(button(this, bx, y + 11, '편성', () => this.editFormation(seat, v), { w: 136, h: 48, size: 19, align: 'center' }));
      else if (host && seat.kind === 'human' && !seat.host && v.phase === 'waiting') {
        const kickArmed = this.armed(i, 'kick');
        this.body.add(button(this, bx, y + 11, kickArmed ? '정말 내보냄' : '내보내기', () => this.confirmTwice(i, 'kick', seat.name), { w: 136, h: 48, size: 18, align: 'center', color: kickArmed ? 0xb23a48 : COLOR.subtle }));
        if (seat.connected) {
          const hostArmed = this.armed(i, 'host');
          this.body.add(button(this, bx - 132, y + 11, hostArmed ? '정말 넘김' : '방장 주기', () => this.confirmTwice(i, 'host', seat.name), { w: 124, h: 48, size: 17, align: 'center', color: hostArmed ? 0x8a5a1c : COLOR.subtle }));
        }
      } else if (host && seat.kind === 'bot' && !team) this.body.add(button(this, bx, y + 11, '봇 빼기', () => this.session.send({ t: 'seat-kind', seat: i, kind: 'empty' }), { w: 136, h: 48, size: 18, align: 'center', color: COLOR.subtle }));
      bx -= 132;
      if (team && (seat.you || (host && seat.kind === 'bot')))
        this.body.add(button(this, bx, y + 11, SIDE_NAMES[seat.side], () => this.session.send({ t: 'side', seat: i }), { w: 124, h: 48, size: 17, align: 'center', color: PLAYER_COLORS[seat.side] }));
    });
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
    const { width: W, height: H } = this.scale;
    const s = this.session;
    const team = v.settings.mode !== 'solo';
    const limit = team ? (v.settings.mode === '2v2' ? 4 : 6) : 6;
    const top = this.seatTop() + limit * 76 + 4;
    const lineH = 26;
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
    const fit = Math.max(1, Math.floor((H - 172 - chatTop) / lineH));
    const me = s.view?.seats.find((x) => x.you);
    const name = me?.name ?? s.name;
    // 다른 사람이 말했으면 채팅 오른쪽 위에 「말 가리기」 (겹치는 줄은 그만큼 좁게)
    const talked = s.chat.some((l) => !l.system && l.from !== name);
    const muted = loadMutes();
    s.chat.filter((l) => heard(l, name, muted)).slice(-fit).forEach((l, i) => this.body.add(fitText(text(this, 18, chatTop + i * lineH, chatText(l), 17, chatColor(l, name)), W - 36 - (talked && i * lineH < 50 ? 136 : 0))));
    if (talked) this.body.add(button(this, W - 138, chatTop, '말 가리기', () => this.openMutes(name), { w: 126, h: 48, size: 17, align: 'center', color: COLOR.subtle }));
    // 맨 아래: 방장은 시작, 나머지는 준비
    const mine = me && !me.host ? me : null;
    const myProblems = me ? [...formationProblems(me.units, v.settings.summonCap), ...unownedInFormation(me.units, this.owned).map((n) => `가지지 않은 카드 ${n}`)] : [];
    if (s.amHost()) {
      const waiting = v.seats.filter((x) => x.kind === 'human' && !x.host && !x.ready).map((x) => x.name);
      const humans = v.seats.filter((x) => x.kind !== 'empty').length;
      const why = myProblems[0] ?? (humans < 2 ? '2명 이상이어야 합니다 (봇을 넣어도 됨)' : waiting.length ? `준비를 기다리는 중: ${waiting.join(', ')}` : '');
      this.body.add(button(this, 12, H - 92, why ? `시작 못 함 — ${why}` : '전투 시작!', () => s.send({ t: 'start' }), { w: W - 24, h: 80, size: why ? 19 : 30, align: 'center', disabled: !!why }));
    } else if (mine) {
      const why = myProblems[0] ?? '';
      this.body.add(
        button(this, 12, H - 92, why ? `준비 못 함 — ${why}` : mine.ready ? '준비 취소' : '준비', () => s.send({ t: 'ready', ready: !mine.ready }), {
          w: W - 24,
          h: 80,
          size: why ? 19 : 30,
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
    mutePanel(this, talkers(this.session.chat, here, me, loadMutes()), { change: () => this.draw(), close: () => this.chatInput?.setVisible(true) }).setDepth(70);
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
