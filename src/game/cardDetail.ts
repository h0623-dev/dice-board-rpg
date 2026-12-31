import { GameObjects, Input, Scene } from 'phaser';
import {
  ATTRIBUTE_NAMES,
  CHESSMEN,
  INTROS,
  MAX_COPIES,
  MAX_WISH,
  STORY_MAPS,
  bondsOf,
  buyCard,
  cardPrice,
  chessman,
  chessmanBestMap,
  diceOfFeat,
  forSale,
  marketFor,
  newAchievements,
  ownedKinds,
  priceTag,
  resalePrice,
  sellCard,
  toggleWish,
  weekKey,
  type ChessmanDef,
} from '../rules';
import { assetId } from './assets';
import { fetchBattleArt, hitArt, poseArt } from './battleArt';
import { cardGet, facePlace } from './bigCard';
import { bondPanel } from './bondPanel';
import { calm } from './calm';
import { abilityText, costOf, moveDiceText, rankLabel } from './chessmanInfo';
import { haptics } from './device';
import { HIT_KINDS, attackStyleOf } from './field/BattleStage';
import { embers, glow } from './field/BattleBackdrop';
import { giveGift } from './giftPanel';
import { serverUrl } from './net';
import { loadSave, storeSave } from './save';
import { sfx } from './sfx';
import { sharpest, wantSharp } from './sharpArt';
import { ATTR_COLORS, COLOR, button, fitText, mix, onPress, personalName, text } from './theme';

export interface CardDetailOptions {
  /** 지금 목록에 보이는 체스맨들. 옆으로 밀면 이 차례로 넘어감 */
  ids: readonly string[];
  at: number;
  /** 산 것·판 것·찜이 바뀜 */
  onChange: () => void;
  onClose: () => void;
  /** 비교하기 (도감에서만) */
  onCompare?: (c: ChessmanDef) => void;
}

/** 상세 장면의 세로 자리 (화면 높이에 맞춤) */
export function detailSpots(H: number): { art: number; stats: number; ability: number; stage: number; stageH: number; record: number; row: number; main: number } {
  const main = H - 104;
  const row = main - 74;
  const record = row - 24;
  const art = Math.round(Math.min(740, Math.max(540, H * 0.44)));
  const stats = art + 12;
  const ability = stats + 104;
  const stage = ability + 92;
  return { art, stats, ability, stage, stageH: record - 26 - stage, record, row, main };
}

/**
 * 카드 상세 장면 [제안 2026-12-31]: 그림이 화면 위를 가득 채우고, 아래 작은 무대에서 그 체스맨이 달려가 한 방을 보여 줌.
 * 도감과 불씨 보관소가 함께 쓰며, 사고 파는 일도 여기서. 옆으로 밀거나 화살표로 다음 체스맨
 */
export class CardDetail {
  private readonly root: GameObjects.Container;
  private body: GameObjects.Container | null = null;
  private at: number;
  private from: { x: number; y: number } | null = null;
  /** 팔기를 한 번 누른 체스맨 (두 번째에 진짜로 팖) */
  private selling: string | null = null;
  private show: (() => void) | null = null;
  private readonly off: () => void;

  constructor(
    private readonly scene: Scene,
    private readonly o: CardDetailOptions,
  ) {
    const { width: W, height: H } = scene.scale;
    this.at = o.at;
    const shade = scene.add.rectangle(0, 0, W, H, 0x120b0d, 1).setOrigin(0).setInteractive();
    this.root = scene.add.container(0, 0, [shade]).setDepth(100);
    const down = (p: Input.Pointer) => (this.from = { x: p.x, y: p.y });
    const up = (p: Input.Pointer) => {
      const f = this.from;
      this.from = null;
      if (f && Math.abs(p.x - f.x) > 70 && Math.abs(p.x - f.x) > Math.abs(p.y - f.y) * 1.4) this.turn(p.x < f.x ? 1 : -1);
    };
    shade.on('pointerdown', down);
    scene.input.on('pointerup', up);
    this.off = () => void scene.input.off('pointerup', up);
    this.root.once('destroy', this.off);
    this.draw(0);
    if (!calm()) {
      this.root.setAlpha(0);
      scene.tweens.add({ targets: this.root, alpha: 1, duration: 160 });
    }
  }

