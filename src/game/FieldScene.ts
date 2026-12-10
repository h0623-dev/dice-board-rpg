import { GameObjects, Scene } from 'phaser';
import {
  TILE_NAMES,
  UNIQUE_ABILITIES,
  applyAction,
  botAction,
  chessman,
  createGame,
  item,
  itemName,
  keeper as keeperDef,
  keeperAt,
  keeperLabel,
  kindAt,
  legalActions,
  rollerOf,
  sampleConfig,
  unitById,
  unitLabel,
  unitsAt,
  type Action,
  type GameEvent,
  type GameState,
  type ItemId,
  type Target,
  type TileId,
  type UnitState,
} from '../rules';
import { ASSET_URLS, IMAGE_TOTAL, assetId } from './assets';
import { BattleOverlay, type Fighter } from './field/BattleOverlay';
import { BoardView } from './field/BoardView';
import { SidePanel, type MenuButton, type MenuGroup } from './field/SidePanel';
import { ATTR_COLORS, COLOR, PLAYER_COLORS, STAT_NAMES, button, personalName, text } from './theme';

export interface FieldData {
  /** 사람이 조작하는 플레이어 번호. 비우면 봇끼리 */
  humans: number[];
  players?: number;
  seed?: number;
}

const BOARD = { x: 12, y: 52, w: 888, h: 522 };
const LOG = { x: 12, y: 582, w: 888, h: 130 };
const PANEL = { x: 908, y: 8, w: 364, h: 704 };
const LOG_LINES = 7;

const EVENT_COLOR: Partial<Record<GameEvent['type'], string>> = {
  turn: '#e9c46a',
  'battle-start': '#ff9f80',
  'battle-roll': '#ffc4b0',
  'battle-result': '#ff9f80',
  card: '#d0a8ff',
  item: '#a8e6cf',
  ability: '#8fd3ff',
  over: '#e9c46a',
};

/**
 * M2 필드 화면: 규칙 엔진 상태를 그리고, 사람은 버튼·칸 클릭으로, 봇은 자동으로 진행.
 * 그림은 manifest에 파일이 있으면 쓰고, 없으면 코드로 그린 단색 도형.
 */
export class FieldScene extends Scene {
  private state!: GameState;
  private humans = new Set<number>();
  private data0!: FieldData;
  private board!: BoardView;
  private panel!: SidePanel;
  private overlay!: BattleOverlay;
  private logTexts: GameObjects.Text[] = [];
  private logLines: { text: string; color: string }[] = [];
  private status!: GameObjects.Text;
  private tip!: GameObjects.Text;
  private speed = 1;
  private busy = false;
  private submenu: { title: string; groups: MenuGroup[] } | null = null;
  private tileChoice: ((id: TileId) => void) | null = null;
  private lastViewer = 0;
  private gameOver: GameObjects.Container | null = null;

  constructor() {
    super('field');
  }

  init(data: FieldData): void {
    this.data0 = { humans: data.humans ?? [0], players: data.players ?? 4, seed: data.seed ?? Date.now() % 1_000_000_000 };
    this.humans = new Set(this.data0.humans);
    this.busy = false;
    this.submenu = null;
    this.gameOver = null;
    this.logLines = [];
    this.logTexts = [];
  }

  create(): void {
    const { state, events } = createGame(sampleConfig(this.data0.seed!, this.data0.players));
    this.state = state;
    this.lastViewer = this.data0.humans[0] ?? 0;

    this.drawTopBar();
    this.board = new BoardView(this, state.map, BOARD);
    this.board.onTileClick = (id) => this.tileChoice?.(id);
    this.board.onTileHover = (id, x, y) => this.showTileTip(id, x, y);
    this.drawLog();
    this.panel = new SidePanel(this, PANEL);
    this.overlay = new BattleOverlay(this, BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h / 2);
    this.tip = text(this, 0, 0, '', 12, COLOR.ink, { backgroundColor: '#0e141d', padding: { x: 6, y: 4 } }).setDepth(900).setVisible(false);

    for (const e of events) this.log(e);
    this.board.sync(state);
    this.refresh();
  }

