import { GameObjects, Scene } from 'phaser';
import { FormationTrial, TRIAL_GAMES, TRIAL_PLAYERS, mapById, roomRule, trialGrade, trialRate, type RoomSettings, type TrialGrade, type TrialStats, type UnitConfig } from '../rules';
import { stayAwake } from './calm';
import { chessmanFace } from './portrait';
import { COLOR, button, fitText, text } from './theme';

/** 한 장면에서 시험에 쓰는 시간 (밀리초). 나머지는 화면 그리기에 남겨 멈춘 것처럼 보이지 않게. 화면이 느린 기기는 조금 더 */
const slice = (delta: number) => Math.min(30, Math.max(9, delta * 0.6));

/** 창이 떠 있는 동안 조금씩 돌림. tick은 판이 하나 끝날 때마다 */
export function runSliced(scene: Scene, owner: GameObjects.Container, task: { readonly done: boolean; readonly games: number; step(): void }, budget: (delta: number) => number, tick: () => void, finish: () => void): void {
  let shown = task.games;
  const run = (_time: number, delta: number) => {
    stayAwake();
    const until = performance.now() + budget(delta);
    while (!task.done && performance.now() < until) task.step();
    if (task.done) {
      scene.events.off('update', run);
      finish();
    } else if (task.games !== shown) {
      shown = task.games;
      tick();
    }
  };
  scene.events.on('update', run);
  owner.once('destroy', () => scene.events.off('update', run));
}

export const GRADE: Record<TrialGrade, [string, string]> = {
  strong: ['강한 편성이에요', '#9be37a'],
  normal: ['보통이에요', '#f6ecd6'],
  weak: ['약한 편성이에요', '#ff9a8a'],
};
const RANK_COLORS = [0xe9c46a, 0xb9c4cc, 0xb87a48, 0x6a5a4a];

/** 끝까지 돌린 결과 (앱을 켜 둔 동안만). 같은 편성·같은 방이면 결과도 같아 다시 돌리지 않음 */
const results = new Map<string, TrialStats>();
/** 견줄 지난번 편성의 열쇠 (방 설정이 같을 때만 견줌) */
let previous: { units: string; room: string } | null = null;

function roomKey(room: RoomSettings): string {
  return JSON.stringify([room.randomMap ? 'random' : room.mapId, room.summonCap, roomRule(room), !!room.noBattle]);
}

/** 이미 시험한 편성의 결과 */
export function trialOf(units: readonly UnitConfig[], room: RoomSettings): TrialStats | undefined {
  return results.get(JSON.stringify(units) + roomKey(room));
}

/** 다른 곳(센 편성 찾기)에서 같은 방법으로 시험한 결과를 기억 */
export function rememberTrial(units: readonly UnitConfig[], room: RoomSettings, t: TrialStats): void {
  results.set(JSON.stringify(units) + roomKey(room), t);
}

/** 두 편성의 1위 % 견주기 (10% 안쪽은 운일 수 있음) */
export function compareWord(now: TrialStats, was: TrialStats): { word: string; color: string } {
  const d = trialRate(now.ranks[0], now.games) - trialRate(was.ranks[0], was.games);
  return Math.abs(d) < 10 ? { word: '비슷해요', color: COLOR.ink } : d > 0 ? { word: '더 세요', color: GRADE.strong[1] } : { word: '더 약해요', color: GRADE.weak[1] };
}

/** 이미 시험한 편성이면 한 줄 요약 */
export function trialSummary(units: readonly UnitConfig[], room: RoomSettings): string | null {
  const t = trialOf(units, room);
  return t ? `편성 시험 · 1위 ${trialRate(t.ranks[0], t.games)}% — ${GRADE[trialGrade(t)][0]}` : null;
}

/**
 * 편성 시험 창 [제안 2026-12-27]: 봇에게 맡겨 자동 편성 상대 3명과 100판. 숫자가 돌아가는 동안 바로바로 바뀜.
 * 창을 닫으면 그만둠. 다 돌면 결과를 기억하고, 지난번에 시험한 편성과 견줌.
 */
