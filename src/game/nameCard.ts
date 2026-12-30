import type { GameObjects, Scene } from 'phaser';
import {
  CARD_WORDS,
  FEAT_TOTAL,
  HABIT_NAMES,
  ORDERS,
  PARTNER_MIN_GAMES,
  STORY_MAPS,
  cardRate,
  chessman,
  currentBadge,
  diceSkin,
  nameCardOf,
  rivalLine,
  withCardHidden,
  withWords,
  type NameCard,
} from '../rules';
import { bannerChip, leather, studs } from './chrome';
import { DieView } from './field/Dice';
import { loadFriends, toggleFriend } from './friends';
import { loadMutes, toggleMute } from './mutes';
import { chessmanPortrait } from './portrait';
import { loadSave, storeSave } from './save';
import { sendImageButton } from './sharePanel';
import { COLOR, button, fitText, text } from './theme';

/** 명함 그림 크기. 보내는 파일은 1.5배 */
const CW = 720;
const CH = 440;
const SCALE = 1.5;
const ART = 262;
const HOME = 'https://h0623-dev.github.io/dice-board-rpg/';
const mapIds = STORY_MAPS.map((m) => m.id);

interface Face {
  name: string;
  /** 대표 칭호 이름 (없으면 빈 글) */
  badge: string;
  card: NameCard;
}

/** 이 기기 사람의 명함 */
function myFace(): Face {
  const save = loadSave();
  return { name: save.name || '이름 없는 소환사', badge: currentBadge(save, mapIds), card: nameCardOf(save, mapIds) };
}

/** 연대기 단추 글 */
export function nameCardLine(): string {
  return `소환사 명함 · 「${CARD_WORDS[nameCardOf(loadSave(), mapIds).words]}」`;
}

