import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ASSET_URLS, assetId } from '../src/game/assets';
import { artRoom, BATTLE_ART_MB, battleArtOf, bumpFront, guessMb, isBattleArt, isLateArt, splitArt, staleArt } from '../src/game/battleArt';
import { CHESSMEN, KEEPERS, MAPS } from '../src/rules';

const root = resolve(__dirname, '..');
/** 게임에 들어가는 파일 그대로 잼 (또렷한 큰 판과 작은 카드 포함) */
const size = (keep: (id: string) => boolean) => [...ASSET_URLS].filter(([id]) => keep(id)).reduce((n, [, url]) => n + statSync(resolve(root, `.${url.split('?')[0]}`)).size, 0) / 1e6;

describe('전투 그림 나눠 받기', () => {
  it('체스맨마다 동작 셋과 전용 타격, 수문장은 전용 타격을 받고 겹치는 것은 한 번만', () => {
    expect(battleArtOf(['brann', 'brann'], ['wisp'])).toEqual(['big-chessman-piece-brann', 'chessman-pose-brann-run', 'chessman-pose-brann-strike', 'chessman-pose-brann-jump', 'fx-hit-brann', 'big-keeper-wisp', 'fx-hit-keeper-wisp']);
  });

  it('싸울 때만 쓰는 그림은 모두 어느 체스맨이나 수문장의 것이라 빠짐없이 받게 된다', () => {
    const all = new Set([...battleArtOf(CHESSMEN.map((c) => c.id), KEEPERS.map((k) => k.id)), ...MAPS.map((m) => assetId.battleScene(m.id))]);
    expect([...ASSET_URLS.keys()].filter((id) => isBattleArt(id) && !all.has(id))).toEqual([]);
  });

  it('처음에 받는 그림은 15메가를 넘지 않고, 설정에 적은 전투 그림 용량은 실제와 맞는다', () => {
    expect(size((id) => !isLateArt(id))).toBeLessThan(15);
    expect(Math.abs(size(isBattleArt) - BATTLE_ART_MB)).toBeLessThan(2);
  });

  it('메모리에서는 오래 안 쓴 것부터 정한 양만큼만 내리고, 지금 쓸 것은 남긴다', () => {
    const one = () => 1;
    expect(staleArt(['a', 'b', 'c', 'd'], new Set(['a']), 2, one)).toEqual(['b', 'c']);
    expect(staleArt(['a', 'b'], new Set(), 5, one)).toEqual([]);
    // 지금 쓸 것이 정한 양보다 많아도 그것은 둠
    expect(staleArt(['x', 'a', 'b', 'c'], new Set(['a', 'b', 'c']), 2, one)).toEqual(['x']);
    // 큰 그림 하나를 내려 넉넉해지면 거기서 멈춤
    expect(staleArt(['big', 'a', 'b'], new Set(), 3, (id) => (id === 'big' ? 8 : 1))).toEqual(['big']);
  });

  it('메모리가 적은 휴대폰에는 적게 올리고, 그래도 한 싸움에 나오는 것은 모두 들어간다', () => {
    const one = battleArtOf(CHESSMEN.slice(0, 6).map((c) => c.id)).reduce((n, id) => n + guessMb(id), 0);
    for (const m of [undefined, 1, 2, 3, 4, 6, 8]) expect(artRoom(m)).toBeGreaterThanOrEqual(one - 4);
    expect(artRoom(2)).toBeLessThan(artRoom(4));
    expect(artRoom(4)).toBeLessThan(artRoom(8));
  });

  it('여섯 명 판은 앞의 체스맨 것만 올리고 나머지는 받아만 둔다. 빠지는 그림은 없다', () => {
    const ids = battleArtOf(CHESSMEN.slice(0, 18).map((c) => c.id));
    const [now, later] = splitArt(ids, artRoom(4));
    expect([...now, ...later]).toEqual(ids);
    expect(now.reduce((n, id) => n + guessMb(id), 0)).toBeLessThanOrEqual(artRoom(4));
    expect(later.length).toBeGreaterThan(0);
    expect(splitArt(ids.slice(0, 5), 110)).toEqual([ids.slice(0, 5), []]);
  });

  it('새로 찾은 그림이 받을 차례의 맨 앞에 오고, 기다리던 것은 한 번만 남는다', () => {
    expect(bumpFront(['a', 'b', 'c'], ['c', 'x'])).toEqual(['c', 'x', 'a', 'b']);
  });
});
