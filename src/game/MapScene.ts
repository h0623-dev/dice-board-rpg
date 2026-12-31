import { GameObjects, Scene } from 'phaser';
import {
  MAPS,
  MY_MAP_NAME,
  MY_MAP_NAME_MAX,
  PAINTS,
  Rng,
  TILE_HELP,
  TILE_NAMES,
  autoFormation,
  canPaint,
  cleanEdits,
  createGame,
  mapById,
  myMapId,
  myMapName,
  readMyMap,
  shuffleEdits,
  tile,
  weekDaysLeft,
  weekKey,
  weekMap,
  weekMapCopy,
  mapRecordSummary,
  type GameState,
  type MapDef,
  type TileId,
  type TileKind,
} from '../rules';
import { assetId } from './assets';
import { onBack } from './backKey';
import { BoardView } from './field/BoardView';
import { TICKER_H } from './layout';
import type { LobbyState } from './LobbyScene';
import { mapTrialPanel, pasteMapPanel, renamePanel, sendMap } from './mapPanels';
import { mapPreview, mapThumb } from './mapPreview';
import { Scroller } from './scroller';
import { sfx } from './sfx';
import { MAX_MY_MAPS, addMyMap, followLobby, freshName, loadMyMaps, markWeekMapSeen, storeMyMaps } from './myMaps';
import { loadSave } from './save';
import { LOBBY_KEY } from './myTeam';
import { leather } from './chrome';
import { COLOR, TILE_STYLE, button, fitText, onPress, text } from './theme';

interface MapSceneData {
  /** 고칠 맵 번호 (없으면 목록) */
  edit?: string;
  /** 목록에 넣을 받은 맵 */
  add?: string;
  toast?: string;
}

const PAL_COLS = 7;
const PAL_H = 80;
/** 고르는 자리의 짧은 이름 (한 칸 너비에 17px로 들어가게) */
const SHORT: Partial<Record<TileKind, string>> = { crossroads: '생사 갈림', mystery: '수수께끼' };

/**
 * 내 맵 만들기 [제안 2026-12-30]: 있는 맵의 길은 그대로 두고 칸을 바꿔 나만의 맵을 만듦.
 * 목록(고치기·보내기·지우기, 새로 만들기) ↔ 고치기 화면(아래에서 칸을 고르고 판을 눌러 놓음).
 */
export class MapScene extends Scene {
  private list: string[] = [];
  /** 지금 고치는 맵 */
  private cur = '';
  private base!: MapDef;
  private edits: Record<TileId, TileKind> = {};
  private name = '';
  private past: string[] = [];
  /** 놓을 칸. null = 원래대로 */
  private brush: TileKind | null = 'chest';
  private board!: BoardView;
  private stage!: GameState;
  private palette!: GameObjects.Container;
  private head!: GameObjects.Container;
  private info!: GameObjects.Text;
  private note: GameObjects.Text | null = null;
  private asked = '';

  constructor() {
    super('maps');
  }

  create(given: MapSceneData = {}): void {
    // 장면에 넘긴 값은 다음에 들어올 때도 남아 있으므로 한 번 쓰고 지움
    const data = { ...given };
    delete given.edit;
    delete given.add;
    delete given.toast;
    this.note = null;
    this.asked = '';
    this.past = [];
    this.list = loadMyMaps();
    leather(this, 0, 0, this.scale.width, this.scale.height);
    const m = data.edit ? readMyMap(data.edit) : null;
    if (data.edit && m) {
      this.cur = data.edit;
      this.base = m.base;
      this.edits = m.edits;
      this.name = m.name;
      this.drawEditor();
    } else {
      this.drawList();
      if (data.add) this.received(data.add);
    }
    if (data.toast) this.toast(data.toast);
  }

  // ─── 목록 ─────────────────────────────────────────

