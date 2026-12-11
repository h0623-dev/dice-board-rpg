import { Scene } from 'phaser';
import { ASSETS_PROGRESS, ASSETS_READY, assetId } from './assets';
import type { FieldData } from './FieldScene';
import { leather, ribbon, waxSeal } from './chrome';
import { GAME_FONT, loadFonts } from './fonts';
import { COLOR, button, text } from './theme';

const TITLE = '다이스 소환사';
const SUBTITLE = '등불 전쟁 연대기';

/** 타이틀 단추 이름 (안별) */
const MENU = {
  a: { labels: ['출정', '함께 출정', '전황 관전', '불씨 명부'], subs: ['봇 3명과 대전', '한 기기에서 4명이 번갈아', '봇끼리 싸우는 판 구경', '체스맨 도감'], seals: [] as string[] },
  b: { labels: ['혼자 하기', '같이 하기', '구경하기', '도감'], subs: ['봇 3명과 대전', '한 기기 4명', '봇끼리', '체스맨'], seals: [] as string[] },
  c: { labels: ['게임 시작', '여럿이 하기', '구경하기', '체스맨 도감'], subs: ['봇 3명과 대전', '한 기기에서 4명이 번갈아', '봇끼리 싸우는 판', '불씨 명부'], seals: ['검', '함', '눈', '책'] },
};
type TitleStyle = keyof typeof MENU;