  // ─── 화면 틀 ──────────────────────────────────────

  private drawTopBar(): void {
    text(this, BOARD.x, 14, this.state.map.name, 20, COLOR.ink, { fontStyle: 'bold' });
    const loaded = `그림 ${ASSET_URLS.size}/${IMAGE_TOTAL} 적용${ASSET_URLS.size < IMAGE_TOTAL ? ' · 나머지는 임시 도형' : ''}`;
    text(this, BOARD.x + 104, 20, loaded, 12, COLOR.muted);
    this.status = text(this, BOARD.x + 330, 19, '', 13, COLOR.gold);
    const speedBtn = button(this, BOARD.x + BOARD.w - 196, 12, '속도 ×1', () => {
      this.speed = this.speed === 1 ? 3 : 1;
      ((speedBtn.getAt(1) as GameObjects.Text).setText(`속도 ×${this.speed}`));
    }, { w: 90, h: 28, color: COLOR.subtle, align: 'center' });
    button(this, BOARD.x + BOARD.w - 98, 12, '처음으로', () => this.scene.start('title'), { w: 98, h: 28, color: COLOR.subtle, align: 'center' });
  }

  private drawLog(): void {
    this.add.rectangle(LOG.x, LOG.y, LOG.w, LOG.h, COLOR.panelDark).setOrigin(0).setStrokeStyle(1, COLOR.line);
    for (let i = 0; i < LOG_LINES; i++) this.logTexts.push(text(this, LOG.x + 10, LOG.y + 7 + i * 17.5, '', 13));
  }

  private log(e: GameEvent): void {
    this.logLines.push({ text: e.text, color: EVENT_COLOR[e.type] ?? COLOR.ink });
    const tail = this.logLines.slice(-LOG_LINES);
    this.logTexts.forEach((t, i) => {
      const line = tail[i];
      t.setText(line ? line.text : '').setColor(line ? line.color : COLOR.ink);
      if (t.width > LOG.w - 20) t.setCrop(0, 0, LOG.w - 20, t.height);
      else t.setCrop();
    });
  }

  private showTileTip(id: TileId | null, x: number, y: number): void {
    if (!id) {
      this.tip.setVisible(false);
      return;
    }
    const s = this.state;
    const lines = [`${id} · ${TILE_NAMES[kindAt(s, id)]}`];
    const k = keeperAt(s, id);
    if (k) lines.push(keeperLabel(k));
    if (s.bombs.includes(id)) lines.push('함정 폭탄');
    for (const u of unitsAt(s, id)) lines.push(`${unitLabel(s, u)}${u.jail ? ` (감옥 ${u.jail})` : ''}`);
    this.tip.setText(lines.join('\n')).setVisible(true);
    this.tip.setPosition(Math.min(x + 18, BOARD.x + BOARD.w - this.tip.width), Math.max(BOARD.y, y - this.tip.height - 18));
  }

  // ─── 진행 ─────────────────────────────────────────

  private pendingPlayer(): number | null {
    const p = this.state.pending;
    return p.kind === 'over' ? null : p.player;
  }

  private refresh(): void {
    const s = this.state;
    const who = this.pendingPlayer();
    const human = who !== null && this.humans.has(who);
    if (who !== null && (human || this.humans.size === 0)) this.lastViewer = who;
    const view = human && !this.busy ? this.humanMenu() : this.waitingMenu(who);
    this.panel.render({ state: s, viewer: this.lastViewer, humans: this.humans, hint: view.hint, groups: view.groups, playable: view.playable });
    this.board.highlight(view.highlight);
    this.tileChoice = view.tileChoice;
    if (this.overlay.open && human && s.pending.kind === 'battle-card') this.overlay.say('카드를 고르세요 (오른쪽 패널)');

    if (s.pending.kind === 'over') this.showGameOver();
    else if (!human && !this.busy) this.time.delayedCall(450 / this.speed, () => this.step(botAction(this.state)));
  }

  private act(a: Action): void {
    if (this.busy) return;
    this.submenu = null;
    void this.step(a);
  }

