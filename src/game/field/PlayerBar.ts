import { GameObjects, Scene } from 'phaser';
import { currentPlayer, playerDistance, type GameState } from '../../rules';
import type { Rect } from '../layout';
import { bannerChip } from '../chrome';
import { PLAYER_COLORS, fitText, text } from '../theme';

const EFFECT_NAMES: Record<string, string> = { 'gale-boots': '질풍', truce: '휴전', collapse: '붕괴' };

/**
 * 세로 화면 맨 위 아래쪽 줄: 플레이어마다 기사단 깃발 칩 (이름, 남은 칸, 전투 승, 손패 수).
 * 지금 차례인 깃발은 금테에 조금 내려와 보임. 4명까지 한 줄, 5명 이상이면 두 줄 (테마 A안)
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
      const drop = active ? 2 : 0;
      this.root.add(bannerChip(sc, x, y + drop, w, h, color, active));
      if (!active && now !== null) this.root.add(sc.add.rectangle(x, y, w, h, 0x000000, 0.18).setOrigin(0));
      const me = humans.size > 0 && humans.size < s.players.length && humans.has(p.id) ? ' (나)' : '';
      const effects = p.effects.map((e) => `${EFFECT_NAMES[e.type]}${e.turns}`).join(' ');
      const style = { fontStyle: 'bold', stroke: '#1a0e06', strokeThickness: 4 };
      this.root.add(fitText(text(sc, x + w / 2, y + drop + 7, `${p.name}${me}${effects ? ` ${effects}` : ''}`, 18, '#ffffff', style).setOrigin(0.5, 0), w - 14, 15));
      this.root.add(fitText(text(sc, x + w / 2, y + drop + h - 9, `${playerDistance(s, p.id)}칸 · 승${p.battleWins} · 카드${p.hand.length}`, 16, '#fff3d6', { stroke: '#1a0e06', strokeThickness: 3 }).setOrigin(0.5, 1), w - 18, 14));
    });
  }
}
