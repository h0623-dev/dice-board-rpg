import { GameObjects } from 'phaser';
import { CHESSMEN, MAX_COPIES, basePrice, cardPrice, chessman, forSale, marketFor, priceTag, summonCost, weekKey, wishCost, type ChessmanDef, type ChronicleSave } from '../rules';
import { assetId } from './assets';
import { facePlace } from './bigCard';
import { CardListScene } from './cardList';
import { askGift } from './giftPanel';
import { serverUrl } from './net';
import { loadSave } from './save';
import { wideCard } from './sharpArt';
import { ATTR_COLORS, COLOR, fitText, mix, personalName, text } from './theme';

export interface ShopData {
  /** 닫으면 돌아갈 화면 */
  back?: string;
}

const BANNER_H = 300;

/** 이번 주의 체스맨: 값이 기본값보다 가장 많이 내린 카드 (3장을 다 모은 것은 빼고, 영웅을 먼저) */
export function weekPick(save: ChronicleSave, week: string): { c: ChessmanDef; price: number; off: number } | null {
  const market = marketFor(save, week);
  const all = CHESSMEN.filter((c) => forSale(c) && (save.cards[c.id] ?? 0) < MAX_COPIES).map((c) => ({ c, price: cardPrice(c.id, market), off: Math.round((1 - cardPrice(c.id, market) / basePrice(c)) * 100) }));
  const best = (list: typeof all) => list.filter((x) => x.off >= 5).sort((a, b) => b.off - a.off || a.c.id.localeCompare(b.c.id))[0];
  return best(all.filter((x) => x.c.tier === 'hero')) ?? best(all) ?? null;
}

/**
 * 카드 공방 「불씨 보관소」 [원작: 매직카덴]. 등유로 체스맨 카드를 사고 되팜.
 * 같은 카드 최대 3장, 되팔기 25% [원작]. 값과 시세는 [제안] (src/rules/shop.ts).
 * 맨 위에 이번 주 가장 값이 내린 체스맨을 크게 걸고, 사고 파는 일은 카드를 누른 상세 장면에서 [제안 2026-12-31]
 */
export class ShopScene extends CardListScene {
  protected readonly look = { title: '불씨 보관소', back: '◀ 뒤로', art: 'screen-bg-shop', viewKey: 'shop-view' };
  private from = 'title';

  constructor() {
    super('shop');
  }

  create(data?: ShopData): void {
    this.from = data?.back ?? 'title';
    this.build();
  }

  protected leave(): void {
    this.scene.start(this.from);
  }

  /** 파는 카드를 값싼 것부터. 가진 카드만 볼 때는 팔지 않는 것도 */
  protected source(): ChessmanDef[] {
    const cards = loadSave().cards;
    return CHESSMEN.filter((c) => forSale(c) || (cards[c.id] ?? 0) > 0).sort((a, b) => summonCost(a) - summonCost(b) || a.id.localeCompare(b.id));
  }

  protected dims(): boolean {
    return false;
  }

  /** 등유 주머니. 찜한 카드를 볼 때는 모두 사려면 얼마나 드는지도 */
  protected corner(put: (o: GameObjects.GameObject) => void): void {
    const W = this.scale.width;
    const save = loadSave();
    const g = this.add.graphics();
    const label = text(this, W - 34, 41, `${save.oil}`, 28, COLOR.gold, { fontStyle: '900' }).setOrigin(1, 0.5);
    const x = W - 34 - label.width - 62;
    g.fillStyle(0x000000, 0.5).fillRoundedRect(x - 12, 16, W - 8 - x, 50, 25).lineStyle(2, COLOR.brass, 1).strokeRoundedRect(x - 12, 16, W - 8 - x, 50, 25);
    put(g);
    put(text(this, x + 6, 41, '등유', 20, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5));
    put(label);
    if (this.view?.only !== 2) return;
    const need = wishCost(save, marketFor(save, weekKey(new Date())));
    if (need.cards) put(fitText(text(this, x - 26, 41, need.oil > save.oil ? `찜 모두 ${need.oil}` : '찜 모두 살 수 있어요', 18, COLOR.muted, { fontStyle: 'bold' }).setOrigin(1, 0.5), Math.max(60, x - 26 - 330)));
  }

