import { hasNewNews } from './news';
import { Scene } from 'phaser';
import { ASSETS_PROGRESS, ASSETS_READY, assetId } from './assets';
import type { FieldData } from './FieldScene';
import { leather } from './chrome';
import { DEFAULT_ROOM, JOURNEY, MAPS, STORY_MAPS, dailyConfig, dayKey, mapById, ownedIds, prevDay, totalStars, resumeState, weekKey, type ReplayRecord, type UnitConfig } from '../rules';
import { loadLessonDone, loadOngoing, loadSave, storeOngoing } from './save';
import { loadFonts } from './fonts';
import { yearToOffer } from './lookBackPanel';
import { COLOR, FONT, button, fitText, text } from './theme';
import { RoomSession, getSharedReplay, loadRejoin, online, serverUrl, takeInvite, takeMap, takeTeam, takeWatch } from './net';
import { receivedPanel } from './formationShare';
import { duelRecord, sentScore, type DuelScore } from './challenge';
import { duelPanel } from './challengePanel';
import { dayMatchLine, dayMatchPanel } from './dayMatchPanel';
import { loadPuzzleItems, puzzleListPanel } from './puzzles';
import { startLesson } from './lesson';
import { showDailyBoard } from './dailyBoard';
import { onLateNote, takeLateNotes } from './dailyWait';
import { fetchMeets, isNow, onMeetTime, titleLine } from './meet';
import { cloudHead, signedIn, syncOnStart } from './cloud';
import { askWhichRecord } from './cloudDialog';
import { onUpdateReady, updateReady } from './update';
import { inAndroidApp } from './device';
import { TIPS, personalTips } from './tips';

/** 이 창에서 계정 기록을 맞췄나 (처음 화면을 처음 열 때 한 번) */
let cloudChecked = false;

const TITLE = '굴려라 기사단';
const SUBTITLE = '등불 전쟁 연대기';

/** 타이틀 단추 이름 (사용자 선택 2026-12-11: 모바일 게임 안) */
/** 처음 화면 도움말 차례: 처음엔 아무 데서나, 들어올 때마다 다음 */
let tipIndex = Math.floor(Math.random() * TIPS.length);
/** 내 기록 도움말을 이번에 켠 뒤 처음 보여 줬나 */
let personalShown = false;

const MENU = { labels: ['대기방', '빠른 시작', '구경하기', '도감'], subs: ['맵·인원·체스맨 편성하고 시작', '봇 3명과 바로', '봇끼리', '체스맨'] };

/** 둥근 게임 단추 바탕: 진한 테두리, 아래 그림자, 위쪽 밝은 띠 */
function pill(scene: Scene, x: number, y: number, w: number, h: number, base: number, light: number, r = 30): void {
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.4).fillRoundedRect(x + 2, y + 8, w, h, r);
  g.fillStyle(0x2a1206, 1).fillRoundedRect(x - 4, y - 4, w + 8, h + 8, r + 4);
  g.fillStyle(base, 1).fillRoundedRect(x, y, w, h, r);
  g.fillStyle(light, 1).fillRoundedRect(x + 6, y + 5, w - 12, h * 0.42, { tl: r - 4, tr: r - 4, bl: 10, br: 10 });
  g.lineStyle(3, 0xffffff, 0.35).strokeRoundedRect(x + 3, y + 3, w - 6, h - 6, r - 2);
}

/** 타이틀: 모드 고르기, 체스맨 도감 (대기실·대기방은 M4) */
export class TitleScene extends Scene {
  /** 주소로 받은 편성 (그림을 다 받은 뒤 보여 줌) */
  private received: UnitConfig[] | null = null;
  /** 받은 도전장 (그림을 다 받은 뒤 보여 줌) */
  private duel: { record: ReplayRecord; seat: number; sent: DuelScore } | null = null;

  constructor() {
    super('title');
  }

