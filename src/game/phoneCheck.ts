import type { InstallState } from './device';
import type { PaceNote } from './pace';

/** 휴대폰 점검 [제안 2026-12-30]: 잰 값을 사람이 읽는 줄로 바꿈. 재는 일과 그리는 일은 checkPanel.ts */

export interface Browser {
  phone: string;
  name: string;
  /** 다른 앱(카카오톡·네이버 등) 안에서 열린 화면: 알림·설치·보내기가 막힌 경우가 많음 */
  inApp: boolean;
}

const APPS: [RegExp, string][] = [
  [/KAKAOTALK/i, '카카오톡'],
  [/NAVER\(inapp/i, '네이버 앱'],
  [/DaumApps/i, '다음 앱'],
  [/Instagram/i, '인스타그램'],
  [/FBAN|FBAV/i, '페이스북'],
  [/\bLine\//, '라인'],
  [/everytimeApp/i, '에브리타임'],
];
const BROWSERS: [RegExp, string][] = [
  [/SamsungBrowser\/(\d+)/, '삼성 인터넷'],
  [/Whale\/(\d+)/, '웨일'],
  [/(?:EdgA?|EdgiOS)\/(\d+)/, '엣지'],
  [/OPR\/(\d+)/, '오페라'],
  [/(?:Firefox|FxiOS)\/(\d+)/, '파이어폭스'],
  [/(?:Chrome|CriOS)\/(\d+)/, '크롬'],
  [/Version\/(\d+)[\d.]* .*Safari/, '사파리'],
];

/** 브라우저가 밝히는 글에서 기기와 브라우저 이름만 뽑음 */
export function browserOf(ua: string, touch: boolean): Browser {
  const v = (re: RegExp) => re.exec(ua)?.[1]?.replace(/_/g, '.') ?? '';
  const phone = /iPhone/.test(ua)
    ? `아이폰 ${v(/iPhone OS (\d+(?:_\d+)?)/)}`
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && touch)
      ? `아이패드 ${v(/CPU OS (\d+(?:_\d+)?)/)}`
      : /Android/.test(ua)
        ? `안드로이드 ${v(/Android (\d+(?:\.\d+)?)/)}`
        : /Windows/.test(ua)
          ? '윈도우 컴퓨터'
          : /CrOS/.test(ua)
            ? '크롬북'
            : /Macintosh/.test(ua)
              ? '맥 컴퓨터'
              : '컴퓨터';
  const own = /DiceKnightsApp\//.test(ua);
  const app = own ? null : (APPS.find(([re]) => re.test(ua))?.[1] ?? (/; wv\)/.test(ua) ? '다른 앱' : null));
  if (own || app) return { phone: phone.trim(), name: own ? '굴려라 기사단 앱' : `${app} 안`, inApp: !own };
  const hit = BROWSERS.find(([re]) => re.test(ua));
  return { phone: phone.trim(), name: hit ? `${hit[1]} ${v(hit[0])}`.trim() : '알 수 없는 브라우저', inApp: false };
}

export interface Facts {
  browser: Browser;
  /** 방금 잰 1초에 그린 횟수 */
  fps: number;
  saver: boolean;
  calm: boolean;
  last: PaceNote | null;
  /** 서버까지 다녀온 시간 (밀리초). null = 안 이어짐, 'none' = 서버 주소 없음 */
  server: number | null | 'none';
  /** 이 기기에 받아 둔 전투 그림. null = 저장하지 않는 브라우저 */
  art: { have: number; all: number } | null;
  offline: 'on' | 'soon' | 'none';
  storage: boolean;
  /** 이 게임이 쓰는 저장 공간 (바이트) */
  used: number | null;
  sound: 'on' | 'off' | 'blocked';
  buzz: boolean;
  shake: boolean;
  alert: 'on' | 'can' | 'denied' | 'none';
  share: 'file' | 'text' | 'copy';
  clip: 'mp4' | 'webm' | null;
  app: InstallState;
  screen: { w: number; h: number; dpr: number };
}

/** good = 잘 됨, soso = 되지만 아쉬움, bad = 안 되어 불편함, none = 이 기기에는 없음 */
export type Mark = 'good' | 'soso' | 'bad' | 'none';
export interface Line {
  label: string;
  value: string;
  mark: Mark;
}

const sec = (ms: number): string => `${(ms / 1000).toFixed(ms < 995 ? 2 : 1).replace(/0$/, '').replace(/\.$/, '')}초`;

/** 1초에 그린 횟수를 말로. 절전이면 30번까지만 그리므로 기준이 다름 */
export function paceMark(fps: number, saver: boolean): { mark: Mark; say: string } {
  const [good, ok] = saver ? [25, 18] : [50, 30];
  return fps >= good ? { mark: 'good', say: '부드러움' } : fps >= ok ? { mark: 'soso', say: '조금 끊김' } : { mark: 'bad', say: '많이 끊김' };
}

/** 멈칫한 시간: 0.15초까지는 거의 느끼지 못함 */
const stallMark = (ms: number): Mark => (ms < 150 ? 'good' : ms < 500 ? 'soso' : 'bad');

