/**
 * 휴대폰 기능 [제안]: 진동, 판 도중 화면 꺼짐 막기, 결과 공유.
 * 기기·브라우저가 지원하지 않으면 조용히 넘어감 (아이폰 사파리는 진동이 없음).
 */
const BUZZ_KEY = 'dbr-buzz';

export const haptics = {
  enabled: (() => {
    try {
      return localStorage.getItem(BUZZ_KEY) !== 'off';
    } catch {
      return true;
    }
  })(),

  /** 이 기기가 진동을 지원하나 (메뉴에 켬·끔을 보일지) */
  get supported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  },

  toggle(): boolean {
    haptics.enabled = !haptics.enabled;
    try {
      localStorage.setItem(BUZZ_KEY, haptics.enabled ? 'on' : 'off');
    } catch {
      /* 저장 못 해도 이번 판은 바뀜 */
    }
    return haptics.enabled;
  },

  /** 진동 (밀리초, 또는 진동·멈춤을 번갈아 적은 목록) */
  buzz(pattern: number | number[]): void {
    if (!haptics.enabled || !haptics.supported) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      /* 사용자가 아직 화면을 누르지 않았으면 막힘 */
    }
  },
};

/** 화면 꺼짐 막기: 판을 하는 동안만. 다른 앱에 갔다 오면 다시 요청 */
interface WakeLockLike {
  release(): Promise<void>;
}
let lock: WakeLockLike | null = null;
let wanted = false;

async function requestLock(): Promise<void> {
  const wl = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<WakeLockLike> } }).wakeLock;
  if (!wl || !wanted || lock || document.visibilityState !== 'visible') return;
  try {
    lock = await wl.request('screen');
    (lock as unknown as EventTarget).addEventListener?.('release', () => (lock = null));
  } catch {
    lock = null;
  }
}

function onVisible(): void {
  if (document.visibilityState === 'visible') void requestLock();
}

export function keepScreenOn(on: boolean): void {
  wanted = on;
  if (on) {
    document.addEventListener('visibilitychange', onVisible);
    void requestLock();
  } else {
    document.removeEventListener('visibilitychange', onVisible);
    const l = lock;
    lock = null;
    void l?.release().catch(() => undefined);
  }
}

/** 결과 글 공유: 휴대폰은 공유 창, 아니면 글을 복사. 무엇을 했는지 돌려줌 */
export async function shareText(title: string, body: string, url: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ title, text: body, url });
      return 'shared';
    }
  } catch (err) {
    // 공유 창을 닫은 것은 실패가 아님
    if ((err as Error)?.name === 'AbortError') return 'shared';
  }
  try {
    await navigator.clipboard.writeText(`${body}\n${url}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}

/** 홈 화면에 추가 (설치형 웹앱). 크롬 계열은 브라우저가 주는 설치 창, 아이폰은 공유 단추 안내 */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let deferredInstall: InstallPromptEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstall = e as InstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => (deferredInstall = null));
}

export type InstallState = 'installed' | 'available' | 'ios' | 'none';

export const appInstall = {
  get state(): InstallState {
    if (typeof window === 'undefined') return 'none';
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return 'installed';
    if (deferredInstall) return 'available';
    if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return 'ios';
    return 'none';
  },

  /** 브라우저 설치 창을 띄움. 설치했으면 true */
  async prompt(): Promise<boolean> {
    const e = deferredInstall;
    if (!e) return false;
    deferredInstall = null;
    await e.prompt();
    return (await e.userChoice).outcome === 'accepted';
  },
};

/** 안드로이드 앱(굴려라 기사단 APK의 웹뷰) 안에서 열렸나 [제안 2026-12-17] */
export function inAndroidApp(): boolean {
  return typeof navigator !== 'undefined' && /DiceKnightsApp\//.test(navigator.userAgent);
}