  private drawList(): void {
    const { width: W, height: H } = this.scale;
    onBack(this, () => this.scene.start('lobby'));
    const list = this.add.container(0, 0);
    this.add.rectangle(0, 0, W, 68, 0x1a1009, 0.97).setOrigin(0).setDepth(10);
    this.add.rectangle(0, 66, W, 2, COLOR.brass).setOrigin(0).setDepth(10);
    button(this, 10, 8, '◀ 대기방', () => this.scene.start('lobby'), { w: 124, h: 48, color: COLOR.subtle, align: 'center', size: 18 }).setDepth(11);
    text(this, 152, 32, '내 맵', 30, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5).setDepth(11);
    text(this, W - 16, 32, `${this.list.length}/${MAX_MY_MAPS}`, 20, COLOR.ink, { fontStyle: 'bold' }).setOrigin(1, 0.5).setDepth(11);
    // 여기부터 그리는 것은 모두 밀어 보는 목록에 담음
    const from = this.children.length;
    let y = this.weekCard(84) + 26;
    if (this.list.length) {
      text(this, 18, y + 6, '내가 만든 맵', 20, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5);
      y += 28;
    }
    for (const id of this.list) y = this.listRow(id, y) + 10;
    if (this.list.length) y += 14;
    // 새로 만들기: 바탕이 될 맵을 고름
    const full = this.list.length >= MAX_MY_MAPS;
    text(this, 18, y + 6, full ? `내 맵은 ${MAX_MY_MAPS}개까지예요` : '새로 만들기', 20, full ? COLOR.muted : COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5);
    fitText(text(this, W - 18, y + 6, full ? '하나를 지우면 새로 만들 수 있어요' : '바탕이 될 맵을 누르고 칸을 바꿔 보세요', 18, COLOR.muted).setOrigin(1, 0.5), W - 190);
    y += 30;
    const w = (W - 24 - 14) / 2;
    const h = 214;
    MAPS.forEach((m, i) => {
      const [x, cy] = [12 + (i % 2) * (w + 14), y + Math.floor(i / 2) * (h + 14)];
      const parts = [...mapThumb(this, m, x + 2, cy + 2, w - 4, h - 50), this.add.rectangle(x, cy + h - 48, w, 48, 0x1c120a, 0.95).setOrigin(0).setStrokeStyle(2, COLOR.brass), fitText(text(this, x + w / 2, cy + h - 24, m.name, 20, COLOR.ink, { fontStyle: '900' }).setOrigin(0.5), w - 20)];
      if (full) for (const o of parts) (o as unknown as { setAlpha(a: number): void }).setAlpha(0.4);
      else onPress(this.add.rectangle(x, cy, w, h, 0, 0).setOrigin(0).setInteractive({ useHandCursor: true }), () => (sfx.tap(this, true), this.startNew(m)));
    });
    // 맵이 일곱이라 남는 한 칸은 받은 맵 넣기
    const [lx, ly] = [12 + (MAPS.length % 2) * (w + 14), y + Math.floor(MAPS.length / 2) * (h + 14)];
    text(this, lx + w / 2, ly + 48, '친구에게 받은 맵이 있나요?', 18, COLOR.muted).setOrigin(0.5);
    button(this, lx, ly + 78, '받은 맵 넣기', () => pasteMapPanel(this, (id) => this.received(id)), { w, h: 66, size: 21, align: 'center', color: 0x6a4a18 });
    y = ly + h + 26;
    text(this, W / 2, y, '직접 만든 맵은 등유·전적·칭호에 들어가지 않아요', 17, COLOR.muted).setOrigin(0.5);
    list.add(this.children.list.slice(from));
    new Scroller(this, list, { top: 68, covered: (over) => !over.every((o) => o.parentContainer === list || o.parentContainer?.parentContainer === list) }).resize(y + 34 - H);
  }