  get id(): string {
    return this.o.ids[this.at];
  }

  close(): void {
    this.root.destroy();
    this.o.onClose();
  }

  private turn(d: 1 | -1): void {
    if (this.o.ids.length < 2) return;
    this.at = (this.at + d + this.o.ids.length) % this.o.ids.length;
    this.selling = null;
    sfx.whoosh(this.scene);
    this.draw(d);
  }

  private say(msg: string, bad = false): void {
    const { width: W, height: H } = this.scene.scale;
    const t = fitText(text(this.scene, W / 2, H - 214, msg, 21, bad ? '#ff9a8a' : '#ffffff', { fontStyle: 'bold', backgroundColor: '#1c120af4', padding: { x: 16, y: 12 } }).setOrigin(0.5).setDepth(990), W - 40);
    this.scene.tweens.add({ targets: t, alpha: 0, delay: 1900, duration: 400, onComplete: () => t.destroy() });
  }

  /** 산 뒤처럼 같은 카드를 다시 그림 (들어오는 움직임 없이). 손을 뗀 뒤에 바꿔 뒤의 것이 눌리지 않게 */
  private redraw(): void {
    this.scene.time.delayedCall(0, () => this.root.active && this.draw(0));
  }

  private draw(d: 0 | 1 | -1): void {
    const s = this.scene;
    const { width: W, height: H } = s.scale;
    const c = chessman(this.id);
    const save = loadSave();
    const at = detailSpots(H);
    const color = ATTR_COLORS[c.attribute];
    const old = this.body;
    const body = s.add.container(0, 0);
    this.body = body;
    this.root.add(body);
    const put = <T extends GameObjects.GameObject>(o: T): T => (body.add(o), o);
    const tint = mix(color, 0x120b0d, 0.82);
    put(s.add.rectangle(0, 0, W, H, tint).setOrigin(0));
    put(glow(s, W / 2, at.art, W * 1.6, H * 0.7, color, 0.35));

    // 그림: 위를 가득
    const key = assetId.card(c.id);
    if (s.textures.exists(key)) {
      const img = put(s.add.image(0, 0, sharpest(s, key)).setOrigin(0));
      const place = () => {
        const k = Math.max(W / img.width, (at.art + 40) / img.height) * 1.02;
        const p = facePlace(c.id, k, { w: img.width, h: img.height }, { l: 0, r: W, t: 0, b: at.art }, at.art * 0.36);
        img.setScale(k).setPosition(p.x, p.y).setCrop(0, -p.y / k, img.width, at.art / k);
        return p;
      };
      const p = place();
      // 또렷한 그림은 넘기는 움직임이 끝난 뒤에 갈아입힘
      wantSharp(s, key, (big) => s.time.delayedCall(260, () => img.active && (img.setTexture(big), place())));
      if (!calm() && d) {
        img.setX(p.x + d * 130).setAlpha(0.3);
        s.tweens.add({ targets: img, x: p.x, alpha: 1, duration: 240, ease: 'Cubic.easeOut' });
      }
    }
    const veil = put(s.add.graphics());
    veil.fillGradientStyle(tint, tint, tint, tint, 0, 0, 1, 1).fillRect(0, at.art - 250, W, 252);
    veil.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.5, 0.5, 0, 0).fillRect(0, 0, W, 110);
    if (c.tier === 'hero' && !calm()) put(embers(s, 0, W, at.art * 0.4, at.art));

