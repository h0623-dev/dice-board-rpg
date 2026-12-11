/**
 * 화면 글꼴 (모두 OFL 무료 글꼴, npm @fontsource 꾸러미로 게임과 함께 배포).
 * 한국어 글꼴은 글자 묶음별로 나뉘어 필요한 글자만 받으므로, 캔버스에 그리기 전에 쓸 글자를 미리 받아 둠.
 */
import '@fontsource/black-han-sans/400.css';
import '@fontsource/do-hyeon/400.css';
import '@fontsource/jua/400.css';
import '@fontsource/nanum-myeongjo/800.css';

export const GAME_FONT = {
  /** 굵은 제목 (게임 로고·큰 단추) */
  heavy: '"Black Han Sans", "Malgun Gothic", sans-serif',
  /** 단추·안내 글 */
  menu: '"Do Hyeon", "Malgun Gothic", sans-serif',
  /** 둥근 글꼴 */
  round: '"Jua", "Malgun Gothic", sans-serif',
  /** 연대기풍 명조 (굵기 800) */
  serif: '"Nanum Myeongjo", "Batang", serif',
};

const FACES: [string, number][] = [
  ['Black Han Sans', 400],
  ['Do Hyeon', 400],
  ['Jua', 400],
  ['Nanum Myeongjo', 800],
];

/** 주어진 글자들을 네 글꼴로 미리 받음. 느린 망에서는 최대 timeout ms만 기다리고 기본 글꼴로 그림 */
export function loadFonts(sample: string, timeout = 2500): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  const all = Promise.all(FACES.map(([f, w]) => document.fonts.load(`${w} 32px "${f}"`, sample).catch(() => []))).then(() => undefined);
  return Promise.race([all, new Promise<void>((r) => setTimeout(r, timeout))]);
}