  create(data?: { puzzles?: boolean; lesson?: boolean; guess?: boolean }): void {
    const { width, height } = this.scale;
    // 처음 실행: 프롤로그와 이름 적기부터
    if (!loadSave().prologueSeen) {
      this.scene.start('prologue');
      return;
    }
    leather(this, 0, 0, width, height);
    if (this.textures.exists(assetId.keyArt)) {
      const img = this.add.image(width / 2, height / 2, assetId.keyArt);
      img.setScale(Math.max(width / img.width, height / img.height));
    }
    // 글꼴을 받은 뒤 그림 (받기 전에 그리면 기본 글꼴로 굳음)
    void loadFonts().then(() => {
      if (!this.scene.isActive()) return;
      this.menu();
      this.fullscreenButton();
      this.updateButton();
      this.lateNotes();
      this.chronicleButton();
      this.loadingLine();
      void this.cloudSync();
      // 문제를 풀다 돌아왔으면 문제 목록을 다시 엶
      // (장면에 넘긴 값은 다음에 들어올 때도 남아 있으므로 한 번 쓰고 지움)
      if (data?.puzzles) {
        data.puzzles = false;
        void this.openPuzzles();
      }
      // 오늘의 승부를 끝까지 보고 돌아왔으면 결과와 기록을 보여 줌
      if (data?.guess) {
        data.guess = false;
        this.openDayMatch();
      }
      if (data?.lesson) {
        data.lesson = false;
        this.openLesson();
      }
    });
  }

  /** 구글 계정으로 로그인했으면 계정 기록과 맞춤 [제안]: 다른 기기가 더 새로우면 받아 오고, 엇갈리면 물음 */
  private async cloudSync(): Promise<void> {
    if (cloudChecked || !signedIn()) return;
    cloudChecked = true;
    const r = await syncOnStart();
    if (r === 'pulled') return location.reload();
    if (r !== 'conflict' || !this.scene.isActive()) return;
    const head = await cloudHead();
    if (typeof head === 'string' || !this.scene.isActive()) return;
    askWhichRecord(this, head, 'conflict', (msg) => {
      const t = text(this, this.scale.width / 2, this.scale.height - 120, msg, 20, '#ffffff', { fontStyle: 'bold', backgroundColor: '#1c120add', padding: { x: 14, y: 8 } }).setOrigin(0.5).setDepth(90);
      this.tweens.add({ targets: t, alpha: 0, delay: 2200, duration: 400, onComplete: () => t.destroy() });
    });
  }

  private modes(): (() => void)[] {
    return [
      () => this.afterAssets(() => this.scene.start('lobby')),
      () => this.afterAssets(() => this.scene.start('field', { humans: [0] } satisfies FieldData)),
      () => this.openDayMatch(),
      () => this.afterAssets(() => this.scene.start('collection')),
    ];
  }

  /** 게임 로고: 글자마다 금빛 위아래 색 + 굵은 테두리 + 그림자 */
  private logo(y: number, size: number): void {
    const { width } = this.scale;
    const t = this.add
      .text(width / 2, y, TITLE, { fontFamily: FONT, fontStyle: '900', fontSize: `${size}px`, color: '#ffe08a', stroke: '#3a1a08', strokeThickness: Math.round(size / 8), resolution: 2 })
      .setOrigin(0.5)
      .setShadow(0, 6, '#000000', 10, true, true);
    const g = t.context.createLinearGradient(0, 0, 0, t.height / 2);
    g.addColorStop(0, '#fff6c8');
    g.addColorStop(0.5, '#ffd25a');
    g.addColorStop(1, '#d9861c');
    t.setFill(g);
  }