/** 주소 뒤 ?title=a|b|c 로 안을 바꿔 볼 수 있음 (기본 b) */
function titleStyle(): TitleStyle {
  const v = typeof location === 'undefined' ? '' : new URLSearchParams(location.search).get('title') ?? '';
  return v === 'a' || v === 'c' ? v : 'b';
}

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
  constructor() {
    super('title');
  }

  create(): void {
    const { width, height } = this.scale;
    leather(this, 0, 0, width, height);
    if (this.textures.exists(assetId.keyArt)) {
      const img = this.add.image(width / 2, height / 2, assetId.keyArt);
      img.setScale(Math.max(width / img.width, height / img.height));
    }
    // 글꼴을 받은 뒤 그림 (받기 전에 그리면 기본 글꼴로 굳음)
    const style = titleStyle();
    void loadFonts(Object.values(MENU[style]).flat().join('') + TITLE + SUBTITLE + '그림 받는 중…0123456789%전체 화면').then(() => {
      if (!this.scene.isActive()) return;
      (style === 'a' ? this.styleA : style === 'c' ? this.styleC : this.styleB).call(this);
      this.fullscreenButton();
      this.loadingLine();
    });
  }

  private modes(): (() => void)[] {
    return [
      () => this.afterAssets(() => this.scene.start('field', { humans: [0] } satisfies FieldData)),
      () => this.afterAssets(() => this.scene.start('field', { humans: [0, 1, 2, 3] } satisfies FieldData)),
      () => this.afterAssets(() => this.scene.start('field', { humans: [] } satisfies FieldData)),
      () => this.afterAssets(() => this.scene.start('collection')),
    ];
  }

  /** 게임 로고: 글자마다 금빛 위아래 색 + 굵은 테두리 + 그림자 */
  private logo(y: number, font: string, size: number): void {
    const { width } = this.scale;
    const t = this.add
      .text(width / 2, y, TITLE, { fontFamily: font, fontSize: `${size}px`, color: '#ffe08a', stroke: '#3a1a08', strokeThickness: Math.round(size / 8), resolution: 2 })
      .setOrigin(0.5)
      .setShadow(0, 6, '#000000', 10, true, true);
    const g = t.context.createLinearGradient(0, 0, 0, t.height / 2);
    g.addColorStop(0, '#fff6c8');
    g.addColorStop(0.5, '#ffd25a');
    g.addColorStop(1, '#d9861c');
    t.setFill(g);
  }

  /** 안 A 「연대기 리본」: 명조 로고, 붉은 리본 단추 4개 */
  private styleA(): void {
    const { width, height } = this.scale;
    const m = MENU.a;
    const top = Math.round(height * 0.1);
    const r = ribbon(this, 380, 46, 0x8c2f24);
    r.setPosition(width / 2, top - 52);
    text(this, width / 2, top - 52, SUBTITLE, 24, '#fbe7b5', { fontFamily: GAME_FONT.serif, fontStyle: '800', stroke: '#3a1408', strokeThickness: 4 }).setOrigin(0.5);
    this.logo(top + 40, GAME_FONT.serif, 84);
    const go = this.modes();
    const colors = [0x9c2a22, 0x2f4f8a, 0x3a6b3a, 0x6b4a1e];
    const y0 = height - 130 - 4 * 108;
    m.labels.forEach((label, i) => {
      const y = y0 + i * 108;
      const rb = ribbon(this, 560, 88, colors[i]);
      rb.setPosition(width / 2, y);
      text(this, width / 2, y - 10, label, 32, '#fff1c9', { fontFamily: GAME_FONT.serif, fontStyle: '800', stroke: '#2a0e04', strokeThickness: 5 }).setOrigin(0.5);
      text(this, width / 2, y + 19, m.subs[i], 16, '#f0d9a8', { fontFamily: GAME_FONT.menu, stroke: '#2a0e04', strokeThickness: 3 }).setOrigin(0.5);
      this.hit(width / 2 - 280, y - 46, 560, 92, go[i]);
    });
  }

  /** 안 B 「모바일 게임」: 굵은 금빛 로고, 큰 시작 단추 + 아래 네모 단추 3개 */
  private styleB(): void {
    const { width, height } = this.scale;
    const m = MENU.b;
    const top = Math.round(height * 0.1);
    this.logo(top + 20, GAME_FONT.heavy, 104);
    text(this, width / 2, top + 100, SUBTITLE, 28, '#ffffff', { fontFamily: GAME_FONT.menu, stroke: '#2a1206', strokeThickness: 6 }).setOrigin(0.5);
    const go = this.modes();
    const by = height - 400;
    pill(this, 100, by, 520, 120, 0xf0a020, 0xffd257);
    text(this, width / 2, by + 50, m.labels[0], 50, '#ffffff', { fontFamily: GAME_FONT.heavy, stroke: '#6a2c00', strokeThickness: 8 }).setOrigin(0.5);
    text(this, width / 2, by + 95, m.subs[0], 20, '#5a2600', { fontFamily: GAME_FONT.menu }).setOrigin(0.5);
    this.hit(100, by, 520, 120, go[0]);
    const colors: [number, number][] = [
      [0x2f6fd6, 0x5aa0ff],
      [0x7b4bb5, 0xa98ae0],
      [0x2f8a4a, 0x5cc07a],
    ];
    [1, 2, 3].forEach((k, i) => {
      const x = 100 + i * 180;
      const y = by + 150;
      pill(this, x, y, 160, 120, colors[i][0], colors[i][1], 22);
      text(this, x + 80, y + 48, m.labels[k], 30, '#ffffff', { fontFamily: GAME_FONT.menu, stroke: '#1a1030', strokeThickness: 6 }).setOrigin(0.5);
      text(this, x + 80, y + 88, m.subs[k], 17, '#ffffffdd', { fontFamily: GAME_FONT.menu }).setOrigin(0.5);
      this.hit(x, y, 160, 120, go[k]);
    });
  }

  /** 안 C 「밀랍 인장 장부」: 둥근 글꼴, 양피지 판 단추 + 왼쪽 밀랍 인장 */
  private styleC(): void {
    const { width, height } = this.scale;
    const m = MENU.c;
    const top = Math.round(height * 0.1);
    this.logo(top + 20, GAME_FONT.round, 96);
    text(this, width / 2, top + 96, SUBTITLE, 28, '#fff4dc', { fontFamily: GAME_FONT.round, stroke: '#3a1a08', strokeThickness: 6 }).setOrigin(0.5);
    const go = this.modes();
    const colors = [0x9c2a22, 0x2f4f8a, 0x3a6b3a, 0x6b4a1e];
    const y0 = height - 120 - 4 * 104;
    m.labels.forEach((label, i) => {
      const y = y0 + i * 104;
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.35).fillRoundedRect(84, y + 6, 552, 88, 22);
      g.fillStyle(COLOR.paper, 1).fillRoundedRect(80, y, 560, 88, 22);
      g.fillStyle(COLOR.paperDark, 1).fillRoundedRect(80, y + 60, 560, 28, { tl: 0, tr: 0, bl: 22, br: 22 });
      g.lineStyle(4, COLOR.brass, 1).strokeRoundedRect(80, y, 560, 88, 22);
      waxSeal(this, 132, y + 44, 72, colors[i], m.seals[i], 28);
      text(this, 190, y + 30, label, 34, COLOR.paperInk, { fontFamily: GAME_FONT.round }).setOrigin(0, 0.5);
      text(this, 190, y + 66, m.subs[i], 18, COLOR.paperMuted, { fontFamily: GAME_FONT.menu }).setOrigin(0, 0.5);
      text(this, 610, y + 44, '›', 44, COLOR.paperAccent, { fontFamily: GAME_FONT.heavy }).setOrigin(0.5);
      this.hit(80, y, 560, 88, go[i]);
    });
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

  private fullscreenButton(): void {
    // 안드로이드 등에서 주소창 없이 꽉 차게 (아이폰 사파리는 '홈 화면에 추가'로)
    if (!this.scale.fullscreen.available) return;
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
    const t = text(this, width / 2, height - 28, '', 18, COLOR.muted, { fontFamily: GAME_FONT.menu }).setOrigin(0.5);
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
