import { GameObjects, Scene } from 'phaser';
import {
  ATTRIBUTE_NAMES,
  CHESSMEN,
  MAX_COPIES,
  RESALE_RATE,
  GIFT_WEEKLY,
  buyCard,
  chessman,
  giftProblem,
  giftsLeft,
  receiveGiftCard,
  receiveProblem,
  sendGiftCard,
  cardPrice,
  priceTag,
  forSale,
  marketFor,
  resalePrice,
  sellCard,
  summonCost,
  weekKey,
  MAX_WISH,
  toggleWish,
  wishCost,
  STORY_MAPS,
  newAchievements,
  diceOfFeat,
  ownedKinds,
  type Attribute,
  type ChessmanDef,
} from '../rules';
import { SORTS, attrLabel, filterCards, nextAttr } from './cardFilter';
import { findBar, findChessmen, foundNote, type FindBar } from './findBar';
import { TIER_NAMES } from './chessmanInfo';
import { haptics, shareText } from './device';
import { sendGift, serverUrl, takeGift } from './net';
import { normalizeCode, showCode, TRANSFER_CODE } from '../net/transfer';
import { textInput } from './textInput';
import { chessmanPortrait } from './portrait';
import { loadSave, storeSave } from './save';
import { sfx } from './sfx';
import { ATTR_COLORS, COLOR, button, fitText, text } from './theme';
import { onBack } from './backKey';

type Tab = 'owned' | 'basic' | 'normal' | 'hero' | 'wish';
export interface ShopData {
  /** 닫으면 돌아갈 화면 */
  back?: string;
}

const COLS = 3;
const CARD_W = 222;
const CARD_H = 300;
const GAP = 12;
const TOP = 320;
const BAD = '#ff8a8a';

/**
 * 카드 공방 「불씨 보관소」 [원작: 매직카덴]. 등유로 체스맨 카드를 사고 되팜.
 * 같은 카드 최대 3장, 되팔기 25% [원작]. 값과 시세는 [제안] (src/rules/shop.ts).
 */
export class ShopScene extends Scene {
  private tab: Tab = 'basic';
  /** 속성 거르기·정렬 [제안] (도감과 같음) */
  private attr: Attribute | null = null;
  private sort = 0;
  /** 찾는 말 [제안 2026-12-27]. 찾는 동안에는 탭과 상관없이 파는 카드·가진 카드 모두에서 찾음 */
  private find = '';
  private bar!: FindBar;
  /** 떠 있는 창 수 (찾기 칸이 눌리지 않게) */
  private dialogs = 0;
  private back = 'title';
  private head!: GameObjects.Container;
  private grid!: GameObjects.Container;
  private scrollY = 0;
  private maxScroll = 0;
  private drag: { y: number; start: number; moved: boolean } | null = null;

  constructor() {
    super('shop');
  }

  init(data: ShopData): void {
    this.back = data?.back ?? 'title';
  }