  /** 굵은 금빛 로고, 큰 시작 단추 + 아래 네모 단추 3개 */
  private menu(): void {
    const { width, height } = this.scale;
    const m = MENU;
    const top = Math.round(height * 0.1);
    this.logo(top + 20, 100);
    text(this, width / 2, top + 100, SUBTITLE, 28, '#ffffff', { fontStyle: '700', stroke: '#2a1206', strokeThickness: 6 }).setOrigin(0.5);
    const go = this.modes();
    const by = height - 400;
    pill(this, 100, by, 520, 120, 0xf0a020, 0xffd257);
    text(this, width / 2, by + 50, m.labels[0], 50, '#ffffff', { fontStyle: '900', stroke: '#6a2c00', strokeThickness: 8 }).setOrigin(0.5);
    text(this, width / 2, by + 95, m.subs[0], 20, '#5a2600', { fontStyle: '600' }).setOrigin(0.5);
    this.hit(100, by, 520, 120, go[0]);
    // 하다 만 판이 있으면 시작 단추 위에 이어 하기
    // 규칙에 안 맞는 기록(버전이 바뀌는 등)이면 지움
    // 처음 화면으로 왔으면 열어 둔 방도 나온 것 (모르는 사이에 방이 남아 있지 않게)
    online.room?.close();
    online.room = null;
    let ongoing = loadOngoing();
    if (ongoing && !resumeState(ongoing)) {
      storeOngoing(null);
      ongoing = null;
    }
    if (ongoing) {
      const map = mapById(ongoing.record.mapId);
      button(this, 100, by - 160, `↻ 하다 만 판 이어 하기 · ${map.name}`, () => this.scene.start('field', { humans: ongoing.humans, resume: ongoing } satisfies FieldData), {
        w: 520,
        h: 64,
        size: 21,
        align: 'center',
        color: 0x8a5a1c,
      });
    }
    // 배우기 [제안 2026-12-28]: 아직 배우지 않았고 판을 몇 번 안 한 사람에게만 (규칙 안내에서는 언제나)
    else if (!loadLessonDone() && loadSave().games < 3)
      button(this, 100, by - 160, '처음이세요? 배우기 · 3분', () => this.openLesson(), { w: 520, h: 64, size: 23, align: 'center', color: 0x2f8a4a });
    else {
      // 한 해가 끝날 무렵 한 번: 돌아보기 [제안 2026-12-30]
      const offer = yearToOffer();
      if (offer) button(this, 100, by - 160, `${offer.year}년 돌아보기 · ${offer.games}판의 이야기`, () => this.afterAssets(() => this.scene.start('chronicle', { lookBack: offer.year })), { w: 520, h: 64, size: 22, align: 'center', color: 0x7a3b1c });
    }
    // 온라인 대전: 대기실 (방 목록·채팅)
    // 하던 온라인 판이 있으면 그 판으로 돌아가기 (자리는 판이 끝날 때까지 서버에 남음)
    const rejoin = serverUrl() ? loadRejoin() : null;
    if (rejoin)
      button(this, 100, by - 84, '⚔ 하던 온라인 판으로', () => this.afterAssets(() => {
        online.room?.close();
        online.room = new RoomSession(rejoin.roomId, rejoin.name || loadSave().name || '손님');
        this.scene.start('online-room');
      }), { w: 255, h: 64, size: 21, align: 'center', color: 0x8a3a2a });
    else this.onlineButton(100, by - 84);
    // 원정길 [제안 2026-12-29]: 혼자 차례로 지나는 열두 구간
    button(this, 365, by - 84, `원정길 · ★ ${totalStars(loadSave().journey)}/${JOURNEY.length * 3}`, () => this.afterAssets(() => this.scene.start('journey')), { w: 255, h: 64, size: 22, align: 'center', color: 0x8a4a1c });
    // 판 다시보기 주소(?watch=…)로 열었으면 그 판을 받아 바로 다시보기 [제안]
    const watch = serverUrl() ? takeWatch() : null;
    if (watch) {
      const note = text(this, width / 2, height - 40, '공유받은 판을 받는 중…', 20, COLOR.ink, { backgroundColor: '#1c120a', padding: { x: 12, y: 8 } }).setOrigin(0.5, 1).setDepth(60);
      void getSharedReplay(watch.id).then((r) => {
        if (!this.scene.isActive()) return;
        if (typeof r === 'string') return void note.setText(r);
        note.destroy();
        // 도전장(&duel=자리)이면 바로 보여 주지 않고 도전장 창부터 [제안 2026-12-29]
        const sent = watch.duel === null ? null : sentScore(r, watch.duel);
        if (sent) {
          this.duel = { record: r, seat: watch.duel!, sent };
          return this.afterAssets(() => this.scene.restart());
        }
        this.afterAssets(() => this.scene.start('field', { humans: [], replay: r, replayHome: 'title' } satisfies FieldData));
      });
    }
    if (this.duel) {
      const { record, seat, sent } = this.duel;
      this.duel = null;
      duelPanel(this, record, seat, sent, {
        start: () => this.scene.start('field', { humans: [seat], practice: { record: duelRecord(record, seat, loadSave().name || '도전자'), at: 0, home: 'title', duel: { from: record.players[seat].name, seat, tries: 1 } } } satisfies FieldData),
        watch: () => this.scene.start('field', { humans: [], replay: record, replayHome: 'title' } satisfies FieldData),
      });
    }
    // 초대 주소(?room=…)로 열었으면 그 방으로 바로 [제안]
    const invite = serverUrl() ? takeInvite() : null;
    if (invite)
      this.afterAssets(() => {
        online.room?.close();
        online.room = new RoomSession(invite.roomId, loadSave().name || '손님', invite.password);
        this.scene.start('online-room');
      });
    // 편성 주소(?team=…)로 열었으면 받은 편성을 보여 줌 [제안 2026-12-28] (서버 없이도 됨)
    const team = takeTeam();
    const sentMap = takeMap();
    if (sentMap && sentMap !== 'bad') this.afterAssets(() => this.scene.start('maps', { add: sentMap }));
    if (team === 'bad' || sentMap === 'bad') {
      const note = text(this, width / 2, height - 40, `${team === 'bad' ? '편성' : '맵'} 주소가 잘못됐어요. 다시 받아 주세요`, 20, COLOR.ink, { backgroundColor: '#1c120a', padding: { x: 12, y: 8 } }).setOrigin(0.5, 1).setDepth(60);
      this.time.delayedCall(4000, () => note.destroy());
    } else if (team) {
      // 그림을 받는 동안 덮은 화면을 걷으려고 처음 화면을 새로 그린 뒤 창을 엶
      this.received = team;
      this.afterAssets(() => this.scene.restart());
    } else if (this.received) {
      const got = this.received;
      this.received = null;
      receivedPanel(this, got, { owned: ownedIds(loadSave()), room: DEFAULT_ROOM, onClose: () => undefined });
    }
    const colors: [number, number][] = [
      [0x2f6fd6, 0x5aa0ff],
      [0x7b4bb5, 0xa98ae0],
      [0x2f8a4a, 0x5cc07a],
    ];
    [1, 2, 3].forEach((k, i) => {
      const x = 100 + i * 180;
      const y = by + 150;
      pill(this, x, y, 160, 120, colors[i][0], colors[i][1], 22);
      text(this, x + 80, y + 48, m.labels[k], 30, '#ffffff', { fontStyle: '700', stroke: '#1a1030', strokeThickness: 6 }).setOrigin(0.5);
      text(this, x + 80, y + 88, k === 2 ? dayMatchLine(dayKey(new Date())) : m.subs[k], 17, '#ffffffdd', { fontStyle: '600' }).setOrigin(0.5);
      this.hit(x, y, 160, 120, go[k]);
    });
    // 오늘의 도전: 날짜마다 정해진 한 판
    const day = dayKey(new Date());
    const save = loadSave();
    const rec = save.daily?.day === day ? save.daily : null;
    const map = MAPS.find((mm) => mm.id === dailyConfig(day).config.map.id);
    // 연속 도전 [제안]: 오늘 했으면 며칠째인지, 어제까지 이어 왔으면 오늘 하면 며칠째가 되는지
    const streak = rec?.streak ?? 1;
    const alive = !rec && save.daily?.day === prevDay(day) ? (save.daily.streak ?? 1) + 1 : 0;
    const label = rec
      ? `오늘의 도전 · 최고 ${rec.bestRank}위${streak > 1 ? ` · 연속 ${streak}일` : ` (${rec.tries}번 함)`}`
      : alive
        ? `오늘의 도전 · 하면 연속 ${alive}일!`
        : `오늘의 도전 · ${map?.name ?? ''}`;
    button(this, 40, by + 286, `☀ ${label}`, () => this.afterAssets(() => this.startDaily(day)), { w: serverUrl() ? 372 : 492, h: 60, size: 20, align: 'center', color: 0x6a4a18 });
    // 순위표 (온라인 서버가 있을 때) [제안]
    if (serverUrl()) button(this, 420, by + 286, '순위 ▶', () => showDailyBoard(this, day), { w: 112, h: 60, size: 20, align: 'center', color: 0x6a4a18 });
    // 한 수 문제 [제안 2026-12-28]
    button(this, 540, by + 286, '한 수 문제', () => (this.registry.get(ASSETS_READY) ? void this.openPuzzles() : this.afterAssets(() => this.scene.restart({ puzzles: true }))), { w: 140, h: 60, size: 20, align: 'center', color: 0x1f5a6a });
    this.tipLine(by - 268);
  }

