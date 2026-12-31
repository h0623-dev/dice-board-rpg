import { GameObjects, Scene } from 'phaser';
import { currentPlayer, distanceToGoal, playerDistance, type GameState } from '../../rules';
import type { Rect } from '../layout';
import { bannerChip } from '../chrome';
import { drawSeatShape } from '../seatMark';
import { playerColor, playerSeat, fitText, text } from '../theme';

/** 플레이어에게 걸린 효과 (아이템 카드 이름에서 따옴: 전령의 군화, 정전 나팔, 보급로 차단) */
const EFFECT_NAMES: Record<string, string> = { 'gale-boots': '군화', truce: '정전', collapse: '차단' };

/**
 * 세로 화면 맨 위 아래쪽 줄: 플레이어마다 기사단 깃발 칩 (이름, 남은 칸, 전투 승, 손패 수). 혼자 가장 앞선 사람은 남은 칸이 노란색.
 * 지금 차례인 깃발은 금테에 조금 내려와 보임. 4명까지 한 줄, 5명 이상이면 두 줄 (테마 A안)
 */
export class PlayerBar {
  private root: GameObjects.Container;
  /** 칩을 누르면 (플레이어 정보 창) [제안] */
  onPick: ((pid: number) => void) | null = null;

  constructor(
    private scene: Scene,
    private rect: Rect,
    private cols: number,
  ) {
    this.root = scene.add.container(rect.x, rect.y);
  }

  /** 플레이어 칩의 화면 위치 (말풍선 자리) */
  chipRect(count: number, index: number): Rect {
    const gap = 6;
    const w = (this.rect.w - gap * (this.cols - 1)) / this.cols;
    const h = this.rect.h / Math.ceil(count / this.cols) - 6;
    return { x: this.rect.x + (index % this.cols) * (w + gap), y: this.rect.y + Math.floor(index / this.cols) * (h + 6) + 3, w, h };
  }

