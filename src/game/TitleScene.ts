import { Scene } from 'phaser';
import { ASSETS_PROGRESS, ASSETS_READY, ASSET_URLS, IMAGE_TOTAL, assetId } from './assets';
import type { FieldData } from './FieldScene';
import { leather, parchment, studs } from './chrome';
import { COLOR, button, text } from './theme';
import { sampleConfig } from '../rules';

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
      this.add.rectangle(0, 0, width, height, 0x1a1009, 0.25).setOrigin(0);
      // 맨 아래 안내 글 두 줄이 그림 위에서도 읽히게
      this.add.rectangle(0, height - 100, width, 100, 0x1a1009, 0.7).setOrigin(0);
    }
    // 세로 화면: 제목은 위 1/4, 단추는 엄지가 닿는 아래쪽
    const titleY = Math.round(height * 0.2);
    // 양피지 연대기 판 위에 제목
    const [pw, ph] = [width - 80, 250];
    parchment(this, 40, titleY - 110, pw, ph);
    this.add.rectangle(40, titleY - 110, pw, ph).setOrigin(0).setStrokeStyle(4, COLOR.brass);
    studs(this, 40, titleY - 110, pw, ph, 14, 6);
    text(this, width / 2, titleY - 62, '등불 전쟁 연대기', 26, COLOR.paperAccent, { fontStyle: 'bold' }).setOrigin(0.5);
    text(this, width / 2, titleY - 6, '다이스 소환사', 64, COLOR.paperInk, { fontStyle: 'bold' }).setOrigin(0.5);
    text(this, width / 2, titleY + 50, '(가제)', 22, COLOR.paperMuted).setOrigin(0.5);
    text(this, width / 2, titleY + 104, `맵 「${sampleConfig(0).map.name}」 · 샘플 체스맨 4인 대전`, 20, COLOR.paperMuted).setOrigin(0.5);

    const modes: [string, () => void, number][] = [
      ['봇 3명과 대전', () => this.scene.start('field', { humans: [0] } satisfies FieldData), COLOR.button],
      ['한 기기에서 4인 (번갈아)', () => this.scene.start('field', { humans: [0, 1, 2, 3] } satisfies FieldData), COLOR.subtle],
      ['봇끼리 구경', () => this.scene.start('field', { humans: [] } satisfies FieldData), COLOR.subtle],
      ['불씨 명부 (체스맨 도감)', () => this.scene.start('collection'), 0x2f4a6e],
    ];
    const btnY = height - 150 - modes.length * 92;
    modes.forEach(([label, go, color], i) => {
      button(this, 60, btnY + i * 92, label, () => this.afterAssets(go), { w: width - 120, h: 76, size: 26, align: 'center', color });
    });

    // 안드로이드 등에서 주소창 없이 꽉 차게 (아이폰 사파리는 '홈 화면에 추가'로)
    if (this.scale.fullscreen.available) {
      const fs = button(this, width - 156, 16, '전체 화면', () => (this.scale.isFullscreen ? this.scale.stopFullscreen() : this.scale.startFullscreen()), {
        w: 140,
        h: 52,
        size: 19,
        align: 'center',
        color: COLOR.subtle,
      });
      fs.setDepth(10);
    }

    const art = ASSET_URLS.size === 0 ? '아직 그림 파일이 없어 모든 그림을 임시 도형으로 표시합니다' : `그림 ${ASSET_URLS.size}/${IMAGE_TOTAL}개 적용 · 나머지는 임시 도형`;
    const status = text(this, width / 2, height - 70, art, 17, COLOR.muted).setOrigin(0.5);
    text(this, width / 2, height - 40, '새 그림이 저장소에 들어오면 자동으로 바뀝니다', 15, '#9c8664').setOrigin(0.5);
    // 그림을 뒤에서 받는 동안은 아래 줄에 진행률
    this.watchAssets((p) => status.setText(`그림 받는 중… ${Math.round(p * 100)}%`), () => status.setText(art));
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
