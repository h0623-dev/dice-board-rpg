import { GameObjects, Scene } from 'phaser';
import type { ChessmanDef } from '../rules';
import { findCards, type FoundCard } from './cardFilter';
import { abilityText } from './chessmanInfo';
import { textInput, type TextField } from './textInput';
import { COLOR, button } from './theme';

/** 이름 → 어빌리티 순으로 찾음 (도감·불씨 보관소·편성 고르기) */
export function findChessmen(list: readonly ChessmanDef[], query: string): FoundCard[] {
  return findCards(list, query, (c) => abilityText(c).name);
}

/** 카드에 적을 말: 이름이 아니라 어빌리티로 찾은 카드만 */
export function foundNote(f: FoundCard): string | null {
  return f.by === 'ability' ? `어빌리티 「${abilityText(f.c).name}」` : null;
}

export interface FindBar {
  box: GameObjects.Container;
  field: TextField;
  /** 지금 적힌 말 (앞뒤 빈칸 뺌) */
  text(): string;
  /** 찾는 말을 지움 (onChange는 부르지 않음) */
  clear(): void;
  /** 찾은 수를 오른쪽 단추에 (찾는 말이 없으면 「찾기」) */
  setCount(n: number): void;
}

const BTN_W = 176;

/**
 * 카드 찾기 줄 [제안 2026-12-27]: 글자 칸 + 오른쪽 「찾기」/「지우기 · n명」.
 * onChange는 글자를 멈칫할 때(0.12초) 부름. covered()가 참이면(위에 창이 떠 있으면) 칸이 눌리지 않게 함.
 */
export function findBar(scene: Scene, x: number, y: number, w: number, o: { value?: string; placeholder?: string; label?: string; unit?: string; onChange: (text: string) => void; covered?: () => boolean }): FindBar {
  const H = 50;
  const box = scene.add.container(x, y);
  const field = textInput(scene, 0, 0, w - BTN_W - 8, H, {
    placeholder: o.placeholder ?? '이름 · 첫소리(ㄹㄱ) · 어빌리티',
    label: o.label ?? '체스맨 찾기',
    value: o.value,
    max: 20,
    size: 20,
    enter: 'search',
    onEnter: () => field.field.blur(),
  });
  box.add(field);
  const el = field.field;
  const value = () => el.value.trim();

  // 화면이 느려도 제때 찾도록 게임 시계가 아닌 실제 시간으로 잼
  let timer = 0;
  const later = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => box.active && o.onChange(value()), 120);
  };
  el.addEventListener('input', later);

  let btn: GameObjects.Container | null = null;
  const setCount = (n: number) => {
    btn?.destroy();
    const on = value() !== '';
    const wipe = () => {
      bar.clear();
      o.onChange('');
    };
    btn = button(scene, w - BTN_W, 0, on ? `지우기 · ${n}${o.unit ?? '명'}` : '찾기', on ? wipe : () => el.focus(), { w: BTN_W, h: H, size: 18, align: 'center', color: on ? 0x6a4a18 : COLOR.subtle, onRelease: true });
    box.add(btn);
  };

  // 목록을 누르면 휴대폰 자판을 내림 (게임 화면을 눌러도 브라우저는 칸을 놓지 않음)
  const drop = () => el.blur();
  const watch = () => {
    const covered = o.covered?.() ?? false;
    field.cover(covered);
    if (covered && document.activeElement === el) el.blur();
  };
  scene.input.on('pointerdown', drop);
  scene.events.on('update', watch);
  box.once('destroy', () => {
    window.clearTimeout(timer);
    scene.input.off('pointerdown', drop);
    scene.events.off('update', watch);
  });

  const bar: FindBar = {
    box,
    field,
    text: value,
    clear: () => {
      window.clearTimeout(timer);
      el.value = '';
    },
    setCount,
  };
  setCount(0);
  return bar;
}
