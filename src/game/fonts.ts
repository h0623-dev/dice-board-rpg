/**
 * 화면 글꼴: Pretendard (OFL 무료 글꼴, npm pretendard 꾸러미로 게임과 함께 배포. 사용자 지시 2026-12-11 전체 적용).
 * 가변 글꼴 하나로 모든 굵기를 씀. 글자 묶음별로 나뉘어 필요한 글자만 받으므로,
 * 캔버스에 그리기 전에 화면에 나오는 글자(fontChars.ts)를 미리 받아 둠.
 */
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import { FONT_CHARS } from './fontChars';

export const FONT_FAMILY = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';

let loading: Promise<void> | null = null;

/** 화면 글자를 미리 받음 (한 번만). 느린 망에서는 최대 timeout ms만 기다리고 기본 글꼴로 그림 */
export function loadFonts(extra = '', timeout = 3000): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  loading ??= document.fonts.load(`700 32px "Pretendard Variable"`, FONT_CHARS).then(
    () => undefined,
    () => undefined,
  );
  const all = extra ? Promise.all([loading, document.fonts.load(`700 32px "Pretendard Variable"`, extra).catch(() => [])]).then(() => undefined) : loading;
  return Promise.race([all, new Promise<void>((r) => setTimeout(r, timeout))]);
}
