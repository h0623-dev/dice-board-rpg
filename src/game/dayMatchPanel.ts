import type { GameObjects, Scene } from 'phaser';
import { OUTLOOK_NOW, chessman, dayMatch, guessDay, guessOn, guessTrail, josa, outlookPercent, packReplay, type DayMatch, type UnitConfig } from '../rules';
import { assetId } from './assets';
import { waxSeal } from './chrome';
import { shareText } from './device';
import type { FieldData } from './FieldScene';
import { runOutlook } from './outlookRun';
import { chessmanFace, coverImage } from './portrait';
import { loadSave, storeSave } from './save';
import { seatStrip } from './seatMark';
import { ATTR_COLORS, COLOR, button, fitText, onPress, personalName, pillLabel, text } from './theme';

/**
 * 오늘의 승부 [제안 2026-12-30]: 날마다 모두에게 같은 봇끼리의 판에서 누가 이길지 고르고 구경함.
 * 거는 것도 받는 것도 없음. 셈은 src/rules/day-match.ts
 */
const SITE = 'https://h0623-dev.github.io/dice-board-rpg/';
const W0 = 680;
const CARD_H = 196;
const FACE = 88;
const SLOTS = { attack: '공격', defense: '방어', intellect: '지원' } as const;
/** 맞힌 기록을 보여 줄 날 수 */
const TRAIL = 14;

/** 한 번 만든 오늘의 판 (창을 다시 열 때 또 만들지 않게) */
let made: { day: string; match: DayMatch } | null = null;

const dateText = (day: string) => `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`;

/** 「구경하기」 단추 아래 작은 글 */
export function dayMatchLine(day: string): string {
  const g = guessOn(loadSave().guess, day);
  return !g ? '● 오늘의 승부' : g.open ? '보던 승부' : g.pick === g.won ? '오늘 맞힘' : '오늘 빗나감';
}

