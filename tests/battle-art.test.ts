import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import manifest from '../art/manifest.json';
import { ASSET_URLS, assetId } from '../src/game/assets';
import { BATTLE_ART_MB, battleArtOf, bumpFront, isBattleArt, isLateArt, staleArt } from '../src/game/battleArt';
import { CHESSMEN, KEEPERS, MAPS } from '../src/rules';

const root = resolve(__dirname, '..');
const size = (keep: (id: string) => boolean) =>
  manifest.assets.filter((a) => ASSET_URLS.has(a.id) && keep(a.id) && existsSync(resolve(root, a.path))).reduce((n, a) => n + statSync(resolve(root, a.path)).size, 0) / 1e6;

describe('전투 그림 나눠 받기', () => {
  it('체스맨마다 동작 셋과 전용 타격, 수문장은 전용 타격을 받고 겹치는 것은 한 번만', () => {
    expect(battleArtOf(['brann', 'brann'], ['wisp'])).toEqual(['chessman-pose-brann-run', 'chessman-pose-brann-strike', 'chessman-pose-brann-jump', 'fx-hit-brann', 'fx-hit-keeper-wisp']);
  });

  it('싸울 때만 쓰는 그림은 모두 어느 체스맨이나 수문장의 것이라 빠짐없이 받게 된다', () => {
    const all = new Set([...battleArtOf(CHESSMEN.map((c) => c.id), KEEPERS.map((k) => k.id)), ...MAPS.map((m) => assetId.battleScene(m.id))]);
    expect([...ASSET_URLS.keys()].filter((id) => isBattleArt(id) && !all.has(id))).toEqual([]);
  });

  it('처음에 받는 그림은 15메가를 넘지 않고, 설정에 적은 전투 그림 용량은 실제와 맞는다', () => {
    expect(size((id) => !isLateArt(id))).toBeLessThan(15);
    expect(Math.abs(size(isBattleArt) - BATTLE_ART_MB)).toBeLessThan(2);
  });

  it('메모리에서는 오래 안 쓴 것부터 내리고, 지금 쓸 것은 남긴다', () => {
    expect(staleArt(['a', 'b', 'c', 'd'], new Set(['a']), 2)).toEqual(['b', 'c']);
    expect(staleArt(['a', 'b'], new Set(), 5)).toEqual([]);
    // 지금 쓸 것이 정한 수보다 많으면 그만큼은 둠
    expect(staleArt(['x', 'a', 'b', 'c'], new Set(['a', 'b', 'c']), 2)).toEqual(['x']);
  });

  it('새로 찾은 그림이 받을 차례의 맨 앞에 오고, 기다리던 것은 한 번만 남는다', () => {
    expect(bumpFront(['a', 'b', 'c'], ['c', 'x'])).toEqual(['c', 'x', 'a', 'b']);
  });
});
