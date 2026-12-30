import { GameObjects, Scene } from 'phaser';
import { MAPS, STORY_MAPS, ORDERS, SIDE_NAMES, achievements, chessman, chessmanRanking, chronicleLine, humanWon, luckAverage, mapById, ownGame, rankTrend, trendWins, dailyCalendar, dayKey, prevDay, rivalRanking, RATE_MIN_GAMES, PARTNER_MIN_GAMES, partnerOf, mapStats, weekStats, withBadge, withOrder, findReplay, toggleKeep, keptReplays, replayConfig, replayToEnd, MAX_KEPT, type ChronicleEntry, type GameState, type ReplayRecord, type ReplaySave, type TrendPoint, type UnitConfig } from '../rules';
import { calm } from './calm';
import { bannerChip } from './chrome';
import { shareText } from './device';
import { signedIn } from './cloud';
import { serverUrl, shareReplay } from './net';
import { loadReplays, loadSave, storeReplays, storeSave } from './save';
import { chessmanFace } from './portrait';
import { dayText, resultCard } from './resultView';
import { sharePanel } from './sharePanel';
import { talePanel } from './talePanel';
import { duelInvite, duelScore } from './challenge';
import { bondLine, bondPanel } from './bondPanel';
import { diceLine, dicePanel } from './dicePanel';
import { styleLine, stylePanel } from './stylePanel';
import { teamLogLine, teamLogPanel } from './teamLogPanel';
import { keepMyTeam, myTeam } from './myTeam';
import { sendDuel } from './challengePanel';
import { loadFriends, toggleFriend } from './friends';
import { lookBackLine, lookBackPanel, yearSeen } from './lookBackPanel';
import { myCardPanel, nameCardLine } from './nameCard';
import { mapPreview } from './mapPreview';
import { ATTR_COLORS, COLOR, button, fitText, text, onPress } from './theme';
import { fetchBattleArt } from './battleArt';
import { assetId } from './assets';
import { onBack } from './backKey';

const TOP = 84;

/** 최근 판 거르기 [제안]: 전체 → 온라인 → 혼자 (봇과) */
const FILTERS = [
  { name: '전체', keep: (_e: ChronicleEntry) => true },
  { name: '온라인', keep: (e: ChronicleEntry) => !!e.online },
  { name: '봇과 한 판', keep: (e: ChronicleEntry) => !e.online },
] as const;

/**
 * 내 연대기 [제안: 기획서 2-4절 엔딩 「이 기록이 내 연대기 화면에 쌓임」]:
 * 등유 지갑, 판 수·승리, 맵별 성적, 최근 판 기록(위아래로 밀어 봄). 이 기기에만 저장.
 */
export class ChronicleScene extends Scene {
  private list!: GameObjects.Container;
  private replays: ReplaySave = { version: 1, items: [] };
  private panel: GameObjects.Container | null = null;
  /** 판 시각 → 받아 둔 다시보기 주소 (같은 판을 두 번 올리지 않음) */
  private shared = new Map<string, string>();
  private scrollY = 0;
  private maxScroll = 0;
  private drag: { y: number; start: number; moved?: boolean } | null = null;

  /** 목록을 끌어 밀던 중이면 누르기로 치지 않음 */
  private get dragMoved(): boolean {
    return this.drag?.moved === true;
  }

  constructor() {
    super('chronicle');
  }

