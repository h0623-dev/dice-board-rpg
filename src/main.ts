import { AUTO, Game, Scale } from 'phaser';
import { TitleScene } from './game/TitleScene';

new Game({
  type: AUTO,
  parent: 'app',
  width: 1280,
  height: 720,
  backgroundColor: '#16202e',
  scale: { mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH },
  scene: [TitleScene],
});
