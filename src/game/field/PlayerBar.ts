import { GameObjects, Scene } from 'phaser';
import { currentPlayer, playerDistance, type GameState } from '../../rules';
import type { Rect } from '../layout';
import { COLOR, PLAYER_COLORS, fitText, text } from '../theme';

const EFFECT_NAMES: Record<string, string> = { 'gale-boots': '질풍', truce: '휴전', collapse: '붕괴' };

/**
 * 세로 화면 맨 위 아래쪽 줄: 플레이어마다 작은 칩 (이름, 남은 칸, 전투 승, 손패 수).
 * 지금 차례인 플레이어는 금색 테두리. 4명까지 한 줄, 5명 이상이면 두 줄
 */
export class PlayerBar {
  private root: GameObjects.Container;

  constructor(
    private scene: Scene,
    private rect: Rect,
    private cols: number,
  ) {
    this.root = scene.add.container(rect.x, rect.y);
  }

  render(s: GameState, humans: ReadonlySet<number>): void {
    this.root.removeAll(true);
    const now = s.pending.kind === 'over' ? null : currentPlayer(s);
    const gap = 6;
    const w = (this.rect.w - gap * (this.cols - 1)) / this.cols;
    const h = this.rect.h / Math.ceil(s.players.length / this.cols) - 6;
    s.players.forEach((p, i) => {
      const [x, y] = [(i % this.cols) * (w + gap), Math.floor(i / this.cols) * (h + 6) + 3];
      const active = p.id === now;
      const color = PLAYER_COLORS[p.id % PLAYER_COLORS.length];
      const sc = this.scene;
      this.root.add(sc.add.rectangle(x, y, w, h, active ? 0x2a3b52 : COLOR.panelDark).setOrigin(0).setStrokeStyle(active ? 3 : 1, active ? COLOR.goldN : COLOR.line));
      this.root.add(sc.add.rectangle(x, y, 7, h, color).setOrigin(0));
      const me = humans.size > 0 && humans.size < s.players.length && humans.has(p.id) ? ' (나)' : '';
      const effects = p.effects.map((e) => `${EFFECT_NAMES[e.type]}${e.turns}`).join(' ');
      this.root.add(fitText(text(sc, x + 14, y + 4, `${p.name}${me}${effects ? ` ${effects}` : ''}`, 20, COLOR.ink, { fontStyle: 'bold' }), w - 20, 16));
      this.root.add(fitText(text(sc, x + 14, y + h - 4, `${playerDistance(s, p.id)}칸 · 승${p.battleWins} · 카드${p.hand.length}`, 17, COLOR.muted).setOrigin(0, 1), w - 20, 14));
    });
  }
}
