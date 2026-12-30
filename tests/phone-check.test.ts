import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PaceMeter, parsePace } from '../src/game/pace';
import { browserOf, checkAdvice, checkLines, checkText, paceMark, type Facts } from '../src/game/phoneCheck';
import { GAME_KEYS, KEPT_KEYS } from '../src/game/storedKeys';

const good: Facts = {
  browser: { phone: '안드로이드 14', name: '크롬 131', inApp: false },
  fps: 60, saver: false, calm: false,
  last: { at: '2026-12-30T00:00:00.000Z', sec: 300, fps: 58, stalls: 0, longest: 40, opening: 40, art: 1840, saver: false },
  server: 84, art: { have: 120, all: 331 }, offline: 'on', storage: true, used: 52_000_000, sound: 'on', buzz: true, shake: true,
  alert: 'can', share: 'file', clip: 'mp4', app: 'none', screen: { w: 360, h: 780, dpr: 3 },
};

describe('판 빠르기 재기', () => {
  it('1초에 그린 횟수와 멈칫한 시간을 세고, 다른 앱에 다녀온 동안은 세지 않는다', () => {
    const m = new PaceMeter();
    let t = 1000;
    m.tick(t);
    for (let i = 0; i < 1500; i++) m.tick((t += 20));
    m.tick((t += 400)); // 30초 뒤의 멈칫 (판 시작 15초 뒤)
    m.tick((t += 60_000)); // 다른 앱
    m.skip();
    m.tick((t += 2000)); // 돌아온 직후
    expect(m.note('언제', false, 0)).toEqual({ at: '언제', sec: 30, fps: 49, stalls: 1, longest: 400, opening: 20, art: 0, saver: false });
  });

  it('20초가 안 되는 판은 적지 않고, 깨진 기록은 버린다', () => {
    const m = new PaceMeter();
    for (let i = 0; i < 100; i++) m.tick(i * 16);
    expect(m.note('언제', false, 0)).toBeNull();
    expect(parsePace('{"at":"x","fps":-1}')).toBeNull();
    expect(parsePace('엉뚱')).toBeNull();
    expect(parsePace(JSON.stringify(good.last))).toEqual(good.last);
  });
});

describe('휴대폰 점검', () => {
  it('기기와 브라우저를 알아보고, 다른 앱 안에서 열린 것을 가려낸다', () => {
    const and = 'Mozilla/5.0 (Linux; Android 14; SM-S911N) AppleWebKit/537.36 (KHTML, like Gecko) ';
    expect(browserOf(`${and}Chrome/131.0.0.0 Mobile Safari/537.36`, true)).toEqual({ phone: '안드로이드 14', name: '크롬 131', inApp: false });
    expect(browserOf(`${and}SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36`, true).name).toBe('삼성 인터넷 27');
    expect(browserOf(`${and}Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36;KAKAOTALK 2410`, true)).toEqual({ phone: '안드로이드 14', name: '카카오톡 안', inApp: true });
    expect(browserOf(`${and}Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 DiceKnightsApp/1.0`, true)).toEqual({ phone: '안드로이드 14', name: '굴려라 기사단 앱', inApp: false });
    const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';
    expect(browserOf(`${ios}Version/18.1.1 Mobile/15E148 Safari/604.1`, true)).toEqual({ phone: '아이폰 18.1', name: '사파리 18', inApp: false });
    expect(browserOf(`${ios}CriOS/131.0 Mobile/15E148 Safari/604.1`, true).name).toBe('크롬 131');
    expect(browserOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15', true).phone).toBe('아이패드');
  });

  it('절전이면 1초에 25번만 그려도 부드러운 것으로 본다', () => {
    expect(paceMark(29, true).mark).toBe('good');
    expect(paceMark(29, false).mark).toBe('bad');
    expect(paceMark(40, false).mark).toBe('soso');
  });

  it('다 잘 되면 문제없다고 하고, 급한 것부터 하나만 알려 준다', () => {
    expect(checkAdvice(good).say).toContain('문제없어요');
    expect(checkLines(good).every((l) => l.mark === 'good')).toBe(true);
    const slow = { ...good, fps: 22 };
    expect(checkAdvice(slow).fix).toBe('calm');
    expect(checkAdvice({ ...slow, calm: true }).fix).toBeUndefined();
    expect(checkAdvice({ ...slow, server: null }).say).toContain('서버');
    expect(checkAdvice({ ...slow, server: null, browser: { phone: '', name: '카카오톡 안', inApp: true } }).say).toContain('카카오톡 안에서');
    expect(checkAdvice({ ...slow, storage: false }).say).toContain('저장되지 않아요');
  });

  it('줄과 보내는 글에는 영어가 없고 사는 곳이나 이름이 들어가지 않는다', () => {
    const worst: Facts = { ...good, last: null, server: null, art: null, offline: 'none', storage: false, used: null, sound: 'blocked', buzz: false, shake: false, alert: 'none', share: 'copy', clip: null, app: 'installed' };
    for (const f of [good, worst, { ...good, clip: 'webm' as const, share: 'text' as const, alert: 'denied' as const, offline: 'soon' as const, sound: 'off' as const }]) {
      const say = `${checkText(checkLines(f), '12월 30일')}\n${checkAdvice(f).say}`;
      expect(say).not.toMatch(/[A-Za-z]|undefined|NaN/);
      expect(checkLines(f)).toHaveLength(f.last ? 15 : 14);
    }
    expect(checkText(checkLines(good), '12월 30일').split('\n').slice(0, 4)).toEqual([
      '굴려라 기사단 휴대폰 점검 · 12월 30일',
      '○ 화면 빠르기: 1초에 60번 그림 · 부드러움',
      '○ 지난 판: 1초에 58번 · 멈칫한 적 없음',
      '○ 판 시작 때: 멈칫 없음 · 전투 그림 받기 1.8초',
    ]);
  });
});

describe('기록 모두 지우기', () => {
  it('이 기기에 저장하는 값은 모두 지우는 목록이나 일부러 남기는 목록에 있다', () => {
    const root = resolve(__dirname, '../src');
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]));
    const used = new Set(walk(root).filter((f) => f.endsWith('.ts')).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(?:const \w+ = |localStorage\.\w+\(\s*)'(dbr-[a-z-]+|dice-sfx)'/g)].map((m) => m[1])));
    used.delete('dbr-pace-try'); // 저장이 되는지 써 보고 바로 지움
    expect(used.size).toBeGreaterThan(30);
    expect([...used].filter((k) => !GAME_KEYS.includes(k) && !KEPT_KEYS.includes(k))).toEqual([]);
  });
});
