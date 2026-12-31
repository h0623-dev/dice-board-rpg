import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { licenseText } from '../scripts/lib/licenses';
import { LICENSES } from '../src/game/licenses';

const root = resolve(__dirname, '..');

describe('쓴 도구와 글꼴의 이용 허락', () => {
  const full = licenseText(root);

  it('게임과 함께 나가는 코드와 글꼴의 전문이 모두 들어감', () => {
    for (const owner of ['Phaser Studio', 'Arnout Kazemier', 'Liam Brummitt', 'Mapbox', 'Vladimir Agafonkin', 'Kil Hyung-jin']) expect(full).toContain(owner);
    // 조건 글까지 온전히
    expect(full.match(/THE SOFTWARE IS PROVIDED "AS IS"/g)?.length).toBeGreaterThanOrEqual(4);
    expect(full).toContain('SIL OPEN FONT LICENSE Version 1.1');
  });

  it('게임에 넣는 꾸러미가 늘면 안내에도 더해야 함', () => {
    const deps = Object.keys(JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).dependencies);
    expect(deps.sort()).toEqual(['phaser', 'pretendard']);
  });

  it('화면 글은 한국어로만', () => {
    expect(JSON.stringify(LICENSES).replace(/"(title|blocks|list)":/g, '')).not.toMatch(/[A-Za-z]/);
  });
});
