import { AUTO, Game, Scale } from 'phaser';
import { BootScene } from './game/BootScene';
import { FIRST_LOOK } from './game/assets';
import { ChronicleScene } from './game/ChronicleScene';
import { CollectionScene } from './game/CollectionScene';
import { FieldScene } from './game/FieldScene';
import { GuideScene } from './game/GuideScene';
import { QuizScene } from './game/QuizScene';
import { PrologueScene } from './game/PrologueScene';
import { JourneyScene } from './game/JourneyScene';
import { StoryScene } from './game/StoryScene';
import { LensScene } from './game/LensScene';
import { LobbyScene } from './game/LobbyScene';
import { MapScene } from './game/MapScene';
import { OnlineLobbyScene } from './game/OnlineLobbyScene';
import { OnlineRoomScene } from './game/OnlineRoomScene';
import { NewsScene } from './game/NewsScene';
import { PrivacyScene } from './game/PrivacyScene';
import { RescueScene } from './game/RescueScene';
import { AppLoginScene } from './game/AppLoginScene';
import { RotateScene } from './game/RotateScene';
import { SettingsScene } from './game/SettingsScene';
import { ShopScene } from './game/ShopScene';
import { TitleScene } from './game/TitleScene';
import { loadFonts } from './game/fonts';
import { installBackKey } from './game/backKey';
import { packedApp } from './game/device';
import { installSaver, saverOn } from './game/calm';
import { installSharp } from './game/sharp';
import { startMeetWatch } from './game/meet';
import { startDailyRetry } from './game/dailyWait';
import { startUpdateCheck } from './game/update';
import { startMusic } from './game/music';
import { installRescue } from './game/rescue';
import { installFastShapes } from './game/fastShapes';
import { keepMetrics } from './game/textMetrics';
import { GAME_W, gameHeight } from './game/layout';

// 오프라인 저장용으로 받은 파일 목록을 넉넉히 기억 (기본 250개는 그림 수보다 적음)
performance.setResourceTimingBufferSize?.(5000);

// 화면 글꼴(Pretendard) 글자를 게임 코드가 뜨는 동안 미리 받기 시작
// 글꼴이 늦게 오면 기본 글꼴의 높이를 기억하지 않게, 정말 온 뒤에만
void loadFonts('', 120_000).then(() => document.fonts?.check('700 32px "Pretendard Variable"', '가') && keepMetrics());

// 단추와 판 모양을 매 장면 다시 계산하지 않게
installFastShapes();

// 휴대폰 세로 화면 기준: 너비 720, 높이는 폰 비율에 맞춰 1280~1600 (길쭉한 폰은 판이 길어짐)
const game = new Game({
  type: AUTO,
  parent: 'app',
  width: GAME_W,
  height: gameHeight(window.innerWidth, window.innerHeight),
  backgroundColor: '#1c130c',
  scale: { mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH },
  // 휴대폰 자판을 받는 보이지 않는 입력 칸을 게임 위에 겹칠 수 있게 (textInput.ts). 화면에 보이는 것은 모두 Phaser로 그림
  dom: { createContainer: true },
  scene: [BootScene, TitleScene, LobbyScene, MapScene, FieldScene, CollectionScene, ChronicleScene, QuizScene, GuideScene, PrologueScene, SettingsScene, ShopScene, OnlineLobbyScene, OnlineRoomScene, NewsScene, PrivacyScene, JourneyScene, StoryScene, AppLoginScene, RescueScene, LensScene, RotateScene],
  // 여러 손가락 터치 (두 손가락 벌리기로 판 확대)
  input: { activePointers: 3 },
  // 휴대폰 화면의 점 수에 맞춰 또렷하게 (sharp.ts)
  callbacks: { postBoot: (g) => installSharp(g, saverOn) },
});

// 코드를 받는 동안 보이던 그림판(index.html #boot)은 첫 화면이 다 그려지면 지움 (빈 화면이 잠깐 보이지 않게).
// 무슨 일로 첫 화면이 늦어도 8초 뒤에는 지움
const uncover = () => document.getElementById('boot')?.remove();
game.events.once(FIRST_LOOK, uncover);
setTimeout(uncover, 8000);

// 뜻밖의 오류로 멈추면 「다시 켜기」 안내
installRescue(game);

// 휴대폰 「뒤로」 단추·Esc: 창 닫기 → 이전 화면 → 처음 화면에서는 두 번 눌러 나가기
installBackKey(game);

// 절전 설정: 1초에 그리는 횟수를 줄임
installSaver(game);

// 새 버전이 배포됐는지 가끔 확인 (처음 화면에 「새 버전」 단추)
startUpdateCheck();
// 못 올린 오늘의 도전 기록을 저절로 다시 올림
startDailyRetry();
// 약속한 모임 시간이 되면 알림
startMeetWatch();

// 배경 음악 (코드로 연주, 설정에서 끔·작게·보통)
startMusic(game);

// 파일을 담은 앱: 예전 판 앱이 깔아 둔 서비스 워커는 걷음
if (packedApp()) void navigator.serviceWorker?.getRegistrations().then((all) => all.forEach((r) => void r.unregister()));
// 배포판: 오프라인 실행용 서비스 워커 (한 번 열어 둔 뒤에는 인터넷 없이도 열림). 개발 서버에서는 쓰지 않음
else if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        // 처음 열 때 이미 받은 코드·그림도 저장해 두게 목록을 넘김 (그림은 게임이 다 받은 뒤에)
        const send = () => {
          const page = [...document.querySelectorAll<HTMLScriptElement | HTMLLinkElement>('script[src], link[href]')].map((el) => ('src' in el && el.src ? el.src : (el as HTMLLinkElement).href));
          reg.active?.postMessage({ type: 'cache-urls', urls: [...page, ...performance.getEntriesByType('resource').map((e) => e.name)] });
        };
        send();
        setTimeout(send, 15000);
      })
      .catch(() => undefined);
  });
}

// 개발 서버 전용: 브라우저 콘솔에서 게임 상태를 볼 수 있게 (빌드에는 들어가지 않음)
if (import.meta.env.DEV) (window as unknown as { game: Game }).game = game;
