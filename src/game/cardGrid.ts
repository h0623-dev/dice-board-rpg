import { GameObjects, Input, Scene } from 'phaser';
import { onPress } from './theme';

/** 카드 세 장씩 한 줄 */
export const GRID = { cols: 3, cardW: 222, gap: 12 } as const;

/** 지금 보이는 줄 (위아래 한 줄씩 더) */
export function visibleRows(scroll: number, view: number, lead: number, rowH: number, rows: number): [number, number] {
  return [Math.max(0, Math.floor((scroll - lead) / rowH) - 1), Math.min(rows - 1, Math.floor((scroll + view - lead) / rowH) + 1)];
}

/**
 * 밀어 보는 카드 목록 [제안 2026-12-31]: 도감과 불씨 보관소가 함께 씀. 손을 떼면 미끄러지고, 보이는 줄만 만들어 가볍게.
 * 머리 줄(top 위)은 부르는 쪽이 위에 덮어 그림
 */
export class CardGrid {
  readonly box: GameObjects.Container;
  /** 밀어서 넘기는 중인가 (누름과 가림) */
  moved = false;
  private scroll = 0;
  private max = 0;
  private count = 0;
  private lead = 0;
  private rowH = 1;
  private rows: (GameObjects.Container | undefined)[] = [];
  private make: (i: number, x: number, y: number) => GameObjects.GameObject[] = () => [];
  private drag: { y: number; from: number } | null = null;
  private glide = 0;

  constructor(
    private readonly scene: Scene,
    private top: number,
    private readonly covered: () => boolean,
  ) {
    this.box = scene.add.container(0, top);
    const down = (p: Input.Pointer) => {
      this.glide = 0;
      this.moved = false;
      if (!covered() && p.y > top) this.drag = { y: p.y, from: this.scroll };
    };
    const move = (p: Input.Pointer) => {
      const d = this.drag;
      if (!d || !p.isDown || (!this.moved && Math.abs(p.y - d.y) < 10)) return;
      this.moved = true;
      const was = this.scroll;
      this.set(d.from - (p.y - d.y));
      this.glide = this.glide * 0.6 + (this.scroll - was) * 0.4;
    };
    const up = () => (this.drag = null);
    const wheel = (_p: unknown, _o: unknown, _dx: number, dy: number) => void (!covered() && this.set(this.scroll + dy));
    const flow = () => {
      if (this.drag || Math.abs(this.glide) < 0.5) return;
      this.set(this.scroll + this.glide);
      this.glide *= 0.94;
    };
    scene.input.on('pointerdown', down).on('pointermove', move).on('pointerup', up).on('wheel', wheel);
    scene.events.on('update', flow);
    this.box.once('destroy', () => {
      scene.input.off('pointerdown', down).off('pointermove', move).off('pointerup', up).off('wheel', wheel);
      scene.events.off('update', flow);
    });
  }

  /** 목록을 새로 채움. lead = 카드 위에 먼저 놓는 것의 높이 (box에 직접 그림). keep이면 보던 자리 그대로 */
  fill(count: number, cardH: number, make: CardGrid['make'], o: { lead?: number; drawLead?: (box: GameObjects.Container) => void; keep?: boolean } = {}): void {
    this.box.removeAll(true);
    this.rows = [];
    this.count = count;
    this.make = make;
    this.lead = o.lead ?? 0;
    this.rowH = cardH + GRID.gap;
    o.drawLead?.(this.box);
    const rows = Math.ceil(count / GRID.cols);
    this.max = Math.max(0, this.lead + rows * this.rowH + 30 - (this.scene.scale.height - this.top));
    this.set(o.keep ? this.scroll : 0);
  }

  /** 머리 줄 높이가 바뀌었을 때 (다시 채우기 전에 부름) */
  setTop(top: number): void {
    this.top = top;
  }

  private set(v: number): void {
    this.scroll = Math.max(0, Math.min(this.max, v));
    this.box.setY(this.top - this.scroll);
    const total = Math.ceil(this.count / GRID.cols);
    const [a, b] = visibleRows(this.scroll, this.scene.scale.height - this.top, this.lead, this.rowH, total);
    for (let r = 0; r < total; r++) {
      const on = r >= a && r <= b;
      if (on && !this.rows[r]) {
        const left = (this.scene.scale.width - (GRID.cols * GRID.cardW + (GRID.cols - 1) * GRID.gap)) / 2;
        const parts: GameObjects.GameObject[] = [];
        for (let i = r * GRID.cols; i < Math.min(this.count, (r + 1) * GRID.cols); i++) parts.push(...this.make(i, left + (i % GRID.cols) * (GRID.cardW + GRID.gap), this.lead + r * this.rowH));
        this.box.add((this.rows[r] = this.scene.add.container(0, 0, parts)));
      }
      this.rows[r]?.setVisible(on);
    }
  }

  /** 카드 위의 누르는 자리. 미는 중이면 듣지 않음 */
  hit(x: number, y: number, w: number, h: number, fn: () => void): GameObjects.Rectangle {
    const r = this.scene.add.rectangle(x, y, w, h, 0x000000, 0).setOrigin(0).setInteractive({ useHandCursor: true });
    onPress(r, () => !this.moved && !this.covered() && fn());
    return r;
  }
}
