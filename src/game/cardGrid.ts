import { GameObjects, Scene } from 'phaser';
import { Scroller } from './scroller';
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
  private readonly scroller: Scroller;
  private count = 0;
  private lead = 0;
  private rowH = 1;
  private rows: (GameObjects.Container | undefined)[] = [];
  /** 보여야 하는데 아직 만들지 않은 줄이 있음 */
  private wanting = false;
  private make: (i: number, x: number, y: number) => GameObjects.GameObject[] = () => [];

  constructor(
    private readonly scene: Scene,
    private top: number,
    private readonly covered: () => boolean,
  ) {
    this.box = scene.add.container(0, top);
    this.scroller = new Scroller(scene, this.box, { top, base: top, covered, onMove: () => this.reveal(1) });
    // 남은 줄은 한 장면에 한 줄씩 (한꺼번에 만들면 화면이 늦게 열림)
    const more = () => this.wanting && this.reveal(1);
    scene.events.on('update', more);
    this.box.once('destroy', () => scene.events.off('update', more));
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
    this.scroller.resize(this.lead + rows * this.rowH + 30 - (this.scene.scale.height - this.top));
    this.scroller.set(o.keep ? this.scroller.at : 0);
  }

  /** 머리 줄 높이가 바뀌었을 때 (다시 채우기 전에 부름) */
  setTop(top: number): void {
    this.top = top;
    this.scroller.setTop(top);
  }

  /** 보이는 줄만 만들고 나머지는 숨김. 한 번에 budget줄까지만 만들고, 모자라면 다음 장면에 이어서 */
  private reveal(budget: number): void {
    const total = Math.ceil(this.count / GRID.cols);
    const [a, b] = visibleRows(this.scroller.at, this.scene.scale.height - this.top, this.lead, this.rowH, total);
    this.wanting = false;
    for (let r = 0; r < total; r++) {
      const on = r >= a && r <= b;
      if (on && !this.rows[r]) {
        if (budget-- > 0) this.rows[r] = this.row(r);
        else this.wanting = true;
      }
      this.rows[r]?.setVisible(on);
    }
  }

  private row(r: number): GameObjects.Container {
    const left = (this.scene.scale.width - (GRID.cols * GRID.cardW + (GRID.cols - 1) * GRID.gap)) / 2;
    const parts: GameObjects.GameObject[] = [];
    for (let i = r * GRID.cols; i < Math.min(this.count, (r + 1) * GRID.cols); i++) parts.push(...this.make(i, left + (i % GRID.cols) * (GRID.cardW + GRID.gap), this.lead + r * this.rowH));
    const row = this.scene.add.container(0, 0, parts);
    this.box.add(row);
    return row;
  }

  /** 카드 위의 누르는 자리 */
  hit(x: number, y: number, w: number, h: number, fn: () => void): GameObjects.Rectangle {
    const r = this.scene.add.rectangle(x, y, w, h, 0x000000, 0).setOrigin(0).setInteractive({ useHandCursor: true });
    onPress(r, () => !this.covered() && fn());
    return r;
  }
}
