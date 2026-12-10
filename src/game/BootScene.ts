import { Scene } from 'phaser';
import { preloadAssets } from './assets';
import { COLOR, text } from './theme';

/** manifest에 파일이 있는 그림을 미리 불러옴. 없는 그림은 각 화면이 플레이스홀더로 그림 */
export class BootScene extends Scene {
  constructor() {
    super('boot');
  }

  preload(): void {
    const { width, height } = this.scale;
    const label = text(this, width / 2, height / 2, '불러오는 중…', 18, COLOR.muted).setOrigin(0.5);
    this.load.on('progress', (v: number) => label.setText(`불러오는 중… ${Math.round(v * 100)}%`));
    // 그림 하나가 깨져도 게임은 플레이스홀더로 계속
    this.load.on('loaderror', (file: { key: string }) => console.warn(`그림을 불러오지 못함: ${file.key}`));
    preloadAssets(this.load);
  }

  create(): void {
    this.scene.start('title');
  }
}
