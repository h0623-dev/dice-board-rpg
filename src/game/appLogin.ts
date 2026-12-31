// 안드로이드 앱에서 구글 로그인 [제안 2026-12-31]. 구글은 앱 안 웹 화면의 로그인을 막으므로 휴대폰 브라우저를 거침.
//
// 1. 앱: 비밀 글자를 만들어 기기에 두고, 그 해시만 주소에 실어 휴대폰 브라우저를 엶 (?applogin=해시)
// 2. 브라우저: AppLoginScene에서 구글 로그인 → 서버가 해시에 묶인 한 번용 코드를 줌 → 「게임으로 돌아가기」가 앱을 부름
// 3. 앱: 받은 코드(?appcode=)와 1의 비밀 글자를 서버에 내면 접속 표를 받음
// 주소를 남에게 보내 로그인시켜도 비밀 글자가 없는 기기에서는 코드가 쓸모없음 (표준 방식 PKCE와 같은 생각).
import { appChallenge } from '../net/account';
import { nativeApp } from './nativeApp';

const KEY = 'dbr-app-login';
export const APP_PACKAGE = 'io.github.h0623dev.diceknights';

/** 주소에서 한 번만 읽고 지움 (새로 고침해도 다시 하지 않게) */
function take(name: string, shape: RegExp): string | null {
  const q = new URLSearchParams(location.search);
  const v = q.get(name);
  if (v === null) return null;
  q.delete(name);
  const rest = q.toString();
  history.replaceState(history.state, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`);
  return shape.test(v) ? v : null;
}

/** 앱이 연 로그인 화면이면 그 해시 */
export const takeAppLogin = (): string | null => take('applogin', /^[0-9a-f]{64}$/);
/** 브라우저에서 로그인하고 앱으로 돌아왔으면 그 코드 */
export const takeAppCode = (): string | null => take('appcode', /^[0-9a-f]{32}\.[A-Za-z0-9]{32}$/);

/** 앱: 휴대폰 브라우저에서 로그인 시작. 못 하는 앱이면 false */
export async function startAppLogin(): Promise<boolean> {
  const app = nativeApp();
  if (!app) return false;
  const secret = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('');
  localStorage.setItem(KEY, secret);
  app.login(await appChallenge(secret));
  return true;
}

/** 앱: 시작할 때 둔 비밀 글자 (꺼내면 지움) */
export function takeAppSecret(): string {
  const v = localStorage.getItem(KEY) ?? '';
  localStorage.removeItem(KEY);
  return v;
}

/** 브라우저: 코드를 들고 앱으로 돌아가는 주소 (우리 앱만 열 수 있게 이름을 못 박음) */
export const backToApp = (code: string): string => `intent://login?code=${code}#Intent;scheme=diceknights;package=${APP_PACKAGE};end`;
