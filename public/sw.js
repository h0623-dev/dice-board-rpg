/*
 * 오프라인 실행용 서비스 워커 (휴대폰 홈 화면에 설치한 웹앱이 인터넷 없이도 열리게).
 * - 첫 화면(index.html)은 인터넷 먼저: 새 판이 배포되면 바로 새 화면, 끊겼으면 저장해 둔 화면
 * - 나머지(코드·그림·글꼴, 빌드 때 이름에 해시가 붙음)는 저장본 먼저, 없으면 받아서 저장
 * 같은 사이트 주소만 다루고, 다른 사이트 요청은 건드리지 않음.
 */
// 서버가 「Vary: Origin」을 붙여도 같은 파일로 봄 (모듈 코드 요청은 Origin 머리말이 달라 저장본을 못 찾는 일이 있음)
const CACHE = 'dbr-cache-v1';
const MAX_ENTRIES = 2500;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('dbr-cache-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// 처음 열 때는 서비스 워커가 깔리기 전에 받은 파일이 저장되지 않으므로, 화면이 받은 파일 목록을 받아 저장
self.addEventListener('message', (event) => {
  const urls = event.data && event.data.type === 'cache-urls' ? event.data.urls : null;
  if (!Array.isArray(urls)) return;
  event.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.all(
        urls
          .filter((u) => typeof u === 'string' && new URL(u).origin === self.location.origin)
          .map((u) => c.match(u).then((hit) => hit || fetch(u).then((res) => (res.ok ? c.put(u, res) : undefined)).catch(() => undefined))),
      ).then(() => trim(c)),
    ),
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ENTRIES; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html').then((r) => r || caches.match('./'))),
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy).then(() => trim(c)));
          }
          return res;
        }),
    ),
  );
});

// 내 차례 알림을 누르면 열려 있는 게임 창으로, 없으면 새로 엶 [제안]
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const mine = list.find((c) => new URL(c.url).pathname.startsWith(new URL(self.registration.scope).pathname));
      return mine ? mine.focus() : self.clients.openWindow(self.registration.scope);
    }),
  );
});
