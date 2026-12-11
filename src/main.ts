import { AUTO, Game, Scale } from 'phaser';
import { BootScene } from './game/BootScene';
import { CollectionScene } from './game/CollectionScene';
import { FieldScene } from './game/FieldScene';
import { TitleScene } from './game/TitleScene';

const game = new Game({
  type: AUTO,
  parent: 'app',
  width: 1280,
  height: 720,
  backgroundColor: '#16202e',
  scale: { mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, FieldScene, CollectionScene],
  // 휴대폰: 여러 손가락 터치, 화면 맞춤은 Scale.FIT (가로 1280×720 기준)
  input: { activePointers: 2 },
});

// 코드를 받는 동안 보이던 HTML 글자(index.html #boot)는 게임이 뜨면 지움
game.events.once('ready', () => document.getElementById('boot')?.remove());

// 개발 서버 전용: 브라우저 콘솔에서 게임 상태를 볼 수 있게 (빌드에는 들어가지 않음)
if (import.meta.env.DEV) (window as unknown as { game: Game }).game = game;
