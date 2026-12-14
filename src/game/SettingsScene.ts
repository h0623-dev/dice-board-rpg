import { GameObjects, Scene } from 'phaser';
import { appInstall, haptics } from './device';
import { LOBBY_KEY } from './LobbyScene';
import { sfx } from './sfx';
import { loadSpeed, storeSpeed, storeTipsSeen } from './save';
import { COLOR, button, fitText, text } from './theme';

/** 이 기기에 저장하는 이 게임의 값들 (기록 지우기에서 지움) */
const GAME_KEYS = ['dbr-chronicle', 'dbr-replays', 'dbr-ongoing', 'dbr-lobby', 'dbr-formations', 'dbr-tips', 'dbr-speed', 'dbr-buzz', 'dice-sfx'];

/**
 * 설정 [제안]: 소리·진동·판 속도·도움말 켬끔을 한곳에, 이 기기에 남은 기록 지우기.
 * 판 도중 메뉴에도 같은 켬끔이 있음.
 */
export class SettingsScene extends Scene {
  private panel!: GameObjects.Container;

  constructor() {
    super('settings');
  }

  create(): void {
    const { width: W } = this.scale;
    this.add.rectangle(0, 0, W, this.scale.height, COLOR.bg).setOrigin(0);
    button(this, 12, 16, '◀ 처음', () => this.scene.start('title'), { w: 110, h: 52, color: COLOR.subtle, align: 'center', size: 19 });
    text(this, 138, 42, '설정', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5);
    this.panel = this.add.container(0, 0);
    this.draw();
  }

  private draw(): void {
    this.panel.removeAll(true);
    const W = this.scale.width;
    const c = this.panel;
    let y = 104;
    const row = (label: string, value: string, note: string, onTap: (() => void) | null) => {
      c.add(this.add.rectangle(16, y, W - 32, 92, 0x000000, 0.22).setOrigin(0).setStrokeStyle(1, COLOR.line));
      c.add(text(this, 34, y + 30, label, 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5));
      c.add(fitText(text(this, 34, y + 64, note, 17, COLOR.muted).setOrigin(0, 0.5), W - 260));
      if (onTap) c.add(button(this, W - 196, y + 20, value, onTap, { w: 164, h: 52, size: 19, align: 'center', color: value.endsWith('켬') ? COLOR.button : COLOR.subtle }));
      else c.add(text(this, W - 40, y + 46, value, 19, COLOR.muted).setOrigin(1, 0.5));
      y += 104;
    };
    row('효과음', sfx.enabled ? '켬' : '끔', '주사위·전투·나팔 소리', () => (sfx.toggle(), this.draw()));
    row('진동', haptics.supported ? (haptics.enabled ? '켬' : '끔') : '지원 안 함', '내 차례·굴리기·전투 판정·판 끝 (아이폰 사파리는 없음)', haptics.supported ? () => (haptics.toggle(), this.draw()) : null);
    const speed = loadSpeed();
    row('판 속도', speed === 3 ? '빠르게 ×3' : '보통 ×1', '말 이동·주사위·전투 연출 빠르기', () => (storeSpeed(speed === 3 ? 1 : 3), this.draw()));
    row('처음 하는 사람 도움말', '다시 켜기', '갈림길·공격·전투 카드 설명을 처음부터 다시 보여 줌', () => {
      storeTipsSeen(new Set());
      this.toast('도움말을 다시 켰어요');
    });
    // 홈 화면에 추가 [제안]: 앱처럼 전체 화면으로, 한 번 연 뒤에는 인터넷 없이도
    const inst = appInstall.state;
    const instNote = {
      installed: '이미 앱으로 열려 있어요',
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
    y += 24;
    c.add(text(this, 20, y, '이 기기에 저장된 것', 19, COLOR.muted, { fontStyle: 'bold' }));
    y += 34;
    c.add(
      text(this, 20, y, '연대기·등유 지갑·칭호·가진 카드, 다시보기 5판, 하다 만 판, 대기방 설정과 편성 저장 칸, 위의 설정. 다른 기기와는 나누지 않아요 (계정 저장은 서버 단계).', 17, COLOR.muted, {
        wordWrap: { width: W - 40, useAdvancedWrap: true },
        lineSpacing: 6,
      }),
    );
    y += 100;
    c.add(button(this, 16, y, '기록 모두 지우기', () => this.confirmWipe(), { w: W - 32, h: 60, size: 20, align: 'center', color: 0xb23a48 }));
  }

  private toast(msg: string): void {
    const W = this.scale.width;
    const t = text(this, W / 2, this.scale.height - 120, msg, 20, '#ffffff', { fontStyle: 'bold', backgroundColor: '#1c120add', padding: { x: 14, y: 8 } }).setOrigin(0.5).setDepth(50);
    this.tweens.add({ targets: t, alpha: 0, delay: 1400, duration: 400, onComplete: () => t.destroy() });
  }

  /** 지우기는 한 번 더 묻기 (되돌릴 수 없음) */
  private confirmWipe(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
    const box = this.add.rectangle(W / 2, H / 2, 600, 270, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive();
    const msg = text(this, W / 2, H / 2 - 70, '연대기·등유·가진 카드·다시보기·편성 저장까지\n이 기기의 기록을 모두 지울까요?\n되돌릴 수 없어요.', 20, COLOR.ink, { fontStyle: 'bold', align: 'center', lineSpacing: 6 }).setOrigin(0.5);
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
        c.destroy();
        this.draw();
        this.toast('기록을 지웠어요');
      }, { w: 270, h: 64, color: 0xb23a48, align: 'center' }),
    );
    c.add(button(this, W / 2 + 10, H / 2 + 40, '그만두기', () => c.destroy(), { w: 270, h: 64, align: 'center' }));
    shade.on('pointerdown', () => c.destroy());
  }
}
