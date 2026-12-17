import { describe, expect, it } from 'vitest';
import { scriptName } from '../src/game/update';

describe('새 버전 알림', () => {
  it('첫 화면 글에서 게임 코드 파일 이름을 찾음', () => {
    expect(scriptName('<head><script type="module" crossorigin src="./assets/index-BSkRw6ja.js"></script></head>')).toBe('index-BSkRw6ja.js');
    expect(scriptName('<script src="/dice-board-rpg/assets/index-Ab12.js">')).toBe('index-Ab12.js');
  });
  it('개발 서버처럼 해시 붙은 코드가 없으면 null', () => {
    expect(scriptName('<script type="module" src="/src/main.ts"></script>')).toBeNull();
  });
});