/** 명함 한 장을 (0, 0)부터 그림 */
function drawCard(scene: Scene, f: Face): GameObjects.Container {
  const { card } = f;
  const order = card.order === null ? null : ORDERS[card.order];
  const color = order?.color ?? COLOR.brass;
  const c = scene.add.container(0, 0);
  const add = (...o: GameObjects.GameObject[]) => c.add(o);
  add(leather(scene, 0, 0, CW, CH), scene.add.rectangle(0, 0, CW, CH, 0x140c06, 0.5).setOrigin(0));
  // 왼쪽: 가장 많이 낸 체스맨
  if (card.mate) {
    add(...chessmanPortrait(scene, card.mate.id, 0, 0, ART, CH));
    add(scene.add.rectangle(0, CH - 74, ART, 74, 0x140c06, 0.78).setOrigin(0));
    add(text(scene, ART / 2, CH - 54, card.mate.games >= PARTNER_MIN_GAMES ? '단짝' : '함께 걷는 이', 17, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
    add(fitText(text(scene, ART / 2, CH - 26, `${chessman(card.mate.id).name} · ${card.mate.games}판`, 21, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5), ART - 20));
  } else {
    add(scene.add.rectangle(0, 0, ART, CH, color, 0.35).setOrigin(0));
    add(text(scene, ART / 2, CH / 2, '아직 함께한\n체스맨이 없어요', 20, COLOR.ink, { align: 'center', lineSpacing: 6 }).setOrigin(0.5));
  }
  add(scene.add.rectangle(ART, 0, 6, CH, color).setOrigin(0));

  const x = ART + 30;
  const w = CW - x - 28;
  // 오른쪽 위: 기사단 깃발, 이름, 대표 칭호
  if (order) add(bannerChip(scene, CW - 82, 18, 52, 72, order.color, true, card.order!));
  const tw = w - (order ? 70 : 0);
  add(fitText(text(scene, x, 34, order ? order.name : '떠돌이 소환사', 18, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5), tw));
  add(fitText(text(scene, x, 76, f.name, 42, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), tw));
  add(fitText(text(scene, x, 118, f.badge ? `「${f.badge}」` : '아직 단 칭호가 없어요', 21, f.badge ? COLOR.ink : COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5), w));
  add(scene.add.rectangle(x, 144, w, 2, COLOR.goldN, 0.6).setOrigin(0));
  // 전적 세 칸
  const rate = cardRate(card);
  const bw = (w - 16) / 3;
  ([['판', `${card.games}`], ['승', `${card.wins}`], ['승률', rate === null ? '—' : `${rate}%`]] as const).forEach(([label, v], i) => {
    const bx = x + i * (bw + 8);
    add(scene.add.rectangle(bx, 160, bw, 82, 0x000000, 0.38).setOrigin(0).setStrokeStyle(1, COLOR.line));
    add(fitText(text(scene, bx + bw / 2, 190, v, 32, COLOR.ink, { fontStyle: '900' }).setOrigin(0.5), bw - 12));
    add(text(scene, bx + bw / 2, 224, label, 17, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
  });
  // 버릇 · 칭호 · 주사위
  const skin = diceSkin(card.die);
  const rows = [['버릇', card.habit ? HABIT_NAMES[card.habit] : '아직 몰라요'], ['칭호', `${card.feats}/${FEAT_TOTAL}개`], ['주사위', skin.name]] as const;
  rows.forEach(([label, v], i) => {
    const y = 268 + i * 32;
    add(text(scene, x, y, label, 18, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    add(fitText(text(scene, x + 74, y, v, 21, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), w - 74 - 92));
  });
  add(new DieView(scene, CW - 66, 300, 70, 6, skin).face(5));
  // 한마디
  add(scene.add.rectangle(x, 356, w, 46, 0xf3e2bd).setOrigin(0).setStrokeStyle(2, color));
  add(fitText(text(scene, x + w / 2, 379, `“${CARD_WORDS[card.words]}”`, 21, '#2f1c0c', { fontStyle: '900' }).setOrigin(0.5), w - 24));
  add(text(scene, x + w / 2, 421, `굴려라 기사단 · ${HOME.replace(/^https:\/\/|\/$/g, '')}`, 15, COLOR.muted).setOrigin(0.5));
  add(scene.add.rectangle(CW / 2, CH / 2, CW - 6, CH - 6).setStrokeStyle(5, COLOR.goldN), ...studs(scene, 0, 0, CW, CH, 14, 5));
  return c;
}

interface PanelOptions {
  toast: (msg: string) => void;
  onClose?: () => void;
  depth?: number;
}

/** 창 틀 + 명함 그림. 단추 자리(y)부터는 부르는 쪽이 채움 */
function cardFrame(scene: Scene, title: string, f: Face, foot: number, o: PanelOptions): { c: GameObjects.Container; rt: GameObjects.RenderTexture; y: number; close: () => void } {
  const { width: W, height: H } = scene.scale;
  const view = (W - 56) / CW;
  const h = 72 + CH * view + 14 + foot;
  const top = (H - h) / 2;
  const shade = scene.add.rectangle(0, 0, W, H, 0x000000, 0.7).setOrigin(0).setInteractive();
  const c = scene.add.container(0, 0, [shade, scene.add.rectangle(W / 2, H / 2, W - 20, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive()]).setDepth(o.depth ?? 985);
  const close = () => {
    c.destroy();
    o.onClose?.();
  };
  shade.on('pointerdown', close);
  c.add(text(scene, 32, top + 38, title, 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
  c.add(button(scene, W - 130, top + 12, '닫기', close, { w: 100, h: 48, size: 19, align: 'center', color: COLOR.subtle }));
  // 보내는 그림 그대로를 줄여서 보여 줌
  const rt = scene.add.renderTexture(0, 0, CW * SCALE, CH * SCALE).setOrigin(0);
  const page = drawCard(scene, f);
  rt.draw(page.setScale(SCALE));
  page.destroy();
  c.add(rt.setPosition(28, top + 72).setScale(view / SCALE));
  return { c, rt, y: top + 72 + CH * view + 14, close };
}

/** 내 명함 창: 한마디 바꾸기, 온라인 방에서 보여 주기, 그림 보내기 */
export function myCardPanel(scene: Scene, o: PanelOptions): GameObjects.Container {
  const W = scene.scale.width;
  // 바꾸면 그림부터 다시 만들어야 하므로 창을 새로 그림. 부르는 쪽에는 겉 상자를 돌려줌
  const outer = scene.add.container(0, 0).setDepth(o.depth ?? 985);
  const draw = () => {
    outer.removeAll(true);
    const f = myFace();
    const hidden = !!loadSave().cardHidden;
    const { c, rt, y } = cardFrame(scene, '소환사 명함', f, 60 + 60 + 82 + 40, { ...o, onClose: () => (outer.destroy(), o.onClose?.()) });
    outer.add(c);
    c.add(
      button(scene, 28, y, `한마디 · ${CARD_WORDS[f.card.words]}   ▶`, () => {
        storeSave(withWords(loadSave(), (f.card.words + 1) % CARD_WORDS.length));
        draw();
      }, { w: W - 56, h: 52, size: 19, color: COLOR.subtle }),
    );
    c.add(
      button(scene, 28, y + 60, `온라인 방에서 · ${hidden ? '숨김' : '보여 줌'}   ▶`, () => {
        storeSave(withCardHidden(loadSave(), !hidden));
        o.toast(hidden ? '다음에 들어가는 방부터 명함을 보여 줘요' : '다음에 들어가는 방부터 명함을 숨겨요');
        draw();
      }, { w: W - 56, h: 52, size: 19, color: COLOR.subtle }),
    );
    const note = text(scene, W / 2, y + 60 + 60 + 72 + 20, '', 17, COLOR.muted).setOrigin(0.5);
    c.add(note);
    sendImageButton(scene, c, rt, {
      x: 28,
      y: y + 120,
      w: W - 56,
      what: '그림',
      file: '굴려라-기사단-명함.jpg',
      body: `굴려라 기사단 · 소환사 ${f.name}의 명함\n${HOME}`,
      toast: o.toast,
      say: (msg) => note.active && fitText(note.setText(msg), W - 72),
      ready: hidden ? '' : '온라인 방에서 내 자리를 누른 사람에게도 이 명함이 보여요',
    });
  };
  draw();
  return outer;
}

/** 온라인에서 만난 사람의 명함 창: 나와의 전적, 친구 넣기, 말 가리기 */
export function theirCardPanel(scene: Scene, f: Face, o: PanelOptions & { onChange?: () => void }): GameObjects.Container {
  const W = scene.scale.width;
  const { c, y } = cardFrame(scene, `${f.name} 님의 명함`, f, 44 + 72, o);
  c.add(fitText(text(scene, W / 2, y + 16, rivalLine(loadSave(), f.name) ?? '아직 끝까지 함께 둔 판이 없어요', 20, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0.5), W - 72));
  const w = (W - 56 - 12) / 2;
  let foot: GameObjects.Container | null = null;
  const draw = () => {
    foot?.destroy();
    const friend = loadFriends().includes(f.name);
    const muted = loadMutes().includes(f.name);
    foot = scene.add.container(0, 0, [
      button(scene, 28, y + 42, friend ? '★ 친구에서 빼기' : '☆ 친구로 넣기', () => {
        o.toast(toggleFriend(f.name) ? `★ ${f.name} 님을 친구로 넣었어요` : `${f.name} 님을 친구에서 뺐어요`);
        o.onChange?.();
        draw();
      }, { w, h: 56, size: 20, align: 'center', color: friend ? 0x8a5a1c : 0x1f5a6a }),
      button(scene, 28 + w + 12, y + 42, muted ? '말 다시 보기' : '말 가리기', () => {
        o.toast(toggleMute(f.name) ? `${f.name} 님의 말을 가렸어요` : `${f.name} 님의 말이 다시 보여요`);
        o.onChange?.();
        draw();
      }, { w, h: 56, size: 20, align: 'center', color: COLOR.subtle }),
    ]);
    c.add(foot);
  };
  draw();
  return c;
}