  create(data?: { toast?: string; scroll?: number; /** 열자마자 볼 돌아보기 (해) */ lookBack?: string }): void {
    const { width: W, height: H } = this.scale;
    const save = loadSave();
    this.replays = loadReplays();
    this.scrollY = 0;
    this.list = this.add.container(0, 0);
    let y = TOP + 12;
    const add = <T extends GameObjects.GameObject>(o: T): T => (this.list.add(o), o);

    // 요약: 지갑 · 판 수 · 승률
    const luck = luckAverage(save);
    const week = weekStats(save, new Date());
    const showWeek = week.games > 0 || week.lastGames > 0;
    add(this.add.rectangle(16, y, W - 32, 128 + (luck ? 40 : 0) + (showWeek ? 40 : 0), COLOR.panelDark).setOrigin(0).setStrokeStyle(2, COLOR.brass));
    add(text(this, 36, y + 34, save.name ? `소환사 ${save.name} · 등유 지갑` : '등유 지갑', 19, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    add(text(this, 36, y + 80, `${save.oil}`, 44, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    const rate = save.games ? Math.round((save.wins / save.games) * 100) : 0;
    add(text(this, W - 36, y + 34, '지금까지', 19, COLOR.muted, { fontStyle: 'bold' }).setOrigin(1, 0.5));
    add(text(this, W - 36, y + 80, `${save.games}판 · ${save.wins}승 (${rate}%)`, 28, COLOR.ink, { fontStyle: 'bold' }).setOrigin(1, 0.5));
    // 주사위 운 평균 (최근 기록) [제안]
    if (luck) {
      const tone = luck.avg >= 60 ? '#7ddc6a' : luck.avg <= 40 ? '#ff7a6a' : COLOR.ink;
      add(text(this, 36, y + 140, `주사위 운 평균 (최근 ${luck.games}판)`, 18, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5));
      add(text(this, W - 36, y + 140, `${luck.avg} ${luck.avg >= 60 ? '· 운이 좋은 편' : luck.avg <= 40 ? '· 운이 나쁜 편' : '· 보통'}`, 20, tone, { fontStyle: 'bold' }).setOrigin(1, 0.5));
      y += 40;
    }
    // 이번 주 기록 [제안]: 월요일부터, 지난주와 나란히
    if (showWeek) {
      add(text(this, 36, y + 140, '이번 주', 18, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5));
      const last = week.lastGames ? ` · 지난주 ${week.lastGames}판 ${week.lastWins}승` : '';
      add(fitText(text(this, W - 36, y + 140, `${week.games}판 ${week.wins}승 · 등유 +${week.oil}${last}`, 20, COLOR.ink, { fontStyle: 'bold' }).setOrigin(1, 0.5), W - 180));
      y += 40;
    }
    y += 140;
    y = this.drawPartner(y, W, save, add);
    y = this.drawTrend(y, W, rankTrend(save), add);
    const cards = Object.values(save.cards).reduce((n, k) => n + k, 0);
    add(button(this, 16, y, `불씨 보관소 · 가진 카드 ${cards}장`, () => !this.dragMoved && this.scene.start('shop', { back: 'chronicle' }), { w: W - 32, h: 56, size: 20, align: 'center', color: 0x6a4a18 }));
    y += 68;
    add(button(this, 16, y, '프롤로그 다시 보기 · 이름 바꾸기', () => this.scene.start('prologue'), { w: W - 32, h: 52, size: 19, align: 'center', color: COLOR.subtle }));
    y += 72;

    // 기사단 고르기 [제안: 기획서 2-5절] — 차례 배너와 내 깃발 모양만 바뀜 (규칙 영향 없음)
    const mine = save.order === null ? null : ORDERS[save.order];
    add(fitText(text(this, 20, y, mine ? `내 기사단 · ${mine.name} — ${mine.motto}` : '내 기사단 (깃발과 차례 배너만 바뀜)', 19, COLOR.muted, { fontStyle: 'bold' }), W - 40));
    y += 34;
    const bw = Math.floor((W - 32 - 3 * 8) / 4);
    ORDERS.forEach((o, i) => {
      const x = 16 + i * (bw + 8);
      const on = save.order === i;
      add(this.add.rectangle(x, y, bw, 112, on ? 0x3a2a14 : 0x000000, on ? 0.95 : 0.22).setOrigin(0).setStrokeStyle(on ? 3 : 1, on ? COLOR.goldN : COLOR.line));
      add(bannerChip(this, x + bw / 2 - 22, y + 10, 44, 58, o.color, on, i));
      add(fitText(text(this, x + bw / 2, y + 88, o.name, 17, on ? COLOR.gold : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5), bw - 8));
      const hit = add(this.add.rectangle(x, y, bw, 112, 0xffffff, 0.001).setOrigin(0));
      onPress(hit.setInteractive({ useHandCursor: true }), () => {
        if (this.dragMoved) return;
        storeSave(withOrder(loadSave(), on ? null : i));
        this.scene.restart();
      });
    });
    y += 128;

    // 주사위 꾸미기 [제안 2026-12-29]: 칭호를 이루면 하나씩 열림
    add(button(this, 16, y, `${diceLine()} · 바꾸기`, () => {
      if (!this.dragMoved && !this.panel?.active) this.panel = dicePanel(this, () => this.scene.restart({ scroll: this.scrollY }));
    }, { w: W - 32, h: 56, size: 20, align: 'center', color: 0x6a4a18 }));
    y += 68;
    // 인연 이야기 [제안 2026-12-29]: 사연 있는 둘이 판에서 만나면 열림
    add(button(this, 16, y, bondLine(), () => {
      if (!this.dragMoved && !this.panel?.active) this.panel = bondPanel(this, () => this.scene.restart({ scroll: this.scrollY }));
    }, { w: W - 32, h: 56, size: 20, align: 'center', color: 0x6a3a4a }));
    y += 68;
    // 돌아보기 [제안 2026-12-30]: 달·해마다 둔 판을 책장처럼
    const back = lookBackLine();
    if (back) {
      add(button(this, 16, y, back, () => !this.dragMoved && this.openLookBack(), { w: W - 32, h: 56, size: 20, align: 'center', color: 0x7a3b1c }));
      y += 68;
    }
    // 편성 성적 [제안 2026-12-30]: 써 본 편성마다 이긴 판. 「쓰기」를 누르면 대기방 편성이 바뀜
    add(button(this, 16, y, teamLogLine(), () => {
      if (this.dragMoved || this.panel?.active) return;
      const onUse = (units: UnitConfig[]) => {
        keepMyTeam(this, units);
        this.toast('대기방의 내 편성으로 넣었어요');
      };
      this.panel = teamLogPanel(this, { current: myTeam(this), depth: 985, onUse, onClose: () => undefined });
    }, { w: W - 32, h: 56, size: 20, align: 'center', color: 0x2f5a3a }));
    y += 68;
    // 소환사 명함 [제안 2026-12-30]
    add(button(this, 16, y, nameCardLine(), () => {
      if (!this.dragMoved && !this.panel?.active) this.panel = myCardPanel(this, { toast: (msg) => this.toast(msg), onClose: () => this.scene.restart({ scroll: this.scrollY }) });
    }, { w: W - 32, h: 56, size: 20, align: 'center', color: 0x1f5a6a }));
    y += 68;
    // 내 버릇 · 내 그림자 [제안 2026-12-30]
    add(button(this, 16, y, styleLine(), () => {
      if (!this.dragMoved && !this.panel?.active) this.panel = stylePanel(this, () => this.scene.restart({ scroll: this.scrollY }));
    }, { w: W - 32, h: 56, size: 20, align: 'center', color: 0x46407a }));
    y += 76;

    // 칭호 [제안] (장식만): 3칸씩, 이룬 칭호는 금빛
    const feats = achievements(save, STORY_MAPS.map((m) => m.id));
    add(text(this, 20, y, `칭호 (${feats.filter((f) => f.now >= f.goal).length}/${feats.length}) · 이룬 칭호를 누르면 대표 칭호로 달아요`, 19, COLOR.muted, { fontStyle: 'bold' }));
    y += 34;
    const fw = Math.floor((W - 32 - 2 * 8) / 3);
    feats.forEach((f, i) => {
      const x = 16 + (i % 3) * (fw + 8);
      const fy = y + Math.floor(i / 3) * 112;
      const done = f.now >= f.goal;
      const worn = done && save.badge === f.id;
      const tile = this.add.rectangle(x, fy, fw, 104, worn ? 0x5a3a10 : done ? 0x3a2a14 : 0x000000, done ? 0.95 : 0.22).setOrigin(0).setStrokeStyle(worn ? 4 : done ? 2 : 1, done ? COLOR.goldN : COLOR.line);
      add(tile);
      // 이룬 칭호를 누르면 대표 칭호로 달기·떼기 [제안 2026-12-16]
      onPress(tile.setInteractive(), () => {
        if (this.dragMoved) return;
        if (!done) return this.toast(`아직 얻지 않은 칭호예요 — ${f.how}`);
        storeSave(withBadge(loadSave(), worn ? null : f.id, STORY_MAPS.map((m) => m.id)));
        this.scene.restart({ toast: worn ? '대표 칭호를 뗐어요' : `「${f.name}」을 대표 칭호로 달았어요 · 온라인에서 이름 옆에 보여요`, scroll: this.scrollY });
      });
      add(fitText(text(this, x + fw / 2, fy + 22, `${worn ? '◆ ' : done ? '★ ' : ''}${f.name}`, 19, done ? COLOR.gold : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5), fw - 12));
      add(fitText(text(this, x + fw / 2, fy + 52, f.how, 17, COLOR.muted).setOrigin(0.5), fw - 12));
      // 진행 막대
      add(this.add.rectangle(x + 12, fy + 78, fw - 24, 12, 0x000000, 0.5).setOrigin(0));
      add(this.add.rectangle(x + 12, fy + 78, Math.max(0, (fw - 24) * (f.now / f.goal)), 12, done ? COLOR.goldN : COLOR.brass).setOrigin(0));
    });
    y += Math.ceil(feats.length / 3) * 112 + 16;

    // 오늘의 도전 달력 [제안]: 최근 4주, 한 날은 그날 가장 좋은 순위
    y = this.drawCalendar(y, W, save.daily, add);

    // 맵별 성적 (최근 기록 기준)
    add(text(this, 20, y, '맵별 성적 (최근 기록 · 줄을 누르면 맵 보기)', 19, COLOR.muted, { fontStyle: 'bold' }));
    y += 34;
    const stats = mapStats(save);
    for (const m of MAPS) {
      const v = stats.get(m.id);
      add(this.add.rectangle(16, y, W - 32, 48, 0x000000, 0.18).setOrigin(0));
      const record = v ? `${v.games}판 ${v.wins}승${v.best ? ` · 최단 ${v.best}턴` : ''}` : '아직 없음';
      // 줄을 누르면 맵 미리보기 + 내 기록 [제안]
      const hit = add(this.add.rectangle(16, y, W - 32, 48, 0xffffff, 0.001).setOrigin(0));
      onPress(hit.setInteractive({ useHandCursor: true }), () => {
        if (!this.dragMoved) mapPreview(this, m, `내 기록 · ${record}`);
      });
      add(fitText(text(this, 32, y + 24, `${m.name} ▸`, 19, COLOR.ink).setOrigin(0, 0.5), W - 330));
      add(text(this, W - 32, y + 24, record, 19, v ? COLOR.ink : COLOR.muted).setOrigin(1, 0.5));
      y += 54;
    }
    y += 16;

    // 체스맨별 전적 (8장, 기록이 잘려도 셈). 많이 낸 순 ↔ 승률 순 [제안], 줄을 누르면 도감 상세
    const bySort = (this.registry.get('chronicle-chess-sort') as 'games' | 'rate' | undefined) ?? 'games';
    const ranked = chessmanRanking(save, bySort).slice(0, 8);
    if (ranked.length > 0) {
      add(text(this, 20, y + 4, '체스맨별 전적 · 누르면 도감', 19, COLOR.muted, { fontStyle: 'bold' }));
      add(button(this, W - 216, y - 10, bySort === 'games' ? '많이 낸 순 ▶' : `승률 순 (${RATE_MIN_GAMES}판 이상) ▶`, () => {
        if (this.dragMoved) return;
        this.registry.set('chronicle-chess-sort', bySort === 'games' ? 'rate' : 'games');
        this.scene.restart({ scroll: this.scrollY });
      }, { w: 200, h: 44, size: 16, align: 'center', color: bySort === 'rate' ? 0x2f6fd6 : COLOR.subtle }));
      y += 44;
      for (const { id, stat } of ranked) {
        const def = chessman(id);
        add(this.add.rectangle(16, y, W - 32, 56, 0x000000, 0.18).setOrigin(0));
        const hit = add(this.add.rectangle(16, y, W - 32, 56, 0xffffff, 0.001).setOrigin(0));
        onPress(hit.setInteractive({ useHandCursor: true }), () => !this.dragMoved && this.scene.start('collection', { open: id, back: 'chronicle' }));
        for (const o of chessmanFace(this, id, 26, y + 6, 44, ATTR_COLORS[def.attribute])) add(o);
        add(fitText(text(this, 82, y + 28, def.name, 19, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), W - 330));
        const rate = Math.round((stat.wins / stat.games) * 100);
        add(text(this, W - 32, y + 28, `${stat.games}판 ${stat.wins}승 (${rate}%)`, 19, COLOR.ink).setOrigin(1, 0.5));
        y += 62;
      }
      y += 16;
    }

    // 자주 만난 상대 (온라인, 사람만) [제안]
    const rivals = rivalRanking(save).slice(0, 8);
    if (rivals.length > 0) {
      const friends = new Set(loadFriends());
      add(text(this, 20, y, '자주 만난 상대 (온라인)', 19, COLOR.muted, { fontStyle: 'bold' }));
      y += 34;
      for (const { name, stat } of rivals) {
        add(this.add.rectangle(16, y, W - 32, 48, 0x000000, 0.18).setOrigin(0));
        const friend = friends.has(name);
        // 줄을 누르면 친구 넣기·빼기
        const hit = add(this.add.rectangle(16, y, W - 32, 48, 0xffffff, 0.001).setOrigin(0));
        onPress(hit.setInteractive({ useHandCursor: true }), () => {
          if (this.dragMoved) return;
          const added = toggleFriend(name);
          this.scene.restart({ toast: added ? `★ ${name} 님을 친구로 넣었어요` : `${name} 님을 친구에서 뺐어요`, scroll: this.scrollY });
        });
        add(fitText(text(this, 32, y + 24, `${friend ? '★ ' : ''}${name}`, 19, friend ? COLOR.gold : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), W - 330));
        const lose = stat.games - stat.wins;
        add(text(this, W - 32, y + 24, `${stat.games}판 · 내가 ${stat.wins}승 ${lose}패`, 19, COLOR.ink).setOrigin(1, 0.5));
        y += 54;
      }
      add(text(this, 20, y, '내 순위가 앞이면 이긴 판 · 줄을 누르면 친구 넣기·빼기', 17, COLOR.muted));
      y += 46;
    }

    // 보관한 다시보기 [제안]: 최근 판에서 밀려나도 남김
    const kept = keptReplays(this.replays);
    if (kept.length) {
      add(text(this, 20, y + 22, `보관한 다시보기 (${kept.length}/${MAX_KEPT})`, 19, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5));
      y += 52;
      for (const r of kept) y = this.keptRow(r, y, W) + 8;
      y += 12;
    }

    // 최근 판
    const fi = (this.registry.get('chronicle-filter') as number | undefined) ?? 0;
    const filter = FILTERS[fi] ?? FILTERS[0];
    const shown = save.entries.filter(filter.keep);
    add(text(this, 20, y + 22, `최근 판 (${shown.length}${fi ? `/${save.entries.length}` : ''})`, 19, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    if (save.entries.length > 0)
      add(button(this, W - 216, y, `${filter.name} ▶`, () => {
        if (this.dragMoved) return;
        this.registry.set('chronicle-filter', (fi + 1) % FILTERS.length);
        this.scene.restart({ scroll: this.scrollY });
      }, { w: 200, h: 48, size: 18, align: 'center', color: fi ? 0x2f6fd6 : COLOR.subtle }));
    y += 60;
    if (save.entries.length > 0 && shown.length === 0) {
      add(text(this, W / 2, y + 20, `「${filter.name}」 기록이 없습니다.`, 19, COLOR.muted).setOrigin(0.5, 0));
      y += 80;
    }
    if (save.entries.length === 0) {
      add(text(this, W / 2, y + 40, '아직 적힌 판이 없습니다.\n대기방이나 빠른 시작으로 한 판 해 보세요.', 19, COLOR.muted, { align: 'center' }).setOrigin(0.5, 0));
      y += 120;
    }
    for (const e of shown) y = this.entry(e, y, W) + 10;
    this.maxScroll = Math.max(0, y + 24 - H);

    // 머리 줄 (목록 위에 덮음)
    this.add.rectangle(0, 0, W, TOP, COLOR.bg).setOrigin(0).setDepth(10);
    onBack(this, () => this.scene.start('title'));
    button(this, 12, 16, '◀ 처음', () => this.scene.start('title'), { w: 110, h: 52, color: COLOR.subtle, align: 'center', size: 19 }).setDepth(11);
    text(this, 138, 42, '내 연대기', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5).setDepth(11);
    text(this, W - 16, 42, signedIn() ? '구글 계정에도 저장' : '이 기기에만 저장', 17, COLOR.muted).setOrigin(1, 0.5).setDepth(11);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => (this.drag = { y: p.y, start: this.scrollY }));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown) return;
      if (Math.abs(p.y - this.drag.y) > 10) this.drag.moved = true;
      this.setScroll(this.drag.start - (p.y - this.drag.y));
    });
    this.input.on('pointerup', () => (this.drag = null));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => this.setScroll(this.scrollY + dy));
    this.setScroll(data?.scroll ?? 0);
    if (data?.toast) this.toast(data.toast);
    if (data?.lookBack) {
      this.openLookBack(data.lookBack);
      // 다음에 연대기를 열 때 또 뜨지 않게
      delete data.lookBack;
    }
  }

  private openLookBack(period?: string): void {
    if (this.panel?.active) return;
    if (period) yearSeen(period);
    this.panel = lookBackPanel(this, { period, toast: (msg) => this.toast(msg), onClose: () => undefined });
  }

  private setScroll(v: number): void {
    // 자랑하기 창이 열려 있으면 뒤 목록은 그대로
    if (this.panel?.active) return;
    this.scrollY = Math.max(0, Math.min(this.maxScroll, v));
    this.list.setY(-this.scrollY);
  }

  /**
   * 내 단짝 [제안 2026-12-19, 장식만]: 가장 많이 낸 체스맨(3판 이상)을 뛰어오르는 동작 그림으로.
   * 함께한 판 수로 단계(함께 걷는 길 → 믿음직한 전우 → 평생의 단짝). 누르면 도감 상세
   */
  private drawPartner(y: number, W: number, save: ReturnType<typeof loadSave>, add: <T extends GameObjects.GameObject>(o: T) => T): number {
    const p = partnerOf(save);
    if (!p) {
      // 아직 없으면 한 줄 안내 (체스맨을 낸 적이 있을 때만)
      const top = chessmanRanking(save, 'games')[0];
      if (!top) return y;
      add(fitText(text(this, W / 2, y + 22, `같은 체스맨과 ${PARTNER_MIN_GAMES}판을 함께하면 「내 단짝」이 생겨요 · 지금 ${chessman(top.id).name} ${top.stat.games}판`, 17, COLOR.muted).setOrigin(0.5), W - 40));
      return y + 56;
    }
    const def = chessman(p.id);
    const boxH = 168;
    add(this.add.rectangle(16, y, W - 32, boxH, 0x2a1c10, 0.95).setOrigin(0).setStrokeStyle(2, ATTR_COLORS[def.attribute]));
    const hit = add(this.add.rectangle(16, y, W - 32, boxH, 0xffffff, 0.001).setOrigin(0));
    onPress(hit.setInteractive({ useHandCursor: true }), () => !this.dragMoved && this.scene.start('collection', { open: p.id, back: 'chronicle' }));
    // 왼쪽: 뛰어오르기 동작 그림 (없으면 말 그림, 그것도 없으면 얼굴)
    const jump = `chessman-pose-${p.id}-jump`;
    const key = [jump, assetId.piece(p.id)].find((k) => this.textures.exists(k));
    const cx = 16 + 120;
    if (key) {
      const img = add(this.add.image(cx, y + boxH - 4, key).setOrigin(0.5, 1));
      const fit = () => img.setScale(Math.min(232 / img.width, (boxH + 10) / img.height));
      fit();
      // 뛰는 그림이 아직 없으면 받은 뒤에 바꿈
      if (key !== jump) void fetchBattleArt(this, [jump]).then(() => img.active && this.textures.exists(jump) && (img.setTexture(jump), fit()));
      if (!calm()) this.tweens.add({ targets: img, y: img.y - 6, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    } else for (const o of chessmanFace(this, p.id, cx - 60, y + 24, 120, ATTR_COLORS[def.attribute])) add(o);
    // 오른쪽: 단계 · 이름 · 함께한 판 · 다음 단계
    const tx = 16 + 250;
    const tw = W - 32 - 250 - 16;
    const rate = Math.round((p.stat.wins / p.stat.games) * 100);
    add(fitText(text(this, tx, y + 30, `내 단짝 · ${p.tier}`, 18, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5), tw));
    add(fitText(text(this, tx, y + 68, def.name, 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), tw));
    add(fitText(text(this, tx, y + 106, `${p.stat.games}판 함께 · ${p.stat.wins}승 (${rate}%)`, 20, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), tw));
    add(fitText(text(this, tx, y + 140, p.next ? `「${p.next.name}」까지 ${p.next.left}판 · 누르면 도감 ▸` : '가장 높은 단계예요 · 누르면 도감 ▸', 17, COLOR.muted).setOrigin(0, 0.5), tw));
    return y + boxH + 16;
  }

  /** 오늘의 도전 달력: 월요일부터 7칸 × 4주, 오늘이 든 주가 맨 아래 */
  /** 최근 20판 순위 흐름 [제안 2026-12-17]: 판마다 막대 하나 (높을수록 앞 순위, 이긴 판은 금빛, 몰수는 붉은 바닥), 아래에 순위 숫자 */
  private drawTrend(y: number, W: number, points: TrendPoint[], add: <T extends GameObjects.GameObject>(o: T) => T): number {
    if (points.length < 3) return y;
    const wins = trendWins(points);
    add(text(this, 20, y, `최근 ${points.length}판 순위 흐름 · 높을수록 앞 순위`, 19, COLOR.muted, { fontStyle: 'bold' }));
    y += 34;
    const boxH = 150;
    add(this.add.rectangle(16, y, W - 32, boxH, 0x000000, 0.25).setOrigin(0).setStrokeStyle(1, COLOR.line));
    const slot = (W - 64) / 20;
    const bw = Math.min(26, slot - 6);
    const base = y + 104;
    points.forEach((p, i) => {
      const cx = 32 + slot * i + slot / 2;
      const h = 10 + p.height * 76;
      const color = p.forfeit ? 0x8a2a2a : p.won ? COLOR.goldN : COLOR.brass;
      add(this.add.rectangle(cx - bw / 2, base - h, bw, h, color, p.won || p.forfeit ? 1 : 0.7).setOrigin(0));
      add(text(this, cx, base + 22, p.forfeit ? '몰' : `${p.rank}`, 17, p.won ? COLOR.gold : p.forfeit ? '#ff7a6a' : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5));
    });
    add(this.add.rectangle(28, base, W - 56, 2, COLOR.line).setOrigin(0));
    y += boxH + 10;
    const tone = wins.before === null ? COLOR.ink : wins.recent > wins.before ? '#7ddc6a' : wins.recent < wins.before ? '#ff7a6a' : COLOR.ink;
    const recentN = Math.min(10, points.length);
    const line = `최근 ${recentN}판 ${wins.recent}승${wins.before === null ? '' : ` · 그 전 ${Math.min(10, points.length - 10)}판 ${wins.before}승 ${wins.recent > wins.before ? '▲ 좋아지는 중' : wins.recent < wins.before ? '▼ 주춤' : '· 그대로'}`}`;
    add(text(this, W - 20, y, line, 18, tone, { fontStyle: 'bold' }).setOrigin(1, 0));
    return y + 40;
  }

  private drawCalendar(y: number, W: number, daily: Parameters<typeof dailyCalendar>[0], add: <T extends GameObjects.GameObject>(o: T) => T): number {
    const today = dayKey(new Date());
    const cal = dailyCalendar(daily, today);
    // 연속 일수는 오늘이나 어제 했을 때만 이어짐
    const streak = daily && (daily.day === today || daily.day === prevDay(today)) ? (daily.streak ?? 1) : 0;
    const done = cal.filter((c) => c.rank !== null).length;
    const tail = daily ? ` · 연속 ${streak}일 · 가장 길게 ${daily.bestStreak ?? daily.streak ?? 1}일` : '';
    add(fitText(text(this, 20, y, `오늘의 도전 달력 (4주 중 ${done}일)${tail}`, 19, COLOR.muted, { fontStyle: 'bold' }), W - 40));
    y += 34;
    const gap = 6;
    const cw = Math.floor((W - 32 - gap * 6) / 7);
    const ch = 62;
    ['월', '화', '수', '목', '금', '토', '일'].forEach((d, i) => add(text(this, 16 + i * (cw + gap) + cw / 2, y + 10, d, 16, i >= 5 ? '#ffb0a0' : COLOR.muted).setOrigin(0.5)));
    y += 26;
    const rankColor = (r: number) => (r === 1 ? COLOR.goldN : r === 2 ? 0x9aa6b8 : r === 3 ? 0xb07a4a : 0x5a4632);
    cal.forEach((c, i) => {
      const x = 16 + (i % 7) * (cw + gap);
      const cy = y + Math.floor(i / 7) * (ch + gap);
      const isToday = c.day === today;
      const fill = c.rank !== null ? rankColor(c.rank) : 0x000000;
      add(this.add.rectangle(x, cy, cw, ch, fill, c.rank !== null ? 0.9 : c.future ? 0.08 : 0.25).setOrigin(0).setStrokeStyle(isToday ? 3 : 1, isToday ? 0xffffff : COLOR.line));
      const [, m, d] = c.day.split('-').map(Number);
      const label = d === 1 || i === 0 ? `${m}/${d}` : `${d}`;
      const ink = c.rank !== null ? (c.rank <= 2 ? '#1a1208' : '#f3e6c8') : c.future ? '#5a4a3a' : COLOR.muted;
      add(text(this, x + 6, cy + 4, label, 15, ink));
      if (c.rank !== null) add(text(this, x + cw / 2, cy + ch - 18, `${c.rank}위`, 19, ink, { fontStyle: 'bold' }).setOrigin(0.5));
      else if (isToday) add(text(this, x + cw / 2, cy + ch - 18, '오늘', 16, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5));
    });
    y += 4 * (ch + gap) + 4;
    add(text(this, 20, y, '금 1위 · 은 2위 · 동 3위 · 갈색 4위 아래 · 흰 테두리 오늘', 16, COLOR.muted));
    return y + 40;
  }

  /** 판 하나: 날짜·맵, 연대기 글귀, 내 순위·등유 */
  private entry(e: ChronicleEntry, y: number, W: number): number {
    const won = humanWon(e);
    const me = e.rows.filter((r) => r.human);
    const h = findReplay(this.replays, e.at) ? 132 : 112;
    this.list.add(this.add.rectangle(16, y, W - 32, h, COLOR.panelDark).setOrigin(0).setStrokeStyle(2, won ? COLOR.goldN : COLOR.line));
    const d = new Date(e.at);
    const when = Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    this.list.add(fitText(text(this, 32, y + 24, `${when}${e.online ? ' · 온라인' : ''} · ${e.mapName}${e.team ? ' · 팀전' : ''}${e.bot === 'hard' ? ' · 봇 어려움' : e.bot === 'easy' ? ' · 봇 쉬움' : ''}`, 17, COLOR.muted).setOrigin(0, 0.5), W - 180));
    this.list.add(text(this, W - 32, y + 24, won ? '승리' : '패배', 19, won ? COLOR.gold : COLOR.muted, { fontStyle: 'bold' }).setOrigin(1, 0.5));
    this.list.add(fitText(text(this, 32, y + 58, `「${chronicleLine(e, SIDE_NAMES)}」`, 19, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), W - (findReplay(this.replays, e.at) ? 176 : 64)));
    const mine = me.map((r) => `${r.name} ${r.rank}위`).join(' · ');
    const rec = findReplay(this.replays, e.at);
    this.list.add(fitText(text(this, 32, y + 90, `${mine}${typeof e.luck === 'number' ? ` · 운 ${e.luck}` : ''}   ${ownGame(e) ? '내 맵 판 (등유 없음)' : e.forfeit ? '등유 몰수 (시간 초과)' : e.short ? '등유 없음 (빨리 끝남)' : `등유 +${e.oil}`}`, 17, COLOR.muted).setOrigin(0, 0.5), rec ? W - 450 : W - 64));
    // 연대기 글귀 줄을 누르면 판 이야기 [제안 2026-12-29]
    if (rec) {
      this.list.add(text(this, W - 32, y + 58, '이야기 ▶', 18, COLOR.gold, { fontStyle: 'bold' }).setOrigin(1, 0.5));
      this.list.add(onPress(this.add.rectangle(18, y + 36, W - 36, 42, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true }), () => !this.dragMoved && this.openTale(e, rec)));
    }
    // 최근 판은 다시보기 (처음 설정 + 행동 목록이 저장된 판만)
    if (rec) {
      const b = button(this, W - 200, y + h - 52, '▶ 다시 보기', () => !this.dragMoved && this.scene.start('field', { humans: [], replay: rec }), { w: 172, h: 48, size: 18, align: 'center' });
      this.list.add(b);
    }
    // 보관 [제안]: ☆ 누르면 최근 판에서 밀려나도 남김
    if (rec) this.list.add(this.keepButton(rec, W - 396, y + h - 52));
    // 지난 판도 결과 그림·다시보기 주소로 자랑 [제안 2026-12-15, 그림 2026-12-28]
    if (rec) this.list.add(button(this, W - 312, y + h - 52, '자랑 ↗', () => !this.dragMoved && this.openShare(e, rec), { w: 104, h: 48, size: 18, align: 'center', color: COLOR.subtle, onRelease: true }));
    return y + h;
  }

  /** 보관 단추: ★ 보관함 / ☆ 보관 */
  private keepButton(rec: ReplayRecord, x: number, y: number): GameObjects.Container {
    return button(this, x, y, rec.kept ? '★ 보관' : '☆ 보관', () => {
      if (this.dragMoved) return;
      const next = toggleKeep(this.replays, rec.at);
      if (typeof next === 'string') return this.toast(next);
      storeReplays(next);
      this.scene.restart({ scroll: this.scrollY, toast: rec.kept ? '보관을 풀었어요' : '이 판을 보관했어요 · 최근 판에서 밀려나도 남아요' });
    }, { w: 84, h: 48, size: 17, align: 'center', color: rec.kept ? 0x8a5a1c : COLOR.subtle });
  }

  /** 보관한 판 한 줄: 날짜·맵·참가자, ▶ 다시 보기, ★ (풀기) */
  private keptRow(r: ReplayRecord, y: number, W: number): number {
    const h = 96;
    this.list.add(this.add.rectangle(16, y, W - 32, h, COLOR.panelDark).setOrigin(0).setStrokeStyle(2, COLOR.goldN));
    const d = new Date(r.at);
    const when = Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const map = mapById(r.mapId).name;
    this.list.add(fitText(text(this, 32, y + 28, `${when} · ${map}`, 17, COLOR.muted).setOrigin(0, 0.5), W - 330));
    this.list.add(fitText(text(this, 32, y + 64, r.players.map((p) => p.name).join(' · '), 18, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), W - 330));
    this.list.add(this.keepButton(r, W - 296, y + 24));
    this.list.add(button(this, W - 200, y + 24, '▶ 다시 보기', () => !this.dragMoved && this.scene.start('field', { humans: [], replay: r }), { w: 172, h: 48, size: 18, align: 'center' }));
    return y + h;
  }

  private openTale(e: ChronicleEntry, rec: ReplayRecord): void {
    try {
      const c = talePanel(this, { config: replayConfig(rec), actions: rec.actions, date: dayText(e.at), depth: 40, onWatch: (at) => this.scene.start('field', { humans: [], replay: rec, replayFrom: at }), toast: (msg) => this.toast(msg) });
      if (c) this.panel = c;
    } catch {
      this.toast('이 판의 기록을 읽지 못했어요');
    }
  }

  /** 결과 자랑하기: 기록을 끝까지 다시 돌려 결과 그림을 만듦 (서버가 있으면 다시보기 주소도) */
  private openShare(e: ChronicleEntry, rec: ReplayRecord): void {
    let state: GameState;
    try {
      state = replayToEnd(rec);
    } catch {
      return this.toast('이 판의 기록을 읽지 못했어요');
    }
    const ranks = state.ranking ?? [];
    const humans = new Set(e.rows.flatMap((r, i) => (r.human && ranks[i] !== undefined ? [ranks[i]] : [])));
    const order = loadSave().order;
    const body = `굴려라 기사단 · ${e.mapName} — 「${chronicleLine(e, SIDE_NAMES)}」`;
    this.panel = sharePanel(this, {
      card: resultCard(state, humans, e.at, order === null ? null : ORDERS[order].name),
      mapId: rec.mapId,
      body: `${body}\nhttps://h0623-dev.github.io/dice-board-rpg/`,
      link: serverUrl() ? () => this.shareLink(e.at, rec, body) : null,
      duel: this.duelSender(e.at, rec, state, humans),
      toast: (msg) => this.toast(msg),
      depth: 40,
    });
  }

  /** 도전장 보내기: 이 기기 사람 중 가장 앞선 자리로 겨루게 함. 서버가 없거나 몰수 판이면 null */
  private duelSender(at: string, rec: ReplayRecord, state: GameState, humans: ReadonlySet<number>): (() => Promise<void>) | null {
    const seat = state.ranking?.find((p) => humans.has(p));
    const sent = seat === undefined || state.forfeit ? null : duelScore(state, seat);
    if (!serverUrl() || seat === undefined || !sent) return null;
    const watch = async (): Promise<string> => {
      const url = this.shared.get(at) ?? (await shareReplay(rec));
      this.shared.set(at, url);
      return url;
    };
    return () => sendDuel(watch, seat, duelInvite(state.map.name, state.players.length, sent), (msg) => this.toast(msg));
  }

  /** 지난 판 기록을 서버에 맡기고 다시보기 주소를 공유 */
  private async shareLink(at: string, rec: ReplayRecord, body: string): Promise<void> {
    let url = this.shared.get(at);
    if (!url) {
      this.toast('다시보기 주소를 받는 중…');
      try {
        url = await shareReplay(rec);
        this.shared.set(at, url);
      } catch (err) {
        return this.toast(`다시보기 주소를 받지 못했어요 — ${(err as Error).message}`);
      }
    }
    const how = await shareText('굴려라 기사단', `${body} — 이 판 다시보기 ▶`, url);
    if (how === 'copied') this.toast('이 판 다시보기 주소를 복사했어요 (7일 동안 볼 수 있음)');
    else if (how === 'failed') this.toast('공유하지 못했어요');
  }

  /** 화면 아래 잠깐 뜨는 알림 */
  private toast(msg: string): void {
    const { width: W, height: H } = this.scale;
    const t = fitText(text(this, W / 2, H - 90, msg, 18, COLOR.ink, { backgroundColor: '#1a1410', padding: { x: 14, y: 10 } }).setOrigin(0.5).setDepth(1100), W - 40);
    this.tweens.add({ targets: t, alpha: 0, delay: 2600, duration: 400, onComplete: () => t.destroy() });
  }
}
