import { GameObjects, Scene } from 'phaser';
import { onBack } from './backKey';
import { FIRST_LOOK } from './assets';
import { loadFonts } from './fonts';
import { PRIVACY, PRIVACY_DATE, PRIVACY_ISSUES, isPrivacyPath } from './privacy';
import { TERMS, TERMS_DATE } from './terms';
import { COLOR, button, text } from './theme';

const TOP = 116;

/** 개인정보 처리방침(설정에서, 또는 privacy.html 주소로 바로)과 이용 약속. 위아래로 밀어 봄 */
export class PrivacyScene extends Scene {
  private list!: GameObjects.Container;
  private terms = false;
  private scrollY = 0;
  private maxScroll = 0;
  private drag: { y: number; start: number; moved: boolean } | null = null;

  constructor() {
    super('privacy');
  }

  create(data?: { back?: string; doc?: 'privacy' | 'terms' }): void {
    // 장면에 넘긴 값은 다음에 들어올 때도 남으므로 정해 둠
    this.terms = data?.doc === 'terms';
    this.scrollY = 0;
    this.maxScroll = 0;
    this.drag = null;
    const leave = () => {
      // 처리방침 주소로 들어왔으면 게임 주소로 바꿈 (새로 고침하면 게임이 열리게)
      if (isPrivacyPath(location.pathname)) history.replaceState(history.state, '', './');
      this.scene.start(data?.back ?? 'title');
    };
    onBack(this, leave);
    this.add.rectangle(0, 0, this.scale.width, this.scale.height, COLOR.bg).setOrigin(0);
    // 이 화면이 맨 처음일 수 있어 글꼴부터 기다림
    void loadFonts().then(() => {
      if (!this.scene.isActive()) return;
      this.draw(data?.back === 'settings' ? '◀ 설정' : data?.back ? '◀ 뒤로' : '◀ 게임으로', leave);
      this.game.events.emit(FIRST_LOOK);
    });
  }

  private draw(backLabel: string, leave: () => void): void {
    const { width: W, height: H } = this.scale;
    this.list = this.add.container(0, 0);
    this.add.rectangle(0, 0, W, TOP - 10, COLOR.bg).setOrigin(0).setDepth(10);
    button(this, 12, 16, backLabel, leave, { w: 150, h: 52, color: COLOR.subtle, align: 'center', size: 19 }).setDepth(11);
    text(this, 180, 34, this.terms ? '이용 약속' : '개인정보 처리방침', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5).setDepth(11);
    text(this, 180, 70, `굴려라 기사단 — 등불 전쟁 연대기 · 시행일 ${this.terms ? TERMS_DATE : PRIVACY_DATE}`, 17, COLOR.muted).setOrigin(0, 0.5).setDepth(11);

    let y = TOP;
    for (const s of this.terms ? TERMS : PRIVACY) y = this.section(s, y, W) + 12;
    this.list.add(button(this, 16, y + 4, '문의 게시판 열기 ↗', () => !this.drag?.moved && window.open(PRIVACY_ISSUES, '_blank'), { w: W - 32, h: 64, size: 20, align: 'center', color: COLOR.subtle, onRelease: true }));
    this.maxScroll = Math.max(0, y + 92 - H);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => p.y > TOP && (this.drag = { y: p.y, start: this.scrollY, moved: false }));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown) return;
      if (Math.abs(p.y - this.drag.y) > 10) this.drag.moved = true;
      this.setScroll(this.drag.start - (p.y - this.drag.y));
    });
    this.input.on('pointerup', () => (this.drag = null));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => this.setScroll(this.scrollY + dy));
  }

  /** 절 하나: 제목 + 문단·목록·표를 한 판에. 반환: 판 아래 y */
  private section(s: (typeof PRIVACY)[number], top: number, W: number): number {
    const parts: GameObjects.GameObject[] = [];
    let y = top + 60;
    const line = (value: string, x: number, color: string = COLOR.ink, bold = false) => {
      const t = text(this, x, y, value, 19, color, { fontStyle: bold ? 'bold' : 'normal', lineSpacing: 7, wordWrap: { width: W - 36 - x, useAdvancedWrap: true } });
      parts.push(t);
      return t.height;
    };
    parts.push(text(this, 34, top + 32, s.title, 22, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    for (const b of s.blocks) {
      if (typeof b === 'string') y += line(b, 34) + 14;
      else if ('list' in b) {
        for (const item of b.list) {
          parts.push(text(this, 38, y, '•', 19, COLOR.gold, { fontStyle: 'bold' }));
          y += line(item, 58) + 12;
        }
      } else {
        for (const r of b.rows) {
          const from = y;
          y += 12;
          y += line(r.name, 50, COLOR.gold, true) + 6;
          y += line(`다루는 정보: ${r.info}`, 50) + 4;
          y += line(`보관: ${r.keep}`, 50, COLOR.muted) + 12;
          parts.unshift(this.add.rectangle(30, from, W - 60, y - from, 0x000000, 0.25).setOrigin(0).setStrokeStyle(1, COLOR.line));
          y += 10;
        }
        y += 4;
      }
    }
    y += 6;
    this.list.add([this.add.rectangle(16, top, W - 32, y - top, COLOR.panelDark).setOrigin(0).setStrokeStyle(1, COLOR.line), ...parts]);
    return y;
  }

  private setScroll(v: number): void {
    this.scrollY = Math.max(0, Math.min(this.maxScroll, v));
    this.list.setY(-this.scrollY);
  }
}