  create(): void {
    this.scrollY = 0;
    this.add.rectangle(0, 0, this.scale.width, this.scale.height, COLOR.bg).setOrigin(0);
    this.grid = this.add.container(0, 0);
    this.add.rectangle(0, 0, this.scale.width, TOP - 8, COLOR.bg).setOrigin(0).setDepth(10);
    this.head = this.add.container(0, 0).setDepth(11);
    this.find = '';
    this.dialogs = 0;
    this.bar = findBar(this, 12, 260, this.scale.width - 24, { covered: () => this.dialogs > 0, onChange: (q) => ((this.find = q), this.draw()) });
    this.bar.box.setDepth(11);
    this.draw();
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.y > TOP - 8) this.drag = { y: p.y, start: this.scrollY, moved: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown) return;
      if (!this.drag.moved && Math.abs(p.y - this.drag.y) < 10) return;
      this.drag.moved = true;
      this.setScroll(this.drag.start - (p.y - this.drag.y));
    });
    this.input.on('pointerup', () => this.time.delayedCall(0, () => (this.drag = null)));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => this.setScroll(this.scrollY + dy));
  }

  private setScroll(v: number): void {
    this.scrollY = Math.max(0, Math.min(this.maxScroll, v));
    this.grid.setY(-this.scrollY);
  }

  private draw(keepScroll = false): void {
    const W = this.scale.width;
    const save = loadSave();
    const week = weekKey(new Date());
    const market = marketFor(save, week);
    const owned = Object.values(save.cards).reduce((a, b) => a + b, 0);

    const h = this.head;
    h.removeAll(true);
    onBack(this, () => this.scene.start(this.back));
    h.add(button(this, 12, 12, '◀ 돌아가기', () => this.scene.start(this.back), { w: 150, h: 52, color: COLOR.subtle, align: 'center', size: 19 }));
    h.add(text(this, 178, 38, '불씨 보관소', 28, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5));
    h.add(text(this, W - 18, 38, `등유 ${save.oil}`, 24, COLOR.ink, { fontStyle: 'bold' }).setOrigin(1, 0.5));
    h.add(
      fitText(
        text(this, 18, 84, `${week} 주 시세 · 같은 카드 ${MAX_COPIES}장까지 · 되팔면 ${Math.round(RESALE_RATE * 100)}% · 이번 주에 많이 산 카드는 값이 오름`, 17, COLOR.muted),
        W - 36,
      ),
    );
    const tabs: [Tab, string][] = [
      ['owned', `가진 카드 ${owned}`],
      ['basic', TIER_NAMES.basic],
      ['normal', TIER_NAMES.normal],
      ['hero', TIER_NAMES.hero],
      ['wish', `★ 찜 ${(save.wish ?? []).length}`],
    ];
    const tw = Math.floor((W - 24 - 4 * 8) / 5);
    tabs.forEach(([t, label], i) =>
      h.add(
        button(this, 12 + i * (tw + 8), 110, label, () => ((this.tab = t), this.bar.clear(), (this.find = ''), this.draw()), {
          w: tw,
          h: 52,
          size: 17,
          align: 'center',
          color: this.tab === t && !this.find ? COLOR.button : COLOR.subtle,
        }),
      ),
    );
    // 둘째 줄: 속성 · 정렬 · 선물 받기
    const gifts = !!serverUrl();
    const bw = Math.floor((W - 24 - 16) / 3);
    h.add(button(this, 12, 170, `${attrLabel(this.attr)} ▶`, () => ((this.attr = nextAttr(this.attr)), this.draw()), { w: bw, h: 50, size: 18, align: 'center', color: this.attr === null ? COLOR.subtle : 0x6a4a18 }));
    h.add(button(this, 20 + bw, 170, `정렬 · ${this.sort === 0 ? '값 낮은 순' : SORTS[this.sort].name} ▶`, () => ((this.sort = (this.sort + 1) % SORTS.length), this.draw()), { w: bw, h: 50, size: 17, align: 'center', color: this.sort === 0 ? COLOR.subtle : 0x6a4a18 }));
    if (gifts) h.add(button(this, 28 + bw * 2, 170, '선물 받기 (코드)', () => this.askGift(), { w: bw, h: 50, size: 17, align: 'center', color: 0x1f5a6a }));
    // 찜 탭: 모두 사려면 드는 등유 [제안]
    const wc = wishCost(save, market);
    if (this.tab === 'wish' && !this.find) h.add(fitText(text(this, 18, 240, wc.cards ? `찜한 카드 한 장씩 모두 사려면 등유 ${wc.oil} · ${wc.oil > save.oil ? `${wc.oil - save.oil} 더 모아야 해요` : '지금 살 수 있어요'}` : `카드 그림 왼쪽 아래 ☆을 누르면 찜해요 (최대 ${MAX_WISH}장)`, 17, wc.cards && wc.oil > save.oil ? BAD : COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5), W - 36));
    else h.add(fitText(text(this, 18, 240, gifts ? `선물 이번 주 ${giftsLeft(save, week)}/${GIFT_WEEKLY}번 남음 · 가진 카드의 「선물」 · 마물 카드는 팔지 않음` : '마물 카드는 여기서 팔지 않아요', 17, COLOR.muted).setOrigin(0, 0.5), W - 36));

    this.grid.removeAll(true);
    const mine = (c: ChessmanDef) => (save.cards[c.id] ?? 0) > 0;
    const inTab = this.find
      ? CHESSMEN.filter((c) => forSale(c) || mine(c))
      : this.tab === 'wish'
        ? (save.wish ?? []).map((id) => chessman(id))
        : CHESSMEN.filter((c) => (this.tab === 'owned' ? mine(c) : c.tier === this.tab && forSale(c)));
    const list = findChessmen(
      filterCards(
        inTab.sort((a, b) => summonCost(a) - summonCost(b) || a.id.localeCompare(b.id)),
        this.attr,
        this.sort,
      ),
      this.find,
    );
    this.bar.setCount(list.length);
    const left = (W - (COLS * CARD_W + (COLS - 1) * GAP)) / 2;
    list.forEach((f, i) => {
      const c = f.c;
      const x = left + (i % COLS) * (CARD_W + GAP);
      const y = TOP + Math.floor(i / COLS) * (CARD_H + GAP);
      const have = save.cards[c.id] ?? 0;
      this.grid.add(this.card(c, x, y, have, forSale(c) ? cardPrice(c.id, market) : null, have > 0 && forSale(c) ? resalePrice(c.id, market) : null, save.oil, (save.wish ?? []).includes(c.id), forSale(c) ? priceTag(c.id, market) : null, foundNote(f)));
    });
    if (list.length === 0 && this.find) {
      const hidden = findChessmen(inTab, this.find).length;
      const none = hidden ? `「${this.find}」 ${hidden}명은 속성 거르기에 가려졌어요` : findChessmen(CHESSMEN, this.find).length ? `「${this.find}」 카드는 여기서 팔지 않아요` : `「${this.find}」에 맞는 카드가 없어요`;
      this.grid.add(fitText(text(this, W / 2, TOP + 60, none, 20, COLOR.muted).setOrigin(0.5), W - 40));
    } else if (list.length === 0) this.grid.add(text(this, W / 2, TOP + 60, this.attr ? '이 속성의 카드가 없어요' : this.tab === 'wish' ? '찜한 카드가 없어요' : '가진 카드가 없어요', 20, COLOR.muted).setOrigin(0.5));
    const rows = Math.ceil(list.length / COLS);
    this.maxScroll = Math.max(0, TOP + rows * (CARD_H + GAP) + 24 - this.scale.height);
    this.setScroll(keepScroll ? this.scrollY : 0);
  }

  private card(c: ChessmanDef, x: number, y: number, have: number, price: number | null, resale: number | null, oil: number, wished: boolean, tag: 'cheap' | 'dear' | null, note: string | null): GameObjects.Container {
    const parts: GameObjects.GameObject[] = [this.add.rectangle(0, 0, CARD_W, CARD_H, COLOR.panelDark).setOrigin(0)];
    parts.push(...chessmanPortrait(this, c.id, 0, 0, CARD_W, 140));
    parts.push(this.add.rectangle(CARD_W - 8, 8, 56, 24, ATTR_COLORS[c.attribute]).setOrigin(1, 0).setStrokeStyle(1, COLOR.outline));
    parts.push(text(this, CARD_W - 36, 20, ATTRIBUTE_NAMES[c.attribute], 14, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
    parts.push(text(this, 8, 8, `${have}/${MAX_COPIES}`, 19, have ? '#ffffff' : '#bbbbbb', { fontStyle: '900', stroke: '#000000', strokeThickness: 5 }));
    parts.push(fitText(text(this, 10, 146, c.name, 18, COLOR.ink, { fontStyle: 'bold' }), CARD_W - 20));
    parts.push(fitText(text(this, 10, 172, note ?? `공${c.attack} 방${c.defense} 지${c.intellect} 이${c.move} · 소환 ${summonCost(c)}`, 17, note ? '#8fd3ff' : COLOR.muted), CARD_W - 16));
    parts.push(text(this, 10, 200, price === null ? '팔지 않음' : `값 ${price}`, 20, price !== null && price > oil ? BAD : COLOR.gold, { fontStyle: '900' }));
    // 이번 주 값이 기본값보다 싸면 ▼ 쌈(초록), 비싸면 ▲ 비쌈(주황) [제안]
    if (tag) parts.push(text(this, CARD_W - 10, 204, tag === 'cheap' ? '▼ 쌈' : '▲ 비쌈', 16, tag === 'cheap' ? '#7ddc6a' : '#ffa35a', { fontStyle: 'bold' }).setOrigin(1, 0));
    const full = have >= MAX_COPIES;
    parts.push(
      button(this, 8, 236, full ? '꽉 참' : '사기', () => this.buy(c), {
        w: 100,
        h: 54,
        size: 19,
        align: 'center',
        disabled: price === null || full,
      }),
    );
    parts.push(
      button(this, 114, 236, resale === null ? '팔기' : `팔기 ${resale}`, () => this.sell(c), {
        w: 100,
        h: 54,
        size: 17,
        align: 'center',
        color: COLOR.subtle,
        disabled: resale === null,
      }),
    );
    // 가진 카드 칸: 그림 오른쪽 아래에 선물 단추 [개선]
    if (this.tab === 'owned' && have > 0 && serverUrl()) parts.push(button(this, CARD_W - 84, 92, '선물', () => this.giveGift(c), { w: 76, h: 44, size: 17, align: 'center', color: 0x1f5a6a }));
    // 찜 단추 [제안]: 그림 왼쪽 아래 ☆/★
    if (forSale(c)) parts.push(button(this, 8, 92, wished ? '★' : '☆', () => this.wish(c), { w: 52, h: 44, size: 22, align: 'center', color: wished ? 0x8a6a10 : COLOR.subtle }));
    parts.push(this.add.rectangle(0, 0, CARD_W, CARD_H).setOrigin(0).setStrokeStyle(wished ? 3 : 1, wished ? COLOR.goldN : COLOR.line));
    return this.add.container(x, y, parts);
  }

  private wish(c: ChessmanDef): void {
    if (this.drag?.moved) return;
    const r = toggleWish(loadSave(), c.id);
    if (!r.ok) return this.toast(`찜은 ${MAX_WISH}장까지예요`, true);
    storeSave(r.save);
    this.toast(r.on ? `「${c.name}」 찜했어요` : `「${c.name}」 찜을 뺐어요`);
    this.draw(true);
  }

  private buy(c: ChessmanDef): void {
    if (this.drag?.moved) return;
    const before = loadSave();
    const r = buyCard(before, c.id, weekKey(new Date()));
    if (!r.ok) return this.toast(r.reason, true);
    storeSave(r.save);
    sfx.stamp(this);
    haptics.buzz(20);
    // 처음 모은 체스맨이면 모은 수를 함께, 칭호(명부 수집가 등)를 이루면 금빛으로 한 번 더 [제안 2026-12-17]
    const fresh = !(before.cards[c.id] > 0);
    this.toast(`${c.name} 샀어요 (등유 −${r.price})${fresh ? ` · 새 체스맨! 모음 ${ownedKinds(r.save)}/${CHESSMEN.length}` : ''}`);
    const feats = newAchievements(before, r.save, STORY_MAPS.map((m) => m.id));
    if (feats.length) this.time.delayedCall(2100, () => this.toast(`★ 칭호를 얻었어요: ${feats.map((f) => `「${f.name}」`).join(' ')}${feats.map((f) => ` · 새 주사위 「${diceOfFeat(f.id)?.name}」`).join('')}`, false, COLOR.gold));
    this.draw(true);
  }

  private sell(c: ChessmanDef): void {
    if (this.drag?.moved) return;
    const r = sellCard(loadSave(), c.id, weekKey(new Date()));
    if (!r.ok) return this.toast(r.reason, true);
    storeSave(r.save);
    haptics.buzz(20);
    const left = r.save.cards[c.id] ?? 0;
    this.toast(left ? `${c.name} 팔았어요 (등유 +${r.price})` : `${c.name} 팔았어요 (등유 +${r.price}) · 이제 없어서 편성에 못 넣어요`);
    this.draw(true);
  }

  // ─── 카드 선물 [개선: 기획서 15절 「친구에게 카드 선물 주 3회」] ───

  private busy = false;

  /** 창 하나 (가운데 상자 + 바깥 누르면 닫힘) */
  private dialog(h: number): { c: GameObjects.Container; top: number; close: () => void } {
    const { width: W, height: H } = this.scale;
    const shade = this.add.rectangle(0, 0, W, H, 0x000000, 0.65).setOrigin(0).setInteractive();
    const box = this.add.rectangle(W / 2, H / 2, 660, h, 0x24170e).setStrokeStyle(3, COLOR.goldN).setInteractive();
    const c = this.add.container(0, 0, [shade, box]).setDepth(60);
    this.dialogs += 1;
    c.once('destroy', () => (this.dialogs -= 1));
    const close = () => c.destroy();
    shade.on('pointerdown', close);
    return { c, top: H / 2 - h / 2, close };
  }

  /** 선물 보내기: 한 번 묻고, 서버에 맡긴 뒤 코드를 보여 줌 */
  private giveGift(c: ChessmanDef): void {
    if (this.drag?.moved) return;
    const week = weekKey(new Date());
    const why = giftProblem(loadSave(), c.id, week);
    if (why) return this.toast(why, true);
    const W = this.scale.width;
    const { c: box, top, close } = this.dialog(400);
    box.add(text(this, W / 2, top + 48, '카드 선물', 22, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
    box.add(fitText(text(this, W / 2, top + 100, c.name, 32, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5), 600));
    const left = giftsLeft(loadSave(), week);
    box.add(
      text(this, W / 2, top + 190, `이 카드 1장을 선물 코드로 바꿔요.\n코드를 만들면 내 보관소에서 빠지고, 친구가 7일 안에\n코드를 넣으면 받아요. 이번 주 남은 선물 ${left}번.`, 19, COLOR.ink, { align: 'center', lineSpacing: 6 }).setOrigin(0.5),
    );
    box.add(button(this, W / 2 - 300, top + 300, '선물 코드 만들기', () => void this.makeGift(c, close), { w: 290, h: 64, align: 'center', size: 20 }));
    box.add(button(this, W / 2 + 10, top + 300, '그만두기', close, { w: 290, h: 64, align: 'center', color: COLOR.subtle }));
  }

  private async makeGift(c: ChessmanDef, closeAsk: () => void): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const week = weekKey(new Date());
    const v = await sendGift(c.id, loadSave().name);
    this.busy = false;
    closeAsk();
    if (typeof v === 'string') return this.toast(`선물 코드를 만들지 못했어요 — ${v}`, true);
    // 서버에 맡긴 뒤에만 카드를 뺌 (그 사이 다른 화면에서 팔았으면 그래도 뺄 것이 없으니 그대로)
    const save = loadSave();
    if (!giftProblem(save, c.id, week)) storeSave(sendGiftCard(save, c.id, week));
    sfx.stamp(this);
    haptics.buzz(20);
    this.draw(true);
    const W = this.scale.width;
    const code = showCode(v.code);
    const { c: box, top, close } = this.dialog(440);
    box.add(text(this, W / 2, top + 48, `「${c.name}」 선물 코드`, 22, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
    box.add(text(this, W / 2, top + 125, code, 64, COLOR.gold, { fontStyle: '900' }).setOrigin(0.5));
    box.add(
      text(this, W / 2, top + 228, '친구에게 이 코드를 보내 주세요. 친구는 불씨 보관소\n「선물 받기 (코드)」에 넣으면 받아요. 한 번만, 7일 동안.\n코드를 잃어버리면 되찾을 수 없어요.', 19, COLOR.ink, { align: 'center', lineSpacing: 6 }).setOrigin(0.5),
    );
    box.add(
      button(this, W / 2 - 300, top + 330, '코드 보내기 ↗', () => {
        void shareText('굴려라 기사단 카드 선물', `굴려라 기사단 카드 선물 「${c.name}」 — 불씨 보관소 「선물 받기」에 코드 ${code} (7일 안에)`, 'https://h0623-dev.github.io/dice-board-rpg/').then((how) => {
          if (how === 'copied') this.toast('코드를 복사했어요');
        });
      }, { w: 290, h: 64, align: 'center', onRelease: true }),
    );
    box.add(button(this, W / 2 + 10, top + 330, '닫기', close, { w: 290, h: 64, align: 'center', color: COLOR.subtle }));
  }

  /** 선물 받기: 코드를 넣으면 카드 1장 */
  private askGift(): void {
    const W = this.scale.width;
    const { c, top, close } = this.dialog(360);
    c.add(text(this, W / 2, top + 50, '받은 선물 코드 (8자)', 22, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5));
    const input = textInput(this, W / 2 - 240, top + 92, 480, 64, { placeholder: '예: ABCD-EFGH', max: 12, size: 28, center: true, upper: true });
    c.add(input);
    const note = fitText(text(this, W / 2, top + 192, '', 18, COLOR.muted, { align: 'center' }).setOrigin(0.5), 620);
    c.add(note);
    const go = async () => {
      const code = normalizeCode(input.field.value);
      if (!TRANSFER_CODE.test(code)) return void note.setText('코드는 영문·숫자 8자예요');
      if (this.busy) return;
      this.busy = true;
      note.setText('받는 중…');
      // 먼저 무슨 카드인지만 보고(코드는 그대로), 받을 자리가 있을 때만 꺼냄
      const peek = await takeGift(code, true);
      const why = typeof peek === 'string' ? peek : receiveProblem(loadSave(), peek.card);
      if (why) {
        this.busy = false;
        return void note.setText(why);
      }
      const v = await takeGift(code);
      this.busy = false;
      if (typeof v === 'string') return void note.setText(v);
      const save = loadSave();
      storeSave(receiveGiftCard(save, v.card));
      close();
      sfx.stamp(this);
      haptics.buzz([30, 40, 30]);
      this.tab = 'owned';
      this.bar.clear();
      this.find = '';
      this.draw();
      this.toast(`${v.from} 님이 보낸 「${chessman(v.card).name}」 카드를 받았어요`);
    };
    input.field.addEventListener('keydown', (e) => e.key === 'Enter' && void go());
    c.add(button(this, W / 2 - 290, top + 250, '받기', () => void go(), { w: 280, h: 64, align: 'center' }));
    c.add(button(this, W / 2 + 10, top + 250, '그만두기', close, { w: 280, h: 64, align: 'center', color: COLOR.subtle }));
    input.field.focus();
  }

  private toast(msg: string, bad = false, color?: string): void {
    const W = this.scale.width;
    const t = fitText(
      text(this, W / 2, this.scale.height - 90, msg, 20, bad ? BAD : (color ?? '#ffffff'), { fontStyle: 'bold', backgroundColor: '#1c120aee', padding: { x: 14, y: 10 } }).setOrigin(0.5).setDepth(50),
      W - 40,
    );
    this.tweens.add({ targets: t, alpha: 0, delay: 1600, duration: 400, onComplete: () => t.destroy() });
  }
}
