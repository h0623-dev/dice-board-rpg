/**
 * 주사위 꾸미기 [제안 2026-12-29]: 칭호를 이루면 하나씩 열리는 내 주사위의 빛깔. 모양만 바뀌고 눈과 규칙은 그대로.
 * 색만 다른 도형이라 그림 파일이 없음 (그리기는 src/game/field/Dice.ts)
 */
export interface DiceSkin {
  id: string;
  name: string;
  /** 이루면 열리는 칭호 (null = 처음부터) */
  feat: string | null;
  /** 밝은 면 · 그늘진 면 · 굴러갈 때 보이는 윗면 */
  body: number;
  shade: number;
  top: number;
  edge: number;
  /** 눈 · 1의 큰 눈 */
  ink: number;
  one: number;
  /** 면 안쪽 가는 테두리 (어려운 칭호) */
  trim?: number;
}

export const DICE_SKINS: readonly DiceSkin[] = [
  { id: 'ivory', name: '상아', feat: null, body: 0xfbf8f0, shade: 0xd9d2c3, top: 0xece6d8, edge: 0x2a2226, ink: 0x1a1416, one: 0xd62839 },
  { id: 'ember', name: '첫 불씨', feat: 'first-light', body: 0xffdc9c, shade: 0xe2b062, top: 0xffebc2, edge: 0x5a2c08, ink: 0x6a2a04, one: 0xc8241c },
  { id: 'leather', name: '행군 가죽', feat: 'ten-marches', body: 0x8a5a34, shade: 0x673f20, top: 0xa6714a, edge: 0x2a1608, ink: 0xffefd0, one: 0xffd257 },
  { id: 'iron', name: '흑철', feat: 'veteran', body: 0x3b4150, shade: 0x272c38, top: 0x565e70, edge: 0x10131a, ink: 0xeef2fa, one: 0xff8a70, trim: 0x9aa6bd },
  { id: 'gold', name: '등불 황금', feat: 'ten-lights', body: 0xf4c549, shade: 0xc8942a, top: 0xffe08a, edge: 0x4a2a00, ink: 0x3e2200, one: 0xa8141c },
  { id: 'crimson', name: '결투 진홍', feat: 'duelist', body: 0xb52a35, shade: 0x851a26, top: 0xd24a52, edge: 0x35060c, ink: 0xfff3e4, one: 0xffd95e },
  { id: 'gale', name: '질풍 하늘', feat: 'swift', body: 0x8fd4f7, shade: 0x5aa8d4, top: 0xbce8ff, edge: 0x0d2b4a, ink: 0x0d2b4a, one: 0xb81838 },
  { id: 'ocean', name: '먼바다', feat: 'far-light', body: 0x1d5c8c, shade: 0x123f63, top: 0x2f7ab0, edge: 0x061a2c, ink: 0xe8f7ff, one: 0xffd95e },
  { id: 'forest', name: '여섯 땅', feat: 'conqueror', body: 0x256b42, shade: 0x174a2c, top: 0x3a8a5a, edge: 0x071e10, ink: 0xf4ffe8, one: 0xffd95e, trim: 0xb8d46a },
  { id: 'blossom', name: '봄꽃', feat: 'companions', body: 0xfbcbd8, shade: 0xe09cb0, top: 0xffe2ea, edge: 0x5a1830, ink: 0x6b1b3a, one: 0xc01440 },
  { id: 'violet', name: '등유 보라', feat: 'oil-baron', body: 0x5a3a8e, shade: 0x3e2566, top: 0x7552ae, edge: 0x180a30, ink: 0xf4eaff, one: 0xffd95e },
  { id: 'flame', name: '꺼지지 않는 불꽃', feat: 'unfading', body: 0xf5803a, shade: 0xc4521a, top: 0xffa868, edge: 0x3a0e00, ink: 0x3a0e00, one: 0x8a0a18, trim: 0xffd95e },
  { id: 'night', name: '강적의 밤', feat: 'giant-slayer', body: 0x1e1420, shade: 0x0f0a12, top: 0x3a2a3e, edge: 0x000000, ink: 0xff9a70, one: 0xff4a4a, trim: 0xb03a3a },
  { id: 'parchment', name: '명부의 양피지', feat: 'collector', body: 0xdccb9c, shade: 0xb39e6a, top: 0xeee0b8, edge: 0x3b2a14, ink: 0x3b2a14, one: 0x962020, trim: 0x8a6a34 },
  { id: 'dawn', name: '탑의 새벽', feat: 'trail-captain', body: 0xe6e2fa, shade: 0xb4acd8, top: 0xfff2d8, edge: 0x2a2050, ink: 0x3a2a78, one: 0xc04a10, trim: 0xe0a040 },
];

/** 주사위 하나. 모르는 id면 상아 */
export function diceSkin(id: unknown): DiceSkin {
  return DICE_SKINS.find((d) => d.id === id) ?? DICE_SKINS[0];
}
