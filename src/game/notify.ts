// 내 차례 알림 [제안] (2026-12-16): 온라인 판에서 다른 앱·다른 탭을 보고 있을 때
// 내 차례가 오거나 방에서 판이 시작되면 휴대폰 알림(서비스 워커)과 창 제목으로 알림.
// 게임 화면을 보고 있을 때는 알리지 않음 (진동·나팔 소리가 이미 있음).

const KEY = 'dbr-notify';
const TITLE = '굴려라 기사단';

function stored(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

function store(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* 막힌 브라우저 */
  }
}

let baseTitle = typeof document !== 'undefined' ? document.title : TITLE;

export const notify = {
  /** 이 브라우저가 알림을 지원하나 (아이폰은 홈 화면에 추가한 앱에서만) */
  get supported(): boolean {
    return typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator;
  },

  /** 켰고 브라우저도 허락함 */
  get enabled(): boolean {
    return this.supported && stored() && Notification.permission === 'granted';
  },

  /** 켜기: 브라우저에 허락을 물음 */
  async enable(): Promise<'on' | 'denied' | 'unsupported'> {
    if (!this.supported) return 'unsupported';
    let p = Notification.permission;
    // 이미 거부된 경우에도 물어보면 브라우저가 바로 답함 (창을 다시 띄우지 않음)
    if (p !== 'granted') p = await Notification.requestPermission();
    if (p !== 'granted') return 'denied';
    store(true);
    return 'on';
  },

  disable(): void {
    store(false);
  },

  /** 화면을 보고 있지 않을 때만 알림. 같은 tag는 앞 알림을 바꿈 */
  show(body: string, tag: string): void {
    if (typeof document === 'undefined' || document.visibilityState === 'visible') return;
    // 창 제목은 알림을 꺼도 바꿈 (컴퓨터 탭에서 보임)
    if (!document.title.startsWith('● ')) baseTitle = document.title;
    document.title = `● ${body} — ${TITLE}`;
    if (!this.enabled) return;
    const opts: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = { body, tag, renotify: true, icon: 'icons/icon-512.png', vibrate: [120, 80, 120] };
    void navigator.serviceWorker.ready
      .then((r) => r.showNotification(TITLE, opts))
      .catch(() => {
        try {
          new Notification(TITLE, opts);
        } catch {
          /* 알림을 못 띄워도 판은 그대로 */
        }
      });
  },
};

// 다시 보면 창 제목을 되돌림
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && document.title.startsWith('● ')) document.title = baseTitle;
  });
}