  /** 온라인 대전 단추. 모임 시간이 있으면 아래에 작은 글로 [제안 2026-12-30] */
  private onlineButton(x: number, y: number): void {
    const go = () => this.afterAssets(() => this.scene.start('online'));
    const plain = button(this, x, y, '⚔ 온라인 대전', go, { w: 255, h: 64, size: 22, align: 'center', color: 0x1f5a6a });
    void fetchMeets().then((meets) => {
      const now = Date.now();
      const line = titleLine(meets, now);
      if (!line || !plain.active || !this.scene.isActive()) return;
      const live = meets.some((m) => isNow(m, now));
      plain.destroy();
      const c = button(this, x, y, '⚔ 온라인 대전', go, { w: 255, h: 64, size: 21, align: 'center', color: live ? 0x2f8a4a : 0x1f5a6a, labelY: 22 });
      c.addAt(fitText(text(this, 127, 47, line, 17, '#ffe08a', { fontStyle: 'bold' }).setOrigin(0.5), 239), 2);
    });
  }

  /** 제목 자리에 맞춘 높이 (제목은 화면이 길수록 내려감) */
  private under(y: number): number {
    return Math.round(this.scale.height * 0.1) + y;
  }

  /** 구경하기: 오늘의 승부 [제안 2026-12-30]. 아무 판이나 보는 것도 그 안에서 */
  private openDayMatch(): void {
    // 그림을 받는 동안 덮은 화면을 걷으려고 처음 화면을 새로 그린 뒤 엶
    if (!this.registry.get(ASSETS_READY)) return this.afterAssets(() => this.scene.restart({ guess: true }));
    dayMatchPanel(this, dayKey(new Date()), () => this.scene.start('field', { humans: [] } satisfies FieldData));
  }