  private async step(a: Action): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    this.tileChoice = null;
    this.board.highlight([]);
    const before = this.state;
    let result: { state: GameState; events: GameEvent[] };
    try {
      result = applyAction(before, a);
    } catch (err) {
      this.log({ type: 'setup', text: `⚠ ${(err as Error).message}` });
      this.busy = false;
      this.refresh();
      return;
    }
    this.state = result.state;
    this.panel.render({ state: before, viewer: this.lastViewer, humans: this.humans, hint: '진행 중…', groups: [], playable: new Map() });
    await this.present(before, result.state, result.events);
    this.busy = false;
    this.refresh();
  }

  /** 이벤트를 차례로 보여 줌: 말 이동, 이동 주사위, 전투 창 */
  private async present(before: GameState, after: GameState, events: GameEvent[]): Promise<void> {
    const wait = (ms: number) => new Promise<void>((r) => this.time.delayedCall(ms / this.speed, r));
    for (const e of events) {
      if (e.unit && e.tile && e.type !== 'battle-start') await this.board.moveUnit(e.unit, e.tile, before, after, this.speed);
      this.log(e);
      switch (e.type) {
        case 'turn':
          this.status.setText('');
          await wait(220);
          break;
        case 'move-roll':
          this.status.setText(e.text);
          await wait(420);
          break;
        case 'battle-start':
          if (e.target && e.unit) {
            this.overlay.show(this.fighterForUnit(before, after, e.unit, 'attacker'), this.fighterForTarget(before, after, e.target), e.text);
            await wait(500);
          }
          break;
        case 'battle-roll':
          if (!this.overlay.open) break;
          if (e.roll) {
            await this.overlay.roll(e.roll, this.speed);
            await wait(700);
          } else {
            this.overlay.say(e.text);
            await wait(600);
          }
          break;
        case 'card':
          if (!this.overlay.open) break;
          this.overlay.say(e.text);
          if (e.roll) this.overlay.update(e.roll);
          await wait(900);
          break;
        case 'battle-result':
          if (!this.overlay.open) break;
          this.overlay.finish(e.text);
          await wait(1200);
          this.overlay.close();
          break;
        default:
          await wait(90);
      }
    }
    for (const u of after.units) await this.board.moveUnit(u.id, u.tile, before, after, this.speed);
    this.board.sync(after);
  }

  private fighterForUnit(before: GameState, after: GameState, unitId: string, side: 'attacker' | 'defender'): Fighter {
    const s = after.units.some((u) => u.id === unitId) ? after : before;
    const u = unitById(s, unitId);
    const m = rollerOf(u, side);
    const def = chessman(m.chessman);
    return {
      name: `${s.players[u.owner].name} ${personalName(def.name)}${u.members.length > 1 ? ' 팀' : ''}`,
      color: PLAYER_COLORS[u.owner % PLAYER_COLORS.length],
      portrait: assetId.card(m.chessman),
      short: personalName(def.name),
      attrColor: ATTR_COLORS[def.attribute],
    };
  }

  private fighterForTarget(before: GameState, after: GameState, t: Target): Fighter {
    if (t.kind === 'unit') return this.fighterForUnit(before, after, t.id, 'defender');
    const k = before.keepers.find((x) => x.id === t.id) ?? after.keepers.find((x) => x.id === t.id)!;
    const def = keeperDef(k.keeper);
    return { name: `수문장 ${def.name}`, color: 0x8d0801, portrait: assetId.keeper(k.keeper), short: def.name, attrColor: ATTR_COLORS[def.attribute] };
  }

  // ─── 사람 차례의 버튼 ──────────────────────────────

  private waitingMenu(who: number | null): MenuView {
    const name = who === null ? '' : this.state.players[who].name;
    return { hint: who === null ? '게임이 끝났습니다' : this.busy ? '진행 중…' : `${name} 생각 중…`, groups: [], playable: new Map(), highlight: [], tileChoice: null };
  }

  private humanMenu(): MenuView {
    const s = this.state;
    const p = s.pending;
    const view: MenuView = { hint: '', groups: [], playable: new Map(), highlight: [], tileChoice: null };
    const cancel: MenuButton = { label: '취소', color: COLOR.subtle, onClick: () => ((this.submenu = null), this.refresh()) };
    if (this.submenu) {
      view.hint = this.submenu.title;
      view.groups = [...this.submenu.groups, { buttons: [cancel] }];
      view.highlight = this.submenu.groups.flatMap((g) => g.buttons.map((b) => b.label)).filter((l): l is TileId => Boolean(s.map.tiles.find((t) => t.id === l)));
      return view;
    }
    const acts = legalActions(s);
    switch (p.kind) {
      case 'turn': {
        view.hint = `${s.players[p.player].name}의 차례 — 주사위를 굴리세요. 그 전에 카드(노란 테두리)나 어빌리티를 쓸 수 있습니다.`;
        const main: MenuButton[] = [];
        for (const a of acts) {
          if (a.type !== 'roll') continue;
          const u = unitById(s, a.unit);
          main.push({ label: `주사위 굴리기 · ${this.shortUnit(u)}${u.jail ? ' (감옥 탈출 시도)' : ''}`, onClick: () => this.act(a) });
        }
        const extra: MenuButton[] = [];
        for (const [, list] of groupBy(acts.filter((a) => a.type === 'ability'), (a) => `${a.unit}|${a.chessman}`)) {
          const a = list[0] as Extract<Action, { type: 'ability' }>;
          const label = `어빌리티 · ${personalName(chessman(a.chessman).name)} ${this.abilityName(a.chessman)}`;
          extra.push({ label, color: 0x6a4c93, onClick: () => (list.length === 1 ? this.act(a) : this.openSubmenu(label, list)) });
        }
        for (const [, list] of groupBy(acts.filter((a) => a.type === 'merge'), (a) => `${a.unit}|${a.into}`)) {
          const a = list[0] as Extract<Action, { type: 'merge' }>;
          extra.push({ label: `합류 · ${this.shortUnit(unitById(s, a.unit))} → ${this.shortUnit(unitById(s, a.into))}`, color: 0x2a6f6a, onClick: () => this.act(a) });
        }
        for (const [id, list] of groupBy(acts.filter((a) => a.type === 'item'), (a) => a.item)) {
          view.playable.set(id as ItemId, () => (list.length === 1 ? this.act(list[0]) : this.openSubmenu(`「${itemName(id as ItemId)}」 — ${item(id as ItemId).summary}`, list)));
        }
        view.groups = [{ buttons: main }, ...(extra.length ? [{ buttons: extra }] : [])];
        break;
      }
      case 'branch':
        view.hint = '갈림길 — 갈 길을 고르세요 (노란 칸을 눌러도 됩니다)';
        view.highlight = p.options;
        view.tileChoice = (id) => p.options.includes(id) && this.act({ type: 'branch', tile: id });
        view.groups = [{ buttons: p.options.map((tile) => ({ label: `${tile} ${TILE_NAMES[kindAt(s, tile)]} 쪽으로`, onClick: () => this.act({ type: 'branch', tile }) })) }];
        break;
      case 'attack':
        view.hint = '같은 칸에 상대가 있습니다. 싸울까요?';
        view.highlight = [unitById(s, p.unit).tile];
        view.groups = [
          {
            buttons: [
              ...p.targets.map((target) => ({ label: `공격 · ${this.targetName(target)}`, color: 0xb23a48, onClick: () => this.act({ type: 'attack', target }) })),
              { label: '전투하지 않음', color: COLOR.subtle, onClick: () => this.act({ type: 'attack', target: null }) },
            ],
          },
        ];
        break;
      case 'battle-card':
        view.hint = p.phase === 'pre' ? '전투 전 — 거울 창을 쓸까요?' : '굴림 결과를 보고 카드를 쓸까요?';
        for (const id of p.options) view.playable.set(id, () => this.act({ type: 'card', item: id }));
        view.groups = [
          {
            buttons: [
              ...p.options.map((id) => ({ label: `「${itemName(id)}」 쓰기 — ${item(id).summary}`, color: 0x7a2e55, onClick: () => this.act({ type: 'card', item: id }) })),
              { label: '카드 안 씀', color: COLOR.subtle, onClick: () => this.act({ type: 'card', item: null }) },
            ],
          },
        ];
        break;
    }
    return view;
  }

  /** 칸 수·대상·위치를 골라야 하는 카드·어빌리티 */
  private openSubmenu(title: string, list: Action[]): void {
    const s = this.state;
    const groups: MenuGroup[] = [];
    for (const [unit, acts] of groupBy(list, (a) => ('unit' in a && a.unit) || '')) {
      groups.push({
        title: unit && list.some((a) => 'steps' in a || 'tile' in a) ? this.shortUnit(unitById(s, unit)) : undefined,
        compact: true,
        buttons: acts.map((a) => ({ label: this.variantLabel(a), onClick: () => this.act(a) })),
      });
    }
    this.submenu = { title, groups };
    this.refresh();
    // 위치를 고르는 카드는 판의 칸을 눌러도 됨
    const byTile = new Map(list.filter((a) => 'tile' in a && a.tile).map((a) => [(a as { tile: TileId }).tile, a]));
    if (byTile.size) this.tileChoice = (id) => byTile.has(id) && this.act(byTile.get(id)!);
  }

  private variantLabel(a: Action): string {
    if ('steps' in a && a.steps !== undefined) return a.steps < 0 ? `뒤로 ${-a.steps}` : `${a.steps}칸`;
    if ('tile' in a && a.tile) return a.tile;
    if ('unit' in a && a.unit) return this.shortUnit(unitById(this.state, a.unit));
    return '사용';
  }

  private shortUnit(u: UnitState): string {
    const lead = u.members.find((m) => m.slot === 'attack') ?? u.members[0];
    return `${personalName(chessman(lead.chessman).name)}${u.members.length > 1 ? ' 팀' : ''}`;
  }

  private abilityName(id: string): string {
    const ab = chessman(id).ability;
    if (ab.kind === 'general') return `(${STAT_NAMES[ab.stat]} ${ab.grade})`;
    if (ab.kind === 'unique') return `「${UNIQUE_ABILITIES[ab.id].name}」`;
    return `「${itemName(ab.item)}」`;
  }

  private targetName(t: Target): string {
    const s = this.state;
    if (t.kind === 'unit') return unitLabel(s, unitById(s, t.id));
    return keeperLabel(s.keepers.find((k) => k.id === t.id)!);
  }

  // ─── 끝 ───────────────────────────────────────────

  private showGameOver(): void {
    if (this.gameOver) return;
    const s = this.state;
    const cx = BOARD.x + BOARD.w / 2;
    const cy = BOARD.y + BOARD.h / 2;
    const parts: GameObjects.GameObject[] = [this.add.rectangle(0, 0, 460, 320, 0x10161f, 0.96).setStrokeStyle(3, COLOR.goldN).setInteractive()];
    parts.push(text(this, 0, -130, '게임 끝', 28, COLOR.gold, { fontStyle: 'bold' }).setOrigin(0.5));
    (s.ranking ?? []).forEach((pid, i) => {
      const p = s.players[pid];
      parts.push(this.add.rectangle(-170, -82 + i * 34, 14, 14, PLAYER_COLORS[pid % PLAYER_COLORS.length]).setOrigin(0, 0.5));
      parts.push(text(this, -148, -82 + i * 34, `${i + 1}위  ${p.name}  · 전투 승 ${p.battleWins}`, 18).setOrigin(0, 0.5));
    });
    this.gameOver = this.add.container(cx, cy, parts).setDepth(600);
    this.gameOver.add(button(this, -150, 100, '다시 하기', () => this.scene.restart({ ...this.data0, seed: undefined }), { w: 140, h: 34, align: 'center' }));
    this.gameOver.add(button(this, 10, 100, '처음으로', () => this.scene.start('title'), { w: 140, h: 34, color: COLOR.subtle, align: 'center' }));
  }
}

interface MenuView {
  hint: string;
  groups: MenuGroup[];
  playable: Map<ItemId, () => void>;
  highlight: TileId[];
  tileChoice: ((id: TileId) => void) | null;
}

function groupBy<T>(list: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of list) m.set(key(x), [...(m.get(key(x)) ?? []), x]);
  return m;
}