export function dayMatchPanel(scene: Scene, day: string, free: () => void): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const h = 1112;
  const top = Math.round((H - h) / 2);
  const x = (W - W0) / 2;
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.75).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(W / 2, H / 2, W - 12, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(985);
  const close = () => c.destroy();
  shade.on('pointerdown', close);
  c.add([
    text(scene, x + 8, top + 38, '오늘의 승부', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5),
    text(scene, x + 176, top + 40, dateText(day), 20, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5),
    button(scene, x + W0 - 100, top + 14, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }),
  ]);
  const wait = text(scene, W / 2, H / 2, '오늘의 판을 차리는 중…', 22, COLOR.ink).setOrigin(0.5);
  c.add(wait);

  const toast = (msg: string) => {
    if (!c.active) return;
    const t = text(scene, W / 2, H / 2 + h / 2 - 190, msg, 20, '#ffffff', { fontStyle: 'bold', backgroundColor: '#1c120af2', padding: { x: 14, y: 9 } }).setOrigin(0.5);
    c.add(t);
    scene.time.delayedCall(2600, () => t.destroy());
  };

  let choice: number | null = null;
  let rates: number[] | null = null;
  let body: GameObjects.Container | null = null;

  const draw = (m: DayMatch) => {
    body?.destroy();
    const b = (body = scene.add.container(0, 0));
    c.add(b);
    const add = (...objs: GameObjects.GameObject[]) => void b.add(objs);
    const names = m.config.players.map((p) => p.name);
    const rec = loadSave().guess;
    const g = guessOn(rec, day);
    const over = !!g && !g.open;
    const pick = g?.pick ?? choice;

    // 어디서
    let y = top + 74;
    const bg = assetId.map(m.config.map.id);
    add(scene.add.rectangle(x, y, W0, 104, 0x1c120a).setOrigin(0));
    if (scene.textures.exists(bg)) add(coverImage(scene, bg, x, y, W0, 104, 0.45));
    add(scene.add.rectangle(x, y + 52, W0, 52, 0x000000, 0.62).setOrigin(0), scene.add.rectangle(x, y, W0, 104).setOrigin(0).setStrokeStyle(2, COLOR.brass));
    add(fitText(text(scene, x + 16, y + 78, m.config.map.name, 23, '#ffffff', { fontStyle: '900' }).setOrigin(0, 0.5), 400));
    add(text(scene, x + W0 - 16, y + 78, over && rates ? `확률은 같은 편성으로 ${OUTLOOK_NOW}번 둬 본 것` : '모두에게 같은 판 · 봇 셋', 17, '#ffe7b8').setOrigin(1, 0.5));

    // 누가 겨루나
    y += 114;
    m.config.players.forEach((p, i) => {
      const mine = pick === i;
      const won = over && g.won === i;
      const card = scene.add.rectangle(x, y, W0, CARD_H, won ? 0x4a3312 : mine ? 0x3d2a16 : 0x2f1f12).setOrigin(0).setStrokeStyle(mine || won ? 4 : 2, mine || won ? COLOR.goldN : COLOR.brass);
      add(card);
      if (!g)
        onPress(card.setInteractive({ useHandCursor: true }), () => {
          choice = i;
          draw(m);
        });
      add(seatStrip(scene, x + 4, y + 4, 34, CARD_H - 8, i));
      const name = fitText(text(scene, x + 52, y + 26, p.name, 25, COLOR.ink, { fontStyle: '900' }).setOrigin(0, 0.5), 220);
      add(name, text(scene, x + 52 + name.width + 12, y + 28, `${i + 1}번째로 굴림`, 17, COLOR.muted).setOrigin(0, 0.5));
      if (mine) add(scene.add.container(x + W0 - (over && rates ? 330 : 84), y + 26, pillLabel(scene, 0, 0, '내가 고른 편', 18)));
      if (over && rates) add(text(scene, x + W0 - 16, y + 27, `이길 확률 ${outlookPercent(rates[i])}`, 19, won ? COLOR.gold : COLOR.ink, { fontStyle: 'bold' }).setOrigin(1, 0.5));
      let fx = x + 52;
      for (const u of p.units as UnitConfig[]) {
        for (const mem of u.members) {
          const def = chessman(mem.chessman);
          add(...chessmanFace(scene, mem.chessman, fx, y + 50, FACE, ATTR_COLORS[def.attribute]));
          add(fitText(text(scene, fx + FACE / 2, y + 153, personalName(def.name), 17, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5), FACE + 4));
          add(text(scene, fx + FACE / 2, y + 176, SLOTS[mem.slot], 16, COLOR.muted).setOrigin(0.5));
          fx += FACE + 8;
        }
        fx += 18;
      }
      if (won) add(waxSeal(scene, x + W0 - 56, y + 118, 84, 0x9c2a1f, '승리', 22));
      y += CARD_H + 10;
    });

    // 어떻게 됐나
    const who = pick === null ? '' : names[pick];
    const say = !g
      ? pick === null
        ? '누가 첫 등불을 밝힐까요? 한 편을 눌러 고르세요'
        : `${josa(who, '을', '를')} 골랐어요. 구경을 시작하면 바꿀 수 없어요`
      : g.open
        ? `${josa(who, '을', '를')} 골랐어요. 누가 이기는지 끝까지 지켜보세요`
        : g.pick === g.won
          ? `맞혔어요! ${josa(who, '이', '가')} ${m.turns}턴 만에 이겼어요`
          : `아쉬워요. ${josa(who, '을', '를')} 골랐지만 ${josa(names[g.won], '이', '가')} 이겼어요`;
    add(fitText(text(scene, W / 2, y + 22, say, 22, over && g.pick === g.won ? COLOR.gold : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5), W0));

    // 맞힌 기록: 맞힘은 동그라미, 빗나감은 가위표, 안 한 날은 점
    y += 52;
    add(scene.add.rectangle(x, y, W0, 92, 0x1c120a, 0.8).setOrigin(0).setStrokeStyle(1, COLOR.brass));
    add(text(scene, x + 14, y + 22, `최근 ${TRAIL}일`, 17, COLOR.muted).setOrigin(0, 0.5));
    const sum = rec?.tries ? `${rec.tries}번 가운데 ${rec.hits}번 맞힘 · 이어서 ${rec.run}번 · 가장 길게 ${rec.best}번` : '아직 맞힌 기록이 없어요';
    add(fitText(text(scene, x + W0 - 14, y + 22, sum, 18, COLOR.ink, { fontStyle: 'bold' }).setOrigin(1, 0.5), W0 - 140));
    const marks = scene.add.graphics();
    const cw = (W0 - 20) / TRAIL;
    guessTrail(rec, day, TRAIL).forEach((hit, i) => {
      const [cx, cy] = [x + 10 + cw * (i + 0.5), y + 62];
      if (i === TRAIL - 1) marks.lineStyle(2, COLOR.goldN, 0.9).strokeRoundedRect(cx - 20, cy - 20, 40, 40, 8);
      if (hit === null) marks.fillStyle(0x8a7355, 0.7).fillCircle(cx, cy, 4);
      else if (hit) marks.lineStyle(5, 0x5fd08a, 1).strokeCircle(cx, cy, 11);
      else marks.lineStyle(5, 0xe0705a, 1).lineBetween(cx - 9, cy - 9, cx + 9, cy + 9).lineBetween(cx + 9, cy - 9, cx - 9, cy + 9);
    });
    add(marks);

    // 단추
    y += 104;
    const watch = () => {
      if (pick === null) return;
      if (!g) {
        const save = loadSave();
        storeSave({ ...save, guess: guessDay(save.guess, day, pick, m.winner) });
      }
      scene.scene.start('field', { humans: [], replay: packReplay(m.config, m.actions, `guess:${day}`), replayHome: 'title', guess: { day, pick } } satisfies FieldData);
    };
    const main = over ? '다시 보기 ▶' : pick === null ? '이길 것 같은 편을 골라 주세요' : g ? '처음부터 구경하기 ▶' : `${josa(who, '이', '가')} 이긴다! 구경하기 ▶`;
    add(button(scene, x, y, main, watch, { w: over ? 444 : W0, h: 68, size: 23, align: 'center', disabled: pick === null }));
    if (over) {
      const brag = `굴려라 기사단 · ${dateText(day)} 오늘의 승부\n${g.pick === g.won ? `맞혔어요!${(rec?.run ?? 0) > 1 ? ` 이어서 ${rec!.run}번째` : ''}` : '이번에는 빗나갔어요.'} 누가 이길지 골라 보세요`;
      const send = () => void shareText('오늘의 승부', brag, SITE).then((r) => r !== 'shared' && toast(r === 'copied' ? '글을 복사했어요. 붙여 넣어 보내세요' : '보내지 못했어요'));
      add(button(scene, x + 456, y, '친구에게 ↗', send, { w: 224, h: 68, size: 21, align: 'center', color: 0x1f5a6a, onRelease: true }));
    }
    add(button(scene, x, y + 80, '아무 판이나 구경하기', free, { w: W0, h: 56, size: 20, align: 'center', color: COLOR.subtle }));
  };

  // 창을 먼저 그린 뒤에 판을 만듦 (느린 휴대폰에서 누르자마자 멈춘 것처럼 보이지 않게)
  scene.time.delayedCall(40, () => {
    if (!c.active) return;
    if (made?.day !== day) made = { day, match: dayMatch(day) };
    const m = made.match;
    wait.destroy();
    draw(m);
    // 끝난 판은 같은 편성으로 여러 번 둬 본 확률도 (고르기 전에는 알려 주지 않음)
    const g = guessOn(loadSave().guess, day);
    if (!g || g.open) return;
    let run: ReturnType<typeof runOutlook> | null = null;
    const show = () => {
      if (!c.active || !run?.outlook.done) return;
      rates = run.outlook.rates(0);
      draw(m);
    };
    run = runOutlook(m.config, [], null, show);
    c.once('destroy', () => run?.stop());
    show();
  });
  return c;
}
