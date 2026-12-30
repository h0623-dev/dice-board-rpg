import type { GameObjects, Scene } from 'phaser';
import {
  HABIT_NAMES, HABIT_NOTES, STYLE_GAMES, STYLE_MIN_GAMES, STYLE_SURE_GAMES, addStyle, chessman, gameStyle, josa, mySeat, nerveText, replayConfig, seenGames, shadowGame, shadowName, shadowOf, shadowRecord, styleOf,
  type BotHabit, type ReplayRecord, type Style,
} from '../rules';
import type { FieldData } from './FieldScene';
import { SHADE } from './field/BoardView';
import { assetId } from './assets';
import { myTeam } from './myTeam';
import { chessmanFace } from './portrait';
import { loadReplays, loadSave, storeSave } from './save';
import { ATTR_COLORS, COLOR, button, fitText, text } from './theme';

const LEFT = 36;
/** 막대 색: 말투·기사단 색과 같은 갈래 */
const HABIT_COLORS: Record<BotHabit, number> = { plain: 0xb8a68a, brawler: 0xd6483a, careful: 0x3f86e0, trapper: 0x4aa858, runner: 0xe0aa30, spoiler: 0x8d6fd0 };

/** 「내 버릇 · 싸움꾼」 */
export function styleLine(): string {
  const log = loadSave().style;
  const s = styleOf(log);
  if (s) return `내 버릇 · ${HABIT_NAMES[s.habit]} · 내 그림자와 겨루기`;
  return '내 버릇 · 나는 어떻게 두는 사람일까?';
}

/** 아직 살펴보지 않은 내 판 (이 기능이 생기기 전에 끝낸 판). 새 판부터 */
function unread(): { r: ReplayRecord; seat: number }[] {
  const save = loadSave();
  const known = new Set(save.style?.map((g) => g.at));
  // 이미 꽉 찼으면 그보다 옛 판은 더해도 밀려나므로 보지 않음
  const since = (save.style?.length ?? 0) >= STYLE_GAMES ? save.style!.at(-1)!.at : '';
  return loadReplays().items.flatMap((r) => {
    const seat = known.has(r.at) || r.at < since ? null : mySeat(save.entries, r);
    return seat === null ? [] : [{ r, seat }];
  });
}

/**
 * 내 버릇 창 [제안 2026-12-30]: 최근 판에서 내가 고른 수가 여섯 버릇의 봇 가운데 누구와 가까운지,
 * 싸움·갈림길·카드는 어떻게 골랐는지. 아래 단추로 내 버릇대로 두는 「내 그림자」와 일대일
 */