    // 이름
    const name = personalName(c.name);
    const epithet = c.name === name ? '' : c.name.slice(0, -name.length).trim();
    const big = put(fitText(text(s, 32, at.art - 74, name, 62, '#ffffff', { fontStyle: '900', stroke: '#160a08', strokeThickness: 11 }).setOrigin(0, 0.5), W - 330));
    if (epithet) put(text(s, 34, at.art - 128, epithet, 25, '#ffe2b0', { fontStyle: 'bold', stroke: '#160a08', strokeThickness: 6 }).setOrigin(0, 0.5));
    if (!calm() && d) {
      big.setX(32 + d * 60).setAlpha(0);
      s.tweens.add({ targets: big, x: 32, alpha: 1, delay: 60, duration: 220, ease: 'Cubic.easeOut' });
    }
    put(fitText(text(s, 34, at.art - 18, `「${INTROS[c.id]}」`, 20, '#f0dcc0', { stroke: '#160a08', strokeThickness: 5 }).setOrigin(0, 0.5), W - 64));
    // 오른쪽: 등급·속성, 가진 장 수
    const have = save.cards[c.id] ?? 0;
    const rank = put(text(s, W - 32, at.art - 122, `${rankLabel(c)} · ${ATTRIBUTE_NAMES[c.attribute]}`, 22, c.tier === 'hero' ? COLOR.gold : '#ffffff', { fontStyle: '800', stroke: '#160a08', strokeThickness: 6 }).setOrigin(1, 0.5));
    put(text(s, W - 32, rank.y + 34, `소환수치 ${costOf(c)}`, 20, COLOR.muted, { fontStyle: 'bold', stroke: '#160a08', strokeThickness: 5 }).setOrigin(1, 0.5));
    for (let i = 0; i < MAX_COPIES; i++) {
      const g = put(s.add.graphics());
      const x = W - 56 - (MAX_COPIES - 1 - i) * 32;
      g.fillStyle(0x160a08, 1).fillRoundedRect(x - 2, rank.y + 54, 28, 38, 5).fillStyle(i < have ? COLOR.goldN : 0x4a3a34, 1).fillRoundedRect(x + 1, rank.y + 57, 22, 32, 4);
    }

    // 능력치 네 칸
    const cell = (W - 48 - 24) / 4;
    ([['이동', c.move, moveDiceText(c)], ['공격', c.attack, `주사위 ${c.attack}개`], ['방어', c.defense, `주사위 ${c.defense}개`], ['지력', c.intellect, '지원 때 더함']] as const).forEach(([label, v, note], i) => {
      const x = 24 + i * (cell + 8);
      const g = put(s.add.graphics());
      g.fillStyle(0x0c0709, 0.72).fillRoundedRect(x, at.stats, cell, 94, 12).lineStyle(2, v >= 4 ? COLOR.goldN : mix(color, 0x000000, 0.2), 0.9).strokeRoundedRect(x, at.stats, cell, 94, 12);
      put(text(s, x + 14, at.stats + 32, label, 20, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0, 0.5));
      put(text(s, x + cell - 14, at.stats + 32, `${v}`, 42, v >= 4 ? COLOR.gold : '#ffffff', { fontStyle: '900', stroke: '#160a08', strokeThickness: 5 }).setOrigin(1, 0.5));
      put(fitText(text(s, x + cell / 2, at.stats + 74, note, 17, COLOR.muted).setOrigin(0.5), cell - 12));
    });

    // 어빌리티
    const ab = abilityText(c);
    const box = put(s.add.graphics());
    box.fillStyle(0x0c0709, 0.72).fillRoundedRect(24, at.ability, W - 48, 82, 12);
    put(fitText(text(s, 42, at.ability + 24, `어빌리티 「${ab.name}」`, 22, '#9cd8ff', { fontStyle: '800' }).setOrigin(0, 0.5), W - 84));
    put(fitText(text(s, 42, at.ability + 56, ab.summary, 19, COLOR.ink).setOrigin(0, 0.5), W - 84));

    this.arena(body, c, at.stage, at.stageH);

    // 내 전적
    const mine = save.chessmen[c.id];
    const best = chessmanBestMap(save, c.id);
    put(fitText(text(s, W / 2, at.record, mine ? `${mine.games}판 ${mine.wins}승${best ? ` · 잘 맞은 맵 ${best.mapName}` : ''}` : '아직 함께 싸운 적이 없어요', 19, mine ? COLOR.ink : COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5), W - 60));

