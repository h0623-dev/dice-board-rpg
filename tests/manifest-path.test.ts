import { describe, expect, it } from 'vitest';
import { safePath } from '../scripts/lib/manifest';

describe('아트 manifest 도우미', () => {
  it('허용 폴더 밖으로는 쓰지 않는다', () => {
    expect(safePath('/repo', 'assets/images/maps/a.webp', 'assets/images/')).toContain('a.webp');
    expect(() => safePath('/repo', '../outside.webp', 'assets/images/')).toThrow('허용되지 않은');
    expect(() => safePath('/repo', 'assets/images/../../x.webp', 'assets/images/')).toThrow('허용되지 않은');
    expect(() => safePath('/repo', 'src/main.ts', 'assets/images/')).toThrow('허용되지 않은');
  });
});
