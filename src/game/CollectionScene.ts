import { GameObjects, Scene } from 'phaser';
import { ATTRIBUTE_NAMES, CHESSMEN, INTROS, bondsOf, chessman, MAX_COPIES, duelChance, chessmanBestMap, ownedKinds, MAX_WISH, forSale, toggleWish, type Attribute, type ChessmanDef } from '../rules';
import { ASSET_URLS, assetId } from './assets';
import { fetchBattleArt } from './battleArt';
import { loadSave, storeSave } from './save';
import { TIER_NAMES, abilityText, chessmanPoses, costOf, moveDiceText, rankLabel } from './chessmanInfo';
import { chessmanPortrait } from './portrait';
import { SORTS, attrLabel, filterCards, nextAttr } from './cardFilter';
import { findBar, findChessmen, foundNote, type FindBar } from './findBar';
import { bondPanel } from './bondPanel';
import { ATTR_COLORS, COLOR, button, fitText, personalName, text, onPress } from './theme';
import { onBack } from './backKey';
import { sfx } from './sfx';

type Filter = 'all' | ChessmanDef['tier'];

/** 세로 화면: 3열, 손가락으로 위아래로 밀어 봄 */
const COLS = 3;
const CARD_W = 222;
const CARD_H = 250;
const GAP = 12;
const TOP = 262;

/** 도감 거르기를 다른 화면에 다녀와도 기억 */
const VIEW_KEY = 'collection-view';

/** 체스맨 도감: 79종 카드 목록 → 누르면 상세 (그림이 없으면 플레이스홀더) */
export class CollectionScene extends Scene {
  private filter: Filter = 'all';
  private attr: Attribute | null = null;
  private ownedOnly = false;
  /** 찾는 말 [제안 2026-12-27]. 찾는 동안에는 등급 탭과 상관없이 모두에서 찾음 */
  private find = '';
  private bar!: FindBar;
  private sort = 0;
  private grid!: GameObjects.Container;
  private tabs!: GameObjects.Container;
  private detail: GameObjects.Container | null = null;
  /** 비교 [제안 2026-12-17]: 먼저 고른 체스맨 (다음에 누르는 카드와 나란히) */
  private compareWith: ChessmanDef | null = null;
  private compareBar: GameObjects.Container | null = null;
  /** 목록 위아래 밀기 */
  private scrollY = 0;
  private maxScroll = 0;
  private drag: { y: number; start: number; moved: boolean } | null = null;

  constructor() {
    super('collection');
  }