  protected extra(): [string, () => void] | null {
    if (!serverUrl()) return null;
    return ['선물 받기', () => askGift(this, { say: () => undefined, changed: () => (this.drawHead(), this.drawGrid()) })];
  }

  /** 값과 시세 */
  protected foot(c: ChessmanDef, x: number, y: number, w: number): GameObjects.GameObject[] {
    const save = loadSave();
    const market = marketFor(save, weekKey(new Date()));
    const have = save.cards[c.id] ?? 0;
    const out: GameObjects.GameObject[] = [];
    const say = (value: string, color: string, at: number, origin: number, size = 22) => out.push(text(this, at, y + 21, value, size, color, { fontStyle: '900', stroke: '#160a08', strokeThickness: 5 }).setOrigin(origin, 0.5));
    if (!forSale(c)) say(`가진 카드 ${have}`, COLOR.muted, x + w / 2, 0.5, 18);
    else if (have >= MAX_COPIES) say('다 모음', '#9dd8a0', x + w / 2, 0.5, 20);
    else {
      const price = cardPrice(c.id, market);
      const tag = priceTag(c.id, market);
      say(`등유 ${price}`, price > save.oil ? '#ff9a8a' : COLOR.gold, x + 8, 0, 20);
      if (tag) say(tag === 'cheap' ? '▼ 쌈' : '▲ 비쌈', tag === 'cheap' ? '#9dff8a' : '#ffbe85', x + w - 6, 1, 17);
      else if (have) say(`${have}장`, COLOR.muted, x + w - 8, 1, 17);
    }
    return out;
  }

  /** 이번 주의 체스맨 걸개 */
  protected lead(): { h: number; draw: (box: GameObjects.Container) => void } | null {
    const pick = weekPick(loadSave(), weekKey(new Date()));
    if (!pick) return null;
    return {
      h: BANNER_H + 14,
      draw: (box) => {
        const W = this.scale.width;
        const [l, r, t, b] = [15, W - 15, 14, 14 + BANNER_H];
        const c = pick.c;
        const color = ATTR_COLORS[c.attribute];
        box.add(this.add.rectangle(l, t, r - l, BANNER_H, mix(color, 0x000000, 0.5)).setOrigin(0));
        const key = assetId.card(c.id);
        let from = 0;
        const art = wideCard(this, key, (img) => {
          // 얼굴은 오른쪽 반에, 글은 왼쪽에
          const s = ((r - l) * 0.72) / img.width;
          const p = facePlace(c.id, s, { w: img.width, h: img.height }, { l: r - img.width * s, r, t, b }, t + BANNER_H * 0.4);
          img.setScale(s).setPosition(p.x, p.y).setCrop(0, (t - p.y) / s, img.width, BANNER_H / s);
          from = p.x;
        });
        if (art) {
          box.add(art);
          const fade = this.add.graphics();
          const ink = mix(color, 0x0c0608, 0.72);
          fade.fillStyle(ink, 1).fillRect(l, t, from - l + 1, BANNER_H).fillGradientStyle(ink, ink, ink, ink, 1, 0, 1, 0).fillRect(from, t, 240, BANNER_H);
          box.add(fade);
        }
        const name = personalName(c.name);
        const say = (y: number, value: string, size: number, tone: string, weight = 'bold') => box.add(fitText(text(this, l + 26, t + y, value, size, tone, { fontStyle: weight, stroke: '#160a08', strokeThickness: Math.max(4, size / 6) }).setOrigin(0, 0.5), 330));
        say(38, '이번 주의 체스맨', 22, '#ffe2b0');
        say(92, c.name === name ? '' : c.name.slice(0, -name.length).trim(), 23, COLOR.ink);
        say(138, name, 58, '#ffffff', '900');
        say(212, `등유 ${pick.price}`, 38, COLOR.gold, '900');
        say(256, `여느 때보다 ${pick.off}% 싸요`, 21, '#9dff8a', '900');
        box.add(this.add.rectangle(l, t, r - l, BANNER_H).setOrigin(0).setStrokeStyle(4, COLOR.goldN));
        box.add(this.grid.hit(l, t, r - l, BANNER_H, () => this.openDetail(chessman(c.id).id)));
      },
    };
  }
}