  render(s: GameState, humans: ReadonlySet<number>, cuts: ReadonlyMap<number, number> = new Map()): void {
    this.root.removeAll(true);
    const now = s.pending.kind === 'over' ? null : currentPlayer(s);
    const gap = 6;
    const w = (this.rect.w - gap * (this.cols - 1)) / this.cols;
    const h = this.rect.h / Math.ceil(s.players.length / this.cols) - 6;
    const total = Math.max(1, distanceToGoal(s.map, s.map.start));
    // 혼자 가장 앞선 사람 (같으면 없음)
    const best = Math.min(...s.players.map((p) => playerDistance(s, p.id)));
    const front = s.players.filter((p) => playerDistance(s, p.id) === best);
    const lead = front.length === 1 ? front[0].id : -1;
    s.players.forEach((p, i) => {
      const [x, y] = [(i % this.cols) * (w + gap), Math.floor(i / this.cols) * (h + 6) + 3];
      const active = p.id === now;
      const color = playerColor(p.id);
      const sc = this.scene;
      const drop = active ? 2 : 0;
      this.root.add(bannerChip(sc, x, y + drop, w, h, color, active, cuts.get(p.id) ?? 0));
      if (!active && now !== null) this.root.add(sc.add.rectangle(x, y, w, h, 0x000000, 0.18).setOrigin(0));
      const me = humans.size > 0 && humans.size < s.players.length && humans.has(p.id) ? ' (나)' : '';
      const style = { fontStyle: 'bold', stroke: '#1a0e06', strokeThickness: 4 };
      // 윗줄: 자리 무늬와 이름 (둘을 함께 가운데로)
      const mid = y + drop + (h - 6) / 2;
      // 걸린 효과가 있으면 이름은 왼쪽으로 비켜 섬
      const room = p.effects.length ? w - 36 - p.effects.length * 58 : w - 36;
      const name = fitText(text(sc, x + (p.effects.length ? 30 + room / 2 : w / 2 + 11), mid - 13, p.effects.length ? p.name : `${p.name}${me}`, 20, '#ffffff', style).setOrigin(0.5), room, 15);
      const mark = sc.add.graphics();
      drawSeatShape(mark, playerSeat(p.id), name.x - name.width / 2 - 13, name.y, 8, 0xffffff);
      this.root.add([mark, name]);
      this.stats(x, mid + 14, w, playerDistance(s, p.id), p.battleWins, p.hand.length, p.id === lead);
      // 걸린 효과는 이름에 붙이지 않고 깃발 위쪽 모서리에 작은 표로 (이름이 뭉개지지 않게)
      // (깃발 위로 삐져나오면 전투 무대 위에서도 꼬리만 보이므로 깃발 안에)
      let tail = x + w - 4;
      for (const e of p.effects) {
        const label = text(sc, 0, 0, `${EFFECT_NAMES[e.type] ?? e.type} ${e.turns}`, 15, '#ffe9b0', { fontStyle: 'bold' }).setOrigin(0.5);
        const bw = label.width + 12;
        this.root.add(sc.add.rectangle(tail - bw / 2, y + drop + 11, bw, 20, 0x1a0e06, 0.92).setStrokeStyle(1, 0xf0c060));
        this.root.add(label.setPosition(tail - bw / 2, y + drop + 11));
        tail -= bw + 4;
      }
      // 진행 막대: 출발에서 도착까지 온 만큼 (가장 앞선 유닛 기준)
      const done = Math.max(0, Math.min(1, 1 - playerDistance(s, p.id) / total));
      this.root.add(sc.add.rectangle(x + 10, y + drop + h - 5, w - 20, 4, 0x000000, 0.45).setOrigin(0));
      this.root.add(sc.add.rectangle(x + 10, y + drop + h - 5, (w - 20) * done, 4, 0xffe08a).setOrigin(0));
      if (this.onPick) {
        const pick = this.onPick;
        this.root.add(sc.add.rectangle(x, y, w, h + drop, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true }).on('pointerdown', () => pick(p.id)));
      }
    });
  }
  /** 아랫줄: 남은 칸을 가장 크게, 옆에 이긴 전투(칼)와 손패(카드) 수. 휴대폰에서 반으로 줄어 보이므로 글 대신 그림으로 */
  private stats(x: number, cy: number, w: number, left: number, wins: number, cards: number, lead: boolean): void {
    const sc = this.scene;
    const num = (v: string, size: number, color: string) => text(sc, 0, cy, v, size, color, { fontStyle: '900', stroke: '#1a0e06', strokeThickness: 4 }).setOrigin(0, 0.5);
    const far = num(`${left}`, 26, lead ? '#ffe45c' : '#ffffff');
    const unit = num('칸', 17, '#fff3d6');
    const win = num(`${wins}`, 19, '#fff3d6');
    const hand = num(`${cards}`, 19, '#fff3d6');
    const ICON = 17;
    const wide = far.width + unit.width + 10 + ICON + 2 + win.width + 8 + ICON + hand.width - 6;
    let at = x + (w - wide) / 2;
    const put = (o: GameObjects.Text, gap: number) => {
      o.setX(at);
      at += o.width + gap;
      this.root.add(o);
    };
    const g = sc.add.graphics();
    this.root.add(g);
    put(far, -3);
    put(unit.setY(cy + 3), 8);
    // 엇갈린 칼 두 자루
    const s = at + ICON / 2;
    for (const [lw, c] of [[6.5, 0x1a0e06], [2.8, 0xffffff]] as const) {
      g.lineStyle(lw, c, 1);
      for (const d of [1, -1]) g.lineBetween(s - 7 * d, cy + 8, s + 7 * d, cy - 8).lineBetween(s - 7.5 * d, cy + 2, s - 1.5 * d, cy + 8);
    }
    at += ICON + 1;
    put(win, 5);
    // 카드
    g.fillStyle(0x1a0e06, 1).fillRoundedRect(at, cy - 10, 16, 21, 4).fillStyle(0xfff3d6, 1).fillRoundedRect(at + 2.5, cy - 7.5, 11, 16, 2).fillStyle(0xb8792a, 1).fillRect(at + 5, cy - 4, 6, 9);
    at += ICON;
    put(hand, 0);
  }
}