  private openLesson(): void {
    this.afterAssets(() => void startLesson(this).catch(() => this.failNote('배우기를 받지 못했어요. 인터넷을 확인해 주세요')));
  }

  private async openPuzzles(): Promise<void> {
    try {
      const list = await loadPuzzleItems();
      if (this.scene.isActive()) puzzleListPanel(this, list, () => undefined);
    } catch {
      this.failNote('문제를 받지 못했어요. 인터넷을 확인해 주세요');
    }
  }

  private failNote(msg: string, ms = 3000, y = this.scale.height - 90): void {
    const note = fitText(text(this, this.scale.width / 2, y, msg, 20, COLOR.ink, { backgroundColor: '#1c120a', padding: { x: 12, y: 8 } }).setOrigin(0.5).setDepth(60), this.scale.width - 40);
    this.time.delayedCall(ms, () => note.destroy());
  }

  /** 알아 두면 좋은 것 [제안]: 들어올 때마다 다음 줄, 누르면 또 다음 줄 */
  private tipLine(y: number): void {
    const { width } = this.scale;
    const box = this.add.rectangle(100, y, 520, 84, 0x1c120a, 0.78).setOrigin(0).setStrokeStyle(2, 0xc9a24a, 0.7).setInteractive({ useHandCursor: true });
    text(this, 116, y + 8, '알아 두면 좋은 것 · 누르면 다음 ▸', 16, '#e8c470', { fontStyle: '700' });
    // 내 기록에서 나온 줄이 있으면 처음 들어올 때 그것부터, 그 뒤로 일반 도움말과 함께 돌아감
    const mine = personalTips(loadSave(), STORY_MAPS.map((m) => m.id), weekKey(new Date()));
    const list = [...mine, ...TIPS];
    if (mine.length && !personalShown) tipIndex = 0;
    personalShown = true;
    const at = (i: number) => list[((i % list.length) + list.length) % list.length];
    const t = text(this, width / 2, y + 54, at(tipIndex), 18, '#ffffff', { fontStyle: '600', align: 'center', wordWrap: { width: 490, useAdvancedWrap: true } }).setOrigin(0.5);
    box.on('pointerdown', () => t.setText(at(++tipIndex)));
    tipIndex++;
  }