  /** 이번 주의 맵 [제안 2026-12-30]: 매주 월요일에 바뀌는, 모두에게 같은 맵 */
  private weekCard(y: number): number {
    const W = this.scale.width;
    const h = 176;
    const now = new Date();
    const { id, theme } = weekMap(weekKey(now));
    const map = mapById(id);
    markWeekMapSeen(now);
    this.add.rectangle(12, y, W - 24, h, 0x3a2410, 0.96).setOrigin(0).setStrokeStyle(3, COLOR.goldN);
    mapThumb(this, map, 24, y + 12, 192, h - 24);
    const left = weekDaysLeft(now);
    const till = text(this, W - 26, y + 34, left === 1 ? '내일 바뀌어요' : `${left}일 뒤 바뀜`, 17, COLOR.muted).setOrigin(1, 0.5);
    fitText(text(this, 234, y + 34, `이번 주의 맵 · ${theme.name}`, 23, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), W - 234 - 40 - till.width);
    fitText(text(this, 234, y + 70, theme.line, 18, COLOR.ink).setOrigin(0, 0.5), W - 262);
    const w = (W - 234 - 24 - 16) / 3;
    const at = (i: number) => 234 + i * (w + 8);
    const o = { w, h: 54, size: 18, align: 'center' } as const;
    button(this, at(0), y + 106, '이 맵으로', () => this.play(id), o);
    button(this, at(1), y + 106, '미리보기', () => mapPreview(this, map, mapRecordSummary(loadSave(), id) ?? undefined), { ...o, color: 0x1f5a6a });
    button(this, at(2), y + 106, '베껴서 고치기', () => {
      const m = readMyMap(weekMapCopy(id))!;
      const copy = myMapId(m.base, m.edits, freshName(this.list, m.name));
      const next = addMyMap(this.list, copy);
      if (!next) return this.toast(`내 맵은 ${MAX_MY_MAPS}개까지예요. 하나를 지우고 다시 눌러 주세요`);
      storeMyMaps(next);
      this.scene.restart({ edit: copy } satisfies MapSceneData);
    }, { ...o, color: COLOR.subtle });
    return y + h;
  }

  private listRow(id: string, y: number): number {
    const W = this.scale.width;
    const h = 150;
    const m = readMyMap(id)!;
    this.add.rectangle(12, y, W - 24, h, COLOR.panelDark, 0.92).setOrigin(0).setStrokeStyle(2, COLOR.line);
    mapThumb(this, mapById(id), 24, y + 12, 170, h - 24);
    fitText(text(this, 212, y + 28, m.name, 24, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), W - 240);
    fitText(text(this, 212, y + 60, `${m.base.name} · ${Object.keys(m.edits).length}칸 바꿈`, 17, COLOR.muted).setOrigin(0, 0.5), W - 240);
    const w = (W - 212 - 24 - 24) / 4;
    const at = (i: number) => 212 + i * (w + 8);
    const o = { w, h: 52, size: 18, align: 'center' } as const;
    button(this, at(0), y + 86, '이 맵으로', () => this.play(id), o);
    button(this, at(1), y + 86, '고치기', () => this.scene.restart({ edit: id } satisfies MapSceneData), { ...o, color: 0x1f5a6a });
    button(this, at(2), y + 86, '보내기', () => sendMap(this, id), { ...o, color: COLOR.subtle });
    const del = button(this, at(3), y + 86, '지우기', () => {
      if (this.asked !== id) {
        this.asked = id;
        (del.getAt(1) as GameObjects.Text).setText('정말요?');
        return this.toast(`「${m.name}」을 지우려면 한 번 더 누르세요`);
      }
      storeMyMaps(this.list.filter((x) => x !== id));
      this.follow(id, null);
      this.scene.restart({ toast: `「${m.name}」을 지웠어요` } satisfies MapSceneData);
    }, { ...o, color: 0x7a2f2a });
    return y + h;
  }

  private startNew(base: MapDef): void {
    const id = myMapId(base, {}, freshName(this.list, MY_MAP_NAME));
    storeMyMaps([...this.list, id]);
    this.scene.restart({ edit: id } satisfies MapSceneData);
  }

  /** 받은 맵: 미리 보고 넣기 */
  private received(id: string): void {
    mapPreview(this, mapById(id), undefined, {
      label: '내 맵에 넣기',
      run: () => {
        const next = addMyMap(this.list, id);
        if (!next) return this.toast(`내 맵은 ${MAX_MY_MAPS}개까지예요. 하나를 지우고 다시 넣어 주세요`);
        const had = this.list.includes(id);
        storeMyMaps(next);
        this.scene.restart({ toast: had ? '이미 가지고 있는 맵이에요' : '내 맵에 넣었어요' } satisfies MapSceneData);
      },
    });
  }

