import { GameObjects, Scene } from 'phaser';
import { backToApp } from './appLogin';
import { FIRST_LOOK } from './assets';
import { leather } from './chrome';
import { appLoginCode, openGoogleLogin, prepareGoogle } from './cloud';
import { loadFonts } from './fonts';
import { COLOR, button, fitText, text } from './theme';

/** 안드로이드 앱이 휴대폰 브라우저에 여는 로그인 화면 [제안 2026-12-31]. 로그인하면 앱으로 돌려보냄 (appLogin.ts) */
export class AppLoginScene extends Scene {
  private note!: GameObjects.Text;
  private go: GameObjects.Container | null = null;
  private busy = false;

  constructor() {
    super('app-login');
  }

  create(data: { challenge: string }): void {
    this.busy = false;
    this.go = null;
    const { width: W, height: H } = this.scale;
    leather(this, 0, 0, W, H);
    // 이 화면이 맨 처음이라 글꼴부터 기다림
    void loadFonts().then(() => {
      if (!this.scene.isActive()) return;
      const y = H / 2 - 220;
      text(this, W / 2, y, '굴려라 기사단', 60, COLOR.gold, { fontStyle: '900', stroke: '#2a1206', strokeThickness: 8 }).setOrigin(0.5);
      text(this, W / 2, y + 90, '안드로이드 앱에 로그인', 30, '#ffffff', { fontStyle: '900' }).setOrigin(0.5);
      this.note = text(this, W / 2, y + 170, '로그인하면 앱으로 돌아가요.\n이름과 이메일은 받지 않아요.', 22, COLOR.ink, { align: 'center', lineSpacing: 10 }).setOrigin(0.5);
      this.show('구글 계정으로 로그인', 0x2f6fd6, () => this.login(data.challenge));
      this.game.events.emit(FIRST_LOOK);
      this.prepare();
    });
  }

  private show(label: string, color: number | undefined, tap: () => void): void {
    this.go?.destroy();
    const { width: W, height: H } = this.scale;
    // 손을 뗄 때 실행: 그래야 브라우저가 새 창과 앱 열기를 막지 않음
    this.go = button(this, 70, H / 2 + 40, label, tap, { w: W - 140, h: 100, size: 30, align: 'center', color, onRelease: true });
  }

  private say(msg: string): void {
    if (this.scene.isActive()) fitText(this.note.setScale(1).setText(msg), this.scale.width - 60);
  }

  private prepare(): void {
    void prepareGoogle().catch((e: unknown) => this.say((e as Error).message));
  }

  private login(challenge: string): void {
    if (this.busy) return;
    const opened = openGoogleLogin((r) => ('token' in r ? void this.finish(r.token, challenge) : this.say(r.error)));
    if (opened) return;
    this.say('구글 로그인을 불러오고 있어요. 잠시 뒤 다시 눌러 주세요');
    this.prepare();
  }

  private async finish(token: string, challenge: string): Promise<void> {
    this.busy = true;
    this.say('로그인하는 중…');
    const r = await appLoginCode(token, challenge);
    this.busy = false;
    if (!this.scene.isActive()) return;
    if ('error' in r) return this.say(`로그인하지 못했어요. ${r.error}`);
    this.say('로그인했어요!\n5분 안에 앱으로 돌아가 주세요.');
    this.show('게임으로 돌아가기', undefined, () => (location.href = backToApp(r.code)));
  }
}