  /** 오늘의 도전 시작: 나는 0번 자리, 소환사 이름으로 */
  private startDaily(day: string): void {
    const { config, humans } = dailyConfig(day, loadSave().name);
    this.scene.start('field', { humans, seed: config.seed, config, turnTime: 30, daily: day } satisfies FieldData);
  }

  /** 투명한 누름 영역 (눌렀을 때 살짝 어둡게) */
  private hit(x: number, y: number, w: number, h: number, onClick: () => void): void {
    const z = this.add.rectangle(x, y, w, h, 0x000000, 0).setOrigin(0).setInteractive({ useHandCursor: true });
    z.on('pointerdown', () => {
      z.setFillStyle(0x000000, 0.18);
      this.time.delayedCall(90, onClick);
    });
    z.on('pointerout', () => z.setFillStyle(0x000000, 0));
  }

  /** 왼쪽 위: 내 연대기 (등유 지갑) */
  private chronicleButton(): void {
    const save = loadSave();
    button(this, 16, 16, `내 연대기 · 등유 ${save.oil}`, () => this.scene.start('chronicle'), { w: 280, h: 52, size: 19, align: 'center', color: COLOR.subtle }).setDepth(10);
    button(this, 306, 16, '규칙', () => this.scene.start('guide'), { w: 110, h: 52, size: 19, align: 'center', color: COLOR.subtle }).setDepth(10);
    button(this, 426, 16, '설정', () => this.scene.start('settings'), { w: 110, h: 52, size: 19, align: 'center', color: COLOR.subtle }).setDepth(10);
    // 업데이트 소식 [제안]: 부제 오른쪽, 안 본 소식이 있으면 ●
    const fresh = hasNewNews();
    button(this, this.scale.width - 146, this.under(86), fresh ? '● 새 소식' : '소식', () => this.scene.start('news'), { w: 130, h: 44, size: 18, align: 'center', color: fresh ? 0x8a3a1c : COLOR.subtle }).setDepth(10);
  }

  /** 새 버전 알림 [제안]: 새로 배포된 것이 있으면 부제 아래 단추, 누르면 새로 불러옴 (판 중에는 띄우지 않음) */
  private updateButton(): void {
    let shown = false;
    const show = (): void => {
      if (shown || !this.scene.isActive()) return;
      shown = true;
      button(this, 100, this.under(156), '⟳ 새 버전이 나왔어요 · 눌러서 새로 불러오기', () => location.reload(), { w: 520, h: 52, size: 19, align: 'center', color: 0x2f7a3a }).setDepth(10);
    };
    if (updateReady()) show();
    else {
      const off = onUpdateReady(show);
      this.events.once('shutdown', off);
    }
  }

