import { Scene } from 'phaser';
import { ASSET_URLS, IMAGE_TOTAL, assetId } from './assets';
import type { FieldData } from './FieldScene';
import { COLOR, button, text } from './theme';

/** 타이틀: 모드 고르기 (대기실·대기방은 M4) */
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
    text(this, width / 2, 150, '다이스 소환사 (가제)', 56, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5);
    text(this, width / 2, 212, '개발 중 · 맵 「관문 회랑」 · 샘플 체스맨 4인', 20, COLOR.muted).setOrigin(0.5);

    const modes: [string, FieldData][] = [
      ['봇 3명과 대전 (나 = 아린)', { humans: [0] }],
      ['한 PC에서 4인 (번갈아 조작)', { humans: [0, 1, 2, 3] }],
      ['봇끼리 구경', { humans: [] }],
    ];
    modes.forEach(([label, data], i) => {
      button(this, width / 2 - 170, 290 + i * 58, label, () => this.scene.start('field', data), {
        w: 340,
        h: 44,
        size: 18,
        align: 'center',
        color: i === 0 ? COLOR.button : COLOR.subtle,
      });
    });

    const art = ASSET_URLS.size === 0 ? '아직 그림 파일이 없어 모든 그림을 임시 도형으로 표시합니다' : `그림 ${ASSET_URLS.size}/${IMAGE_TOTAL}개 적용 · 나머지는 임시 도형`;
    text(this, width / 2, height - 60, art, 15, COLOR.muted).setOrigin(0.5);
    text(this, width / 2, height - 36, 'Codex·Tripo 그림이 저장소에 들어오면 자동으로 바뀝니다 (art/manifest.json)', 13, '#6f7f94').setOrigin(0.5);
  }
}