export function trialPanel(scene: Scene, units: readonly UnitConfig[], room: RoomSettings, onClose: () => void): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const uKey = JSON.stringify(units);
  const rKey = roomKey(room);
  const before = previous && previous.room === rKey && previous.units !== uKey ? results.get(previous.units + rKey) : undefined;
  const h = 560 + units.length * 74;
  const top = Math.max(20, (H - h) / 2);
  const left = 40;
  const inner = W - 80;

  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
  const box = scene.add.rectangle(W / 2, top + h / 2, W - 32, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive();
  const c = scene.add.container(0, 0, [shade, box]).setDepth(300);
  const close = () => {
    c.destroy();
    onClose();
  };
  shade.on('pointerdown', close);
  c.add(text(scene, left, top + 34, '편성 시험', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(button(scene, W - 136, top + 10, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));
  const where = `${room.randomMap ? '무작위 맵' : mapById(room.mapId).name} · ${roomRule(room).name}`;
  c.add(fitText(text(scene, left, top + 74, `봇이 대신 ${TRIAL_PLAYERS}명 개인전을 해 봐요 · ${where} · 상대는 자동 편성`, 17, COLOR.muted).setOrigin(0, 0.5), inner));

  const barY = top + 98;
  c.add(scene.add.rectangle(left, barY, inner, 10, 0x000000, 0.45).setOrigin(0));
  const bar = scene.add.rectangle(left, barY, 1, 10, 0x2f9d6a).setOrigin(0);
  const count = text(scene, W - left, barY + 28, '', 17, COLOR.muted).setOrigin(1, 0.5);
  const rate = text(scene, left, top + 172, '', 52, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5);
  const grade = text(scene, left, top + 218, '', 20, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5);
  c.add([bar, count, rate, grade]);

  // 순위마다 막대
  const rows = Array.from({ length: TRIAL_PLAYERS }, (_, i) => {
    const y = top + 258 + i * 34;
    c.add(text(scene, left, y, `${i + 1}위`, 18, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    c.add(scene.add.rectangle(left + 50, y, inner - 120, 18, 0x000000, 0.35).setOrigin(0, 0.5));
    const fill = scene.add.rectangle(left + 50, y, 1, 18, RANK_COLORS[i]).setOrigin(0, 0.5);
    const n = text(scene, W - left, y, '', 18, COLOR.ink).setOrigin(1, 0.5);
    c.add([fill, n]);
    return { fill, n };
  });

  // 팀마다: 얼굴, 전투 승률, 먼저 도착한 판
  const teamTop = top + 408;
  c.add(text(scene, left, teamTop, '팀마다', 19, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5));
  const teams = units.map((u, i) => {
    const y = teamTop + 20 + i * 74;
    c.add(scene.add.rectangle(left, y, inner, 66, 0x000000, 0.28).setOrigin(0));
    u.members.forEach((m, k) => c.add(chessmanFace(scene, m.chessman, left + 8 + k * 58, y + 7, 52, COLOR.goldN)));
    const line = text(scene, left + 194, y + 22, '', 18, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5);
    const goal = text(scene, left + 194, y + 48, '', 17, COLOR.muted).setOrigin(0, 0.5);
    c.add([line, goal]);
    return { line, goal };
  });
  const compare = text(scene, left, top + h - 96, '', 19, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5);
  c.add(compare);
  c.add(fitText(text(scene, left, top + h - 64, '봇끼리 한 결과라 직접 할 때와 다를 수 있어요.', 17, COLOR.muted).setOrigin(0, 0.5), inner));
  c.add(fitText(text(scene, left, top + h - 36, '고르게 겨루면 넷 중 한 번, 25%예요. 10% 안쪽 차이는 운일 수 있어요.', 17, COLOR.muted).setOrigin(0, 0.5), inner));

  const show = (t: TrialStats, over: boolean) => {
    const g = t.games;
    bar.setSize(Math.max(1, (inner * g) / TRIAL_GAMES), 10);
    count.setText(over ? `${g}판 끝` : `${g} / ${TRIAL_GAMES}판`);
    rate.setText(g ? `1위 ${trialRate(t.ranks[0], g)}%` : '…');
    const [label, color] = GRADE[trialGrade(t)];
    grade.setText(over ? label : '돌려 보는 중…').setColor(over ? color : COLOR.muted);
    rows.forEach((r, i) => {
      const p = trialRate(t.ranks[i], g);
      r.fill.setSize(Math.max(1, ((inner - 120) * p) / 100), 18);
      r.n.setText(`${p}%`);
    });
    teams.forEach((x, i) => {
      const m = t.teams[i];
      x.line.setText(m.battles ? `전투 ${m.battles}번 · ${trialRate(m.wins, m.battles)}% 이김` : '아직 전투 없음');
      x.goal.setText(`먼저 도착해 이긴 판 ${m.goals}`);
    });
    if (!over || !before) return;
    const { word, color: tone } = compareWord(t, before);
    fitText(compare.setText(`지난번에 시험한 편성(1위 ${trialRate(before.ranks[0], before.games)}%)과 견주면 ${word}`), inner).setColor(tone);
  };
  const finish = (t: TrialStats) => {
    results.set(uKey + rKey, t);
    previous = { units: uKey, room: rKey };
    show(t, true);
  };

  const known = results.get(uKey + rKey);
  if (known) {
    finish(known);
    return c;
  }
  const trial = new FormationTrial(units, room);
  show(trial.stats, false);
  runSliced(scene, c, trial, slice, () => show(trial.stats, false), () => finish(trial.stats));
  return c;
}