  /** 못 올렸던 도전 기록이 뒤늦게 올라갔으면 알림 [제안 2026-12-30] */
  private lateNotes(): void {
    const show = () => this.scene.isActive() && takeLateNotes().forEach((msg, i) => this.time.delayedCall(i * 4200, () => this.failNote(msg, 4000, this.under(238))));
    show();
    this.events.once('shutdown', onLateNote(show));
    this.events.once('shutdown', onMeetTime((msg) => this.scene.isActive() && this.failNote(msg, 6000, this.under(238))));
  }

  private fullscreenButton(): void {
    // 안드로이드 등에서 주소창 없이 꽉 차게 (아이폰 사파리는 '홈 화면에 추가'로)
    if (!this.scale.fullscreen.available || inAndroidApp()) return; // 앱은 처음부터 전체 화면
    const { width } = this.scale;
    const fs = button(this, width - 156, 16, '전체 화면', () => (this.scale.isFullscreen ? this.scale.stopFullscreen() : this.scale.startFullscreen()), {
      w: 140,
      h: 52,
      size: 19,
      align: 'center',
      color: COLOR.subtle,
    });
    fs.setDepth(10);
  }

  /** 그림을 뒤에서 받는 동안만 맨 아래에 진행률 */
  private loadingLine(): void {
    const { width, height } = this.scale;
    if (this.registry.get(ASSETS_READY)) return;
    const bg = this.add.rectangle(0, height - 56, width, 56, 0x1a1009, 0.7).setOrigin(0);
    const t = text(this, width / 2, height - 28, '', 18, COLOR.muted, { fontStyle: '600' }).setOrigin(0.5);
    this.watchAssets(
      (p) => t.setText(`그림 받는 중… ${Math.round(p * 100)}%`),
      () => {
        bg.destroy();
        t.destroy();
      },
    );
  }

  /** 그림 받기 진행률(0~1)과 끝을 알려 줌. 이미 끝났으면 done만 바로. 장면이 닫히면 알림도 끊음 */
  private watchAssets(progress: (p: number) => void, done: () => void): void {
    if (this.registry.get(ASSETS_READY)) return done();
    const ev = this.registry.events;
    const onProgress = (_: unknown, v: number) => progress(v);
    const onReady = (_: unknown, v: boolean) => {
      if (!v) return;
      off();
      done();
    };
    const off = () => {
      ev.off(`changedata-${ASSETS_PROGRESS}`, onProgress);
      ev.off(`changedata-${ASSETS_READY}`, onReady);
    };
    ev.on(`changedata-${ASSETS_PROGRESS}`, onProgress);
    ev.on(`changedata-${ASSETS_READY}`, onReady);
    this.events.once('shutdown', off);
    progress(this.registry.get(ASSETS_PROGRESS) ?? 0);
  }

  /** 그림을 다 받은 뒤 화면 이동. 아직이면 화면을 덮고 진행률을 보여 주다가 끝나면 바로 이동 */
  private afterAssets(go: () => void): void {
    if (this.registry.get(ASSETS_READY)) return go();
    const { width, height } = this.scale;
    // 덮개가 눌림을 받아 다른 버튼이 두 번 눌리지 않게
    this.add.rectangle(0, 0, width, height, 0x1a1009, 0.82).setOrigin(0).setInteractive().setDepth(50);
    const [bw, bh] = [width - 160, 14];
    this.add.rectangle(width / 2 - bw / 2, height / 2 + 30, bw, bh, 0x4a3726).setOrigin(0, 0.5).setDepth(51);
    const bar = this.add.rectangle(width / 2 - bw / 2, height / 2 + 30, 0, bh, COLOR.goldN).setOrigin(0, 0.5).setDepth(52);
    const label = text(this, width / 2, height / 2 - 14, '', 24, COLOR.ink).setOrigin(0.5).setDepth(52);
    this.watchAssets(
      (p) => {
        label.setText(`그림 불러오는 중… ${Math.round(p * 100)}%`);
        bar.width = bw * p;
      },
      go,
    );
  }
}