export function checkLines(f: Facts): Line[] {
  const now = paceMark(f.fps, f.saver);
  const l = f.last;
  const out: Line[] = [{ label: '화면 빠르기', value: `1초에 ${f.fps}번 그림 · ${f.saver ? '절전 중' : now.say}`, mark: now.mark }];
  if (l) {
    out.push({ label: '지난 판', value: `1초에 ${l.fps}번 · ${l.stalls ? `멈칫 ${l.stalls}번, 길게 ${sec(l.longest)}` : '멈칫한 적 없음'}`, mark: paceMark(l.fps, l.saver).mark });
    const art = l.art === null ? '전투 그림을 다 못 받음' : l.art === 0 ? '전투 그림은 이미 있었음' : `전투 그림 받기 ${sec(l.art)}`;
    out.push({ label: '판 시작 때', value: `${l.opening < 100 ? '멈칫 없음' : `길게 ${sec(l.opening)} 멈칫`} · ${art}`, mark: l.art === null ? 'soso' : stallMark(l.opening) });
  } else out.push({ label: '지난 판', value: '한 판 하고 오면 여기에 보여요', mark: 'none' });
  if (f.server !== 'none')
    out.push(
      f.server === null
        ? { label: '게임 서버', value: '이어지지 않음', mark: 'bad' }
        : { label: '게임 서버', value: `이어짐 · 다녀오는 데 ${sec(f.server)}`, mark: f.server < 400 ? 'good' : 'soso' },
    );
  out.push({ label: '기록 저장', value: f.storage ? `됨${f.used ? ` · 그림까지 ${Math.max(1, Math.round(f.used / 1e6))}메가 씀` : ''}` : '막혀 있음', mark: f.storage ? 'good' : 'bad' });
  out.push({ label: '인터넷 없이 열기', value: { on: '됨', soon: '아직 안 됨 (한 번 더 열면 됨)', none: '이 브라우저에서는 안 됨' }[f.offline], mark: f.offline === 'on' ? 'good' : f.offline === 'soon' ? 'soso' : 'none' });
  out.push({ label: '전투 그림', value: f.art ? (f.art.have >= f.art.all ? '모두 받아 둠' : `판에 필요한 것만 받음 · ${f.art.have}/${f.art.all}장 있음`) : '판마다 새로 받음', mark: f.art ? 'good' : 'none' });
  out.push({ label: '소리', value: { on: '남', off: '게임에서 꺼 둠', blocked: '아직 막혀 있음 (화면을 누르면 풀림)' }[f.sound], mark: f.sound === 'blocked' ? 'soso' : f.sound === 'on' ? 'good' : 'none' });
  out.push({ label: '진동', value: f.buzz ? '됨' : '이 브라우저에는 없음', mark: f.buzz ? 'good' : 'none' });
  out.push({ label: '흔들어 굴리기', value: f.shake ? '쓸 수 있음' : '이 기기에는 없음', mark: f.shake ? 'good' : 'none' });
  out.push({ label: '내 차례 알림', value: { on: '켜져 있음', can: '설정에서 켤 수 있음', denied: '브라우저가 막음', none: '이 브라우저에는 없음' }[f.alert], mark: f.alert === 'none' ? 'none' : f.alert === 'denied' ? 'soso' : 'good' });
  out.push({ label: '친구에게 보내기', value: { file: '글과 그림 모두 됨', text: '글만 됨', copy: '글 복사로 대신함' }[f.share], mark: f.share === 'file' ? 'good' : 'soso' });
  out.push({ label: '판 영상 찍기', value: f.clip === 'mp4' ? '됨' : f.clip === 'webm' ? '됨 (일부 메신저에서는 안 열림)' : '안 됨', mark: f.clip === 'mp4' ? 'good' : f.clip ? 'soso' : 'none' });
  out.push({ label: '열린 곳', value: `${f.browser.name}${f.app === 'installed' && !/앱$/.test(f.browser.name) ? ' (홈 화면 앱)' : ''}`, mark: f.browser.inApp ? 'soso' : 'good' });
  out.push({ label: '기기 · 화면', value: `${f.browser.phone} · ${f.screen.w}×${f.screen.h}, ${Number(f.screen.dpr.toFixed(2))}배`, mark: 'good' });
  return out;
}

/** 가장 먼저 해 볼 것 하나. calm이면 단추로 바로 켤 수 있음 */
export function checkAdvice(f: Facts): { say: string; fix?: 'calm' } {
  const slow = [paceMark(f.fps, f.saver).mark, f.last ? paceMark(f.last.fps, f.last.saver).mark : 'good'].some((m) => m !== 'good');
  if (!f.storage) return { say: '기록이 저장되지 않아요. 사생활 보호 창이면 보통 창으로 열어 주세요' };
  if (f.browser.inApp) return { say: `${f.browser.name}에서 열려 있어요. 크롬이나 사파리로 열면 막힌 기능이 풀려요` };
  if (f.server === null) return { say: '서버와 이어지지 않아 온라인을 할 수 없어요. 인터넷을 확인해 주세요' };
  if (slow && !f.calm) return { say: '화면이 끊기면 「움직임 줄이기」를 켜 보세요', fix: 'calm' };
  if (slow) return { say: '다른 앱을 닫고, 휴대폰의 절전 기능을 끄면 나아질 수 있어요' };
  if (f.alert === 'denied') return { say: '내 차례 알림은 브라우저의 사이트 설정에서 풀 수 있어요' };
  return { say: '문제없어요. 이대로 즐기시면 돼요' };
}

const SIGN: Record<Mark, string> = { good: '○', soso: '△', bad: '✕', none: '–' };

/** 보내기 글 */
export function checkText(lines: readonly Line[], day: string): string {
  return [`굴려라 기사단 휴대폰 점검 · ${day}`, ...lines.map((l) => `${SIGN[l.mark]} ${l.label}: ${l.value}`)].join('\n');
}