  /** 대기방의 맵을 이 맵으로 */
  private play(id: string): void {
    this.scene.start('lobby', { useMap: id });
  }

  private follow(before: string, after: string | null): void {
    followLobby(before, after, (this.registry.get(LOBBY_KEY) as LobbyState | undefined)?.room ?? null);
  }

  // ─── 고치기 ────────────────────────────────────────

  private drawEditor(): void {
    const { width: W, height: H } = this.scale;
    onBack(this, () => this.scene.restart({} satisfies MapSceneData));
    const palTop = H - (3 * PAL_H + 34 + 60 + 72);
    const area = { x: 8, y: 72, w: W - 16, h: palTop - 80 };
    // 판: 진짜 판과 같은 그림. 말은 없고 바꾼 칸만 덮어 그림
    const rng = new Rng(1);
    const players = [0, 1].map((i) => ({ name: `${i}`, units: autoFormation(rng, null), alliance: i }));
    this.stage = { ...createGame({ seed: 1, map: this.base, players }).state, units: [], overrides: this.edits };
    this.board = new BoardView(this, this.base, area);
    this.board.onTileClick = (id) => this.paint(id);
    this.add.rectangle(area.x, area.y + area.h - TICKER_H, area.w, TICKER_H, 0x1a1009, 0.92).setOrigin(0).setDepth(6);
    this.info = text(this, W / 2, area.y + area.h - TICKER_H / 2, '', 18, COLOR.ink, { fontStyle: 'bold' }).setOrigin(0.5).setDepth(6);
    this.board.sync(this.stage);
    this.head = this.add.container(0, 0).setDepth(7);
    this.drawHead();
    this.palette = this.add.container(0, palTop).setDepth(7);
    this.drawPalette();
    this.drawInfo();
    const y = H - 128;
    const w = (W - 24 - 24) / 4;
    const act = (i: number, label: string, go: () => void) => button(this, 12 + i * (w + 8), y, label, go, { w, h: 52, size: 18, align: 'center', color: COLOR.subtle }).setDepth(7);
    act(0, '↶ 되돌리기', () => this.undo());
    act(1, '칸 섞기', () => this.change(shuffleEdits(this.base, this.edits, new Rng(Date.now() % 1_000_000_000))));
    act(2, '처음대로', () => this.change({}));
    act(3, '봇으로 시험', () => mapTrialPanel(this, mapById(this.cur)));
    button(this, 12, H - 68, '이 맵으로 하기', () => this.play(this.cur), { w: W - 24, h: 58, size: 23, align: 'center' }).setDepth(7);
  }

  private drawHead(): void {
    const W = this.scale.width;
    this.head.removeAll(true);
    this.head.add(button(this, 10, 8, '◀ 내 맵', () => this.scene.restart({} satisfies MapSceneData), { w: 116, h: 48, color: COLOR.subtle, align: 'center', size: 18 }));
    this.head.add(fitText(text(this, 142, 32, this.name, 26, COLOR.gold, { fontStyle: '900' }).setOrigin(0, 0.5), W - 142 - 150));
    this.head.add(
      button(this, W - 136, 8, '이름 바꾸기', () => renamePanel(this, this.name, MY_MAP_NAME_MAX, (v) => {
        const want = myMapName(v);
        this.name = want === this.name ? want : freshName(this.list.filter((x) => x !== this.cur), want);
        this.store();
        this.drawHead();
      }), { w: 126, h: 48, size: 18, align: 'center', color: COLOR.subtle }),
    );
  }

