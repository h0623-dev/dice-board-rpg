import { afterEach, describe, expect, it, vi } from 'vitest';
import { shareImage } from '../src/game/device';

const blob = new Blob(['x'], { type: 'image/jpeg' });
const make = () => shareImage(blob, '결과.jpg', '제목', '글');
afterEach(() => vi.unstubAllGlobals());

describe('그림 보내기', () => {
  it('공유 창이 파일을 받으면 파일과 글을 함께 보냄', async () => {
    const share = vi.fn(async (_d: ShareData) => undefined);
    vi.stubGlobal('navigator', { userAgent: '', share, canShare: () => true });
    const image = make();
    expect(image?.how).toBe('share');
    expect(await image!.run()).toBe('shared');
    expect(share.mock.calls[0][0]).toMatchObject({ title: '제목', text: '글' });
    expect(share.mock.calls[0][0].files?.[0]).toMatchObject({ name: '결과.jpg', type: 'image/jpeg' });
  });

  it('공유 창을 닫은 것은 실패가 아니고, 막힌 것은 실패', async () => {
    const fail = (name: string) => vi.stubGlobal('navigator', { userAgent: '', canShare: () => true, share: async () => Promise.reject(Object.assign(new Error(name), { name })) });
    fail('AbortError');
    expect(await make()!.run()).toBe('shared');
    fail('NotAllowedError');
    expect(await make()!.run()).toBe('failed');
  });

  it('공유 창이 파일을 못 받으면 저장, 안드로이드 앱에서는 둘 다 안 됨', () => {
    vi.stubGlobal('navigator', { userAgent: '', share: async () => undefined, canShare: () => false });
    expect(make()?.how).toBe('save');
    vi.stubGlobal('navigator', { userAgent: 'Android DiceKnightsApp/1.0' });
    expect(make()).toBeNull();
  });
});