  create(data?: { open?: string; back?: 'chronicle' }): void {
    this.detail = null;
    this.compareWith = null;
    this.compareBar = null;
    this.scrollY = 0;
    this.find = '';
    const view = this.registry.get(VIEW_KEY) as { filter: Filter; attr: Attribute | null; ownedOnly: boolean; sort: number } | undefined;
    if (view) Object.assign(this, view);
    this.grid = this.add.container(0, 0);
    // 머리 줄은 목록 위에 덮어 (밀어 올린 카드가 비쳐 보이지 않게)
    this.add.rectangle(0, 0, this.scale.width, TOP - 8, COLOR.bg).setOrigin(0).setDepth(10);
    // 연대기 「체스맨별 전적」에서 왔으면 ◀ 연대기로 돌아감 [제안]
    const back = data?.back ?? 'title';
    onBack(this, () => this.scene.start(back));
    button(this, 12, 12, back === 'chronicle' ? '◀ 연대기' : '◀ 처음', () => this.scene.start(back), { w: 110, h: 52, color: COLOR.subtle, align: 'center', size: 19 }).setDepth(11);
    text(this, 138, 24, `불씨 명부 ${CHESSMEN.length}명`, 24, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5).setDepth(11);
    // 모은 체스맨 [제안 2026-12-17]: 카드를 한 장이라도 가진 종류 / 전체, 글 오른쪽에 진척 막대
    const got = ownedKinds(loadSave());
    const label = text(this, 138, 56, `모음 ${got}/${CHESSMEN.length}`, 17, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0, 0.5).setDepth(11);
    const bx = 138 + label.width + 10;
    const barW = Math.max(40, this.scale.width - 162 - 12 - bx);
    this.add.rectangle(bx, 51, barW, 10, 0x000000, 0.5).setOrigin(0).setDepth(11);
    this.add.rectangle(bx, 51, Math.max(0, barW * (got / CHESSMEN.length)), 10, COLOR.goldN).setOrigin(0).setDepth(11);
    button(this, this.scale.width - 162, 12, '불씨 보관소', () => this.scene.start('shop', { back: 'collection' }), { w: 150, h: 52, size: 19, align: 'center', color: 0x6a4a18 }).setDepth(11);
    this.tabs = this.add.container(0, 0).setDepth(11);
    this.bar = findBar(this, 12, 196, this.scale.width - 24, {
      covered: () => !!this.detail,
      onChange: (q) => {
        this.find = q;
        this.drawTabs();
        this.drawGrid();
      },
    });
    this.bar.box.setDepth(11);
    this.drawTabs();
    this.drawGrid();
    // 바로 열 체스맨 (연대기에서 누른 줄)
    const open = data?.open ? CHESSMEN.find((c) => c.id === data.open) : undefined;
    if (open) this.showDetail(open);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.detail && p.y > TOP - 8) this.drag = { y: p.y, start: this.scrollY, moved: false };
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.drag || !p.isDown) return;
      if (!this.drag.moved && Math.abs(p.y - this.drag.y) < 10) return;
      this.drag.moved = true;
      this.setScroll(this.drag.start - (p.y - this.drag.y));
    });
    this.input.on('pointerup', () => this.time.delayedCall(0, () => (this.drag = null)));
    this.input.on('wheel', (_p: unknown, _o: unknown, _dx: number, dy: number) => !this.detail && this.setScroll(this.scrollY + dy));
  }

  private setScroll(v: number): void {
    this.scrollY = Math.max(0, Math.min(this.maxScroll, v));
    this.grid.setY(-this.scrollY);
  }

  private drawTabs(): void {
    this.tabs.removeAll(true);
    const tabs: [Filter, string][] = [
      ['all', '전체'],
      ['basic', TIER_NAMES.basic],
      ['normal', TIER_NAMES.normal],
      ['hero', TIER_NAMES.hero],
      ['monster', TIER_NAMES.monster],
    ];
    const redraw = () => {
      this.registry.set(VIEW_KEY, { filter: this.filter, attr: this.attr, ownedOnly: this.ownedOnly, sort: this.sort });
      this.drawTabs();
      this.drawGrid();
    };
    // 둘째 줄: 속성 · 가진 것만 · 정렬 [제안]
    const W = this.scale.width;
    const bw = Math.floor((W - 24 - 16) / 3);
    this.tabs.add(button(this, 12, 136, `${attrLabel(this.attr)} ▶`, () => ((this.attr = nextAttr(this.attr)), redraw()), { w: bw, h: 52, size: 18, align: 'center', color: this.attr === null ? COLOR.subtle : 0x6a4a18 }));
    this.tabs.add(button(this, 20 + bw, 136, this.ownedOnly ? '✔ 가진 것만' : '가진 것만', () => ((this.ownedOnly = !this.ownedOnly), redraw()), { w: bw, h: 52, size: 18, align: 'center', color: this.ownedOnly ? 0x6a4a18 : COLOR.subtle }));
    this.tabs.add(button(this, 28 + bw * 2, 136, `정렬 · ${SORTS[this.sort].name} ▶`, () => ((this.sort = (this.sort + 1) % SORTS.length), redraw()), { w: bw, h: 52, size: 18, align: 'center', color: this.sort === 0 ? COLOR.subtle : 0x6a4a18 }));
    tabs.forEach(([f, label], i) => {
      const count = f === 'all' ? CHESSMEN.length : CHESSMEN.filter((c) => c.tier === f).length;
      this.tabs.add(
        button(this, 12 + i * 140, 76, `${label} ${count}`, () => ((this.filter = f), this.bar.clear(), (this.find = ''), redraw()), {
          w: 132,
          h: 52,
          size: 18,
          align: 'center',
          color: this.filter === f && !this.find ? COLOR.button : COLOR.subtle,
        }),
      );
    });
  }

  private drawGrid(): void {
    this.grid.removeAll(true);
    const cards = loadSave().cards;
    const list = findChessmen(
      filterCards(
        CHESSMEN.filter((c) => (this.find || this.filter === 'all' || c.tier === this.filter) && (!this.ownedOnly || (cards[c.id] ?? 0) > 0)),
        this.attr,
        this.sort,
      ),
      this.find,
    );
    this.bar.setCount(list.length);
    if (!list.length) {
      const hidden = this.find ? findChessmen(CHESSMEN, this.find).length : 0;
      const none = hidden ? `「${this.find}」 ${hidden}명은 속성·가진 것만 거르기에 가려졌어요` : this.find ? `「${this.find}」에 맞는 체스맨이 없어요` : this.ownedOnly ? '조건에 맞는 가진 카드가 없어요' : '조건에 맞는 체스맨이 없어요';
      this.grid.add(fitText(text(this, this.scale.width / 2, TOP + 60, none, 20, COLOR.muted).setOrigin(0.5), this.scale.width - 40));
    }
    const left = (this.scale.width - (COLS * CARD_W + (COLS - 1) * GAP)) / 2;
    list.forEach((f, i) => {
      const x = left + (i % COLS) * (CARD_W + GAP);
      const y = TOP + Math.floor(i / COLS) * (CARD_H + GAP);
      this.grid.add(this.card(f.c, x, y, cards[f.c.id] ?? 0, foundNote(f)));
    });
    const rows = Math.ceil(list.length / COLS);
    this.maxScroll = Math.max(0, TOP + rows * (CARD_H + GAP) + 24 - this.scale.height);
    this.setScroll(0);
  }

  private card(c: ChessmanDef, x: number, y: number, have: number, note: string | null): GameObjects.Container {
    const parts: GameObjects.GameObject[] = [this.add.rectangle(0, 0, CARD_W, CARD_H, COLOR.panelDark).setOrigin(0)];
    parts.push(...chessmanPortrait(this, c.id, 0, 0, CARD_W, 170));
    if (c.tier === 'hero') parts.push(this.add.rectangle(0, 0, CARD_W, 170).setOrigin(0).setStrokeStyle(3, COLOR.goldN));
    parts.push(this.add.rectangle(CARD_W - 8, 8, 56, 24, ATTR_COLORS[c.attribute]).setOrigin(1, 0).setStrokeStyle(1, COLOR.outline));
    parts.push(text(this, CARD_W - 36, 20, ATTRIBUTE_NAMES[c.attribute], 14, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
    // 가진 장 수 (불씨 보관소와 같은 모양)
    if (have > 0) parts.push(text(this, 8, 8, `${have}/${MAX_COPIES}`, 18, '#ffffff', { fontStyle: '900', stroke: '#000000', strokeThickness: 5 }));
    parts.push(fitText(text(this, 10, 178, c.name, 19, COLOR.ink, { fontStyle: 'bold' }), CARD_W - 20));
    parts.push(fitText(note ? text(this, 10, 210, note, 17, '#8fd3ff', { fontStyle: 'bold' }) : text(this, 10, 210, `${rankLabel(c)} · 이${c.move} 공${c.attack} 방${c.defense} 지${c.intellect}`, 15, COLOR.muted), CARD_W - 16));
    const frame = this.add.rectangle(0, 0, CARD_W, CARD_H).setOrigin(0).setStrokeStyle(1, COLOR.line).setInteractive({ useHandCursor: true });
    // 밀어서 넘기는 중이면 열지 않음
    onPress(frame, () => !this.drag?.moved && this.pick(c));
    parts.push(frame);
    return this.add.container(x, y, parts);
  }

  /** 상세: 세로 카드 (위에 일러스트, 아래에 능력치·어빌리티·필드 말) */
  private showDetail(c: ChessmanDef): void {
    this.detail?.destroy();
    const { width, height } = this.scale;
    const parts: GameObjects.GameObject[] = [];
    const shade = this.add.rectangle(0, 0, width, height, 0x000000, 0.7).setOrigin(0).setInteractive();
    shade.on('pointerdown', () => this.closeDetail());
    parts.push(shade);
    const pw = width - 24;
    const ph = Math.min(height - 40, 1220);
    const [px, py] = [12, (height - ph) / 2];
    parts.push(this.add.rectangle(px, py, pw, ph, 0x24170e).setOrigin(0).setStrokeStyle(3, c.tier === 'hero' ? COLOR.goldN : COLOR.line).setInteractive());

    // 카드 일러스트 (3:4) 왼쪽 + 이름·등급 오른쪽
    const [aw, ah] = [300, 400];
    parts.push(...chessmanPortrait(this, c.id, px + 20, py + 20, aw, ah));
    parts.push(this.add.rectangle(px + 20, py + 20, aw, ah).setOrigin(0).setStrokeStyle(2, ATTR_COLORS[c.attribute]));
    if (!this.textures.exists(assetId.card(c.id))) parts.push(text(this, px + 20 + aw / 2, py + 20 + ah - 8, '카드 일러스트 준비 중', 15, '#e8e8e8').setOrigin(0.5, 1));
    const rx = px + 20 + aw + 20;
    const rw = pw - (rx - px) - 20;
    parts.push(text(this, rx, py + 24, c.name, 30, COLOR.ink, { fontStyle: 'bold', wordWrap: { width: rw, useAdvancedWrap: true } }));
    parts.push(text(this, rx, py + 120, `${rankLabel(c)}\n${ATTRIBUTE_NAMES[c.attribute]} 속성\n불씨 무게(소환수치) ${costOf(c)}`, 20, COLOR.gold, { lineSpacing: 8 }));
    // 내 전적 (연대기의 체스맨별 전적)
    const save = loadSave();
    const mine = save.chessmen[c.id];
    const have = save.cards[c.id] ?? 0;
    const own = have ? `가진 카드 ${have}/${MAX_COPIES}` : c.tier === 'monster' ? '없음' : '없음 (불씨 보관소)';
    parts.push(fitText(text(this, rx, py + 214, `${mine ? `${mine.games}판 ${mine.wins}승` : '낸 적 없음'} · ${own}`, 17, mine || have ? COLOR.ink : COLOR.muted, { fontStyle: 'bold' }), rw));
    // 잘 맞은 맵 [제안]: 이 체스맨을 내고 가장 많이 이긴 맵
    const best = chessmanBestMap(save, c.id);
    if (best) parts.push(fitText(text(this, rx, py + 242, `잘 맞은 맵 · ${best.mapName} ${best.wins}승`, 16, COLOR.gold), rw));
    // 필드 말 미리보기
    parts.push(text(this, rx, py + 274, '필드 말', 17, COLOR.muted));
    const piece = assetId.piece(c.id);
    if (this.textures.exists(piece)) {
      const img = this.add.image(rx + rw / 2, py + 20 + ah, piece).setOrigin(0.5, 1);
      img.setScale(Math.min(120 / img.height, 1));
      parts.push(img);
    } else parts.push(text(this, rx, py + 304, '말 그림 준비 중', 16, '#6f7f94'));

    const x = px + 24;
    // 소개 한 줄 [제안 2026-12-29]
    parts.push(fitText(text(this, x, py + ah + 32, `「${INTROS[c.id]}」`, 19, COLOR.gold, { fontStyle: 'bold' }), pw - 48));
    let y = py + ah + 76;
    const stats: [string, number, string][] = [
      ['이동', c.move, `주사위 ${moveDiceText(c)}`],
      ['공격', c.attack, `공격할 때 6면체 ${c.attack}개`],
      ['방어', c.defense, `방어할 때 6면체 ${c.defense}개`],
      ['지력', c.intellect, '3인 팀 지원 자리에서 최종값에 더함'],
    ];
    for (const [label, v, note] of stats) {
      parts.push(text(this, x, y, label, 20, COLOR.muted));
      for (let i = 0; i < 6; i++) parts.push(this.add.rectangle(x + 64 + i * 30, y + 4, 24, 22, i < v ? ATTR_COLORS[c.attribute] : 0x4a3726).setOrigin(0));
      parts.push(text(this, x + 254, y, String(v), 20, COLOR.ink, { fontStyle: 'bold' }));
      parts.push(fitText(text(this, x + 284, y + 2, note, 16, COLOR.muted), pw - 320));
      y += 44;
    }
    y += 16;
    const ab = abilityText(c);
    parts.push(text(this, x, y, `어빌리티 「${ab.name}」`, 22, '#8fd3ff', { fontStyle: 'bold' }));
    y += 38;
    const sum = text(this, x, y, ab.summary, 18, COLOR.ink, { wordWrap: { width: pw - 48, useAdvancedWrap: true } });
    parts.push(sum);
    // 전투 동작 [제안 2026-12-18]: 달리기·한 방·뛰어오르기 그림, 누르면 그 동작으로 움직임
    const poses = chessmanPoses(c.id, (k) => ASSET_URLS.has(k));
    const late: (() => void)[] = [];
    y += sum.height + 28;
    const gap = 12;
    const tw = (pw - 48 - gap * 2) / 3;
    const th = Math.min((tw * 2) / 3, py + ph - 110 - (bondsOf(c.id).length ? 68 : 0) - (y + 34) - 30);
    if (poses.length && th >= 80) {
      parts.push(text(this, x, y, '전투 동작 · 누르면 움직여요', 20, '#8fd3ff', { fontStyle: 'bold' }));
      y += 34;
      poses.forEach((ps, i) => {
        const cx = x + i * (tw + gap);
        const frame = this.add.rectangle(cx, y, tw, th, 0x1a1009).setOrigin(0).setStrokeStyle(2, COLOR.line);
        parts.push(frame, text(this, cx + tw / 2, y + th + 6, ps.label, 17, COLOR.muted).setOrigin(0.5, 0));
        const cy = y + th / 2;
        const draw = () => {
          // 동작 그림은 가장자리가 비어 있어 가운데 86%만 잘라 크게
          const img = this.add.image(cx + tw / 2, cy, ps.key);
          img.setCrop(img.width * 0.07, img.height * 0.07, img.width * 0.86, img.height * 0.86);
          img.setScale(Math.min(tw / (img.width * 0.86), th / (img.height * 0.86)) * 0.96);
          onPress(frame.setInteractive({ useHandCursor: true }), () => this.playPose(img, ps.key));
          return img;
        };
        if (this.textures.exists(ps.key)) return void parts.push(draw());
        // 전투 그림은 볼 때 받음 (battleArt.ts): 그동안 자리에 한마디
        const wait = text(this, cx + tw / 2, cy, '받는 중…', 17, COLOR.muted).setOrigin(0.5);
        parts.push(wait);
        late.push(() => {
          if (!this.textures.exists(ps.key)) return void wait.setText('받지 못했어요');
          wait.destroy();
          detail.add(draw());
        });
      });
    }
    // 인연 이야기 [제안 2026-12-29]: 이 체스맨이 나오는 이야기
    const tales = bondsOf(c.id);
    if (tales.length) {
      const names = tales.map((b) => personalName(chessman(b.pair[b.pair[0] === c.id ? 1 : 0]).name)).join(' · ');
      parts.push(button(this, px + 20, py + ph - 152, `인연 이야기 · ${names}`, () => bondPanel(this, () => undefined, c.id), { w: pw - 40, h: 56, size: 20, align: 'center', color: 0x6a3a4a }));
    }
    // 찜 단추 [제안]: 불씨 보관소에서 파는 카드만 (찜 · 비교 · 닫기)
    const wished = (save.wish ?? []).includes(c.id);
    const wishW = forSale(c) ? 150 : 0;
    const half = (pw - 52 - (wishW ? wishW + 12 : 0)) / 2;
    let bx = px + 20;
    if (wishW) {
      parts.push(button(this, bx, py + ph - 84, wished ? '★ 찜함' : '☆ 찜하기', () => this.wish(c), { w: wishW, h: 64, color: wished ? 0x8a6a10 : COLOR.subtle, align: 'center', size: 20 }));
      bx += wishW + 12;
    }
    parts.push(button(this, bx, py + ph - 84, '다른 체스맨과 비교', () => this.startCompare(c), { w: half, h: 64, color: 0x2f6fd6, align: 'center', size: 19 }));
    parts.push(button(this, bx + half + 12, py + ph - 84, '닫기', () => this.closeDetail(), { w: half, h: 64, color: COLOR.subtle, align: 'center', size: 22 }));
    const detail = this.add.container(0, 0, parts).setDepth(100);
    this.detail = detail;
    void fetchBattleArt(this, poses.map((p) => p.key), true).then(() => detail.active && late.forEach((f) => f()));
  }

  /** 도감 전투 동작 그림을 그 동작대로 한 번 움직임 (달리기: 앞으로 뛰어갔다 옴, 한 방: 내지름, 뛰어오르기: 위로) */
  private playPose(img: GameObjects.Image, key: string): void {
    const base = img.getData('base') as { x: number; y: number; s: number } | undefined;
    const b = base ?? { x: img.x, y: img.y, s: img.scale };
    img.setData('base', b);
    this.tweens.killTweensOf(img);
    img.setPosition(b.x, b.y).setScale(b.s).setAngle(0);
    sfx.clack(this, 0.5);
    if (key.endsWith('-run')) this.tweens.add({ targets: img, x: b.x + 16, y: b.y - 6, duration: 110, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' });
    else if (key.endsWith('-strike')) this.tweens.add({ targets: img, x: b.x + 14, scale: b.s * 1.08, angle: 4, duration: 90, yoyo: true, hold: 80, ease: 'Back.easeOut' });
    else this.tweens.add({ targets: img, y: b.y - 22, duration: 180, yoyo: true, ease: 'Quad.easeOut' });
  }

  /** 찜 넣기·빼기 (불씨 보관소 「★ 찜」 탭과 같음) */
  private wish(c: ChessmanDef): void {
    const r = toggleWish(loadSave(), c.id);
    if (!r.ok) return void this.flash(`찜은 ${MAX_WISH}장까지예요`);
    storeSave(r.save);
    this.flash(r.on ? `「${c.name}」 찜했어요 · 불씨 보관소 「★ 찜」에서 볼 수 있어요` : `「${c.name}」 찜을 뺐어요`);
    // 손가락을 뗀 뒤에 다시 그림 (지금 지우면 뗄 때 창 아래 카드가 눌림)
    this.input.once('pointerup', () => this.time.delayedCall(0, () => this.detail?.active && this.showDetail(c)));
  }

  private flash(msg: string): void {
    const W = this.scale.width;
    const t = fitText(text(this, W / 2, this.scale.height - 140, msg, 19, '#ffffff', { fontStyle: 'bold', backgroundColor: '#1c120aee', padding: { x: 14, y: 10 } }).setOrigin(0.5).setDepth(200), W - 40);
    this.tweens.add({ targets: t, alpha: 0, delay: 1800, duration: 400, onComplete: () => t.destroy() });
  }

  /** 카드를 눌렀을 때: 비교할 체스맨을 고르는 중이면 비교, 아니면 상세 */
  private pick(c: ChessmanDef): void {
    const a = this.compareWith;
    if (!a && this.compareBar) return; // 비교 단추를 누른 손가락이 떨어지는 순간
    if (!a) return this.showDetail(c);
    if (a.id === c.id) return;
    this.endCompare();
    this.showCompare(a, c);
  }

  /** 비교 고르기: 아래에 띠를 띄우고 다음에 누르는 카드와 비교 */
  private startCompare(c: ChessmanDef): void {
    this.closeDetail();
    this.endCompare();
    // 단추를 누른 손가락을 뗄 때 그 아래 카드가 골라지지 않게, 손을 뗀 뒤부터 고름
    this.input.once('pointerup', () => this.time.delayedCall(0, () => this.compareBar && (this.compareWith = c)));
    const { width: W, height: H } = this.scale;
    const bg = this.add.rectangle(0, H - 92, W, 92, 0x12203a, 0.96).setOrigin(0).setInteractive();
    const t = fitText(text(this, 20, H - 46, `「${c.name}」과(와) 비교할 체스맨을 누르세요`, 19, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0, 0.5), W - 190);
    const cancel = button(this, W - 150, H - 74, '그만두기', () => this.endCompare(), { w: 136, h: 56, size: 19, align: 'center', color: COLOR.subtle });
    this.compareBar = this.add.container(0, 0, [bg, t, cancel]).setDepth(60);
  }

  private endCompare(): void {
    this.compareWith = null;
    this.compareBar?.destroy();
    this.compareBar = null;
  }

  /** 두 체스맨 나란히: 그림·등급·속성·소환수치·능력치(높은 쪽 강조)·이동 주사위·어빌리티·가진 카드 */
  private showCompare(a: ChessmanDef, b: ChessmanDef): void {
    this.detail?.destroy();
    const { width, height } = this.scale;
    const parts: GameObjects.GameObject[] = [];
    const shade = this.add.rectangle(0, 0, width, height, 0x000000, 0.7).setOrigin(0).setInteractive();
    shade.on('pointerdown', () => this.closeDetail());
    parts.push(shade);
    const pw = width - 24;
    const ph = Math.min(height - 40, 1240);
    const [px, py] = [12, (height - ph) / 2];
    parts.push(this.add.rectangle(px, py, pw, ph, 0x24170e).setOrigin(0).setStrokeStyle(3, COLOR.line).setInteractive());
    const colW = (pw - 60) / 2;
    const colX = [px + 20, px + 40 + colW];
    const pair = [a, b];
    const save = loadSave();
    // 그림 (3:4), 이름, 등급·속성
    const artH = Math.round(colW * 0.8);
    pair.forEach((c, i) => {
      parts.push(...chessmanPortrait(this, c.id, colX[i], py + 20, colW, artH));
      parts.push(this.add.rectangle(colX[i], py + 20, colW, artH).setOrigin(0).setStrokeStyle(2, ATTR_COLORS[c.attribute]));
      parts.push(fitText(text(this, colX[i] + colW / 2, py + artH + 44, c.name, 22, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5), colW));
      parts.push(fitText(text(this, colX[i] + colW / 2, py + artH + 76, `${rankLabel(c)} · ${ATTRIBUTE_NAMES[c.attribute]}`, 17, COLOR.gold).setOrigin(0.5), colW));
    });
    parts.push(text(this, width / 2, py + 20 + artH / 2, 'VS', 30, COLOR.gold, { fontStyle: '900', stroke: '#000000', strokeThickness: 6 }).setOrigin(0.5));
    // 수치 줄: 가운데 이름, 양쪽 값 (더 높은 쪽 초록, 소환수치는 낮은 쪽이 가벼움)
    let y = py + artH + 112;
    const rows: [string, number, number, boolean][] = [
      ['소환수치', costOf(a), costOf(b), false],
      ['이동', a.move, b.move, true],
      ['공격', a.attack, b.attack, true],
      ['방어', a.defense, b.defense, true],
      ['지력', a.intellect, b.intellect, true],
    ];
    const GOOD = '#9be37a';
    for (const [label, va, vb, higher] of rows) {
      parts.push(this.add.rectangle(px + 16, y - 4, pw - 32, 44, 0x000000, 0.22).setOrigin(0));
      parts.push(text(this, width / 2, y + 18, label, 18, COLOR.muted).setOrigin(0.5));
      const better = (x: number, o: number) => (higher ? x > o : x < o);
      [va, vb].forEach((v, i) => {
        const o = i === 0 ? vb : va;
        const cx = i === 0 ? colX[0] + colW / 2 - 40 : colX[1] + colW / 2 + 40;
        parts.push(text(this, cx, y + 18, `${v}`, 24, better(v, o) ? GOOD : COLOR.ink, { fontStyle: better(v, o) ? '900' : 'normal' }).setOrigin(0.5));
      });
      y += 50;
    }
    parts.push(text(this, width / 2, y + 4, '초록 = 더 좋은 쪽 (소환수치는 낮을수록 가벼움)', 16, COLOR.muted).setOrigin(0.5));
    y += 36;
    // 혼자 맞붙으면 [제안 2026-12-17]: 한쪽이 공격·다른 쪽이 방어할 때 공격 쪽이 이길 확률 (어빌리티·카드·지력 빼고)
    const pct = (p: number) => `${Math.round(p * 100)}%`;
    parts.push(this.add.rectangle(px + 16, y - 6, pw - 32, 104, 0x3a2a14, 0.9).setOrigin(0).setStrokeStyle(1, COLOR.brass));
    parts.push(text(this, width / 2, y + 14, '혼자 맞붙으면 (어빌리티·카드·지원 빼고)', 17, COLOR.muted, { fontStyle: 'bold' }).setOrigin(0.5));
    [[a, b], [b, a]].forEach(([x, z], i) => {
      const p = duelChance(x, z);
      const tone = p >= 0.6 ? GOOD : p <= 0.4 ? '#ff8a7a' : COLOR.ink;
      parts.push(fitText(text(this, width / 2, y + 46 + i * 32, `${x.name} 공격 ${x.attack} → ${z.name} 방어 ${z.defense} : 공격 쪽이 이길 확률 ${pct(p)}`, 18, tone, { fontStyle: 'bold' }).setOrigin(0.5), pw - 48));
    });
    y += 114;
    // 이동 주사위 · 어빌리티 · 가진 카드
    pair.forEach((c, i) => {
      let cy = y;
      const ab = abilityText(c);
      const lines = [
        [`이동 주사위 ${moveDiceText(c)}`, COLOR.ink, 17, 'normal'],
        [`「${ab.name}」`, '#8fd3ff', 19, 'bold'],
      ] as const;
      for (const [s, col, size, weight] of lines) {
        const t = text(this, colX[i], cy, s, size, col, { fontStyle: weight, wordWrap: { width: colW, useAdvancedWrap: true } });
        parts.push(t);
        cy += t.height + 6;
      }
      const sum = text(this, colX[i], cy, ab.summary, 16, COLOR.muted, { wordWrap: { width: colW, useAdvancedWrap: true } });
      parts.push(sum);
      cy += sum.height + 10;
      const have = save.cards[c.id] ?? 0;
      const mine = save.chessmen[c.id];
      parts.push(fitText(text(this, colX[i], cy, `${have ? `가진 카드 ${have}/${MAX_COPIES}` : '가진 카드 없음'}${mine ? ` · ${mine.games}판 ${mine.wins}승` : ''}`, 16, have ? COLOR.ink : COLOR.muted), colW));
    });
    const half = (pw - 52) / 2;
    parts.push(button(this, px + 20, py + ph - 84, '오른쪽 바꾸기', () => this.startCompare(a), { w: half, h: 64, color: 0x2f6fd6, align: 'center', size: 19 }));
    parts.push(button(this, px + 32 + half, py + ph - 84, '닫기', () => this.closeDetail(), { w: half, h: 64, color: COLOR.subtle, align: 'center', size: 22 }));
    this.detail = this.add.container(0, 0, parts).setDepth(100);
  }

  private closeDetail(): void {
    this.detail?.destroy();
    this.detail = null;
  }
}