  /** 칸 고르기: 19가지 + 원래대로 */
  private drawPalette(): void {
    const W = this.scale.width;
    const c = this.palette;
    c.removeAll(true);
    const w = (W - 16) / PAL_COLS;
    [...PAINTS, null].forEach((k, i) => {
      const x = 8 + (i % PAL_COLS) * w;
      const y = Math.floor(i / PAL_COLS) * PAL_H;
      const on = k === this.brush;
      const cell = this.add.rectangle(x + 2, y + 2, w - 4, PAL_H - 4, on ? 0x8a5a1c : 0x1a1009, on ? 1 : 0.75).setOrigin(0).setStrokeStyle(on ? 3 : 1, on ? COLOR.goldN : COLOR.line).setInteractive();
      onPress(cell, () => {
        this.brush = k;
        this.drawPalette();
      });
      c.add(cell);
      const cx = x + w / 2;
      if (k === null) c.add(text(this, cx, y + 28, '↺', 34, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
      else {
        c.add(this.add.circle(cx, y + 29, 22, TILE_STYLE[k].color).setStrokeStyle(2, 0x2a1d10));
        const icon = assetId.tile(k);
        if (this.textures.exists(icon)) c.add(this.add.image(cx, y + 28, icon).setDisplaySize(38, 38));
        else if (TILE_STYLE[k].label) c.add(text(this, cx, y + 29, TILE_STYLE[k].label, 15, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
        if (k === 'dash3' || k === 'dash4') c.add(text(this, cx + 16, y + 40, TILE_STYLE[k].label, 17, '#ffffff', { fontStyle: '900', stroke: '#1d3b12', strokeThickness: 4 }).setOrigin(0.5));
      }
      c.add(fitText(text(this, cx, y + 64, k === null ? '원래대로' : (SHORT[k] ?? TILE_NAMES[k]), 17, on ? '#ffffff' : COLOR.ink, { fontStyle: on ? 'bold' : 'normal' }).setOrigin(0.5), w - 8));
    });
    const help = this.brush === null ? '누른 칸을 바탕 맵의 칸으로 되돌려요' : TILE_HELP[this.brush];
    c.add(fitText(text(this, W / 2, 3 * PAL_H + 15, help, 17, COLOR.gold).setOrigin(0.5), W - 24));
  }

  private paint(id: TileId): void {
    const t = tile(this.base, id);
    if (!canPaint(t)) return this.toast('출발·도착·관문은 길이 이어지는 자리라 바꿀 수 없어요');
    const now = this.edits[id] ?? t.kind;
    // 같은 칸을 다시 누르면 원래대로
    const kind = this.brush === null || this.brush === now ? t.kind : this.brush;
    this.change({ ...this.edits, [id]: kind });
  }

  private change(next: Record<TileId, TileKind>): void {
    const clean = cleanEdits(this.base, next);
    const was = JSON.stringify(this.edits);
    if (JSON.stringify(clean) === was) return;
    this.past.push(was);
    if (this.past.length > 60) this.past.shift();
    this.apply(clean);
  }

  private undo(): void {
    const was = this.past.pop();
    if (was === undefined) return this.toast('되돌릴 것이 없어요');
    this.apply(JSON.parse(was) as Record<TileId, TileKind>);
  }

  private apply(edits: Record<TileId, TileKind>): void {
    this.edits = edits;
    this.stage = { ...this.stage, overrides: edits };
    this.board.sync(this.stage);
    this.store();
    this.drawInfo();
  }

  /** 바꿀 때마다 저절로 저장 */
  private store(): void {
    const id = myMapId(this.base, this.edits, this.name);
    if (id === this.cur) return;
    this.list = this.list.map((x) => (x === this.cur ? id : x));
    storeMyMaps(this.list);
    this.follow(this.cur, id);
    this.cur = id;
  }

  private drawInfo(): void {
    const count = (k: TileKind) => this.base.tiles.filter((t) => (this.edits[t.id] ?? t.kind) === k).length;
    const n = Object.keys(this.edits).length;
    fitText(
      this.info.setScale(1).setText(n ? `바꾼 칸 ${n} · 보물상자 ${count('chest')} · 질주 ${count('dash3') + count('dash4')} · 감옥 ${count('jail')} · 저절로 저장돼요` : '아래에서 칸을 고르고, 판에서 놓을 자리를 누르세요'),
      this.scale.width - 40,
    );
  }

  private toast(msg: string): void {
    this.note?.destroy();
    const n = fitText(text(this, this.scale.width / 2, 100, msg, 20, COLOR.ink, { backgroundColor: '#1c120a', padding: { x: 14, y: 9 } }).setOrigin(0.5).setDepth(400), this.scale.width - 40);
    this.note = n;
    this.time.delayedCall(2600, () => n.destroy());
  }
}

