// 안드로이드 앱(android/…/MainActivity.java의 Bridge)이 게임에 빌려주는 휴대폰 기능 [제안 2026-12-31].
// 앱 안 웹 화면에는 공유 창과 파일 저장이 없고 구글도 로그인을 막아서, 앱이 대신 해 줌.

interface NativeApp {
  /** 휴대폰 공유 창으로 글 보내기 */
  share(title: string, body: string): void;
  /** 갤러리에 저장하고 그 주소를 돌려줌. 못 하면 빈 글 (안드로이드 9 이하) */
  save(name: string, mime: string, base64: string): string;
  /** 저장한 그림·영상을 공유 창으로 */
  shareSaved(address: string, mime: string, title: string, body: string): void;
  /** 휴대폰 브라우저에서 로그인 화면 열기 */
  login(challenge: string): void;
}

declare global {
  interface Window {
    DiceKnights?: NativeApp;
  }
}

/** 앱이 빌려주는 기능. 브라우저이거나 예전 앱이면 null */
export const nativeApp = (): NativeApp | null => (typeof window === 'undefined' ? null : (window.DiceKnights ?? null));

export function toBase64(blob: Blob): Promise<string> {
  return new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).replace(/^[^,]*,/, ''));
    r.onerror = () => fail(r.error ?? new Error('읽지 못했어요'));
    r.readAsDataURL(blob);
  });
}