export function stylePanel(scene: Scene, onClose: () => void): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const inner = W - LEFT * 2;
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.72).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade]).setDepth(985);
  let page = scene.add.container(0, 0);
  c.add(page);
  const close = () => {
    c.destroy();
    onClose();
  };
  shade.on('pointerdown', close);

  const sheet = (h: number) => {
    page.destroy();
    page = scene.add.container(0, 0);
    c.add(page);
    const top = Math.max(12, (H - h) / 2);
    const put = <T extends GameObjects.GameObject>(o: T): T => (page.add(o), o);
    put(scene.add.rectangle(W / 2, top + h / 2, W - 24, h, 0x1d1830).setStrokeStyle(3, COLOR.goldN).setInteractive());
    put(text(scene, LEFT, top + 40, '내 버릇', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    put(button(scene, W - 136, top + 14, '닫기', close, { w: 100, h: 50, size: 19, align: 'center', color: COLOR.subtle }));
    return { top, put };
  };

  /** 판이 모자랄 때 */
  const showEmpty = (): void => {
    const n = seenGames(loadSave().style).length;
    const { top, put } = sheet(420);
    put(text(scene, W / 2, top + 116, n >= STYLE_MIN_GAMES ? '아직 버릇이 드러난 순간이 적어요' : `${STYLE_MIN_GAMES - n}판만 더 하면 알 수 있어요`, 26, COLOR.ink, { fontStyle: '900' }).setOrigin(0.5));
    // 모은 판: 등불 다섯
    for (let i = 0; i < STYLE_MIN_GAMES; i++) put(scene.add.circle(W / 2 + (i - (STYLE_MIN_GAMES - 1) / 2) * 56, top + 176, 17, i < n ? COLOR.goldN : 0x3a3350).setStrokeStyle(3, i < n ? 0xffe9b0 : 0x5a5278));
    put(text(scene, W / 2, top + 226, '혼자 한 판과 온라인 판에서 내가 고른 수를 보고\n싸움꾼인지, 신중파인지, 달리기꾼인지 알려 드려요.\n그러고 나면 나처럼 두는 「내 그림자」와 겨룰 수 있어요.', 19, COLOR.muted, { align: 'center', lineSpacing: 8 }).setOrigin(0.5, 0));
    put(text(scene, W / 2, top + 370, '자동 진행으로 둔 수는 세지 않아요', 17, COLOR.muted).setOrigin(0.5));
  };

  const showStyle = (s: Style): void => {
    const facts: [string, string, string][] = [
      [
        '싸움',
        s.chances ? `고를 수 있던 ${s.chances}번 중 ${s.fights}번 걸었어요` : '아직 고를 일이 없었어요',
        s.fights ? (s.bold ? `그중 ${s.bold}번은 평균으로 밀리는 싸움이었어요` : '밀리는 싸움은 한 번도 걸지 않았어요') : '',
      ],
      ['갈림길', s.forks[1] ? `${s.forks[1]}번 중 ${s.forks[0]}번 가까운 길로 갔어요` : '아직 만난 적이 없어요', ''],
      ['쓴 카드', `이동 ${s.cards.move} · 함정 ${s.cards.trap} · 연막 ${s.cards.smoke} · 전투 ${s.cards.battle} · 그 밖 ${s.cards.other}`, ''],
    ];
    const factH = (more: string) => (more ? 78 : 52);
    const tall = 720 + facts.reduce((n, f) => n + factH(f[2]) + 8, 0);
    const { top, put } = sheet(tall);
    const units = myTeam(scene);
    // 머리: 내 대표 체스맨과 그 뒤의 그림자
    const lead = units[0]?.members.find((m) => m.slot === 'attack') ?? units[0]?.members[0];
    const key = lead ? assetId.piece(lead.chessman) : '';
    if (lead && scene.textures.exists(key)) {
      const pose = (x: number, h: number) => {
        const img = scene.add.image(x, top + 236, key).setOrigin(0.5, 0.92);
        return put(img.setScale(h / img.height));
      };
      pose(LEFT + 118, 176).setTint(SHADE).setAlpha(0.75);
      pose(LEFT + 62, 156);
    } else if (lead) for (const o of chessmanFace(scene, lead.chessman, LEFT + 20, top + 104, 120, ATTR_COLORS[chessman(lead.chessman).attribute])) put(o as GameObjects.Image);
    const tx = LEFT + 196;
    const tw = W - LEFT - tx;
    put(text(scene, tx, top + 122, HABIT_NAMES[s.habit], 46, `#${HABIT_COLORS[s.habit].toString(16).padStart(6, '0')}`, { fontStyle: '900' }).setOrigin(0, 0.5));
    put(fitText(text(scene, tx, top + 170, HABIT_NOTES[s.habit], 19, COLOR.ink).setOrigin(0, 0.5), tw));
    put(fitText(text(scene, tx, top + 204, `최근 ${s.games}판에서 본 버릇이에요${s.games < STYLE_SURE_GAMES ? ' (아직 짐작)' : ''}`, 17, COLOR.muted).setOrigin(0, 0.5), tw));
    // 둘째로 가까운 버릇이 거의 같으면 그것도
    const also = s.close[1];
    if (s.close[0].rate - also.rate < 0.1) put(fitText(text(scene, tx, top + 232, `${josa(HABIT_NAMES[also.habit], '과', '와')}도 아주 비슷해요`, 17, COLOR.muted).setOrigin(0, 0.5), tw));

    let y = top + 268;
    const near = Math.round(s.close[0].rate * s.split);
    put(fitText(text(scene, LEFT, y, `버릇마다 뜻이 갈린 ${s.split}번 가운데 ${near}번을 ${HABIT_NAMES[s.habit]}처럼 두었어요`, 18, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), inner));
    y += 36;
    const barX = LEFT + 112;
    const barW = inner - 112 - 64;
    for (const { habit, rate } of s.close) {
      const on = habit === s.habit;
      put(text(scene, LEFT, y, HABIT_NAMES[habit], 18, on ? COLOR.gold : COLOR.ink, { fontStyle: on ? '900' : 'bold' }).setOrigin(0, 0.5));
      put(scene.add.rectangle(barX, y, barW, 18, 0x000000, 0.4).setOrigin(0, 0.5));
      if (rate > 0) put(scene.add.rectangle(barX, y, barW * rate, 18, HABIT_COLORS[habit], on ? 1 : 0.7).setOrigin(0, 0.5));
      put(text(scene, W - LEFT, y, `${Math.round(rate * 100)}%`, 18, on ? COLOR.gold : COLOR.muted, { fontStyle: 'bold' }).setOrigin(1, 0.5));
      y += 34;
    }

    y += 14;
    for (const [name, body, more] of facts) {
      const h = factH(more);
      put(scene.add.rectangle(LEFT, y, inner, h, 0x000000, 0.28).setOrigin(0));
      put(text(scene, LEFT + 14, y + 26, name, 18, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5));
      put(fitText(text(scene, LEFT + 96, y + 26, body, 18, COLOR.ink).setOrigin(0, 0.5), inner - 110));
      if (more) put(fitText(text(scene, LEFT + 96, y + 55, more, 17, COLOR.muted).setOrigin(0, 0.5), inner - 110));
      y += h + 8;
    }

    // 내 그림자
    const me = loadSave().name || '나';
    const rec = shadowRecord(loadSave().entries);
    const by = top + tall - 176;
    put(scene.add.rectangle(LEFT, by, inner, 2, 0x5a5278).setOrigin(0));
    put(fitText(text(scene, LEFT, by + 28, `${shadowName(me)}${rec.games ? ` · 최근 ${rec.games}판 ${rec.wins}승 ${rec.games - rec.wins}패` : ''}`, 20, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5), inner));
    put(fitText(text(scene, LEFT, by + 58, `${HABIT_NAMES[s.habit]}처럼 두고, ${nerveText(s.nerve)}. 편성은 지금 내 것과 같아요`, 17, COLOR.muted).setOrigin(0, 0.5), inner));
    put(button(scene, LEFT, by + 84, '내 그림자와 겨루기', () => {
      const seed = Date.now() % 1_000_000_000;
      scene.scene.start('field', { ...shadowGame({ name: me, units }, shadowOf(s), seed), seed } satisfies FieldData);
    }, { w: inner, h: 68, size: 24, align: 'center', color: 0x5a4a9c }));
  };

  // 예전 판은 한 번에 하나씩 살펴봄 (휴대폰에서 멈칫하지 않게)
  const todo = unread();
  const total = todo.length;
  const next = (): void => {
    if (!c.active) return;
    const job = todo.shift();
    if (!job) {
      const s = styleOf(loadSave().style);
      return s ? showStyle(s) : showEmpty();
    }
    const { top, put } = sheet(220);
    put(text(scene, W / 2, top + 130, `지난 판을 살펴보는 중 · ${total - todo.length}/${total}`, 22, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5));
    scene.time.delayedCall(30, () => {
      if (!c.active) return;
      const save = loadSave();
      try {
        storeSave({ ...save, style: addStyle(save.style, gameStyle(replayConfig(job.r), job.r.actions, job.seat, job.r.at)) });
      } catch {
        // 규칙이 바뀌어 다시 돌릴 수 없는 옛 기록
      }
      next();
    });
  };
  next();
  return c;
}
