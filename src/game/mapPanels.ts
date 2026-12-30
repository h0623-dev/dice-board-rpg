// 내 맵 화면의 작은 창들 [제안 2026-12-30]: 봇으로 시험해 보기 · 받은 맵 넣기 · 보내기
import type { GameObjects, Scene } from 'phaser';
import { MAP_TRIAL_GAMES, MapTrial, baseMapId, mapById, mapVerdict, type MapDef, type MapTrialStats } from '../rules';
import { findMapId, mapUrl } from '../net/map-link';
import { BAD, GOOD, LEFT, frame } from './formationFrame';
import { scanPanel } from './scanPanel';
import { textInput } from './textInput';
import { COLOR, button, fitText, text } from './theme';
import { runSliced } from './trialPanel';

/** 판의 작은 지도(302)보다 위 */
const OVER = 350;
/** 끝까지 돌린 결과 (켜 둔 동안만). 같은 맵이면 다시 돌리지 않음 */
const results = new Map<string, MapTrialStats>();
const GRADE_COLOR = { good: GOOD, long: '#ffd98a', short: BAD, endless: BAD } as const;

/** 봇 4명이 20판: 몇 바퀴에 끝나는지, 바탕 맵과 견줌 */
export function mapTrialPanel(scene: Scene, map: MapDef): void {
  const W = scene.scale.width;
  const inner = W - LEFT * 2;
  const { c, top } = frame(scene, 470, '봇으로 시험해 보기', () => undefined);
  c.setDepth(OVER);
  c.add(fitText(text(scene, LEFT, top + 84, `「${map.name}」에서 봇 네 명이 ${MAP_TRIAL_GAMES}판을 해 봐요`, 19, COLOR.ink).setOrigin(0, 0.5), inner));
  c.add(scene.add.rectangle(LEFT, top + 112, inner, 10, 0x000000, 0.45).setOrigin(0));
  const bar = scene.add.rectangle(LEFT, top + 112, 1, 10, 0x2f9d6a).setOrigin(0);
  const verdict = text(scene, LEFT, top + 158, '돌려 보는 중…', 22, COLOR.muted, { fontStyle: '900' }).setOrigin(0, 0.5);
  c.add([bar, verdict]);
  const line = (y: number, label: string): GameObjects.Text => {
    c.add(text(scene, LEFT, y, label, 18, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    const t = text(scene, LEFT, y + 30, '…', 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5);
    c.add(t);
    return t;
  };
  const mine = line(top + 212, '이 맵');
  const base = mapById(baseMapId(map.id));
  const theirs = line(top + 290, `바탕 맵 (${base.name})`);
  c.add(fitText(text(scene, LEFT, top + 372, `한 바퀴 = 모두가 한 번씩. 50바퀴를 넘기면 판이 그냥 끝나요`, 17, COLOR.muted).setOrigin(0, 0.5), inner));
  c.add(fitText(text(scene, LEFT, top + 400, '봇끼리 한 결과라 직접 할 때와 다를 수 있어요', 17, COLOR.muted).setOrigin(0, 0.5), inner));
  const show = (t: GameObjects.Text, s: MapTrialStats): void => {
    if (!s.games) return;
    fitText(t.setScale(1).setText(`평균 ${Math.round(s.rounds / s.games)}바퀴 · 전투 ${Math.round(s.battles / s.games)}번${s.timeUps ? ` · 못 끝낸 판 ${s.timeUps}` : ''}`), inner);
  };
  const run = (m: MapDef, out: GameObjects.Text, from: number, done: (s: MapTrialStats) => void): void => {
    const paint = (s: MapTrialStats): void => {
      show(out, s);
      bar.setSize(Math.max(1, inner * (from + s.games / MAP_TRIAL_GAMES / 2)), 10);
    };
    const old = results.get(m.id);
    if (old) return paint(old), done(old);
    const trial = new MapTrial(m);
    const task = { get done() { return trial.done; }, get games() { return trial.stats.games; }, step: () => trial.step() };
    runSliced(scene, c, task, (delta) => Math.min(30, Math.max(9, delta * 0.6)), () => paint(trial.stats), () => {
      results.set(m.id, trial.stats);
      paint(trial.stats);
      done(trial.stats);
    });
  };
  run(map, mine, 0, (s) => {
    const v = mapVerdict(s);
    fitText(verdict.setText(v.line).setColor(GRADE_COLOR[v.grade]), inner);
    run(base, theirs, 0.5, () => undefined);
  });
}

/** 내 맵 보내기: 옆 사람은 카메라로, 멀리 있으면 주소로 */
export function sendMap(scene: Scene, id: string): void {
  const name = mapById(id).name;
  scanPanel(scene, {
    title: `「${name}」 보내기`,
    opens: '이 맵이 열려요',
    url: mapUrl(location.href, id),
    share: { title: '굴려라 기사단 맵', body: `굴려라 기사단 — 내가 만든 맵 「${name}」에서 한 판 해요!` },
    depth: OVER,
  });
}

/** 받은 맵 넣기: 받은 글이나 주소를 붙여 넣음 (홈 화면에 둔 게임은 주소를 눌러도 여기로 오지 않아서) */
export function pasteMapPanel(scene: Scene, onFound: (id: string) => void): void {
  const W = scene.scale.width;
  const inner = W - LEFT * 2;
  const { c, top } = frame(scene, 310, '받은 맵 넣기', () => undefined);
  c.setDepth(OVER);
  const note = text(scene, W / 2, top + 262, '', 17, COLOR.muted).setOrigin(0.5);
  c.add(note);
  const say = (msg: string, color = COLOR.muted) => void (note.active && fitText(note.setScale(1).setText(msg).setColor(color), inner));
  say('친구가 보낸 맵 주소를 붙여 넣으세요');
  const open = (v: string): void => {
    const id = findMapId(v);
    if (!id) return say(v.trim() ? '맵 주소를 찾지 못했어요. 끝까지 복사했는지 봐 주세요' : '받은 주소를 먼저 넣어 주세요', BAD);
    c.destroy();
    onFound(id);
  };
  const input = textInput(scene, LEFT, top + 88, inner, 58, { placeholder: '받은 맵 주소', max: 1200, onEnter: open });
  c.add(input);
  const half = Math.floor((inner - 10) / 2);
  c.add(
    button(scene, LEFT, top + 164, '붙여넣기', () => {
      const paste = navigator.clipboard?.readText?.();
      if (!paste) return say('위 칸을 길게 눌러 붙여 넣어 주세요', BAD);
      void paste.then(
        (v) => {
          if (!note.active) return;
          input.field.value = v.slice(0, 1200);
          open(v);
        },
        () => say('위 칸을 길게 눌러 붙여 넣어 주세요', BAD),
      );
    }, { w: half, h: 60, size: 20, align: 'center', color: COLOR.subtle, onRelease: true }),
  );
  c.add(button(scene, LEFT + half + 10, top + 164, '맵 열기', () => open(input.field.value), { w: half, h: 60, size: 20, align: 'center' }));
}

/** 이름 바꾸기 */
export function renamePanel(scene: Scene, now: string, max: number, onDone: (name: string) => void): void {
  const W = scene.scale.width;
  const inner = W - LEFT * 2;
  const { c, top, close } = frame(scene, 240, '맵 이름', () => undefined);
  c.setDepth(OVER);
  const done = (v: string): void => {
    close();
    onDone(v);
  };
  const input = textInput(scene, LEFT, top + 84, inner, 58, { placeholder: '맵 이름', max, value: now, onEnter: done });
  c.add(input);
  c.add(button(scene, LEFT, top + 160, '이 이름으로', () => done(input.field.value), { w: inner, h: 60, size: 21, align: 'center' }));
}
