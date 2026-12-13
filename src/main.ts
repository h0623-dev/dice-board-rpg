import { AUTO, Game, Scale } from 'phaser';
import { BootScene } from './game/BootScene';
import { ChronicleScene } from './game/ChronicleScene';
import { CollectionScene } from './game/CollectionScene';
import { FieldScene } from './game/FieldScene';
import { GuideScene } from './game/GuideScene';
import { PrologueScene } from './game/PrologueScene';
import { LobbyScene } from './game/LobbyScene';
import { TitleScene } from './game/TitleScene';
import { loadFonts } from './game/fonts';
import { GAME_W, gameHeight } from './game/layout';

// 화면 글꼴(Pretendard) 글자를 게임 코드가 뜨는 동안 미리 받기 시작
void loadFonts();

// 휴대폰 세로 화면 기준: 너비 720, 높이는 폰 비율에 맞춰 1280~1600 (길쭉한 폰은 판이 길어짐)
const game = new Game({
  type: AUTO,
  parent: 'app',
  width: GAME_W,
  height: gameHeight(window.innerWidth, window.innerHeight),
  backgroundColor: '#1c130c',
  scale: { mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH },
  scene: [BootScene, TitleScene, LobbyScene, FieldScene, CollectionScene, ChronicleScene, GuideScene, PrologueScene],
  // 여러 손가락 터치 (두 손가락 벌리기로 판 확대)
  input: { activePointers: 3 },
});

// 코드를 받는 동안 보이던 HTML 글자(index.html #boot)는 게임이 뜨면 지움
game.events.once('ready', () => document.getElementById('boot')?.remove());

// 개발 서버 전용: 브라우저 콘솔에서 게임 상태를 볼 수 있게 (빌드에는 들어가지 않음)
if (import.meta.env.DEV) (window as unknown as { game: Game }).game = game;
