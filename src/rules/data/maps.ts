import type { MapDef, TileDef, TileId } from '../map';
import type { TileKind } from '../tiles';

function t(id: TileId, kind: TileKind, next: TileId | TileId[], x: number, y: number, warpTo?: TileId): TileDef {
  return { id, kind, next: Array.isArray(next) ? next : [next], pos: [x, y], ...(warpTo ? { warpTo } : {}) };
}

/**
 * 관문 회랑 — 짧고 빠른 관문(워프)형 맵. 배치는 전부 새로 설계 [기획서 13절]
 * 짧은 길 기준 40칸. 갈림길 2곳, 관문 4쌍(초록·황색 양방향 1쌍씩, 파랑 단방향 2개), 수문장 1.
 * 칸 번호(c·u·l 뒤 숫자) = 짧은 길로 왔을 때 출발점에서의 거리.
 * 좌표는 M1 임시값이며 M2 필드 화면에서 다시 배치합니다.
 */
export const GATE_CORRIDOR: MapDef = {
  id: 'gate-corridor',
  name: '관문 회랑',
  baseGp: 30,
  attribute: 'none',
  start: 'c00',
  keepers: [{ tile: 'u28', keeper: 'armor-bug' }],
  tiles: [
    t('c00', 'start', 'c01', 0, 2),
    t('c01', 'empty', 'c02', 1, 2),
    t('c02', 'chest', 'c03', 2, 2),
    t('c03', 'dash3', 'c04', 3, 2),
    t('c04', 'empty', 'c05', 4, 2),
    t('c05', 'gate-green', 'c06', 5, 2, 'c20'),
    t('c06', 'luck', 'c07', 6, 2),
    t('c07', 'attr-sword', 'c08', 7, 2),
    t('c08', 'empty', 'c09', 8, 2),
    t('c09', 'mana-spring', ['u10', 'l10'], 9, 2),
    // 첫 갈림길 위쪽: 짧고 위험한 길
    t('u10', 'crossroads', 'u11', 10, 1),
    t('u11', 'empty', 'u12', 11.7, 1),
    t('u12', 'jail', 'u13', 13.3, 1),
    t('u13', 'dash4', 'c14', 15, 1),
    // 첫 갈림길 아래쪽: 길지만 안전한 길
    t('l10', 'empty', 'l11', 10, 3),
    t('l11', 'chest', 'l12', 11, 3),
    t('l12', 'mana-trial', 'l13', 12, 3),
    t('l13', 'gate-yellow', 'l14', 13, 3, 'l26'),
    t('l14', 'empty', 'l15', 14, 3),
    t('l15', 'blessing', 'c14', 15, 3),
    t('c14', 'empty', 'c15', 16, 2),
    t('c15', 'attr-cup', 'c16', 17, 2),
    t('c16', 'gate-blue', 'c17', 18, 2, 'c23'),
    t('c17', 'misfortune', 'c18', 19, 2),
    t('c18', 'mystery', 'c19', 20, 2),
    t('c19', 'empty', 'c20', 21, 2),
    t('c20', 'gate-green', 'c21', 22, 2, 'c05'),
    t('c21', 'arena', 'c22', 23, 2),
    t('c22', 'chest', 'c23', 24, 2),
    t('c23', 'empty', 'c24', 25, 2),
    t('c24', 'attr-wand', ['u25', 'l25'], 26, 2),
    // 둘째 갈림길 위쪽: 짧지만 저주의 칸과 수문장
    t('u25', 'whim', 'u26', 27, 1),
    t('u26', 'curse', 'u27', 28.3, 1),
    t('u27', 'dash3', 'u28', 29.7, 1),
    t('u28', 'empty', 'c29', 31, 1),
    // 둘째 갈림길 아래쪽: 한 칸 길고, 황색 관문이 첫 갈림길로 되돌려 보낼 수 있음
    t('l25', 'empty', 'l26', 27, 3),
    t('l26', 'gate-yellow', 'l27', 28, 3, 'l13'),
    t('l27', 'mana-spring', 'l28', 29, 3),
    t('l28', 'attr-disk', 'l29', 30, 3),
    t('l29', 'empty', 'c29', 31, 3),
    t('c29', 'empty', 'c30', 32, 2),
    t('c30', 'jail', 'c31', 33, 2),
    t('c31', 'chest', 'c32', 34, 2),
    t('c32', 'gate-blue', 'c33', 35, 2, 'c36'),
    t('c33', 'crossroads', 'c34', 36, 2),
    t('c34', 'empty', 'c35', 37, 2),
    t('c35', 'mystery', 'c36', 38, 2),
    t('c36', 'empty', 'c37', 39, 2),
    t('c37', 'dash3', 'c38', 40, 2),
    t('c38', 'luck', 'c39', 41, 2),
    t('c39', 'goal', [], 42, 2),
  ],
};

export const MAPS: readonly MapDef[] = [GATE_CORRIDOR];

export function mapById(id: string): MapDef {
  const m = MAPS.find((x) => x.id === id);
  if (!m) throw new Error(`없는 맵: ${id}`);
  return m;
}
