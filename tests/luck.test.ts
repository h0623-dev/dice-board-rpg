import { describe, expect, it } from 'vitest';
import { botAction, gameSummary, sampleConfig, simulate, type Action } from '../src/rules';

describe('판 요약 주사위 운', () => {
  it('0~100 사이이고 주사위를 굴린 사람만 값이 있음', () => {
    for (const seed of [4, 5, 6]) {
      const config = sampleConfig(seed, 4);
      const actions: Action[] = [];
      simulate(config, (st) => { const a = botAction(st); actions.push(a); return a; });
      for (const p of gameSummary(config, actions)) {
        if (p.dice === 0) expect(p.luck).toBeNull();
        else {
          expect(p.luck).toBeGreaterThanOrEqual(0);
          expect(p.luck).toBeLessThanOrEqual(100);
        }
        expect(p.dice).toBeGreaterThan(0);
      }
    }
  });

  it('여러 판을 모으면 평균은 50 가까이', () => {
    let sum = 0;
    let n = 0;
    for (let seed = 10; seed < 30; seed++) {
      const config = sampleConfig(seed, 4);
      const actions: Action[] = [];
      simulate(config, (st) => { const a = botAction(st); actions.push(a); return a; });
      for (const p of gameSummary(config, actions)) if (p.luck !== null) { sum += p.luck * p.dice; n += p.dice; }
    }
    expect(Math.abs(sum / n - 50)).toBeLessThan(6);
  });
});