    this.buttons(put, c, at);
    put(button(s, 14, 14, '◀', () => this.close(), { w: 64, h: 56, size: 26, align: 'center', color: COLOR.subtle }));
    if (this.o.ids.length > 1) {
      put(text(s, W - 24, 42, `${this.at + 1} / ${this.o.ids.length}`, 20, '#ffffff', { fontStyle: 'bold', stroke: '#000000', strokeThickness: 5 }).setOrigin(1, 0.5));
      ([-1, 1] as const).forEach((k) => {
        const x = k < 0 ? 34 : W - 34;
        put(text(s, x, at.art * 0.46, k < 0 ? '‹' : '›', 76, '#ffffff', { fontStyle: '900', stroke: '#000000', strokeThickness: 8 }).setOrigin(0.5).setAlpha(0.85));
        put(onPress(s.add.rectangle(x, at.art * 0.46, 76, 150, 0x000000, 0).setInteractive({ useHandCursor: true }), () => this.root.active && this.turn(k)));
      });
    }
    old?.destroy();
  }

  /** 아래 단추들: 작은 것 한 줄 + 사기 하나 */
  private buttons(put: <T extends GameObjects.GameObject>(o: T) => T, c: ChessmanDef, at: ReturnType<typeof detailSpots>): void {
    const s = this.scene;
    const W = s.scale.width;
    const save = loadSave();
    const market = marketFor(save, weekKey(new Date()));
    const have = save.cards[c.id] ?? 0;
    const sale = forSale(c);
    const wished = (save.wish ?? []).includes(c.id);
    const small: [string, number, () => void][] = [];
    if (sale) small.push([wished ? '★ 찜함' : '☆ 찜하기', wished ? 0x8a6a10 : COLOR.subtle, () => this.wish(c)]);
    if (sale && have) small.push([this.selling === c.id ? '정말 팔기?' : `팔기 +${resalePrice(c.id, market)}`, this.selling === c.id ? 0xa8321f : COLOR.subtle, () => this.sell(c)]);
    if (have && serverUrl()) small.push(['선물', 0x1f5a6a, () => giveGift(s, c, { say: (m, bad) => this.say(m, bad), changed: () => (this.o.onChange(), this.redraw()) })]);
    if (bondsOf(c.id).length) small.push(['인연', 0x6a3a4a, () => bondPanel(s, () => undefined, c.id)]);
    if (this.o.onCompare) small.push(['비교', COLOR.subtle, () => (this.root.destroy(), this.o.onClose(), this.o.onCompare!(c))]);
    const w = (W - 48 - (small.length - 1) * 8) / Math.max(1, small.length);
    small.forEach(([label, color, fn], i) => put(button(s, 24 + i * (w + 8), at.row, label, fn, { w, h: 60, size: 20, align: 'center', color })));
    if (!sale || have >= MAX_COPIES) {
      const g = put(s.add.graphics());
      g.fillStyle(0x0c0709, 0.72).fillRoundedRect(24, at.main, W - 48, 84, 16);
      put(text(s, W / 2, at.main + 42, sale ? `${MAX_COPIES}장을 모두 모았어요` : have ? '함께하는 마물이에요' : '마물 카드는 아직 얻을 수 없어요', 24, sale || have ? COLOR.gold : COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
      return;
    }
    const price = cardPrice(c.id, market);
    const short = price - save.oil;
    const tag = priceTag(c.id, market);
    put(button(s, 24, at.main, short > 0 ? `등유 ${price} · ${short} 모자라요` : `등유 ${price}에 ${have ? '한 장 더 ' : ''}데려오기`, () => this.buy(c), { w: W - 48, h: 84, size: 30, align: 'center', disabled: short > 0 }));
    // 시세 꼬리표: 단추 오른쪽 위 모서리에 걸침
    if (tag) {
      const label = text(s, W - 40, at.main + 1, tag === 'cheap' ? '▼ 이번 주 쌈' : '▲ 이번 주 비쌈', 17, '#ffffff', { fontStyle: '900' }).setOrigin(1, 0.5);
      const g = s.add.graphics();
      g.fillStyle(0x160a08, 1).fillRoundedRect(W - 54 - label.width, at.main - 16, label.width + 28, 34, 17).fillStyle(tag === 'cheap' ? 0x2f7d3a : 0xa04a1c, 1).fillRoundedRect(W - 51 - label.width, at.main - 13, label.width + 22, 28, 14);
      put(g);
      put(label);
    }
  }

  private wish(c: ChessmanDef): void {
    const r = toggleWish(loadSave(), c.id);
    if (!r.ok) return this.say(`찜은 ${MAX_WISH}장까지예요`, true);
    storeSave(r.save);
    this.say(r.on ? '찜했어요 · 불씨 보관소 「★ 찜」에서 볼 수 있어요' : '찜을 뺐어요');
    this.o.onChange();
    this.redraw();
  }

  private buy(c: ChessmanDef): void {
    const before = loadSave();
    const r = buyCard(before, c.id, weekKey(new Date()));
    if (!r.ok) return this.say(r.reason, true);
    storeSave(r.save);
    haptics.buzz(20);
    const fresh = !(before.cards[c.id] > 0);
    const feats = newAchievements(before, r.save, STORY_MAPS.map((m) => m.id));
    this.o.onChange();
    cardGet(this.scene, { id: c.id, title: fresh ? '새 체스맨!' : `${r.save.cards[c.id]}장째!`, note: fresh ? `모은 체스맨 ${ownedKinds(r.save)}/${CHESSMEN.length}` : `같은 카드는 ${MAX_COPIES}장까지 가질 수 있어요` }, () => {
      if (feats.length) this.say(`★ 칭호를 얻었어요: ${feats.map((f) => `「${f.name}」${diceOfFeat(f.id) ? ` · 새 주사위 「${diceOfFeat(f.id)!.name}」` : ''}`).join(' ')}`);
      this.redraw();
    });
  }

  /** 팔기는 두 번 눌러야 함 */
  private sell(c: ChessmanDef): void {
    if (this.selling !== c.id) {
      this.selling = c.id;
      this.scene.time.delayedCall(2600, () => {
        if (this.selling !== c.id || !this.root.active) return;
        this.selling = null;
        this.redraw();
      });
      return this.redraw();
    }
    this.selling = null;
    const r = sellCard(loadSave(), c.id, weekKey(new Date()));
    if (!r.ok) return this.say(r.reason, true);
    storeSave(r.save);
    haptics.buzz(20);
    this.say(r.save.cards[c.id] ? `팔았어요 (등유 +${r.price})` : `팔았어요 (등유 +${r.price}) · 이제 편성에 넣을 수 없어요`);
    this.o.onChange();
    this.redraw();
  }

  /** 작은 무대: 달려가 허수아비를 한 번 때리고 뛰어 돌아옴. 누르면 한 번 더 */
  private arena(body: GameObjects.Container, c: ChessmanDef, y: number, h: number): void {
    this.show = null;
    if (h < 110) return;
    const s = this.scene;
    const W = s.scale.width;
    const color = ATTR_COLORS[c.attribute];
    const floor = y + h - 26;
    const g = s.add.graphics();
    g.fillStyle(0x0c0709, 0.6).fillRoundedRect(24, y, W - 48, h, 14);
    g.fillStyle(mix(color, 0x160c10, 0.6), 1).fillEllipse(W / 2, floor + 2, W - 110, 40).fillStyle(mix(color, 0x160c10, 0.35), 1).fillEllipse(W / 2, floor - 3, W - 130, 32);
    const size = Math.min(h * 0.74, 250);
    // 허수아비
    const dummy = s.add.container(W * 0.74, floor);
    const m = s.add.graphics();
    const u = size / 200;
    m.fillStyle(0x5a3a1c, 1).fillRect(-7 * u, -120 * u, 14 * u, 120 * u).fillRect(-58 * u, -104 * u, 116 * u, 13 * u);
    m.fillStyle(0xc9a25a, 1).fillRoundedRect(-32 * u, -118 * u, 64 * u, 76 * u, 14 * u).fillStyle(0xe2c07a, 1).fillCircle(0, -140 * u, 28 * u);
    m.lineStyle(4 * u, 0x8c2f24, 1).strokeCircle(0, -82 * u, 20 * u).fillStyle(0x8c2f24, 1).fillCircle(0, -82 * u, 7 * u);
    m.fillStyle(0x3a2414, 1).fillCircle(-10 * u, -143 * u, 4 * u).fillCircle(10 * u, -143 * u, 4 * u);
    dummy.add(m);
    const home = W * 0.27;
    const hero = s.add.container(home, floor);
    const still = this.sprite(assetId.piece(c.id), size * 0.96);
    if (still) hero.add(still);
    const note = text(s, W - 40, y + 20, '누르면 한 번 더', 17, COLOR.muted).setOrigin(1, 0.5);
    const hit = s.add.rectangle(24, y, W - 48, h, 0x000000, 0).setOrigin(0).setInteractive({ useHandCursor: true });
    onPress(hit, () => this.show?.());
    body.add([g, dummy, hero, note, hit]);
    if (still && !calm()) s.tweens.add({ targets: still, scaleY: still.scaleY * 1.03, duration: 850, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 });
    let first = true;
    void fetchBattleArt(s, [...poseArt(c.id), hitArt(c.id)], true).then(() => {
      if (!body.active) return;
      const pose = (k: string) => this.sprite(`chessman-pose-${c.id}-${k}`, size * 1.12);
      const [run, strike, jump] = [pose('run'), pose('strike'), pose('jump')];
      [run, strike, jump].forEach((p) => p && hero.add(p.setVisible(false)));
      const wear = (p: GameObjects.Image | null) => [still, run, strike, jump].forEach((o) => o?.setVisible(o === (p ?? still)));
      let busy = false;
      this.show = () => {
        if (busy) return;
        busy = true;
        const loud = !first;
        first = false;
        // 총·활을 든 체스맨은 제자리에서 조금 물러서며 쏨
        const shoots = attackStyleOf(c.id) === 'shot';
        const near = shoots ? home + 10 : W * 0.74 - size * 0.62;
        wear(shoots ? still : run);
        const end = () => {
          if (!body.active) return;
          wear(still);
          busy = false;
        };
        if (!shoots) s.tweens.add({ targets: hero, y: floor - 12, duration: 85, yoyo: true, repeat: 1 });
        s.tweens.add({
          targets: hero,
          x: near,
          duration: 340,
          ease: 'Quad.easeIn',
          onComplete: () => {
            hero.setY(floor);
            wear(strike);
            if (loud) {
              sfx.hit(s, HIT_KINDS[attackStyleOf(c.id)], 0.8);
              haptics.buzz(15);
            }
            const fx = s.textures.exists(hitArt(c.id)) ? s.add.image(W * 0.74, floor - size * 0.46, hitArt(c.id)) : null;
            if (fx) {
              const k = (size * 1.5) / fx.width;
              body.addAt(fx.setScale(k * 0.6), body.getIndex(hit));
              s.tweens.add({ targets: fx, scale: k * 1.1, duration: 130, ease: 'Back.easeOut' });
              s.tweens.add({ targets: fx, alpha: 0, delay: 260, duration: 180, onComplete: () => fx.destroy() });
            }
            if (shoots) {
              const line = s.add.rectangle(near + size * 0.45, floor - size * 0.5, W * 0.74 - near - size * 0.45, 7, 0xfff0c0, 0.95).setOrigin(0, 0.5);
              body.addAt(line, body.getIndex(hit));
              s.tweens.add({ targets: line, scaleY: 0, alpha: 0, duration: 200, onComplete: () => line.destroy() });
            }
            s.tweens.add({ targets: dummy, angle: 15, duration: 70, yoyo: true, repeat: 2, onComplete: () => dummy.setAngle(0) });
            s.tweens.add({ targets: hero, x: near + (shoots ? -16 : 22), duration: 70, yoyo: true, hold: 210, onComplete: () => {
              wear(jump);
              s.tweens.add({ targets: hero, x: home, duration: 380, onComplete: end });
              s.tweens.add({ targets: hero, y: floor - Math.max(12, Math.min(60, h - 60 - size * 1.12)), duration: 190, yoyo: true, ease: 'Quad.easeOut' });
            } });
          },
        });
      };
      if (!calm()) s.time.delayedCall(350, () => body.active && this.show?.());
      else first = false;
    });
  }

  private sprite(key: string, h: number): GameObjects.Image | null {
    if (!this.scene.textures.exists(key)) return null;
    const img = this.scene.add.image(0, 4, key).setOrigin(0.5, 1);
    return img.setScale(h / img.height);
  }
}
