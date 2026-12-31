import type { GameObjects, Scene } from 'phaser';
import { giftProblem, giftsLeft, receiveGiftCard, receiveProblem, sendGiftCard, weekKey, type ChessmanDef } from '../rules';
import { TRANSFER_CODE, normalizeCode, showCode } from '../net/transfer';
import { cardGet } from './bigCard';
import { haptics, shareText } from './device';
import { sendGift, takeGift } from './net';
import { loadSave, storeSave } from './save';
import { sfx } from './sfx';
import { textInput } from './textInput';
import { COLOR, button, fitText, text } from './theme';

/** 카드 선물 [개선: 기획서 15절 「친구에게 카드 선물 주 3회」]. 도감과 불씨 보관소의 카드 상세에서 보내고, 보관소에서 받음 */
export interface GiftHooks {
  say(msg: string, bad?: boolean): void;
  /** 가진 카드가 바뀜 */
  changed(): void;
}

let busy = false;

/** 창 하나 (가운데 상자 + 바깥 누르면 닫힘) */
function dialog(scene: Scene, h: number): { c: GameObjects.Container; top: number; close: () => void } {
  const { width: W, height: H } = scene.scale;
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
  const box = scene.add.rectangle(W / 2, H / 2, 660, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive();
  const c = scene.add.container(0, 0, [shade, box]).setDepth(400);
  const close = () => c.destroy();
  shade.on('pointerdown', close);
  return { c, top: H / 2 - h / 2, close };
}

/** 선물 보내기: 한 번 묻고, 서버에 맡긴 뒤 코드를 보여 줌 */
export function giveGift(scene: Scene, c: ChessmanDef, o: GiftHooks): void {
  const week = weekKey(new Date());
  const why = giftProblem(loadSave(), c.id, week);
  if (why) return o.say(why, true);
  const W = scene.scale.width;
  const { c: box, top, close } = dialog(scene, 400);
  box.add(text(scene, W / 2, top + 48, '카드 선물', 22, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
  box.add(fitText(text(scene, W / 2, top + 100, c.name, 32, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5), 600));
  const left = giftsLeft(loadSave(), week);
  box.add(
    text(scene, W / 2, top + 190, `이 카드 1장을 선물 코드로 바꿔요.\n코드를 만들면 내 보관소에서 빠지고, 친구가 7일 안에\n코드를 넣으면 받아요. 이번 주 남은 선물 ${left}번.`, 19, COLOR.ink, { align: 'center', lineSpacing: 6 }).setOrigin(0.5),
  );
  box.add(button(scene, W / 2 - 300, top + 300, '선물 코드 만들기', () => void makeGift(scene, c, close, o), { w: 290, h: 64, align: 'center', size: 20 }));
  box.add(button(scene, W / 2 + 10, top + 300, '그만두기', close, { w: 290, h: 64, align: 'center', color: COLOR.subtle }));
}

async function makeGift(scene: Scene, c: ChessmanDef, closeAsk: () => void, o: GiftHooks): Promise<void> {
  if (busy) return;
  busy = true;
  const week = weekKey(new Date());
  const v = await sendGift(c.id, loadSave().name);
  busy = false;
  closeAsk();
  if (typeof v === 'string') return o.say(`선물 코드를 만들지 못했어요 — ${v}`, true);
  // 서버에 맡긴 뒤에만 카드를 뺌 (그 사이 다른 화면에서 팔았으면 그래도 뺄 것이 없으니 그대로)
  const save = loadSave();
  if (!giftProblem(save, c.id, week)) storeSave(sendGiftCard(save, c.id, week));
  sfx.stamp(scene);
  haptics.buzz(20);
  o.changed();
  const W = scene.scale.width;
  const code = showCode(v.code);
  const { c: box, top, close } = dialog(scene, 440);
  box.add(text(scene, W / 2, top + 48, `「${c.name}」 선물 코드`, 22, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
  box.add(text(scene, W / 2, top + 125, code, 64, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
  box.add(
    text(scene, W / 2, top + 228, '친구에게 이 코드를 보내 주세요. 친구는 불씨 보관소\n「선물 받기 (코드)」에 넣으면 받아요. 한 번만, 7일 동안.\n코드를 잃어버리면 되찾을 수 없어요.', 19, COLOR.ink, { align: 'center', lineSpacing: 6 }).setOrigin(0.5),
  );
  box.add(
    button(scene, W / 2 - 300, top + 330, '코드 보내기 ↗', () => {
      void shareText('굴려라 기사단 카드 선물', `굴려라 기사단 카드 선물 「${c.name}」 — 불씨 보관소 「선물 받기」에 코드 ${code} (7일 안에)`, 'https://h0623-dev.github.io/dice-board-rpg/').then((how) => {
        if (how === 'copied') o.say('코드를 복사했어요');
      });
    }, { w: 290, h: 64, align: 'center', onRelease: true }),
  );
  box.add(button(scene, W / 2 + 10, top + 330, '닫기', close, { w: 290, h: 64, align: 'center', color: COLOR.subtle }));
}

/** 선물 받기: 코드를 넣으면 카드 1장 */
export function askGift(scene: Scene, o: GiftHooks): void {
  const W = scene.scale.width;
  const { c, top, close } = dialog(scene, 360);
  c.add(text(scene, W / 2, top + 50, '받은 선물 코드 (8자)', 22, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5));
  const input = textInput(scene, W / 2 - 240, top + 92, 480, 64, { placeholder: '예: ABCD-EFGH', max: 12, size: 28, center: true, upper: true });
  c.add(input);
  const note = fitText(text(scene, W / 2, top + 192, '', 18, COLOR.muted, { align: 'center' }).setOrigin(0.5), 620);
  c.add(note);
  const go = async () => {
    const code = normalizeCode(input.field.value);
    if (!TRANSFER_CODE.test(code)) return void note.setText('코드는 영문·숫자 8자예요');
    if (busy) return;
    busy = true;
    note.setText('받는 중…');
    // 먼저 무슨 카드인지만 보고(코드는 그대로), 받을 자리가 있을 때만 꺼냄
    const peek = await takeGift(code, true);
    const why = typeof peek === 'string' ? peek : receiveProblem(loadSave(), peek.card);
    if (why) {
      busy = false;
      return void note.setText(why);
    }
    const v = await takeGift(code);
    busy = false;
    if (typeof v === 'string') return void note.setText(v);
    const save = loadSave();
    storeSave(receiveGiftCard(save, v.card));
    close();
    haptics.buzz([30, 40, 30]);
    cardGet(scene, { id: v.card, title: '선물 도착!', note: `${v.from} 님이 보낸 카드예요` }, () => o.changed());
  };
  input.field.addEventListener('keydown', (e) => e.key === 'Enter' && void go());
  c.add(button(scene, W / 2 - 290, top + 250, '받기', () => void go(), { w: 280, h: 64, align: 'center' }));
  c.add(button(scene, W / 2 + 10, top + 250, '그만두기', close, { w: 280, h: 64, align: 'center', color: COLOR.subtle }));
  input.field.focus();
}
