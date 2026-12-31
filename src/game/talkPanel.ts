import { GameObjects, Scene } from 'phaser';
import { loadMutes, toggleMute } from './mutes';
import { COMPLAINT_REASONS } from '../net/complaint';
import { COLOR, button, fitText, text } from './theme';

/** 눌러서 바로 보내는 말 [제안]. 앞의 넷은 채팅 창에도 있음 */
export const QUICK_WORDS = ['잘 부탁해요', '좋은 수!', '아깝다', '수고했어요', '고마워요', '미안해요', '잠깐만요', '한 판 더 해요'] as const;

/** 「말하기」를 누르면 바로 아래에 펼쳐지는 빠른 말 묶음 [제안 2026-12-29]. 하나를 누르면 보내고 닫힘 */
export function talkMenu(scene: Scene, x: number, y: number, on: { say: (v: string) => void; write: () => void; mute: () => void }): GameObjects.Container {
  const [bw, bh, gap] = [176, 52, 8];
  const rows = QUICK_WORDS.length / 2;
  const c = scene.add.container(0, 0);
  const pick = (fn: () => void) => () => {
    c.destroy();
    fn();
  };
  const shade = scene.add.rectangle(0, 0, scene.scale.width, scene.scale.height, 0x000000, 0.35).setOrigin(0).setInteractive();
  shade.on('pointerdown', () => c.destroy());
  const w = bw * 2 + gap * 3;
  const h = (rows + 1) * (bh + gap) + gap * 2 + 6;
  c.add([shade, scene.add.rectangle(x, y, w, h, 0x24170e, 0.98).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive()]);
  const at = (i: number, row: number) => [x + gap + i * (bw + gap), y + gap + row * (bh + gap)] as const;
  QUICK_WORDS.forEach((q, i) => {
    const [bx, by] = at(i % 2, Math.floor(i / 2));
    c.add(button(scene, bx, by, q, pick(() => on.say(q)), { w: bw, h: bh, size: 19, align: 'center' }));
  });
  const [lx, ly] = at(0, rows);
  c.add(scene.add.rectangle(x + gap, ly + 1, w - gap * 2, 2, COLOR.brass).setOrigin(0));
  c.add(button(scene, lx, ly + 10, '직접 쓰기', pick(on.write), { w: bw, h: bh, size: 18, align: 'center', color: COLOR.subtle }));
  c.add(button(scene, lx + bw + gap, ly + 10, '말 가리기', pick(on.mute), { w: bw, h: bh, size: 18, align: 'center', color: COLOR.subtle }));
  return c;
}

const PER_PAGE = 7;

/**
 * 말 가리기 창 [제안 2026-12-29]: 사람마다 「가리기」·「다시 보기」. 대기실·방·판에서 같이 씀.
 * 「신고」[제안 2026-12-31]를 누르면 까닭을 고르고, 보내면서 그 사람의 말도 가림.
 * people은 창을 열 때의 차례 그대로 둠 (누를 때마다 줄이 뛰어다니지 않게)
 */
export function mutePanel(scene: Scene, people: readonly string[], on: { change: (name: string, muted: boolean) => void; close: () => void; complain: (name: string, reason: number) => void }): GameObjects.Container {
  const { width: W, height: H } = scene.scale;
  const c = scene.add.container(0, 0);
  const pages = Math.max(1, Math.ceil(people.length / PER_PAGE));
  const lines = Math.max(1, Math.min(PER_PAGE, people.length));
  const boxH = 176 + lines * 62 + (pages > 1 ? 62 : 0);
  const y0 = (H - boxH) / 2;
  const close = () => {
    c.destroy();
    on.close();
  };
  let page = 0;
  /** 까닭을 고르는 중인 사람, 이번에 신고한 사람들 */
  let asking: string | null = null;
  const told = new Set<string>();
  const reasons = (name: string) => {
    const h = 190 + COMPLAINT_REASONS.length * 66;
    const top = (H - h) / 2;
    c.add(scene.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive());
    c.add(scene.add.rectangle(40, top, W - 80, h, COLOR.panelDark).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive());
    c.add(fitText(text(scene, W / 2, top + 42, `${name} 님을 왜 신고하나요?`, 26, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5), W - 140));
    c.add(text(scene, W / 2, top + 78, '최근에 한 말이 함께 전해지고, 상대는 누가 신고했는지 몰라요', 17, COLOR.muted).setOrigin(0.5));
    COMPLAINT_REASONS.forEach((r, i) => c.add(button(scene, 70, top + 102 + i * 66, r, () => {
      on.complain(name, i);
      told.add(name);
      if (!loadMutes().includes(name)) on.change(name, toggleMute(name));
      asking = null;
      draw();
    }, { w: W - 140, h: 58, size: 21, align: 'center', color: COLOR.subtle })));
    c.add(button(scene, 70, top + h - 78, '그만두기', () => ((asking = null), draw()), { w: W - 140, h: 58, size: 20, align: 'center', color: 0x35528f }));
  };
  const draw = () => {
    c.removeAll(true);
    if (asking) return reasons(asking);
    const muted = loadMutes();
    c.add(scene.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive().on('pointerdown', close));
    c.add(scene.add.rectangle(20, y0, W - 40, boxH, COLOR.panelDark).setOrigin(0).setStrokeStyle(3, COLOR.goldN).setInteractive());
    c.add(text(scene, 40, y0 + 34, '말 가리기 · 신고', 24, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    c.add(button(scene, W - 132, y0 + 10, '닫기', close, { w: 96, h: 48, size: 18, align: 'center', color: COLOR.subtle }));
    if (!people.length) c.add(text(scene, 40, y0 + 102, '여기에는 다른 사람이 없어요', 19, COLOR.muted).setOrigin(0, 0.5));
    people.slice(page * PER_PAGE, (page + 1) * PER_PAGE).forEach((name, i) => {
      const y = y0 + 76 + i * 62;
      const off = muted.includes(name);
      c.add(fitText(text(scene, 40, y + 26, `${name}${off ? ' · 말 가림' : ''}`, 20, off ? COLOR.muted : COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), W - 380));
      const done = told.has(name);
      c.add(button(scene, W - 312, y, done ? '신고함' : '신고', () => ((asking = name), draw()), { w: 108, h: 52, size: 18, align: 'center', color: 0x8a3a2a, disabled: done }));
      c.add(button(scene, W - 196, y, off ? '다시 보기' : '가리기', () => {
        on.change(name, toggleMute(name));
        draw();
      }, { w: 160, h: 52, size: 18, align: 'center', color: off ? 0x2f6fd6 : COLOR.subtle }));
    });
    if (pages > 1) c.add(button(scene, 40, y0 + 76 + lines * 62, `다음 사람들 (${page + 1}/${pages})`, () => ((page = (page + 1) % pages), draw()), { w: W - 80, h: 52, size: 18, align: 'center', color: COLOR.subtle }));
    c.add(text(scene, 40, y0 + boxH - 84, '가린 사람의 말·귓속말·부르기가 이 기기에서만 안 보여요.\n상대에게는 알리지 않고, 게임은 그대로 함께해요.', 17, COLOR.muted, { lineSpacing: 6 }));
  };
  draw();
  return c;
}
