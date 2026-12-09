// 텍스트로 한 판 시뮬레이션: npm run sim -- --seed 7 --players 4
// Node 타입 패키지 없이 쓰기 위한 최소 선언
declare const process: { argv: string[] };

import { formatGame, rosterText, sampleConfig, simulate } from '../src/rules';

function arg(name: string, fallback: number): number {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
}

const config = sampleConfig(arg('seed', 1), arg('players', 4));
console.log(rosterText(config));
console.log(formatGame(simulate(config)));
