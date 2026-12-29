import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ GameObjects: {}, Scene: class {}, default: {} }));
const { menuLayout } = await import('../src/game/fieldMenu');
const { TIPS } = await import('../src/game/tips');

const source = readFileSync('src/game/FieldScene.ts', 'utf8');

describe('판 메뉴', () => {
  it('항목이 가장 많을 때도 화면 안에 들어가고, 서로 겹치지 않으며, 누를 만한 크기', () => {
    for (const H of [1280, 1440, 1600])
      for (const [acts, switches] of [[4, 7], [7, 9], [8, 10], [10, 12]]) {
        const L = menuLayout(720, H, acts, switches);
        const all = [...L.acts, ...L.switches, L.leave, L.close];
        expect(all).toHaveLength(acts + switches + 2);
        // 맨 위 차례·메뉴 줄과 맵 이름은 가리지 않음
        expect(L.box.y).toBeGreaterThan(300);
        expect(L.box.y + L.box.h).toBeLessThanOrEqual(H);
        all.forEach((a, i) => {
          expect(a.x).toBeGreaterThanOrEqual(L.box.x);
          expect(a.x + a.w).toBeLessThanOrEqual(L.box.x + L.box.w);
          expect(a.y).toBeGreaterThan(L.box.y);
          expect(a.y + a.h).toBeLessThan(L.box.y + L.box.h);
          expect(Math.min(a.w, a.h)).toBeGreaterThanOrEqual(60);
          for (const b of all.slice(i + 1)) expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
        });
        // 제목 줄은 단추 위에
        expect(L.actHead + 24).toBeLessThanOrEqual(L.acts[0].y);
        expect(L.switchHead + 24).toBeLessThanOrEqual(L.switches[0].y);
        expect(L.switchHead).toBeGreaterThanOrEqual(L.acts.at(-1)!.y + L.acts.at(-1)!.h);
      }
  });

  it('한 줄 도움말이 가리키는 메뉴 이름은 실제 메뉴에 있음', () => {
    const named = TIPS.flatMap((t) => [...t.matchAll(/메뉴 「(.+?)」/g)].map((m) => m[1]));
    expect(named.length).toBeGreaterThanOrEqual(4);
    for (const n of named) expect(source, n).toContain(`'${n}'`);
  });
});
