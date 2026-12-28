import type { GameObjects, Scene } from 'phaser';
import { FormationSearch, SLOT_ORDER, TRIAL_GAMES, chessman, formationKey, mapById, roomRule, trialGrade, trialRate, type RoomSettings, type UnitConfig } from '../rules';
import { chessmanFace } from './portrait';
import { COLOR, button, fitText, personalName, text } from './theme';
import { GRADE, compareWord, rememberTrial, runSliced, trialOf } from './trialPanel';

/** 한 장면에서 겨루기에 쓰는 시간 (밀리초). 시험보다 판이 많아 조금 더 씀 */
const SLICE = 24;
/** 팀 한 줄 높이 */
export const TEAM_ROW = 86;
const ROW = TEAM_ROW;

/** 팀이 전투에서 쓰는 수치 한 줄 (공격·방어는 그 자리 체스맨, 지력은 3명일 때만) */
function teamLine(u: UnitConfig): string {
  const at = (slot: string) => chessman((u.members.find((m) => m.slot === slot) ?? u.members[0]).chessman);
  const quick = u.members.every((m) => chessman(m.chessman).move === 2);
  return `공격 ${at('attack').attack} · 방어 ${at('defense').defense}${u.members.length === 3 ? ` · 지력 +${at('intellect').intellect}` : ''} · 이동 ${quick ? '4면체 2개' : '6면체 1개'}`;
}

/** 팀 한 줄: 얼굴 · 이름 · 쓰는 수치. missing에 든 카드는 어둡게 「없음」 */
export function teamRow(scene: Scene, u: UnitConfig, left: number, y: number, inner: number, missing?: ReadonlySet<string>): GameObjects.GameObject[] {
  const members = [...u.members].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
  const out: GameObjects.GameObject[] = [scene.add.rectangle(left, y, inner, ROW - 8, 0x000000, 0.28).setOrigin(0)];
  members.forEach((m, k) => {
    const x = left + 8 + k * 68;
    out.push(...chessmanFace(scene, m.chessman, x, y + 8, 62, COLOR.goldN));
    if (missing?.has(m.chessman)) out.push(scene.add.rectangle(x, y + 8, 62, 62, 0x000000, 0.62).setOrigin(0), text(scene, x + 31, y + 39, '없음', 18, '#ff9a8a', { fontStyle: 'bold' }).setOrigin(0.5));
  });
  const tx = left + 222;
  out.push(fitText(text(scene, tx, y + 26, members.map((m) => personalName(chessman(m.chessman).name)).join(' · '), 20, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), inner - 232));
  out.push(fitText(text(scene, tx, y + 54, teamLine(u), 17, COLOR.muted).setOrigin(0, 0.5), inner - 232));
  return out;
}

/**
 * 센 편성 찾기 창 [제안 2026-12-28]: 쓸 수 있는 카드로 만든 편성을 봇끼리 겨루게 하고, 뽑힌 편성을 보여 줌.
 * 「이 편성으로 바꾸기」를 눌러야만 편성이 바뀜. 창을 닫으면 그만둠 (onClose에 null).
 */
