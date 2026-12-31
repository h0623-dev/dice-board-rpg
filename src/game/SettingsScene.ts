import { GameObjects, Scene } from 'phaser';
import { music, MUSIC_VOLUMES } from './music';
import { appInstall, haptics, inAndroidApp, shareText } from './device';
import { LENS_NAMES, lensSide, nextLensSide, setLensSide } from './lens';
import { notify } from './notify';
import { shake } from './shake';
import { sendTransfer, serverUrl, takeTransfer } from './net';
import { nativeApp } from './nativeApp';
import { startAppLogin, takeAppSecret } from './appLogin';
import { FIRST_LOOK } from './assets';
import { loadFonts } from './fonts';
import { claimAppLogin, cloudAvailable, cloudStatus, deleteCloud, loginWithGoogle, type LoginOutcome, logout, openGoogleLogin, prepareGoogle, saveNow, signedIn } from './cloud';
import { askWhichRecord } from './cloudDialog';
import { textInput } from './textInput';
import { applyTransfer, normalizeCode, packTransfer, showCode, summarizeTransfer, TRANSFER_CODE, type TransferData } from '../net/transfer';
import { LOBBY_KEY } from './LobbyScene';
import { SFX_VOLUMES, sfx } from './sfx';
import { loadBattleFast, loadSave, loadSpeed, storeBattleFast, storeSpeed, storeTipsSeen } from './save';
import { Scroller } from './scroller';
import { COLOR, button, fitText, text, toggle } from './theme';
import { checkPanel } from './checkPanel';
import { GAME_SITE, scanPanel } from './scanPanel';
import { GAME_KEYS } from './storedKeys';
import { headBar, pageBack } from './chrome';
import { SHARP_MAX, readSharp, refreshSharp, setSharpCap, sharpOn } from './sharp';
import { BATTLE_ART_MB, canStoreArt, missingArt, storeArt } from './battleArt';
import { onBack } from './backKey';
import { loadBotTalk, storeBotTalk } from './botTalk';
import { loadNight, storeNight } from './night';
import { loadGhostOn, storeGhostOn } from './ghost';
import { calm, readCalm, saverOn, setCalm, setSaver } from './calm';
import { loadThumbLeft, storeThumbLeft } from './thumb';
import { panel } from './panel';

const TOP = 104;

