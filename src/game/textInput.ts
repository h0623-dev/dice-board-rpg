import { GameObjects, Scene } from 'phaser';

export interface TextInputOptions {
  placeholder?: string;
  max?: number;
  value?: string;
  password?: boolean;
  /** 엔터를 누르면 */
  onEnter?: (value: string) => void;
}

/**
 * 글자 입력 칸 (채팅·방 제목·비밀번호). 캔버스에는 글자 입력이 없어 HTML 입력 칸을 게임 위에 얹음.
 * 게임 크기를 따라 함께 줄고 늚 (main.ts의 dom 설정).
 */
export function textInput(scene: Scene, x: number, y: number, w: number, h: number, o: TextInputOptions = {}): GameObjects.DOMElement & { field: HTMLInputElement } {
  const el = document.createElement('input');
  el.type = o.password ? 'password' : 'text';
  el.maxLength = o.max ?? 200;
  el.placeholder = o.placeholder ?? '';
  el.value = o.value ?? '';
  el.autocomplete = 'off';
  el.enterKeyHint = 'send';
  Object.assign(el.style, {
    width: `${w}px`,
    height: `${h}px`,
    boxSizing: 'border-box',
    padding: '0 14px',
    fontSize: '21px',
    fontFamily: 'Pretendard, sans-serif',
    color: '#2a1a0c',
    background: '#f3e6c8',
    border: '2px solid #8a6a3a',
    borderRadius: '12px',
    outline: 'none',
  });
  // 게임 단축키가 글자를 가로채지 않게
  el.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') o.onEnter?.(el.value);
  });
  const dom = scene.add.dom(x, y, el).setOrigin(0) as GameObjects.DOMElement & { field: HTMLInputElement };
  dom.field = el;
  return dom;
}