export function searchPanel(scene: Scene, room: RoomSettings, o: { allowed?: ReadonlySet<string>; current: readonly UnitConfig[] }, onClose: (found: UnitConfig[] | null) => void): void {
  const { width: W, height: H } = scene.scale;
  const h = 236 + 4 * ROW + 210;
  const top = Math.max(16, (H - h) / 2);
  const left = 40;
  const inner = W - 80;
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
  const box = scene.add.rectangle(W / 2, top + h / 2, W - 32, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive();
  const c = scene.add.container(0, 0, [shade, box]).setDepth(300);
  const close = (found: UnitConfig[] | null = null) => {
    c.destroy();
    onClose(found);
  };
  shade.on('pointerdown', () => close());
  c.add(text(scene, left, top + 34, '센 편성 찾기', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(button(scene, W - 136, top + 10, '닫기', () => close(), { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));

  /** 다시 찾을 때 통째로 다시 그리는 부분 */
  let body = scene.add.container(0, 0);
  c.add(body);

  const start = () => {
    body.destroy();
    body = scene.add.container(0, 0);
    c.add(body);
    let search: FormationSearch;
    try {
      search = new FormationSearch(room, Date.now() % 1_000_000_000, o);
    } catch {
      body.add(text(scene, W / 2, top + h / 2, '이 방에서 쓸 수 있는 카드가 없어요.\n불씨 보관소에서 카드를 모으거나 소환수치 상한을 바꿔 주세요.', 20, COLOR.ink, { align: 'center', lineSpacing: 8 }).setOrigin(0.5));
      return;
    }
    const where = `${room.randomMap ? '무작위 맵' : mapById(room.mapId).name} · ${roomRule(room).name}`;
    body.add(fitText(text(scene, left, top + 74, `${o.allowed ? '가진 카드' : '모든 카드'}로 편성 ${search.candidates}가지를 만들어 봇끼리 겨뤄요 · ${where}`, 17, COLOR.muted).setOrigin(0, 0.5), inner));
    body.add(scene.add.rectangle(left, top + 98, inner, 10, 0x000000, 0.45).setOrigin(0));
    const bar = scene.add.rectangle(left, top + 98, 1, 10, 0x2f9d6a).setOrigin(0);
    const stage = text(scene, left, top + 128, '', 18, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5);
    const count = text(scene, W - left, top + 128, '', 17, COLOR.muted).setOrigin(1, 0.5);
    const head = text(scene, left, top + 172, '', 19, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5);
    body.add([bar, stage, count, head]);

    let shownKey = '';
    let team = scene.add.container(0, 0);
    body.add(team);
    const showBest = (units: readonly UnitConfig[]) => {
      const key = formationKey(units);
      if (key === shownKey) return;
      shownKey = key;
      team.destroy();
      team = scene.add.container(0, 0);
      body.add(team);
      units.forEach((u, i) => team.add(teamRow(scene, u, left, top + 196 + i * ROW, inner)));
    };

    const foot = top + 196 + 4 * ROW;
    const show = () => {
      bar.setSize(Math.max(1, (inner * search.games) / search.total), 10);
      stage.setText(search.done ? '다 찾았어요' : search.stage === 3 ? `마지막 시험 · 새 상대와 ${TRIAL_GAMES}판` : `${search.stage + 1}단계 · 편성 ${search.candidates}가지 겨루는 중`);
      count.setText(search.done ? `${search.games}판 끝` : `${search.games} / ${search.total}판`);
      head.setText(search.done ? '찾은 편성' : search.games ? '지금까지 가장 잘한 편성' : '편성을 만드는 중…');
      if (search.games) showBest(search.best);
    };
    const finish = () => {
      show();
      const r = search.result!;
      const t = r.trial.stats;
      rememberTrial(r.units, room, t);
      const [label, color] = GRADE[trialGrade(t)];
      const rate = text(scene, left, foot + 34, `1위 ${trialRate(t.ranks[0], t.games)}%`, 44, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5);
      body.add([rate, text(scene, left + rate.width + 18, foot + 38, label, 21, color, { fontStyle: 'bold' }).setOrigin(0, 0.5)]);
      const mine = r.same ? undefined : trialOf(o.current, room);
      const cmp = mine ? compareWord(t, mine) : null;
      const line = r.same
        ? '지금 편성이 가장 잘했어요. 다시 찾으면 다른 편성과도 겨뤄 봐요.'
        : cmp
          ? `지금 편성(1위 ${trialRate(mine!.ranks[0], mine!.games)}%)과 견주면 ${cmp.word}`
          : '넷이 고르게 겨루면 25%예요. 봇끼리 한 결과라 직접 할 때와 다를 수 있어요.';
      body.add(fitText(text(scene, left, foot + 82, line, 18, cmp?.color ?? COLOR.muted, { fontStyle: cmp || r.same ? 'bold' : 'normal' }).setOrigin(0, 0.5), inner));
      const half = Math.floor((inner - 10) / 2);
      const y = foot + 114;
      body.add(button(scene, left, y, '다시 찾기', start, { w: half, h: 64, size: 21, align: 'center', color: COLOR.subtle }));
      body.add(r.same ? button(scene, left + half + 10, y, '이대로 두기', () => close(), { w: half, h: 64, size: 21, align: 'center' }) : button(scene, left + half + 10, y, '이 편성으로 바꾸기', () => close(r.units), { w: half, h: 64, size: 21, align: 'center' }));
    };
    show();
    runSliced(scene, body, search, () => SLICE, show, finish);
  };
  start();
}