/** 날짜·시각 짧게: 12월 16일 21:30 */
function when(at: number): string {
  const d = new Date(at);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * 설정 [제안]: 소리·진동·판 속도·도움말 켬끔을 한곳에, 이 기기에 남은 기록 지우기.
 * 판 도중 메뉴에도 같은 켬끔이 있음.
 */
export class SettingsScene extends Scene {
  private panel!: GameObjects.Container;
  /** 전투 그림 미리 받기: 아직 없는 그림(null = 아직 모름), 받는 중인지 */
  private art: { left: string[] | null; busy: boolean; done: number; total: number; text: GameObjects.Text | null } = { left: null, busy: false, done: 0, total: 0, text: null };
  private busy = false;
  private toastText: GameObjects.Text | null = null;
  /** 흔들어 굴리기를 켜 두었으면 여기서도 흔들어 볼 수 있음 */
  private shakeOff: () => void = () => undefined;
  /** 계정 저장 상태를 새로 쓰는 시계 (다시 그릴 때 지움) */
  private statusTimer: Phaser.Time.TimerEvent | null = null;
  /** 작은 휴대폰에서는 목록이 화면보다 길어 위아래로 밀어 봄 */
  private scroller!: Scroller;

  constructor() {
    super('settings');
  }

  create(data?: { code?: string; ready?: boolean }): void {
    // 브라우저에서 로그인하고 앱으로 돌아온 참이면 이 화면이 맨 처음이라 글꼴부터 기다림
    if (data?.code && !data.ready) return void loadFonts().then(() => this.scene.isActive() && this.scene.restart({ code: data.code, ready: true }));
    this.busy = false;
    pageBack(this);
    this.panel = this.add.container(0, 0);
    // 위에 창이 떠 있으면 (누른 것이 목록 밖의 것이면) 밀지 않음
    this.scroller = new Scroller(this, this.panel, { top: TOP - 10, covered: (over) => !over.every((o) => this.inPanel(o)) });
    this.toastText = null;
    if (!this.art.busy) this.art.left = null;
    this.tryShake();
    this.events.once('shutdown', () => this.shakeOff());
    headBar(this, TOP - 10);
    onBack(this, () => this.scene.start('title'));
    button(this, 12, 16, '◀ 처음', () => this.scene.start('title'), { w: 110, h: 52, color: COLOR.subtle, align: 'center', size: 19 }).setDepth(11);
    text(this, 138, 42, '설정', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5).setDepth(11);
    this.draw();
    if (!data?.code) return;
    this.game.events.emit(FIRST_LOOK);
    const code = data.code;
    // 장면에 넘긴 값은 다음에 들어올 때도 남으므로 한 번 쓰고 지움
    data.code = undefined;
    this.busy = true;
    this.toast('로그인하는 중…');
    void claimAppLogin(code, takeAppSecret()).then((r) => this.loggedIn(r));
  }

  private inPanel(o: GameObjects.GameObject): boolean {
    for (let c = o.parentContainer; c; c = c.parentContainer) if (c === this.panel) return true;
    return false;
  }

  private draw(): void {
    this.panel.removeAll(true);
    this.statusTimer?.remove();
    this.statusTimer = null;
    const W = this.scale.width;
    const c = this.panel;
    let y = TOP;
    // 구글 계정 [제안 2026-12-16]: 로그인하면 기록을 계정(서버)에 저장해 어느 기기에서나 이어 함
    if (cloudAvailable()) y = this.accountBlock(y);
    /** 묶음 하나: 제목 아래 줄들이 한 상자에 담김. 상자는 줄이 늘 때마다 다시 그림 */
    let box: { g: GameObjects.Graphics; top: number } | null = null;
    const group = (title: string) => {
      y += box ? 26 : 8;
      c.add(text(this, 22, y + 12, title, 20, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
      y += 32;
      box = { g: this.add.graphics(), top: y };
      c.add(box.g);
    };
    const ROW = 84;
    const row = (label: string, value: string, note: string, onTap: (() => void) | null) => {
      const at = y;
      const first = box!.top === at;
      y += ROW;
      box!.g.clear().fillStyle(0x000000, 0.3).fillRoundedRect(14, box!.top, W - 28, y - box!.top, 14).lineStyle(1.5, COLOR.brass, 0.55).strokeRoundedRect(14, box!.top, W - 28, y - box!.top, 14);
      if (!first) c.add(this.add.rectangle(32, at, W - 64, 1, COLOR.brass, 0.3).setOrigin(0));
      // 크기를 고르는 줄은 꺼져 있어도 켬끔 단추가 아님
      const isSwitch = onTap !== null && (value === '켬' || value === '끔') && !['효과음', '배경 음악', '돋보기'].includes(label);
      if (isSwitch) c.add(toggle(this, W - 128, at + 19, value === '켬', onTap, { x: 14, y: at, w: W - 28, h: ROW }));
      else if (onTap) c.add(button(this, W - 196, at + 16, value, onTap, { w: 164, h: 52, size: 19, align: 'center', color: COLOR.subtle }));
      c.add(text(this, 34, at + 28, label, 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5));
      c.add(fitText(text(this, 34, at + 58, note, 17, COLOR.muted).setOrigin(0, 0.5), W - (isSwitch ? 178 : 250)));
      const still = onTap ? null : text(this, W - 34, at + ROW / 2, value, 19, COLOR.muted).setOrigin(1, 0.5);
      if (still) c.add(still);
      return still;
    };
    group('소리와 손맛');
    // 효과음: 끔 → 아주 작게 → 작게 → 보통 (한 줄로 합침, 바꾸면 주사위 소리로 들려 줌)
    row('효과음', sfx.enabled ? SFX_VOLUMES[sfx.volume].name : '끔', '주사위, 전투, 나팔 소리. 누를 때마다 크기가 바뀌어요', () => {
      if (!sfx.enabled) {
        sfx.toggle();
        while (sfx.volume !== 0) sfx.nextVolume();
      } else if (sfx.volume === SFX_VOLUMES.length - 1) sfx.toggle();
      else sfx.nextVolume();
      sfx.clack(this);
      this.draw();
    });
    // 배경 음악 [제안 2026-12-17]: 끔 → 작게 → 보통
    row('배경 음악', MUSIC_VOLUMES[music.level].name, '맵과 전투마다 다른 곡. 누를 때마다 크기가 바뀌어요', () => (music.nextLevel(), this.draw()));
    row('진동', haptics.supported ? (haptics.enabled ? '켬' : '끔') : '지원 안 함', '내 차례, 굴리기, 전투 판정에 손에 느껴져요', haptics.supported ? () => (haptics.toggle(), this.draw()) : null);
    // 흔들어 굴리기 [제안 2026-12-29]: 처음에는 꺼져 있음
    row('흔들어 굴리기', shake.supported ? (shake.enabled ? '켬' : '끔') : '지원 안 함', '내 차례에 휴대폰을 흔들다 멈추면 굴러가요', shake.supported ? () => void this.toggleShake() : null);
    group('판과 전투');
    const speed = loadSpeed();
    row('판 속도', speed === 3 ? '빠르게 ×3' : '보통 ×1', '말, 주사위, 전투가 움직이는 빠르기', () => (storeSpeed(speed === 3 ? 1 : 3), this.draw()));
    // 전투 늘 빠르게 [제안 2026-12-19]
    const fast = loadBattleFast();
    row('전투 늘 빠르게', fast ? '켬' : '끔', '전투를 처음부터 세 배로 보여요', () => (storeBattleFast(!fast), this.draw()));
    // 굴리기 단추 자리 [제안 2026-12-29]
    const left = loadThumbLeft();
    row('굴리기 단추 자리', left ? '왼쪽 아래' : '오른쪽 아래', '왼손으로 쥐면 왼쪽이 편해요', () => (storeThumbLeft(!left), this.draw()));
    // 긴 밤이 다가오는 판 [제안 2026-12-30]
    const night = loadNight();
    row('판에 드는 밤', night ? '켬' : '끔', '판이 길어질수록 노을이 지고 밤이 돼요', () => (storeNight(!night), this.draw()));
    // 봇의 한마디 [제안 2026-12-29]
    const chatty = loadBotTalk();
    row('봇의 한마디', chatty ? '켬' : '끔', '봇이 싸움이나 도착 앞에서 가끔 말해요', () => (storeBotTalk(!chatty), this.draw()));
    // 지난 기록과 달리기 [제안 2026-12-29]
    const ghost = loadGhostOn();
    row('지난 기록 잔상', ghost ? '켬' : '끔', '가장 빨랐던 내 판이 반투명하게 함께 달려요', () => (storeGhostOn(!ghost), this.draw()));
    row('처음 하는 사람 도움말', '다시 켜기', '갈림길, 공격, 전투 카드 설명을 다시 보여 줘요', () => {
      storeTipsSeen(new Set());
      this.toast('도움말을 다시 켰어요');
    });
    group('화면과 배터리');
    // 절전 · 움직임 줄이기 [제안 2026-12-29]
    // 또렷한 화면 [제안 2026-12-31]
    row('또렷한 화면', sharpOn() ? '켬' : '끔', '휴대폰 화면에 꼭 맞게 그려요. 버거우면 저절로 낮춰요', () => (setSharpCap(sharpOn() ? 1 : SHARP_MAX), this.draw()));
    row('절전', saverOn() ? '켬' : '끔', '화면을 덜 자주 그려 배터리를 아껴요', () => (setSaver(!saverOn()), refreshSharp(), this.draw()));
    row('움직임 줄이기', calm() ? '켬' : '끔', '흔들림, 번쩍임, 떠다니는 빛을 꺼요', () => (setCalm(!calm()), this.draw()));
    // 돋보기 [제안 2026-12-29]: 끔 → 오른쪽 → 왼쪽
    row('돋보기', LENS_NAMES[lensSide()], '화면 옆 손잡이를 끌면 두 배로 보여요', () => {
      setLensSide(nextLensSide(lensSide()));
      this.draw();
    });
    // 휴대폰 점검 [제안 2026-12-30]
    row('휴대폰 점검', '재 보기', '화면이 끊기는지 5초 만에 알아봐요', () => checkPanel(this, () => this.draw()));
    group('알림과 설치');
    // 내 차례 알림 [제안 2026-12-16]: 온라인 판에서 다른 앱을 볼 때
    row('내 차례 알림', notify.supported ? (notify.enabled ? '켬' : '끔') : '지원 안 함', '다른 앱을 볼 때 온라인 판의 내 차례를 알려요', notify.supported ? () => {
      if (notify.enabled) {
        notify.disable();
        this.draw();
        return;
      }
      void notify.enable().then((r) => {
        this.draw();
        if (r === 'denied') this.toast('브라우저가 알림을 막았어요 — 사이트 설정에서 알림을 허용해 주세요');
        else if (r === 'on') this.toast('내 차례 알림을 켰어요');
      });
    } : null);
    // 홈 화면에 추가 [제안]: 앱처럼 전체 화면으로, 한 번 연 뒤에는 인터넷 없이도
    const inst = inAndroidApp() ? 'installed' : appInstall.state;
    const instNote = {
      installed: inAndroidApp() ? '안드로이드 앱으로 열려 있어요' : '이미 앱으로 열려 있어요',
      available: '홈 화면 아이콘으로 앱처럼 열기 · 인터넷 없이도 열림',
      ios: '사파리 아래 공유 단추 → 「홈 화면에 추가」',
      none: '브라우저 메뉴의 「홈 화면에 추가」나 「앱 설치」를 써 주세요',
    }[inst];
    row(
      '홈 화면에 추가',
      inst === 'installed' ? '추가됨' : inst === 'available' ? '추가하기' : '방법 보기',
      instNote,
      inst === 'installed'
        ? null
        : () => {
            if (inst === 'available') void appInstall.prompt().then((ok) => (ok ? this.toast('홈 화면에 추가했어요') : undefined, this.draw()));
            else this.toast(instNote);
          },
    );
    // 전투 그림 미리 받기 [제안 2026-12-30]: 평소에는 판에 나오는 체스맨 것만 받음 (battleArt.ts)
    if (canStoreArt()) {
      const a = this.art;
      const label = a.busy ? `${Math.round((a.done / Math.max(1, a.total)) * 100)}%` : a.left === null ? '확인 중' : a.left.length ? '모두 받기' : '받아 둠';
      a.text = row('전투 그림 미리 받기', label, `모두 ${BATTLE_ART_MB}메가. 인터넷 없이도 전투 그림이 나와요`, a.left?.length && !a.busy ? () => void this.storeAllArt() : null);
      if (a.left === null) void missingArt().then((left) => ((a.left = left), this.scene.isActive() && this.draw()), () => undefined);
    }
    // 기록을 다른 기기로 옮기기 [제안 2026-12-16]: 계정이 생기기 전까지 코드로
    if (serverUrl()) {
      group('기록 옮기기');
      row('다른 기기로 옮기기', '코드 받기', '이 기기의 기록을 8자 코드로 바꿔요 (24시간)', () => void this.sendMove());
      row('다른 기기에서 가져오기', '코드 넣기', '받은 코드로 이 기기의 기록을 바꿔요', () => this.askMove());
    }
    group('함께 하기');
    // 게임 알려 주기 [제안 2026-12-30]: 카메라로 비추면 게임이 열리는 무늬
    row('게임 알려 주기', '보여 주기', '옆 사람이 카메라로 비추면 게임이 열려요', () =>
      scanPanel(this, { title: '게임 알려 주기', opens: '게임이 열려요', url: GAME_SITE, share: { title: '굴려라 기사단', body: '굴려라 기사단 — 등불 전쟁 연대기. 같이 한 판 해요!' } }),
    );
    y += 24;
    c.add(text(this, 20, y, '이 기기에 저장된 것', 19, COLOR.muted, { fontStyle: 'bold' }));
    y += 34;
    c.add(
      text(this, 20, y, '연대기·등유 지갑·칭호·가진 카드, 다시보기 5판, 하다 만 판, 대기방 설정과 편성 저장 칸, 위의 설정. 구글 계정으로 로그인하면 계정에도 저장되고, 로그인 없이 다른 기기로는 「코드 받기」로 옮겨요.', 17, COLOR.muted, {
        wordWrap: { width: W - 40, useAdvancedWrap: true },
        lineSpacing: 6,
      }),
    );
    y += 88;
    const half = (W - 44) / 2;
    c.add(button(this, 16, y, '기록 모두 지우기', () => this.confirmWipe(), { w: half, h: 60, size: 19, align: 'center', color: 0xb23a48 }));
    c.add(button(this, 28 + half, y, '개인정보 처리방침', () => this.scene.start('privacy', { back: 'settings', doc: 'privacy' }), { w: half, h: 60, size: 19, align: 'center', color: COLOR.subtle }));
    y += 72;
    c.add(button(this, 16, y, '이용 약속', () => this.scene.start('privacy', { back: 'settings', doc: 'terms' }), { w: half, h: 60, size: 19, align: 'center', color: COLOR.subtle }));
    c.add(button(this, 28 + half, y, '쓴 도구와 글꼴', () => this.scene.start('privacy', { back: 'settings', doc: 'licenses' }), { w: half, h: 60, size: 19, align: 'center', color: COLOR.subtle }));
    this.scroller.resize(y + 60 + 20 - this.scale.height);
  }

  private async toggleShake(): Promise<void> {
    if (this.busy) return;
    if (shake.enabled) shake.disable();
    else {
      this.busy = true;
      const r = await shake.enable();
      this.busy = false;
      if (!this.scene.isActive()) return;
      this.toast({ on: '켰어요. 지금 휴대폰을 흔들어 보세요!', denied: '움직임을 읽도록 허락해야 쓸 수 있어요. 게임을 다시 열고 켜면 또 물어봐요', none: '이 기기는 흔드는 것을 알려 주지 않아요' }[r]);
    }
    this.tryShake();
    this.draw();
  }

  private tryShake(): void {
    this.shakeOff();
    this.shakeOff = shake.listen({
      rattle: () => sfx.clack(this, 0.6),
      toss: () => (haptics.buzz(15), this.toast('좋아요! 판에서도 이렇게 흔들다 멈추면 굴러가요')),
    });
  }

  private toast(msg: string): void {
    const W = this.scale.width;
    this.toastText?.destroy();
    const t = text(this, W / 2, this.scale.height - 120, msg, 20, '#ffffff', { fontStyle: 'bold', backgroundColor: '#1c120add', padding: { x: 14, y: 8 }, align: 'center', wordWrap: { width: W - 60, useAdvancedWrap: true } }).setOrigin(0.5).setDepth(50);
    this.toastText = t;
    this.tweens.add({ targets: t, alpha: 0, delay: 1400 + Math.max(0, msg.length - 16) * 50, duration: 400, onComplete: () => t.destroy() });
  }

  /** 아직 없는 전투 그림을 모두 받아 이 기기에 저장. 다른 화면으로 가도 이어서 받음 */
  private async storeAllArt(): Promise<void> {
    const a = this.art;
    if (a.busy || !a.left?.length) return;
    Object.assign(a, { busy: true, done: 0, total: a.left.length });
    this.draw();
    const failed = await storeArt(a.left, (n) => {
      a.done = n;
      if (a.text?.active) a.text.setText(`${Math.round((n / a.total) * 100)}%`);
    });
    Object.assign(a, { busy: false, left: null });
    if (!this.scene.isActive()) return;
    this.draw();
    this.toast(failed ? '받지 못한 그림이 있어요. 인터넷을 확인하고 다시 눌러 주세요' : '전투 그림을 모두 받아 뒀어요');
  }

  /** 구글 계정 칸: 로그인 전이면 구글 단추, 로그인했으면 로그아웃·서버 기록 지우기 */
  private accountBlock(y0: number): number {
    const W = this.scale.width;
    const c = this.panel;
    const on = signedIn();
    const h = on ? 168 : 176;
    c.add(this.add.graphics().fillStyle(0x17384a, 0.72).fillRoundedRect(14, y0, W - 28, h, 14).lineStyle(2, COLOR.goldN, 0.9).strokeRoundedRect(14, y0, W - 28, h, 14));
    c.add(text(this, 34, y0 + 30, on ? '구글 계정 · 연결됨' : '구글 계정', 21, on ? COLOR.gold : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    c.add(
      fitText(
        text(this, 34, y0 + 64, on ? '연대기·등유·카드가 바뀌면 계정에 저장해요. 다른 기기에서 로그인하면 이어 해요.' : '로그인하면 연대기·등유·카드를 계정에 저장해 어느 기기에서나 이어 해요.', 17, COLOR.muted).setOrigin(0, 0.5),
        W - 68,
      ),
    );
    if (on) {
      // 저장 상태 [제안]: 1초마다 새로 씀
      const status = text(this, W - 34, y0 + 30, '', 17, COLOR.muted).setOrigin(1, 0.5);
      c.add(status);
      const paint = () => {
        const st = cloudStatus();
        if (!st || !status.active) return;
        const [msg, color] = {
          saved: [st.savedAt ? `저장됨 · ${when(st.savedAt)}` : '저장됨', COLOR.muted],
          waiting: ['곧 저장해요…', COLOR.muted],
          saving: ['저장하는 중…', COLOR.muted],
          failed: ['저장 못 함 · 다시 시도해요', '#e0807a'],
          conflict: ['다른 기기 기록과 엇갈림', '#e0807a'],
        }[st.kind];
        status.setText(msg).setColor(color);
      };
      paint();
      this.statusTimer = this.time.addEvent({ delay: 1000, loop: true, callback: paint });
      c.add(button(this, 34, y0 + 94, '로그아웃', () => void logout().then(() => (this.toast('로그아웃했어요 (이 기기 기록은 그대로)'), this.draw())), { w: 180, h: 56, size: 19, align: 'center', color: COLOR.subtle }));
      c.add(
        button(this, 226, y0 + 94, '지금 저장', () => {
          const st = cloudStatus();
          if (st?.kind === 'conflict') return this.toast('처음 화면에서 어느 기록을 쓸지 골라 주세요');
          void saveNow().then((r) => (this.toast(r === true ? '계정에 저장했어요' : `저장 못 함 — ${r}`), paint()));
          paint();
        }, { w: 180, h: 56, size: 19, align: 'center' }),
      );
      c.add(button(this, 418, y0 + 94, '계정 기록 지우기', () => this.confirmDeleteCloud(), { w: 250, h: 56, size: 19, align: 'center', color: 0xb23a48 }));
    } else if (nativeApp()) {
      // 앱: 휴대폰 브라우저에서 로그인하고 돌아옴 (appLogin.ts)
      c.add(button(this, 34, y0 + 96, '구글 계정으로 로그인', () => void startAppLogin(), { w: 322, h: 56, size: 20, align: 'center', color: 0x2f6fd6 }));
      c.add(fitText(text(this, 372, y0 + 124, '브라우저가 열리고, 마치면 돌아와요', 17, COLOR.muted).setOrigin(0, 0.5), W - 406));
    } else if (inAndroidApp()) {
      // 예전 앱 안 웹 화면에서는 구글이 로그인을 막음: 기록 옮기기 코드로 안내
      c.add(fitText(text(this, 34, y0 + 108, '앱에서는 구글 로그인을 쓸 수 없어요.', 18, '#e0b080', { fontStyle: 'bold' }).setOrigin(0, 0.5), W - 68));
      c.add(fitText(text(this, 34, y0 + 140, '브라우저에서 하던 기록은 그쪽 설정의 「코드 받기」 → 여기 「코드 넣기」로 옮겨요.', 17, COLOR.muted).setOrigin(0, 0.5), W - 68));
    } else {
      const note = fitText(text(this, 372, y0 + 124, '구글 로그인 불러오는 중…', 17, COLOR.muted).setOrigin(0, 0.5), W - 406);
      const prepare = () =>
        void prepareGoogle().then(
          () => note.active && note.setText(''),
          (err: unknown) => note.active && fitText(note.setText((err as Error).message), W - 406),
        );
      const login = () => {
        if (this.busy) return;
        const opened = openGoogleLogin((r) => ('token' in r ? void this.afterGoogle(r.token) : this.toast(r.error)));
        if (opened) return;
        this.toast('구글 로그인을 불러오고 있어요. 잠시 뒤 다시 눌러 주세요');
        prepare();
      };
      c.add(note);
      c.add(button(this, 34, y0 + 96, '구글 계정으로 로그인', login, { w: 322, h: 56, size: 20, align: 'center', color: 0x2f6fd6 }));
      prepare();
    }
    return y0 + h + 12;
  }

  /** 구글 로그인 창에서 토큰을 받은 뒤 */
  private async afterGoogle(accessToken: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.toast('로그인하는 중…');
    this.loggedIn(await loginWithGoogle(accessToken));
  }

  private loggedIn(r: LoginOutcome): void {
    this.busy = false;
    if (!this.scene.isActive()) return;
    if (r.kind === 'error') return this.toast(`로그인하지 못했어요 — ${r.message}`);
    if (r.kind === 'downloaded') return location.reload();
    this.draw();
    if (r.kind === 'uploaded') this.toast('로그인했어요 · 이 기기 기록을 계정에 저장했어요');
    else askWhichRecord(this, r.head, 'login', (msg) => (this.toast(msg), this.draw()));
  }

  /** 계정(서버) 기록 지우기는 한 번 더 묻기 */
  private confirmDeleteCloud(): void {
    const W = this.scale.width;
    const { c, top, close } = this.dialog(320);
    c.add(text(this, W / 2, top + 90, '계정에 저장된 기록을 서버에서 지우고\n모든 기기에서 로그아웃할까요?\n이 기기의 기록은 그대로 남아요.', 20, COLOR.ink, { fontStyle: 'bold', align: 'center', lineSpacing: 6 }).setOrigin(0.5));
    c.add(
      button(this, W / 2 - 290, top + 200, '지우기', () => {
        void deleteCloud().then((r) => {
          close();
          this.toast(r === true ? '계정 기록을 지웠어요' : `못 지웠어요 — ${r}`);
          this.draw();
        });
      }, { w: 280, h: 64, color: 0xb23a48, align: 'center' }),
    );
    c.add(button(this, W / 2 + 10, top + 200, '그만두기', close, { w: 280, h: 64, align: 'center', color: COLOR.subtle }));
  }

  /** 창 하나 (가운데 상자 + 바깥 누르면 닫힘). 닫는 함수와 상자 위쪽 y를 돌려줌 */
  private dialog(h: number): { c: GameObjects.Container; top: number; close: () => void } {
    const W = this.scale.width;
    const H = this.scale.height;
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
    const box = panel(this, W / 2, H / 2, 640, h);
    const c = this.add.container(0, 0, [shade, box]).setDepth(60);
    const close = () => c.destroy();
    shade.on('pointerdown', close);
    return { c, top: H / 2 - h / 2, close };
  }

  /** 이 기기의 기록을 서버에 맡기고 코드를 보여 줌 */
  private async sendMove(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.toast('기록을 올리는 중…');
    let code: string;
    try {
      code = await sendTransfer(packTransfer((k) => localStorage.getItem(k)));
    } catch (err) {
      this.toast(`코드를 받지 못했어요 — ${(err as Error).message}`);
      return;
    } finally {
      this.busy = false;
    }
    const W = this.scale.width;
    const { c, top, close } = this.dialog(430);
    c.add(text(this, W / 2, top + 50, '옮기기 코드', 22, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
    c.add(text(this, W / 2, top + 125, showCode(code), 64, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
    c.add(
      text(this, W / 2, top + 225, '새 기기에서 설정 → 「다른 기기에서 가져오기」에\n이 코드를 넣어 주세요. 24시간 동안 쓸 수 있어요.\n이 기기의 기록은 그대로 남아요.', 19, COLOR.ink, { align: 'center', lineSpacing: 6 }).setOrigin(0.5),
    );
    c.add(
      button(this, W / 2 - 290, top + 320, '코드 보내기', () => {
        void shareText('굴려라 기사단 기록 옮기기', `굴려라 기사단 기록 옮기기 코드: ${showCode(code)} (24시간)`, 'https://h0623-dev.github.io/dice-board-rpg/').then((how) => {
          if (how === 'copied') this.toast('코드를 복사했어요');
        });
      }, { w: 280, h: 64, align: 'center', onRelease: true }),
    );
    c.add(button(this, W / 2 + 10, top + 320, '닫기', close, { w: 280, h: 64, align: 'center', color: COLOR.subtle }));
  }

  /** 코드를 넣고 기록을 받아 옴 */
  private askMove(): void {
    const W = this.scale.width;
    const { c, top, close } = this.dialog(360);
    c.add(text(this, W / 2, top + 50, '받은 옮기기 코드 (8자)', 22, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5));
    const input = textInput(this, W / 2 - 240, top + 92, 480, 64, { placeholder: '예: ABCD-EFGH', max: 12, size: 28, center: true, upper: true });
    c.add(input);
    const note = text(this, W / 2, top + 192, '', 18, COLOR.muted, { align: 'center' }).setOrigin(0.5);
    c.add(note);
    const go = async () => {
      const code = normalizeCode(input.field.value);
      if (!TRANSFER_CODE.test(code)) return void note.setText('코드는 영문·숫자 8자예요');
      if (this.busy) return;
      this.busy = true;
      note.setText('받는 중…');
      const v = await takeTransfer(code);
      this.busy = false;
      if (typeof v === 'string') return void note.setText(v);
      close();
      this.confirmMove(v);
    };
    input.field.addEventListener('keydown', (e) => e.key === 'Enter' && void go());
    c.add(button(this, W / 2 - 290, top + 250, '받기', () => void go(), { w: 280, h: 64, align: 'center' }));
    c.add(button(this, W / 2 + 10, top + 250, '그만두기', close, { w: 280, h: 64, align: 'center', color: COLOR.subtle }));
    input.field.focus();
  }

  /** 받은 기록 요약을 보여 주고 바꿀지 한 번 더 묻기 */
  private confirmMove(data: TransferData): void {
    const W = this.scale.width;
    const got = summarizeTransfer(data);
    const mine = loadSave();
    const { c, top, close } = this.dialog(420);
    c.add(text(this, W / 2, top + 50, '받은 기록', 22, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
    c.add(fitText(text(this, W / 2, top + 105, `${got.name || '이름 없음'} · ${got.games}판 ${got.wins}승`, 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5), 580));
    c.add(text(this, W / 2, top + 150, `등유 ${got.oil} · 가진 카드 ${got.cards}장`, 20, COLOR.ink).setOrigin(0.5));
    c.add(
      text(this, W / 2, top + 225, `이 기기의 기록(${mine.games}판, 등유 ${mine.oil})을\n받은 기록으로 바꿀까요? 되돌릴 수 없어요.`, 19, COLOR.ink, { align: 'center', lineSpacing: 6 }).setOrigin(0.5),
    );
    c.add(
      button(this, W / 2 - 290, top + 310, '바꾸기', () => {
        try {
          applyTransfer(data, (k, v) => localStorage.setItem(k, v), (k) => localStorage.removeItem(k));
        } catch {
          close();
          this.toast('이 기기에 저장하지 못했어요 (저장 공간)');
          return;
        }
        this.registry.remove(LOBBY_KEY);
        // 소리·진동 켬끔 같은 기억해 둔 값을 새로 읽도록 다시 엶
        location.reload();
      }, { w: 280, h: 64, color: 0xb23a48, align: 'center' }),
    );
    c.add(button(this, W / 2 + 10, top + 310, '그만두기', close, { w: 280, h: 64, align: 'center', color: COLOR.subtle }));
  }

  /** 지우기는 한 번 더 묻기 (되돌릴 수 없음) */
  private confirmWipe(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
    const box = panel(this, W / 2, H / 2, 600, 270);
    const msg = text(this, W / 2, H / 2 - 70, '연대기·등유·가진 카드·다시보기·편성·친구 목록까지\n이 기기의 기록을 모두 지울까요?\n되돌릴 수 없어요.', 20, COLOR.ink, { fontStyle: 'bold', align: 'center', lineSpacing: 6 }).setOrigin(0.5);
    const c = this.add.container(0, 0, [shade, box, msg]).setDepth(60);
    c.add(
      button(this, W / 2 - 280, H / 2 + 40, '모두 지우기', () => {
        for (const k of GAME_KEYS) {
          try {
            localStorage.removeItem(k);
          } catch {
            /* 막힌 브라우저 */
          }
        }
        this.registry.remove(LOBBY_KEY);
        sfx.enabled = true;
        haptics.enabled = true;
        setLensSide('off');
        readCalm();
        readSharp();
        c.destroy();
        this.draw();
        this.toast('기록을 지웠어요');
      }, { w: 270, h: 64, color: 0xb23a48, align: 'center' }),
    );
    c.add(button(this, W / 2 + 10, H / 2 + 40, '그만두기', () => c.destroy(), { w: 270, h: 64, align: 'center' }));
    shade.on('pointerdown', () => c.destroy());
  }
}
