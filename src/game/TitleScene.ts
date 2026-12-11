import { Scene } from 'phaser';
import { ASSET_URLS, IMAGE_TOTAL, assetId } from './assets';
import type { FieldData } from './FieldScene';
import { COLOR, button, text } from './theme';
import { sampleConfig } from '../rules';

/** 타이틀: 모드 고르기, 체스맨 도감 (대기실·대기방은 M4) */
export class TitleScene extends Scene {
  constructor() {
    super('title');
  }

  create(): void {
    const { width, height } = this.scale;
    if (this.textures.exists(assetId.keyArt)) {
      const img = this.add.image(width / 2, height / 2, assetId.keyArt);
      img.setScale(Math.max(width / img.width, height / img.height));
      this.add.rectangle(0, 0, width, height, 0x0e141d, 0.45).setOrigin(0);
    }
    text(this, width / 2, 120, '다이스 소환사 (가제)', 60, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5);
    text(this, width / 2, 184, `맵 「${sampleConfig(0).map.name}」 · 샘플 체스맨 4인 대전`, 22, COLOR.muted).setOrigin(0.5);

    const modes: [string, () => void, number][] = [
      ['봇 3명과 대전', () => this.scene.start('field', { humans: [0] } satisfies FieldData), COLOR.button],
      ['한 기기에서 4인 (번갈아)', () => this.scene.start('field', { humans: [0, 1, 2, 3] } satisfies FieldData), COLOR.subtle],
      ['봇끼리 구경', () => this.scene.start('field', { humans: [] } satisfies FieldData), COLOR.subtle],
      ['체스맨 도감', () => this.scene.start('collection'), 0x6a4c93],
    ];
    modes.forEach(([label, go, color], i) => {
      button(this, width / 2 - 220, 238 + i * 74, label, go, { w: 440, h: 62, size: 24, align: 'center', color });
    });

    // 안드로이드 등에서 주소창 없이 꽉 차게 (아이폰 사파리는 '홈 화면에 추가'로)
    if (this.scale.fullscreen.available) {
      const fs = button(this, width - 176, 16, '전체 화면', () => (this.scale.isFullscreen ? this.scale.stopFullscreen() : this.scale.startFullscreen()), {
        w: 160,
        h: 52,
        size: 19,
        align: 'center',
        color: COLOR.subtle,
      });
      fs.setDepth(10);
    }

    const art = ASSET_URLS.size === 0 ? '아직 그림 파일이 없어 모든 그림을 임시 도형으로 표시합니다' : `그림 ${ASSET_URLS.size}/${IMAGE_TOTAL}개 적용 · 나머지는 임시 도형`;
    text(this, width / 2, height - 56, art, 17, COLOR.muted).setOrigin(0.5);
    text(this, width / 2, height - 28, 'Codex 그림이 저장소에 들어오면 자동으로 바뀝니다', 15, '#6f7f94').setOrigin(0.5);
  }
}
