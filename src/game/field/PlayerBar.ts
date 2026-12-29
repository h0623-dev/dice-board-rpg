import { GameObjects, Scene } from 'phaser';
import { currentPlayer, distanceToGoal, playerDistance, type GameState } from '../../rules';
import type { Rect } from '../layout';
import { bannerChip } from '../chrome';
import { drawSeatShape } from '../seatMark';
import { playerColor, playerSeat, fitText, text } from '../theme';

/** 플레이어에게 걸린 효과 (아이템 카드 이름에서 따옴: 전령의 군화, 정전 나팔, 보급로 차단) */
const EFFECT_NAMES: Record<string, string> = { 'gale-boots': '군화', truce: '정전', collapse: '차단' };

/**
 * 세로 화면 맨 위 아래쪽 줄: 플레이어마다 기사단 깃발 칩 (이름, 남은 칸, 전투 승, 손패 수).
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
      // 자리 무늬는 이름 바로 왼쪽에 (둘을 함께 가운데로)
      const name = fitText(text(sc, x + w / 2 + 11, y + drop + 7, `${p.name}${me}`, 18, '#ffffff', style).setOrigin(0.5, 0), w - 36, 15);
      const mark = sc.add.graphics();
      drawSeatShape(mark, playerSeat(p.id), name.x - name.width / 2 - 12, y + drop + 19, 8, 0xffffff);
      this.root.add([mark, name]);
      // 걸린 효과는 이름에 붙이지 않고 깃발 위쪽 모서리에 작은 표로 (이름이 뭉개지지 않게)
      p.effects.forEach((e, k) => {
        const label = text(sc, 0, 0, `${EFFECT_NAMES[e.type] ?? e.type} ${e.turns}`, 14, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5);
        const bw = label.width + 12;
        const bx = x + w - 4 - bw / 2 - k * (bw + 4);
        const by = y + drop - 2;
        this.root.add(sc.add.rectangle(bx, by, bw, 22, 0x1a0e06, 0.9).setStrokeStyle(1, 0xf0c060));
        this.root.add(label.setPosition(bx, by));
      });
      // 진행 막대: 출발에서 도착까지 온 만큼 (가장 앞선 유닛 기준)
      const done = Math.max(0, Math.min(1, 1 - playerDistance(s, p.id) / total));
      this.root.add(sc.add.rectangle(x + 10, y + drop + h - 5, w - 20, 4, 0x000000, 0.45).setOrigin(0));
      this.root.add(sc.add.rectangle(x + 10, y + drop + h - 5, (w - 20) * done, 4, 0xffe08a).setOrigin(0));
      if (this.onPick) {
        const pick = this.onPick;
        this.root.add(sc.add.rectangle(x, y, w, h + drop, 0xffffff, 0.001).setOrigin(0).setInteractive({ useHandCursor: true }).on('pointerdown', () => pick(p.id)));
      }
      this.root.add(fitText(text(sc, x + w / 2, y + drop + h - 11, `${playerDistance(s, p.id)}칸 · 승${p.battleWins} · 카드${p.hand.length}`, 16, '#fff3d6', { stroke: '#1a0e06', strokeThickness: 3 }).setOrigin(0.5, 1), w - 18, 14));
    });
  }
}
